// server.js
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const wss = new WebSocket.Server({ port: 3000 });

// لیست کاربران آنلاین
const users = new Map(); // key: ws, value: {id, username, status, bio}

// تاریخچه پیام‌های عمومی
const publicHistory = [];

// رمزنگاری ساده (Base64)
function encryptMessage(text) {
  return Buffer.from(text, 'utf8').toString('base64');
}
function decryptMessage(text) {
  return Buffer.from(text, 'base64').toString('utf8');
}

// ارسال به همه
function broadcastJSON(obj) {
  const msg = JSON.stringify(obj);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

wss.on('connection', (ws) => {
  const userId = uuidv4();
  users.set(ws, { id: userId, username: null, status: "free", bio: "" });

  // ارسال شناسه و تاریخچه عمومی
  ws.send(JSON.stringify({ type: "init", id: userId, publicHistory }));

  // اعلان ورود
  broadcastJSON({ type: "user_joined", id: userId });

  ws.on('message', (message) => {
    let msg;
    try { msg = JSON.parse(message.toString()); } catch { return; }

    const user = users.get(ws);
    if (!user) return;

    if (msg.type === "set_username") {
      user.username = msg.username || "کاربر ناشناس";
      ws.send(JSON.stringify({ type: "username_set", username: user.username, id: user.id }));
      return;
    }

    if (msg.type === "set_status") {
      user.status = msg.status === "busy" ? "busy" : "free";
      ws.send(JSON.stringify({ type: "status_set", status: user.status }));
      broadcastJSON({ type: "user_status_update", id: user.id, status: user.status });
      return;
    }

    if (msg.type === "set_bio") {
      user.bio = msg.bio || "";
      ws.send(JSON.stringify({ type: "bio_set", bio: user.bio }));
      broadcastJSON({ type: "user_bio_update", id: user.id, bio: user.bio });
      return;
    }

    if (msg.type === "public_message" && user.username) {
      const item = {
        messageId: uuidv4(),
        from: user.username,
        id: user.id,
        content: encryptMessage(msg.content),
        timestamp: Date.now(),
        reactions: { like: 0, dislike: 0 }
      };
      publicHistory.push(item);
      broadcastJSON({ type: "public_message", ...item });
    }

    if (msg.type === "private_message" && user.username) {
      const item = {
        messageId: uuidv4(),
        from: user.username,
        id: user.id,
        content: encryptMessage(msg.content),
        timestamp: Date.now(),
        to: msg.to
      };
      wss.clients.forEach((client) => {
        const u = users.get(client);
        if (u && u.id === msg.to && client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({ type: "private_message", ...item }));
        }
      });
      ws.send(JSON.stringify({ type: "private_message", ...item }));
    }

    if (msg.type === "reaction") {
  const { messageId, reaction } = msg;
  const item = publicHistory.find(m => m.messageId === messageId);
  if (item) {
    if (!item.voters) item.voters = {};
    const prev = item.voters[user.id];
    if (prev) {
      item.reactions[prev]--;
    }
    item.voters[user.id] = reaction;
    item.reactions[reaction]++;
    broadcastJSON({ type: "reaction_update", messageId, reactions: item.reactions });
  }
}
  });

  ws.on('close', () => {
    const user = users.get(ws);
    if (user) {
      users.delete(ws);
      broadcastJSON({ type: "user_left", id: user.id });
    }
  });
});

console.log("WebSocket Server روی پورت 3000 اجرا شد...");