// AGENT: jalankan di PC target (yang mau dimatikan/direstart)
const express = require('express');
const crypto = require('crypto');
const os = require('os');
const { exec } = require('child_process');

const PORT = process.env.PORT || 3000;
const TOKEN = process.env.AGENT_TOKEN || 'ganti-token-agent';
const isWin = process.platform === 'win32';

const CMD = isWin
  ? { shutdown: 'shutdown /s /t 5', restart: 'shutdown /r /t 5', cancel: 'shutdown /a' }
  : { shutdown: 'shutdown -h now', restart: 'shutdown -r now', cancel: 'shutdown -c' };

// bandingkan token dengan aman (tahan timing attack)
function safeEqual(a = '', b = '') {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const app = express();

app.use((req, res, next) => {
  if (!safeEqual(req.headers['x-token'], TOKEN)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

app.get('/status', (req, res) => {
  res.json({ online: true, hostname: os.hostname(), uptime: Math.floor(os.uptime()) });
});

app.post('/shutdown', (req, res) => {
  res.json({ message: 'PC akan shutdown dalam 5 detik' });
  setTimeout(() => exec(CMD.shutdown), 300); // jeda agar respons terkirim dulu
});

app.post('/restart', (req, res) => {
  res.json({ message: 'PC akan restart dalam 5 detik' });
  setTimeout(() => exec(CMD.restart), 300);
});

app.post('/cancel', (req, res) => {
  exec(CMD.cancel, (err) => {
    if (err) return res.status(400).json({ error: 'Tidak ada shutdown yang sedang berjalan' });
    res.json({ message: 'Shutdown dibatalkan' });
  });
});

app.listen(PORT, '0.0.0.0', () => console.log(`Agent aktif di port ${PORT}`));
