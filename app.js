// app.js

let ws = null;
let myId = null;
let myUsername = null;
let myStatus = "free";
let myBio = "";

const usersById = {};
const messagesById = {};

const meIdEl = document.getElementById('meId');
const usernameInput = document.getElementById('usernameInput');
const setUsernameBtn = document.getElementById('setUsernameBtn');

const messagesEl = document.getElementById('messages');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');

const usersListEl = document.getElementById('usersList');
const profilePanelEl = document.getElementById('profilePanel');
const profileNameEl = document.getElementById('profileName');
const profileStatusEl = document.getElementById('profileStatus');
const profileBioEl = document.getElementById('profileBio');
const closeProfileBtn = document.getElementById('closeProfileBtn');

const statusSelect = document.getElementById('statusSelect');
const setStatusBtn = document.getElementById('setStatusBtn');
const bioInput = document.getElementById('bioInput');
const setBioBtn = document.getElementById('setBioBtn');

const privateTitleEl = document.getElementById('privateTitle');
const privateSubtitleEl = document.getElementById('privateSubtitle');
const privateMessagesEl = document.getElementById('privateMessages');
const privateTo = document.getElementById('privateTo');
const privateInput = document.getElementById('privateInput');
const sendPrivateBtn = document.getElementById('sendPrivateBtn');

// رمزنگاری ساده (Base64)
function encryptMessage(text) {
  return btoa(unescape(encodeURIComponent(text)));
}
function decryptMessage(text) {
  try {
    return decodeURIComponent(escape(atob(text)));
  } catch {
    return text;
  }
}

function connectWS() {
  ws = new WebSocket('ws://localhost:3000');

  ws.onmessage = (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    switch (msg.type) {
      case 'init':
        myId = msg.id;
        meIdEl.textContent = "ID: " + myId;
        messagesEl.innerHTML = '';
        (msg.publicHistory || []).forEach((item) => {
          messagesById[item.messageId] = item;
          addPublicMessage(item);
          upsertUser({ id: item.id, username: item.from });
        });
        renderUsersList();
        break;

      case 'username_set':
        myUsername = msg.username;
        meIdEl.textContent = `ID: ${msg.id} • ${msg.username}`;
        enableMessagingControls(true);
        upsertUser({ id: myId, username: myUsername, status: myStatus, bio: myBio });
        renderUsersList();
        break;

      case 'status_set':
        myStatus = msg.status;
        if (profilePanelEl.dataset.userId === myId) {
          profileStatusEl.textContent = myStatus === 'busy' ? 'مشغول' : 'آزاد';
        }
        upsertUser({ id: myId, status: myStatus });
        renderUsersList();
        break;

      case 'bio_set':
        myBio = msg.bio;
        if (profilePanelEl.dataset.userId === myId) {
          profileBioEl.textContent = myBio || '—';
        }
        upsertUser({ id: myId, bio: myBio });
        renderUsersList();
        break;

      case 'user_joined':
        addSystemNotice(`یک کاربر وارد شد • ID: ${msg.id}`);
        upsertUser({ id: msg.id });
        renderUsersList();
        break;

      case 'user_left':
        addSystemNotice(`یک کاربر خارج شد • ID: ${msg.id}`);
        removeUser(msg.id);
        renderUsersList();
        if (privateTo.value === msg.id) {
          privateSubtitleEl.textContent = 'کاربر آفلاین شد';
        }
        if (profilePanelEl.dataset.userId === msg.id) {
          profileStatusEl.textContent = '—';
        }
        break;

      case 'public_message':
        messagesById[msg.messageId] = msg;
        addPublicMessage(msg);
        upsertUser({ id: msg.id, username: msg.from });
        renderUsersList();
        break;

      case 'private_message':
        addPrivateMessage(msg);
        upsertUser({ id: msg.id, username: msg.from });
        renderUsersList();
        break;

      case 'reaction_update':
        const item = messagesById[msg.messageId];
        if (item) {
          item.reactions = msg.reactions;
          updateReactionsUI(msg.messageId, msg.reactions);
        }
        break;

      case 'user_status_update':
          upsertUser({ id: msg.id, status: msg.status });
          renderUsersList();
        break;

      case 'user_bio_update':
          upsertUser({ id: msg.id, bio: msg.bio });
          renderUsersList();
        break;
    }
  };

  ws.onclose = () => {
    addSystemNotice('ارتباط قطع شد. تلاش برای اتصال مجدد...');
    enableMessagingControls(false);
    setTimeout(connectWS, 2000);
  };
}
function enableMessagingControls(enable) {
  messageInput.disabled = !enable;
  sendBtn.disabled = !enable;
  privateTo.disabled = !enable;
  privateInput.disabled = !enable;
  sendPrivateBtn.disabled = !enable;
  statusSelect.disabled = !enable;
  setStatusBtn.disabled = !enable;
  bioInput.disabled = !enable;
  setBioBtn.disabled = !enable;
}

function upsertUser(u) {
  const current = usersById[u.id] || { id: u.id, username: null, status: null, bio: null };
  usersById[u.id] = {
    id: u.id,
    username: u.username !== undefined ? u.username : current.username,
    status: u.status !== undefined ? u.status : current.status,
    bio: u.bio !== undefined ? u.bio : current.bio,
  };
}
function removeUser(id) { delete usersById[id]; }

