// Havenfall Lights: serves the game and runs the "play together" rooms.
//
//   node src/server/lights.js        (PORT defaults to 5191)
//
// One player creates a room and gets a 6-letter invite code; friends join with it.
// The server relays everyone's position/animation, and keeps a log of decoration
// events (strands, wrapped trees, ornaments, snow angels) so late joiners see the
// village exactly as it is.
import express from 'express';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const PORT = Number(process.env.PORT) || 5191;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I mix-ups
const MAX_PLAYERS = 6;
const MAX_LOG = 3000;

const app = express();
app.use(express.static(root, { etag: true, maxAge: 0 }));
app.get('/', (_req, res) => res.redirect('/lights/'));
app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map(); // code -> { clients: Map<id, ws>, log: [], states: Map<id, state> }
let nextId = 1;

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
function broadcast(room, msg, except) {
  const data = JSON.stringify(msg);
  for (const [id, ws] of room.clients) if (id !== except && ws.readyState === 1) ws.send(data);
}

wss.on('connection', (ws) => {
  const id = String(nextId++);
  let room = null;
  let code = null;

  function enter(c, r, name) {
    room = r;
    code = c;
    room.clients.set(id, ws);
    room.names.set(id, name || 'Friend');
    send(ws, {
      type: 'room',
      code,
      id,
      log: room.log,
      // everyone already here, even if they haven't moved yet (their state fills in later)
      players: [...room.clients.keys()].filter((pid) => pid !== id).map((pid) => ({ id: pid, name: room.names.get(pid), state: room.states.get(pid) || null })),
    });
    broadcast(room, { type: 'hello', id, name: room.names.get(id) }, id);
  }

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'create' && !room) {
      const c = makeCode();
      rooms.set(c, { clients: new Map(), log: [], states: new Map(), names: new Map() });
      enter(c, rooms.get(c), String(msg.name || '').slice(0, 20));
    } else if (msg.type === 'join' && !room) {
      const c = String(msg.code || '').toUpperCase().trim();
      const r = rooms.get(c);
      if (!r) return send(ws, { type: 'error', message: `There's no village with the code ${c}.` });
      if (r.clients.size >= MAX_PLAYERS) return send(ws, { type: 'error', message: 'That village is full.' });
      enter(c, r, String(msg.name || '').slice(0, 20));
    } else if (msg.type === 'state' && room) {
      room.states.set(id, msg.state);
      broadcast(room, { type: 'state', id, state: msg.state }, id);
    } else if (msg.type === 'event' && room) {
      room.log.push(msg.event);
      if (room.log.length > MAX_LOG) room.log.shift();
      broadcast(room, { type: 'event', id, event: msg.event }, id);
    }
  });

  ws.on('close', () => {
    if (!room) return;
    room.clients.delete(id);
    room.states.delete(id);
    broadcast(room, { type: 'leave', id });
    // keep an empty village around a little while, in case someone reconnects
    if (room.clients.size === 0) {
      const r = room;
      setTimeout(() => {
        if (r.clients.size === 0) rooms.delete(code);
      }, 10 * 60 * 1000);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Havenfall Lights on http://localhost:${PORT}/lights/`);
});
