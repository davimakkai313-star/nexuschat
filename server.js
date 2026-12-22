const WebSocket = require('ws');
const http = require('http');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const rooms = new Map();
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Nexus Chat Voice signaling server is running.');
});
const wss = new WebSocket.Server({ server });
function send(ws, data) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); }
function roomPeers(room) { return rooms.get(room) || new Map(); }
function removePeer(ws) {
  if (!ws.room || !ws.peerId) return;
  const peers = roomPeers(ws.room);
  peers.delete(ws.peerId);
  for (const peer of peers.values()) send(peer, { type: 'peer-left', peerId: ws.peerId });
  if (!peers.size) rooms.delete(ws.room);
  ws.room = null;
  ws.peerId = null;
}
wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === 'join') {
      if (typeof msg.room !== 'string' || !msg.room || typeof msg.peerId !== 'string' || !msg.peerId) return;
      removePeer(ws);
      const peers = roomPeers(msg.room);
      const existing = [...peers.entries()].map(([peerId, peer]) => ({ peerId, name: peer.profile.name, avatar: peer.profile.avatar }));
      ws.room = msg.room;
      ws.peerId = msg.peerId;
      ws.profile = { name: String(msg.name || 'Membro').slice(0, 40), avatar: String(msg.avatar || '').slice(0, 1000) };
      peers.set(ws.peerId, ws);
      send(ws, { type: 'peers', peers: existing });
      for (const peer of peers.values()) {
        if (peer !== ws) send(peer, { type: 'peer-joined', peerId: ws.peerId, ...ws.profile });
      }
      return;
    }
    if (!ws.room || !ws.peerId || msg.room !== ws.room || msg.peerId !== ws.peerId) return;
    if (msg.type === 'leave') { removePeer(ws); return; }
    if (!['offer', 'answer', 'ice'].includes(msg.type) || typeof msg.to !== 'string') return;
    const target = roomPeers(ws.room).get(msg.to);
    if (!target) return;
    send(target, { ...msg, peerId: ws.peerId, name: ws.profile?.name, avatar: ws.profile?.avatar });
  });
  ws.on('close', () => removePeer(ws));
  ws.on('error', () => removePeer(ws));
});
server.listen(PORT, HOST, () => console.log(`Nexus Chat Voice ativo em ${HOST}:${PORT}`));
