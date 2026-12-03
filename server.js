const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const USERS_FILE = path.join(ROOT, 'users.json');
const PORT = Number(process.env.PORT || 3000);
const SECRET = process.env.SESSION_SECRET || 'yanai-development-secret-change-this-before-deploying';
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

function loadEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
loadEnv();

function readUsers() {
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); }
  catch { return []; }
}
function writeUsers(users) { fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), { mode: 0o600 }); }
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
}
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 1_000_000) reject(new Error('Request too large')); });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
function sign(value) { return crypto.createHmac('sha256', SECRET).update(value).digest('hex'); }
function makeToken(user) {
  const payload = Buffer.from(JSON.stringify({ id: user.id, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
function getUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const supplied = Buffer.from(signature); const expected = Buffer.from(sign(payload));
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.exp < Date.now()) return null;
    return readUsers().find(u => u.id === data.id) || null;
  } catch { return null; }
}
function safeUser(user) { return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt }; }
function serveStatic(req, res) {
  const requested = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '');
  const file = path.resolve(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + path.sep) && file !== path.join(PUBLIC, 'index.html')) return json(res, 403, { error: 'Forbidden' });
  fs.readFile(file, (err, data) => {
    if (err) return fs.readFile(path.join(PUBLIC, 'index.html'), (e, html) => {
      if (e) return json(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html);
    });
    const ext = path.extname(file);
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' }); res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'POST' && url.pathname === '/api/register') {
      const { name, email, password } = await parseBody(req);
      if (!name || String(name).trim().length < 2) return json(res, 400, { error: 'Nama minimal 2 karakter.' });
      if (!/^\S+@\S+\.\S+$/.test(String(email || ''))) return json(res, 400, { error: 'Format email tidak valid.' });
      if (String(password || '').length < 8) return json(res, 400, { error: 'Password minimal 8 karakter.' });
      const users = readUsers();
      if (users.some(u => u.email.toLowerCase() === String(email).toLowerCase())) return json(res, 409, { error: 'Email sudah terdaftar.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = crypto.scryptSync(String(password), salt, 64).toString('hex');
      const user = { id: crypto.randomUUID(), name: String(name).trim().slice(0, 50), email: String(email).toLowerCase(), salt, passwordHash, createdAt: new Date().toISOString() };
      users.push(user); writeUsers(users);
      return json(res, 201, { token: makeToken(user), user: safeUser(user) });
    }
    if (req.method === 'POST' && url.pathname === '/api/login') {
      const { email, password } = await parseBody(req);
      const user = readUsers().find(u => u.email === String(email || '').toLowerCase());
      if (!user) return json(res, 401, { error: 'Email atau password salah.' });
      const hash = crypto.scryptSync(String(password || ''), user.salt, 64).toString('hex');
      if (hash.length !== user.passwordHash.length || !crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.passwordHash, 'hex'))) return json(res, 401, { error: 'Email atau password salah.' });
      return json(res, 200, { token: makeToken(user), user: safeUser(user) });
    }
    if (req.method === 'GET' && url.pathname === '/api/me') {
      const user = getUser(req); return user ? json(res, 200, { user: safeUser(user) }) : json(res, 401, { error: 'Sesi berakhir.' });
    }
    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const user = getUser(req); if (!user) return json(res, 401, { error: 'Silakan login kembali.' });
      const { messages } = await parseBody(req);
      if (!Array.isArray(messages) || !messages.length) return json(res, 400, { error: 'Pesan belum tersedia.' });
      if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes('your_gemini')) return json(res, 503, { error: 'Gemini API belum dikonfigurasi. Tambahkan GEMINI_API_KEY di file .env.' });
      const contents = messages.slice(-20).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content || '').slice(0, 12000) }] }));
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: 'Kamu adalah yanAi, asisten AI yang ramah, jelas, dan membantu. Jawab dalam bahasa yang digunakan pengguna. Jika tidak tahu, katakan dengan jujur.' }] }, contents, generationConfig: { temperature: 0.7, maxOutputTokens: 2048 } })
      });
      const data = await response.json();
      if (!response.ok) return json(res, 502, { error: data.error?.message || 'Gemini gagal memproses pesan.' });
      const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || 'Maaf, yanAi belum bisa memberikan jawaban.';
      return json(res, 200, { answer });
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'API endpoint tidak ditemukan.' });
    return serveStatic(req, res);
  } catch (err) {
    console.error(err);
    return json(res, 500, { error: 'Terjadi kesalahan pada server.' });
  }
});
server.listen(PORT, () => console.log(`yanAi berjalan di http://localhost:${PORT}`));
