import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { randomInt } from "node:crypto";

const http = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
  }
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("Undertale Yellow room server");
});

const wss = new WebSocketServer({ server: http, maxPayload: 2048 });
const rooms = new Map();
const clients = new Map();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
  } while (rooms.has(code));
  return code;
}
function send(ws, data) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));
}
function snapshot(code) {
  const room = rooms.get(code);
  if (!room) return;
  const players = [...room.players.values()].map(p => ({ id: p.id, name: p.name, host: p.host }));
  for (const p of room.players.values()) send(p.ws, { type: "room", code, players, maxPlayers: 4 });
}
function leave(ws) {
  const state = clients.get(ws);
  if (!state) return;
  clients.delete(ws);
  const room = rooms.get(state.code);
  if (!room) return;
  room.players.delete(state.id);
  if (room.players.size === 0) rooms.delete(state.code);
  else {
    if (![...room.players.values()].some(p => p.host)) {
      const next = room.players.values().next().value;
      next.host = true;
    }
    snapshot(state.code);
  }
}
wss.on("connection", ws => {
  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return send(ws, { type:"error", message:"Invalid request." }); }
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "create" || msg.type === "join") {
      if (clients.has(ws)) return send(ws, { type:"error", message:"You are already in a room." });
      const name = String(msg.name || "Player").trim().slice(0, 16) || "Player";
      let code;
      if (msg.type === "create") {
        code = makeCode();
        rooms.set(code, { players: new Map() });
      } else {
        code = String(msg.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
        if (!rooms.has(code)) return send(ws, { type:"error", message:"Room not found. Check the code." });
      }
      const room = rooms.get(code);
      if (room.players.size >= 4) return send(ws, { type:"error", message:"That room is full (4 players max)." });
      const id = crypto.randomUUID();
      const player = { id, name, host: room.players.size === 0, ws };
      room.players.set(id, player);
      clients.set(ws, { code, id });
      send(ws, { type:"joined", code, id, host:player.host });
      snapshot(code);
      return;
    }
    if (msg.type === "leave") leave(ws);
  });
  ws.on("close", () => leave(ws));
  ws.on("error", () => leave(ws));
});
const port = Number(process.env.PORT || 10000);
http.listen(port, "0.0.0.0", () => console.log("Room server listening on " + port));
