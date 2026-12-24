import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { RoomSimulation } from './src/shared/simulation.ts';
import { GAME_CONSTANTS } from './src/shared/types.ts';
import type { ArenaMapId, ClientMessage, GameEvent, ServerMessage } from './src/shared/types.ts';

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomCode: string | null;
  reconnectToken: string;
  msgCount: number;
  msgWindowStart: number;
  isAlive: boolean;
}

interface PendingReconnect {
  token: string;
  timer: ReturnType<typeof setTimeout>;
}

interface RoomEntry {
  sim: RoomSimulation;
  clients: Map<string, WebSocket>;
  pendingReconnects: Map<string, PendingReconnect>;
}

const rooms = new Map<string, RoomEntry>();
const sessions = new Map<WebSocket, ClientSession>();
let playerSeq = 1;

function generateRoomCode(): string | null {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += letters[Math.floor(Math.random() * letters.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return null;
}

const MAX_WS_BUFFERED_BYTES = 64 * 1024;

function safeSend(ws: WebSocket, payload: string): void {
  if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_WS_BUFFERED_BYTES) {
    ws.send(payload, () => {});
  }
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  safeSend(ws, JSON.stringify(msg));
}

function broadcastRoom(room: RoomEntry, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const ws of room.clients.values()) {
    safeSend(ws, payload);
  }
}

function broadcastSnapshots(room: RoomEntry, now: number): void {
  for (const [playerId, ws] of room.clients.entries()) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_WS_BUFFERED_BYTES) {
      safeSend(
        ws,
        JSON.stringify({
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now, playerId),
        } satisfies ServerMessage),
      );
    }
  }
}

function leaveCurrentRoom(session: ClientSession): void {
  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  session.roomCode = null;
  if (!room) return;

  const pending = room.pendingReconnects.get(session.playerId);
  if (pending) {
    clearTimeout(pending.timer);
    room.pendingReconnects.delete(session.playerId);
  }

  room.clients.delete(session.playerId);
  room.sim.removePlayer(session.playerId, Date.now());

  if (room.clients.size === 0 && room.pendingReconnects.size === 0) {
    rooms.delete(room.sim.code);
  } else {
    broadcastSnapshots(room, Date.now());
  }
}

function handleUnexpectedDisconnect(session: ClientSession): void {
  if (!session.roomCode) return;
  const roomCode = session.roomCode;
  const room = rooms.get(roomCode);
  session.roomCode = null;
  if (!room) return;
  if (room.clients.get(session.playerId) !== session.ws) return;

  room.clients.delete(session.playerId);
  if (room.pendingReconnects.has(session.playerId)) return;

  const playerId = session.playerId;
  const token = session.reconnectToken;
  const timer = setTimeout(() => {
    room.pendingReconnects.delete(playerId);
    room.sim.removePlayer(playerId, Date.now());
    if (room.clients.size === 0 && room.pendingReconnects.size === 0) {
      rooms.delete(roomCode);
    } else {
      broadcastSnapshots(room, Date.now());
    }
  }, 10_000);

  room.pendingReconnects.set(playerId, { token, timer });
}

function isValidMapId(id: unknown): id is ArenaMapId {
  return id === 'sports_yard' || id === 'sunken_oasis';
}

function createRoomEntry(
  code: string,
  mapId: ArenaMapId = 'sports_yard',
  nightMode = false,
): RoomEntry {
  const entry: RoomEntry = {
    clients: new Map(),
    pendingReconnects: new Map(),
    sim: new RoomSimulation(
      code,
      (event: GameEvent) => {
        if (event.type === 'CODE_MISS' || event.type === 'CODE_LOCKOUT') {
          const ws = entry.clients.get(event.playerId);
          if (ws) sendJson(ws, { type: 'GAME_EVENT', event });
        } else if (event.type === 'DECOY_HIT') {
          for (const [clientId, ws] of entry.clients.entries()) {
            if (clientId === event.ownerId) {
              sendJson(ws, { type: 'GAME_EVENT', event });
            } else {
              const { typerCode: _hiddenCode, ...publicEvent } = event;
              sendJson(ws, { type: 'GAME_EVENT', event: publicEvent });
            }
          }
        } else {
          broadcastRoom(entry, { type: 'GAME_EVENT', event });
        }
      },
      true,
      mapId,
      false,
      nightMode,
    ),
  };
  rooms.set(code, entry);
  return entry;
}

