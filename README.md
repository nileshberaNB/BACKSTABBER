# BACKSTABBER

An open-source 3D first-person stealth arena multiplayer game built for the browser. Read the 5-digit code on your opponent's back and type it first to eliminate them.

**Live Demo:** https://backstabber.onrender.com

## Features
- **Real-Time WebSocket Multiplayer:** Authoritative Node.js server (`server.ts`) with live room and player state synchronization.
- **Modular 3D Avatars:** Procedural avatar customizer synced across multiplayer lobbies.
- **Lightweight 3D Arenas:** Multiple maps (*Sports Yard*, *Sunken Oasis*) with Day/Night modes and low-draw-call geometry tuned to run smoothly on integrated GPUs.
- **Spatial Audio & Controls:** Dynamic surface-aware footsteps, Red Zone alerts, and Right-Click Auto-Run support.

## Tech Stack
- **Client:** TypeScript, React, Three.js, Vite
- **Server:** Node.js, Express, WebSockets

## Run Locally
```bash
git clone [https://github.com/nileshberaNB/BACKSTABBER.git](https://github.com/nileshberaNB/BACKSTABBER.git)
cd BACKSTABBER
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## License
MIT
