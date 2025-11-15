// server/index.js
const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static frontend
const clientPath = path.join(__dirname, "../client");
app.use(express.static(clientPath));

// In-memory state
const users = {}; // socketId -> { id, name, color }
const strokes = []; // history of committed strokes
const undoneStrokes = []; // for global redo

const COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#9b59b6", "#f39c12", "#1abc9c"];

function createUser(socketId) {
  const randomColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  const randomName = "User-" + String(Math.floor(Math.random() * 9000) + 1000);
  return {
    id: socketId,
    name: randomName,
    color: randomColor,
  };
}

io.on("connection", (socket) => {
  console.log("New client connected:", socket.id);

  const user = createUser(socket.id);
  users[socket.id] = user;

  socket.emit("init", {
    self: user,
    users: Object.values(users),
    strokes,
  });

  socket.broadcast.emit("user-joined", user);

  socket.on("cursor-move", (data) => {
    socket.broadcast.emit("cursor-update", {
      userId: socket.id,
      x: data.x,
      y: data.y,
    });
  });

  socket.on("stroke:point", (data) => {
    socket.broadcast.emit("stroke:point", {
      ...data,
      userId: socket.id,
    });
  });

  socket.on("stroke:commit", (stroke) => {
    const fullStroke = {
      ...stroke,
      userId: socket.id,
      timestamp: Date.now(),
    };

    strokes.push(fullStroke);
    undoneStrokes.length = 0;

    io.emit("stroke:committed", fullStroke);
  });

  socket.on("undo", () => {
    if (strokes.length === 0) return;
    const lastStroke = strokes.pop();
    undoneStrokes.push(lastStroke);
    io.emit("history:update", { strokes });
  });

  socket.on("redo", () => {
    if (undoneStrokes.length === 0) return;
    const stroke = undoneStrokes.pop();
    strokes.push(stroke);
    io.emit("history:update", { strokes });
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    const user = users[socket.id];
    delete users[socket.id];
    if (user) {
      io.emit("user-left", { id: socket.id });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
