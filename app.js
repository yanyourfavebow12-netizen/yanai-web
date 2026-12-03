const $ = (id) => document.getElementById(id);
const state = { token: localStorage.getItem('yanai_token') || '', user: null, mode: 'login', conversations: [], currentId: null, busy: false };
let toastTimer;
function toast(message) { const el = $('toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3000); }
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}
function showAuth() { $('authView').classList.remove('hidden'); $('appView').classList.add('hidden'); }
function showApp() { $('authView').classList.add('hidden'); $('appView').classList.remove('hidden'); updateProfile(); switchPage('chat'); }
function updateProfile() {
  const u = state.user; if (!u) return;
  const initial = (u.name || 'Y').trim().charAt(0).toUpperCase();
  $('profileName').textContent = u.name; $('profileEmail').textContent = u.email;
  $('avatarInitial').textContent = initial; $('topAvatar').textContent = initial; $('accountAvatar').textContent = initial;
  $('accountName').textContent = u.name; $('accountEmail').textContent = u.email; $('welcomeName').textContent = u.name.split(' ')[0];
  $('memberSince').textContent = new Date(u.createdAt).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
}
function setMode(mode) {
  state.mode = mode; const register = mode === 'register';
  $('authTitle').textContent = register ? 'Create your account' : 'Welcome back';
  $('authSubtitle').textContent = register ? 'Buat akun untuk mulai menggunakan yanAi.' : 'Masuk untuk melanjutkan percakapanmu.';
  $('nameField').classList.toggle('hidden', !register); $('nameInput').required = register;
  $('passwordInput').autocomplete = register ? 'new-password' : 'current-password';
  $('authSubmit').innerHTML = register ? 'Create account <span>↗</span>' : 'Sign in <span>↗</span>';
  $('switchText').textContent = register ? 'Sudah punya akun?' : 'Belum punya akun?'; $('switchMode').textContent = register ? 'Masuk' : 'Daftar sekarang';
}
$('switchMode').addEventListener('click', () => setMode(state.mode === 'login' ? 'register' : 'login'));
$('togglePassword').addEventListener('click', () => { const p = $('passwordInput'); p.type = p.type === 'password' ? 'text' : 'password'; });
$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const btn = $('authSubmit'); btn.disabled = true; btn.textContent = 'Please wait...';
  try {
    const register = state.mode === 'register';
    const payload = { email: $('emailInput').value.trim(), password: $('passwordInput').value };
    if (register) payload.name = $('nameInput').value.trim();
    const result = await api(register ? '/api/register' : '/api/login', { method: 'POST', body: JSON.stringify(payload) });
    state.token = result.token; state.user = result.user; localStorage.setItem('yanai_token', state.token); state.conversations = []; state.currentId = null; showApp(); toast(register ? 'Akun berhasil dibuat. Selamat datang!' : 'Berhasil masuk. Selamat datang kembali!');
  } catch (err) { toast(err.message); }
  finally { btn.disabled = false; setMode(state.mode); }
});
function switchPage(page) {
  ['chat', 'dashboard', 'developer'].forEach(p => { $(`${p}Page`).classList.toggle('hidden', p !== page); document.querySelector(`[data-page="${p}"]`).classList.toggle('active', p === page); });
  $('pageCrumb').textContent = page === 'chat' ? 'AI Chat' : page === 'dashboard' ? 'Dashboard' : 'Developer';
  closeSidebar();
}
document.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => switchPage(btn.dataset.page)));
function openSidebar() { $('sidebar').classList.add('open'); $('sidebarScrim').classList.add('show'); }
function closeSidebar() { $('sidebar').classList.remove('open'); $('sidebarScrim').classList.remove('show'); }
$('openSidebar').addEventListener('click', openSidebar); $('closeSidebar').addEventListener('click', closeSidebar); $('sidebarScrim').addEventListener('click', closeSidebar);
function newConversation() { state.currentId = null; $('messages').innerHTML = ''; $('messages').classList.add('hidden'); $('welcomeState').classList.remove('hidden'); $('chatInput').value = ''; switchPage('chat'); $('chatInput').focus(); }
$('newChat').addEventListener('click', newConversation); $('dashboardNewChat').addEventListener('click', newConversation);
$('logoutButton').addEventListener('click', () => { state.token = ''; state.user = null; state.conversations = []; localStorage.removeItem('yanai_token'); $('authForm').reset(); setMode('login'); showAuth(); toast('Kamu sudah keluar.'); });
function escapeHtml(text) { return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function renderHistory() {
  const list = $('historyList'); list.innerHTML = '';
  if (!state.conversations.length) { list.innerHTML = '<div class="history-empty">Percakapanmu akan muncul di sini.</div>'; return; }
  state.conversations.slice().reverse().forEach(c => { const b = document.createElement('button'); b.className = 'history-item'; b.textContent = c.title; b.title = c.title; b.addEventListener('click', () => loadConversation(c.id)); list.appendChild(b); });
}
function loadConversation(id) {
  const c = state.conversations.find(x => x.id === id); if (!c) return;
  state.currentId = id; $('welcomeState').classList.add('hidden'); $('messages').classList.remove('hidden'); $('messages').innerHTML = '';
  c.messages.forEach(m => addMessage(m.role, m.content)); switchPage('chat');
}
function addMessage(role, content, typing = false) {
  $('welcomeState').classList.add('hidden'); $('messages').classList.remove('hidden');
  const wrap = document.createElement('div'); wrap.className = `message ${role}${typing ? ' typing' : ''}`;
  const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = role === 'user' ? (state.user?.name?.[0] || 'Y').toUpperCase() : 'y';
  const body = document.createElement('div'); body.className = 'message-body';
  const name = document.createElement('div'); name.className = 'message-name'; name.textContent = role === 'user' ? 'You' : 'yanAi';
  const text = document.createElement('div'); text.className = 'message-text'; text.textContent = content;
  body.append(name, text); wrap.append(avatar, body); $('messages').appendChild(wrap); $('messages').scrollTop = $('messages').scrollHeight; return wrap;
}
async function sendMessage(text) {
  text = text.trim(); if (!text || state.busy) return;
  state.busy = true; $('chatInput').value = ''; $('chatInput').style.height = 'auto'; $('sendBtn')?.setAttribute('disabled', 'true');
  if (!state.currentId) {
    state.currentId = crypto.randomUUID(); state.conversations.push({ id: state.currentId, title: text.slice(0, 42), messages: [] }); renderHistory();
  }
  const conversation = state.conversations.find(c => c.id === state.currentId);
  conversation.messages.push({ role: 'user', content: text }); addMessage('user', text);
  const typing = addMessage('assistant', 'yanAi sedang berpikir...', true);
  try {
    const result = await api('/api/chat', { method: 'POST', body: JSON.stringify({ messages: conversation.messages }) });
    typing.remove(); conversation.messages.push({ role: 'assistant', content: result.answer }); addMessage('assistant', result.answer);
  } catch (err) { typing.remove(); addMessage('assistant', `Maaf, ada kendala: ${err.message}`); }
  finally { state.busy = false; $('sendBtn')?.removeAttribute('disabled'); $('chatInput').focus(); }
}
$('chatForm').addEventListener('submit', e => { e.preventDefault(); sendMessage($('chatInput').value); });
$('chatInput').addEventListener('input', () => { const el = $('chatInput'); el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 150)}px`; });
$('chatInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('chatForm').requestSubmit(); } });
document.querySelectorAll('[data-prompt]').forEach(b => b.addEventListener('click', () => sendMessage(b.dataset.prompt)));
document.querySelectorAll('[data-quick]').forEach(b => b.addEventListener('click', () => { switchPage('chat'); sendMessage(b.dataset.quick); }));
// Give the send button a stable id for disabled state.
$('chatForm').querySelector('.send-btn').id = 'sendBtn';
async function init() {
  if (!state.token) return showAuth();
  try { const result = await api('/api/me'); state.user = result.user; showApp(); }
  catch { state.token = ''; localStorage.removeItem('yanai_token'); showAuth(); }
}
init();
