import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { RoomSimulation } from './src/shared/simulation.ts';
import { GAME_CONSTANTS } from './src/shared/types.ts';
import type { ArenaMapId, ClientMessage, GameEvent, ServerMessage } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomCode: string | null;
}

interface RoomEntry {
  sim: RoomSimulation;
  clients: Map<string, WebSocket>;
}

const rooms = new Map<string, RoomEntry>();
const sessions = new Map<WebSocket, ClientSession>();
let playerSeq = 1;

function generateRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += letters[Math.floor(Math.random() * letters.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return 'CYBR';
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: RoomEntry, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const ws of room.clients.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function leaveCurrentRoom(session: ClientSession): void {
  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  session.roomCode = null;
  if (!room) return;

  room.clients.delete(session.playerId);
  room.sim.removePlayer(session.playerId, Date.now());

  if (room.clients.size === 0) {
    rooms.delete(room.sim.code);
  } else {
    broadcastRoom(room, {
      type: 'ROOM_SNAPSHOT',
      snapshot: room.sim.getSnapshot(Date.now()),
    });
  }
}

function isValidMapId(id: unknown): id is ArenaMapId {
  return id === 'sports_yard' || id === 'sunken_oasis';
}

function createRoomEntry(code: string, mapId: ArenaMapId = 'sports_yard'): RoomEntry {
  const entry: RoomEntry = {
    clients: new Map(),
    sim: new RoomSimulation(
      code,
      (event: GameEvent) => {
        if (event.type === 'CODE_MISS') {
          const ws = entry.clients.get(event.playerId);
          if (ws) sendJson(ws, { type: 'GAME_EVENT', event });
        } else {
          broadcastRoom(entry, { type: 'GAME_EVENT', event });
        }
      },
      true,
      mapId,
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
      const mapId: ArenaMapId = isValidMapId(msg.mapId) ? msg.mapId : 'sports_yard';
      const room = createRoomEntry(code, mapId);
      const added = room.sim.addHumanPlayer(session.playerId, String(msg.name ?? ''), now);
      if (!added) {
        sendJson(session.ws, { type: 'ERROR', message: 'Unable to create room.' });
        return;
      }
      room.clients.set(session.playerId, session.ws);
      session.roomCode = code;
      sendJson(session.ws, {
        type: 'JOINED_ROOM',
        playerId: session.playerId,
        snapshot: room.sim.getSnapshot(now),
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
      const added = room.sim.addHumanPlayer(session.playerId, String(msg.name ?? ''), now);
      if (!added) {
        sendJson(session.ws, { type: 'ERROR', message: 'Unable to join room.' });
        return;
      }
      room.clients.set(session.playerId, session.ws);
      session.roomCode = code;
      const snapshot = room.sim.getSnapshot(now);
      sendJson(session.ws, {
        type: 'JOINED_ROOM',
        playerId: session.playerId,
        snapshot,
      });
      broadcastRoom(room, { type: 'ROOM_SNAPSHOT', snapshot });
      break;
    }

    case 'SET_FILL_BOTS': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      room.sim.setFillWithBots(Boolean(msg.enabled), now);
      broadcastRoom(room, {
        type: 'ROOM_SNAPSHOT',
        snapshot: room.sim.getSnapshot(now),
      });
      break;
    }

    case 'SET_MAP': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      if (room.sim.phase !== 'lobby') return;
      if (!isValidMapId(msg.mapId)) return;
      if (!room.sim.setMap(msg.mapId)) return;
      broadcastRoom(room, {
        type: 'ROOM_SNAPSHOT',
        snapshot: room.sim.getSnapshot(now),
      });
      break;
    }

    case 'START_MATCH': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.sim.hostId !== session.playerId) return;
      room.sim.startMatch(now);
      broadcastRoom(room, {
        type: 'ROOM_SNAPSHOT',
        snapshot: room.sim.getSnapshot(now),
      });
      break;
    }

    case 'PLAY_AGAIN': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.hostId === session.playerId || room.sim.phase === 'ended') {
        room.sim.returnToLobby(now);
        broadcastRoom(room, {
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now),
        });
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
        broadcastRoom(room, {
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now),
        });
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
        broadcastRoom(room, {
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now),
        });
      }
      break;
    }

    case 'USE_SMOKE': {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.useSmoke(session.playerId, now)) {
        broadcastRoom(room, {
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now),
        });
      }
      break;
    }

    case 'USE_PUNCH': {
      if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return;
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      if (room.sim.usePunch(session.playerId, String(msg.targetId ?? ''), now)) {
        broadcastRoom(room, {
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now),
        });
      }
      break;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  // Attach WebSocket upgrade handler while leaving Vite HMR untouched if ever enabled
  server.on('upgrade', (request, socket, head) => {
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
    };
    sessions.set(ws, session);

    ws.on('message', (data) => {
      handleMessage(session, typeof data === 'string' ? data : data.toString('utf8'));
    });

    ws.on('close', () => {
      leaveCurrentRoom(session);
      sessions.delete(ws);
    });

    ws.on('error', () => {
      leaveCurrentRoom(session);
      sessions.delete(ws);
    });
  });

  // Authoritative 20Hz simulation & broadcast loop
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;

    for (const [code, room] of rooms.entries()) {
      if (room.clients.size === 0) {
        rooms.delete(code);
        continue;
      }
      if (room.sim.phase === 'playing') {
        room.sim.step(dt, now);
        broadcastRoom(room, {
          type: 'ROOM_SNAPSHOT',
          snapshot: room.sim.getSnapshot(now),
        });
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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BACKSTABBER server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