function handleMessage(session: ClientSession, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  const now = Date.now();

  switch (msg.type) {
    case 'CREATE_ROOM': {
      leaveCurrentRoom(session);
      const code = generateRoomCode();
      if (!code) {
        sendJson(session.ws, { type: 'ERROR', message: 'Servers busy, please try again.' });
        return;
      }
      const mapId: ArenaMapId = isValidMapId(msg.mapId) ? msg.mapId : 'sports_yard';
      const nightMode = Boolean(msg.nightMode);
      const room = createRoomEntry(code, mapId, nightMode);
      const added = room.sim.addHumanPlayer(session.playerId, String(msg.name ?? ''), now, msg.avatarConfig);
      if (!added) {
        sendJson(session.ws, { type: 'ERROR', message: 'Unable to create room.' });
        return;
      }
      room.clients.set(session.playerId, session.ws);
      session.roomCode = code;
      sendJson(session.ws, {
        type: 'JOINED_ROOM',
        playerId: session.playerId,
        reconnectToken: session.reconnectToken,
        snapshot: room.sim.getSnapshot(now, session.playerId),
      });
      break;
    }

    case 'JOIN_ROOM': {
      leaveCurrentRoom(session);
      const code = String(msg.code ?? '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 4);
      const room = rooms.get(code);
      if (!room) {
        sendJson(session.ws, { type: 'ERROR', message: `Room "${code || '----'}" not found.` });
        return;
      }
      if (room.sim.getHumanCount() >= GAME_CONSTANTS.MAX_PLAYERS) {
        sendJson(session.ws, { type: 'ERROR', message: 'Room is full (6/6 agents).' });
        return;
      }
      const added = room.sim.addHumanPlayer(session.playerId, String(msg.name ?? ''), now, msg.avatarConfig);
      if (!added) {
        sendJson(session.ws, { type: 'ERROR', message: 'Unable to join room.' });
        return;
      }
      room.clients.set(session.playerId, session.ws);
      session.roomCode = code;
      const snapshot = room.sim.getSnapshot(now, session.playerId);
      sendJson(session.ws, {
        type: 'JOINED_ROOM',
        playerId: session.playerId,
        reconnectToken: session.reconnectToken,
        snapshot,
      });
      broadcastSnapshots(room, now);
      break;
    }

    case 'RECONNECT_ROOM': {
      leaveCurrentRoom(session);
      const code = String(msg.code ?? '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 4);
      const room = rooms.get(code);
      const playerId = String(msg.playerId ?? '');
      const token = String(msg.reconnectToken ?? '');
      const pending = room?.pendingReconnects.get(playerId);
      if (!room || !pending || pending.token !== token) {
        sendJson(session.ws, { type: 'ERROR', message: 'Reconnect expired.' });
        return;
      }
      clearTimeout(pending.timer);
      room.pendingReconnects.delete(playerId);
      session.playerId = playerId;
      session.reconnectToken = pending.token;
      session.roomCode = room.sim.code;
      room.clients.set(session.playerId, session.ws);
      room.sim.markPlayerReconnected(session.playerId, now);
      const snapshot = room.sim.getSnapshot(now, session.playerId);
      sendJson(session.ws, {
        type: 'JOINED_ROOM',
        playerId: session.playerId,
        reconnectToken: session.reconnectToken,
        snapshot,
      });
      const lockoutMs = room.sim.getCodeLockoutRemainingMs(session.playerId, now);
      if (lockoutMs > 0) {
        sendJson(session.ws, {
          type: 'GAME_EVENT',
          event: { type: 'CODE_LOCKOUT', playerId: session.playerId, lockoutMs },
        });
      }
      broadcastSnapshots(room, now);
      break;
    }

    case 'SET_FILL_BOTS': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      room.sim.setFillWithBots(Boolean(msg.enabled), now);
      broadcastSnapshots(room, now);
      break;
    }

    case 'SET_MAP': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      if (room.sim.phase !== 'lobby') return;
      if (!isValidMapId(msg.mapId)) return;
      if (!room.sim.setMap(msg.mapId)) return;
      broadcastSnapshots(room, now);
      break;
    }

    case 'SET_NIGHT_MODE': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      if (room.sim.phase !== 'lobby') return;
      if (!room.sim.setNightMode(Boolean(msg.nightMode))) return;
      broadcastSnapshots(room, now);
      break;
    }

    case 'SET_AVATAR':
    case 'SELECT_COLOR': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.phase !== 'lobby') return;
      const updated = msg.type === 'SET_AVATAR'
        ? room.sim.setPlayerAvatar(session.playerId, msg.avatarConfig)
        : room.sim.setPlayerColor(session.playerId, String(msg.color ?? ''));
      if (!updated) return;
      broadcastSnapshots(room, now);
      break;
    }

    case 'RENAME_PLAYER': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.phase !== 'lobby') return;
      if (typeof msg.name !== 'string') return;
      if (!room.sim.renamePlayer(session.playerId, msg.name)) return;
      broadcastSnapshots(room, now);
      break;
    }

    case 'START_MATCH': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      room.sim.startMatch(now);
      broadcastSnapshots(room, now);
      break;
    }

    case 'PLAY_AGAIN': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.hostId === session.playerId || room.sim.phase === 'ended') {
        room.sim.returnToLobby(now);
        broadcastSnapshots(room, now);
      }
      break;
    }

    case 'LEAVE_ROOM': {
      leaveCurrentRoom(session);
      break;
    }

    case 'MOVE': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      room.sim.updatePlayerTransform(
        session.playerId,
        Number(msg.x),
        Number(msg.y),
        Number(msg.z),
        Number(msg.rotY),
        now,
      );
      break;
    }

    case 'TYPE_CODE': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      const result = room.sim.submitCode(session.playerId, String(msg.code ?? ''), now);
      if (result === 'elimination' || result === 'decoy') {
        broadcastSnapshots(room, now);
      }
      break;
    }

    case 'USE_DASH': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      room.sim.useDash(session.playerId, now);
      break;
    }

    case 'USE_DECOY': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.useDecoy(session.playerId, now)) {
        broadcastSnapshots(room, now);
      }
      break;
    }

    case 'USE_SMOKE': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.useSmoke(session.playerId, now)) {
        broadcastSnapshots(room, now);
      }
      break;
    }

    case 'USE_PUNCH': {
      if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return;
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.usePunch(session.playerId, String(msg.targetId ?? ''), now)) {
        broadcastSnapshots(room, now);
      }
      break;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });

  wss.on('error', (err) => {
    console.error('[WSS] error:', err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  // Attach WebSocket upgrade handler while leaving Vite HMR untouched if ever enabled
  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {});
    const protocol = request.headers['sec-websocket-protocol'];
    if (protocol && protocol.includes('vite-hmr')) {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      playerId: `p-${playerSeq++}-${Math.random().toString(36).slice(2, 6)}`,
      roomCode: null,
      reconnectToken: crypto.randomBytes(16).toString('hex'),
      msgCount: 0,
      msgWindowStart: Date.now(),
      isAlive: true,
    };
    sessions.set(ws, session);

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - session.msgWindowStart >= 1000) {
        session.msgWindowStart = now;
        session.msgCount = 0;
      }
      session.msgCount++;
      if (session.msgCount > 120) {
        ws.close(1008, 'Rate limit exceeded');
        return;
      }
      if (session.msgCount > 60) {
        return;
      }
      try {
        handleMessage(session, typeof data === 'string' ? data : data.toString('utf8'));
      } catch (err) {
        console.error('[WS] handleMessage error:', err);
      }
    });

    ws.on('close', () => {
      handleUnexpectedDisconnect(session);
      sessions.delete(ws);
    });

    ws.on('error', () => {
      handleUnexpectedDisconnect(session);
      sessions.delete(ws);
    });
  });

  // 25-second WebSocket heartbeat to drop dead sockets promptly
  const heartbeatTimer = setInterval(() => {
    for (const session of sessions.values()) {
      if (!session.isAlive) {
        session.ws.terminate();
        continue;
      }
      session.isAlive = false;
      session.ws.ping();
    }
  }, 25_000);

  // Authoritative 20Hz simulation & broadcast loop
  let lastTick = Date.now();
  const tickTimer = setInterval(() => {
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;

    for (const [code, room] of rooms.entries()) {
      if (room.clients.size === 0 && room.pendingReconnects.size === 0) {
        rooms.delete(code);
        continue;
      }
      if (room.sim.phase === 'playing') {
        try {
          room.sim.step(dt, now);
          broadcastSnapshots(room, now);
        } catch (err) {
          console.error(`[ROOM ${code}] tick error:`, err);
        }
      }
    }
  }, GAME_CONSTANTS.TICK_INTERVAL_MS);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const relPath = path.relative(distDir, filePath).replace(/\\/g, '/');
          if (relPath === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (relPath.startsWith('assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (relPath.startsWith('images/') || relPath.startsWith('audio/')) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BACKSTABBER server running on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[SERVER] Received ${signal}, shutting down cleanly...`);
    clearInterval(heartbeatTimer);
    clearInterval(tickTimer);
    for (const client of wss.clients) {
      try {
        client.close(1001, 'Server restarting');
      } catch {
        // Ignore close errors during shutdown
      }
    }
    wss.close(() => {
      server.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 5_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
  process.exit(1);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
