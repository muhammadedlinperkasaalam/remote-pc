// DASHBOARD multi-PC: jalankan di perangkat yang selalu hidup. Butuh Node.js 18+
const express = require('express');
const crypto = require('crypto');
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');

const cfg = {
  port: process.env.PORT || 8080,
  password: process.env.DASH_PASSWORD || 'ganti-password',
  dataFile: process.env.DATA_FILE || path.join(__dirname, 'pcs.json'),
};
const MAX_PCS = 50;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Penyimpanan daftar komputer (pcs.json) ----------
let pcs = [];
try { pcs = JSON.parse(fs.readFileSync(cfg.dataFile, 'utf8')); } catch { pcs = []; }

function save() {
  const tmp = cfg.dataFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(pcs, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, cfg.dataFile); // tulis atomik, file tidak rusak kalau mati listrik
}

// token agent tidak pernah dikirim balik ke browser
const publicPc = ({ id, name, mac, host, port, broadcast }) => ({ id, name, mac, host, port, broadcast });

function parsePc(b, existing) {
  const name = String(b.name || '').trim();
  const rawMac = String(b.mac || '').trim();
  const host = String(b.host || '').trim();
  const port = b.port === '' || b.port == null ? 3000 : Number(b.port);
  const broadcast = String(b.broadcast || '').trim();
  const token = String(b.token || '').trim() || (existing && existing.token) || '';

  if (!name || name.length > 40) throw new Error('Nama wajib diisi (maksimal 40 karakter)');
  if (!/^[0-9a-f]{2}([:-]?[0-9a-f]{2}){5}$/i.test(rawMac)) throw new Error('MAC address tidak valid, contoh AA:BB:CC:DD:EE:FF');
  if (!/^[a-zA-Z0-9.-]{1,253}$/.test(host)) throw new Error('IP atau hostname tidak valid');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port harus 1 sampai 65535');
  if (broadcast && !/^\d{1,3}(\.\d{1,3}){3}$/.test(broadcast)) throw new Error('Alamat broadcast tidak valid, contoh 192.168.1.255');
  if (!token) throw new Error('Token agent wajib diisi');

  const mac = rawMac.replace(/[^0-9a-f]/gi, '').toUpperCase().match(/../g).join(':');
  return { name, mac, host, port, broadcast, token };
}

// ---------- Login & sesi ----------
const sessions = new Map();
const attempts = new Map();
const SESSION_MS = 12 * 60 * 60 * 1000;

function safeEqual(a = '', b = '') {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

app.post('/api/login', (req, res) => {
  const rec = attempts.get(req.ip) || { count: 0, until: 0 };
  if (Date.now() < rec.until) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' });
  if (!safeEqual(req.body.password, cfg.password)) {
    rec.count += 1;
    if (rec.count >= 5) { rec.count = 0; rec.until = Date.now() + 5 * 60 * 1000; }
    attempts.set(req.ip, rec);
    return res.status(401).json({ error: 'Password salah' });
  }
  attempts.delete(req.ip);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_MS);
  res.json({ token });
});

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const exp = sessions.get(token);
  if (!exp || exp < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Sesi berakhir, silakan login lagi' });
  }
  next();
}

// ---------- Komunikasi ke agent & Wake-on-LAN ----------
async function callAgent(pc, route, method = 'GET', timeout = 2000) {
  const r = await fetch(`http://${pc.host}:${pc.port}${route}`, {
    method,
    headers: { 'x-token': pc.token },
    signal: AbortSignal.timeout(timeout),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Agent menolak perintah');
  return data;
}

// kosongkan broadcast = otomatis (a.b.c.255 dari IP PC, atau 255.255.255.255)
function broadcastFor(pc) {
  if (pc.broadcast) return pc.broadcast;
  const p = pc.host.split('.');
  return p.length === 4 && p.every((x) => /^\d+$/.test(x)) ? `${p[0]}.${p[1]}.${p[2]}.255` : '255.255.255.255';
}

function sendMagicPacket(mac, broadcast) {
  return new Promise((resolve, reject) => {
    const macBytes = Buffer.from(mac.replace(/:/g, ''), 'hex');
    const packet = Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(macBytes)]);
    const socket = dgram.createSocket('udp4');
    socket.once('error', (e) => { socket.close(); reject(e); });
    socket.once('listening', () => socket.setBroadcast(true));
    socket.send(packet, 9, broadcast, (err) => { socket.close(); err ? reject(err) : resolve(); });
  });
}

// ---------- API: daftar komputer ----------
app.get('/api/pcs', auth, (req, res) => res.json(pcs.map(publicPc)));

app.post('/api/pcs', auth, (req, res) => {
  try {
    if (pcs.length >= MAX_PCS) throw new Error(`Maksimal ${MAX_PCS} komputer`);
    const pc = { id: crypto.randomUUID(), ...parsePc(req.body) };
    pcs.push(pc); save();
    res.status(201).json(publicPc(pc));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/pcs/:id', auth, (req, res) => {
  const i = pcs.findIndex((p) => p.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Komputer tidak ditemukan' });
  try {
    pcs[i] = { id: pcs[i].id, ...parsePc(req.body, pcs[i]) }; save();
    res.json(publicPc(pcs[i]));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/pcs/:id', auth, (req, res) => {
  const i = pcs.findIndex((p) => p.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Komputer tidak ditemukan' });
  pcs.splice(i, 1); save();
  res.json({ message: 'Komputer dihapus' });
});

// ---------- API: status & aksi ----------
app.get('/api/status', auth, async (req, res) => {
  const out = {};
  await Promise.all(pcs.map(async (pc) => {
    try {
      const s = await callAgent(pc, '/status');
      out[pc.id] = { online: true, hostname: s.hostname, uptime: s.uptime };
    } catch { out[pc.id] = { online: false }; }
  }));
  res.json(out);
});

app.post('/api/pcs/:id/:action', auth, async (req, res) => {
  const pc = pcs.find((p) => p.id === req.params.id);
  if (!pc) return res.status(404).json({ error: 'Komputer tidak ditemukan' });
  const { action } = req.params;

  if (action === 'wake') {
    try {
      for (let i = 0; i < 3; i++) { await sendMagicPacket(pc.mac, broadcastFor(pc)); await new Promise((r) => setTimeout(r, 300)); }
      return res.json({ message: `Magic packet terkirim ke ${pc.name}, menunggu PC menyala` });
    } catch (e) { return res.status(500).json({ error: e.message }); }
  }
  if (!['shutdown', 'restart', 'cancel'].includes(action)) return res.status(400).json({ error: 'Aksi tidak dikenal' });
  try {
    res.json(await callAgent(pc, '/' + action, 'POST', 4000));
  } catch (e) {
    res.status(502).json({ error: `${pc.name} tidak merespons: ${e.message}` });
  }
});

app.listen(cfg.port, '0.0.0.0', () => console.log(`Dashboard aktif di http://localhost:${cfg.port}`));
