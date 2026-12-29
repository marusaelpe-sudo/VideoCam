const express = require("express");
const http = require("node:http");
const path = require("node:path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

let waitingUser = null;
const partners = new Map();

function unpair(id, message = "Собеседник отключился.") {
  const partnerId = partners.get(id);
  partners.delete(id);

  if (partnerId) {
    partners.delete(partnerId);
    io.to(partnerId).emit("partner-left", message);
  }
}

io.on("connection", (socket) => {
  socket.on("find-partner", () => {
    if (partners.has(socket.id)) return;

    if (waitingUser && waitingUser !== socket.id) {
      const otherId = waitingUser;
      waitingUser = null;

      partners.set(socket.id, otherId);
      partners.set(otherId, socket.id);

      io.to(otherId).emit("matched", { initiator: true });
      io.to(socket.id).emit("matched", { initiator: false });
    } else {
      waitingUser = socket.id;
      socket.emit("waiting");
    }
  });

  socket.on("signal", (data) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId || !data) return;

    if (!["offer", "answer", "candidate"].includes(data.type)) return;

    io.to(partnerId).emit("signal", data);
  });

  socket.on("next", () => {
    if (waitingUser === socket.id) waitingUser = null;

    unpair(socket.id, "Собеседник завершил разговор.");
    socket.emit("ready-next");
  });

  socket.on("report", (reason) => {
    console.log("Жалоба:", {
      user: socket.id,
      reason: String(reason).slice(0, 300)
    });
  });

  socket.on("disconnect", () => {
    if (waitingUser === socket.id) waitingUser = null;
    unpair(socket.id);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Сервер запущен на порту ${PORT}`);
});