function renderUsersList() {
  usersListEl.innerHTML = '';
  const entries = Object.values(usersById).sort((a, b) => {
    if (a.id === myId) return -1;
    if (b.id === myId) return 1;
    return (a.username || '').localeCompare(b.username || '');
  });

  entries.forEach((u) => {
    const li = document.createElement('div');
    li.className = 'user-item';
    const name = u.username || '—';
    const statusText = u.status === 'busy' ? 'مشغول' : 'آزاد';
    li.innerHTML = `
      <div class="user-line">
        <span class="user-name">${name}</span>
        <span class="user-id">[${u.id}]</span>
      </div>
      <div class="user-sub">${statusText || '—'}</div>
    `;
    li.onclick = () => {
      privateTo.value = u.id;
      privateTitleEl.textContent = `گفتگوی خصوصی با ${name}`;
      privateSubtitleEl.textContent = `ID: ${u.id}`;
      openUserProfile(u.id);
    };
    usersListEl.appendChild(li);
  });
}

function openUserProfile(id) {
  const u = usersById[id] || { id, username: '—', status: null, bio: null };
  profilePanelEl.dataset.userId = id;
  profileNameEl.textContent = `${u.username || '—'} • [${u.id}]`;
  profileStatusEl.textContent = u.status === 'busy' ? 'مشغول' : 'آزاد';
  profileBioEl.textContent = u.bio || '—';
  profilePanelEl.style.display = 'block';
}
function closeUserProfile() {
  profilePanelEl.style.display = 'none';
  profilePanelEl.dataset.userId = '';
}
closeProfileBtn.onclick = closeUserProfile;

function addPublicMessage(item) {
  const div = document.createElement('div');
  div.className = 'msg ' + (item.id === myId ? 'me' : 'other');
  div.dataset.messageId = item.messageId;

  const header = document.createElement('div');
  header.className = 'msg-meta';
  header.textContent = `[${item.id}] ${item.from} • ${formatTime(item.timestamp)}`;

  const body = document.createElement('div');
  body.className = 'msg-text';
  body.textContent = decryptMessage(item.content);

  const actions = document.createElement('div');
  actions.className = 'msg-actions';
  actions.innerHTML = `
    <button class="react-like">👍</button>
    <button class="react-dislike">👎</button>
    <span class="react-counter">👍 ${item.reactions?.like || 0} • 👎 ${item.reactions?.dislike || 0}</span>
  `;
  actions.querySelector('.react-like').onclick = () => sendReaction(item.messageId, 'like');
  actions.querySelector('.react-dislike').onclick = () => sendReaction(item.messageId, 'dislike');

  div.appendChild(header);
  div.appendChild(body);
  div.appendChild(actions);
  messagesEl.append
    messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function updateReactionsUI(messageId, reactions) {
  const node = messagesEl.querySelector(`[data-message-id="${messageId}"] .react-counter`);
  if (node) {
    node.textContent = `👍 ${reactions.like || 0} • 👎 ${reactions.dislike || 0}`;
  }
}

function addPrivateMessage(item) {
  const bubble = document.createElement('div');
  bubble.className = 'private-msg ' + (item.id === myId ? 'me' : 'other');

  const header = document.createElement('div');
  header.className = 'msg-meta';
  header.textContent = `[${item.id}] ${item.from} • ${formatTime(item.timestamp)}`;

  const body = document.createElement('div');
  body.className = 'msg-text';
  body.textContent = decryptMessage(item.content);

  bubble.appendChild(header);
  bubble.appendChild(body);
  privateMessagesEl.appendChild(bubble);
  privateMessagesEl.scrollTop = privateMessagesEl.scrollHeight;
}

function addSystemNotice(text) {
  const div = document.createElement('div');
  div.className = 'notice';
  div.textContent = text;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
}

function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "public_message", content }));
  messageInput.value = '';
}

function sendPrivateMessage() {
  const toId = privateTo.value.trim();
  const content = privateInput.value.trim();
  if (!toId || !content || !ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "private_message", to: toId, content }));
  privateInput.value = '';
}

function sendReaction(messageId, reaction) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "reaction", messageId, reaction }));
}

function setUsername() {
  const name = usernameInput.value.trim();
  if (!name || !ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "set_username", username: name }));
}

function setStatus() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const status = (statusSelect && statusSelect.value === 'busy') ? 'busy' : 'free';
  ws.send(JSON.stringify({ type: "set_status", status }));
}

function setBio() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const bio = (bioInput && bioInput.value.trim()) || '';
  ws.send(JSON.stringify({ type: "set_bio", bio }));
}

// رویدادها
sendBtn.onclick = sendMessage;
messageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendMessage(); });

sendPrivateBtn.onclick = sendPrivateMessage;
privateInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendPrivateMessage(); });

setUsernameBtn.onclick = setUsername;
setStatusBtn.onclick = setStatus;
setBioBtn.onclick = setBio;

// شروع اتصال
connectWS();