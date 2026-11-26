// backend/socket.js
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const Document = require("./models/Document");
const { getUserRole } = require("./utils/documentAccess");

// How long a role lookup is trusted before we ask the database again.
// (Share changes made through the API clear it immediately.)
const ROLE_TTL_MS = 15000;

const initSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  // userId -> socketId (for notifications)
  const userSocketMap = new Map();

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error("No token"));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("name email");
      if (!user) return next(new Error("User not found"));
      socket.user = user;
      socket.data.userId = user._id.toString();

      userSocketMap.set(user._id.toString(), socket.id);

      next();
    } catch (err) {
      next(new Error("Authentication failed"));
    }
  });

  // ---------------------------------------------------------------------
  // Roles: "owner" | "editor" | "viewer" | null, cached briefly per user+doc
  // ---------------------------------------------------------------------
  const roleCache = new Map(); // `${docId}:${userId}` -> { role, at }
  const pendingLookups = new Map(); // same key -> in-flight Promise

  const getRole = (documentId, userId) => {
    const key = `${documentId}:${userId}`;
    const hit = roleCache.get(key);
    if (hit && Date.now() - hit.at < ROLE_TTL_MS) return Promise.resolve(hit.role);
    if (pendingLookups.has(key)) return pendingLookups.get(key);

    const lookup = (async () => {
      let role = null;
      try {
        const doc = await Document.findById(documentId).select("owner workspaceId collaborators restricted blockedUsers");
        if (doc) role = await getUserRole(doc, userId);
      } catch (err) {
        role = null; // bad id, deleted doc, etc. → no access
      }
      if (roleCache.size > 5000) roleCache.clear();
      roleCache.set(key, { role, at: Date.now() });
      return role;
    })().finally(() => pendingLookups.delete(key));

    pendingLookups.set(key, lookup);
    return lookup;
  };

  const isEditorRole = (role) => role === "owner" || role === "editor";

  // ---------------------------------------------------------------------
  // Presence
  // ---------------------------------------------------------------------
  const docUsers = {}; // docId -> [{ id, name, initial, color }]

  const removeFromRoom = (documentId, socketId) => {
    if (!docUsers[documentId]) return;
    docUsers[documentId] = docUsers[documentId].filter((u) => u.id !== socketId);
    io.to(documentId).emit("room-users", docUsers[documentId]);
    io.to(documentId).emit("cursor-remove", { userId: socketId });
    if (docUsers[documentId].length === 0) delete docUsers[documentId];
  };

  io.on("connection", (socket) => {
    const userId = socket.data.userId;

    // The socket must have joined the room (and still have the role) to act in it
    const canEditIn = async (documentId) => {
      if (typeof documentId !== "string" || !socket.rooms.has(documentId)) return false;
      return isEditorRole(await getRole(documentId, userId));
    };

    socket.on("join-document", async ({ documentId } = {}) => {
      if (typeof documentId !== "string") return;

      const role = await getRole(documentId, userId);
      if (!role) {
        socket.emit("join-denied", { documentId });
        return;
      }

      socket.join(documentId);
      socket.emit("document-role", { documentId, role });

      if (!docUsers[documentId]) docUsers[documentId] = [];

      const userObj = {
        id: socket.id,
        name: socket.user.name,
        initial: socket.user.name[0]?.toUpperCase() || "?",
        color: getRandomColor(),
      };

      if (!docUsers[documentId].find((u) => u.id === socket.id)) {
        docUsers[documentId].push(userObj);
      }

      io.to(documentId).emit("room-users", docUsers[documentId]);
    });

    socket.on("leave-document", ({ documentId } = {}) => {
      if (typeof documentId !== "string") return;
      socket.leave(documentId);
      removeFromRoom(documentId, socket.id);
    });

    // Only editors/owners may push content changes to others
    socket.on("document-update", async ({ documentId, content } = {}) => {
      if (typeof content !== "string") return;
      if (!(await canEditIn(documentId))) return;
      socket.to(documentId).emit("document-updated", { content });
    });

    // Presence is fine for everyone in the room, viewers included
    socket.on("cursor-move", ({ documentId, position } = {}) => {
      const user = docUsers[documentId]?.find((u) => u.id === socket.id);
      if (!user) return;
      socket.to(documentId).emit("cursor-moved", {
        userId: socket.id,
        name: user.name,
        initial: user.initial,
        color: user.color,
        position,
      });
    });

    // Comment events: only editors can comment, so only editors can relay these
    socket.on("comment-added", async ({ documentId, comment } = {}) => {
      if (!(await canEditIn(documentId))) return;
      socket.to(documentId).emit("comment-added", { comment });
    });

    socket.on("comment-updated", async ({ documentId, comment } = {}) => {
      if (!(await canEditIn(documentId))) return;
      socket.to(documentId).emit("comment-updated", { comment });
    });

    socket.on("comment-deleted", async ({ documentId, commentId } = {}) => {
      if (!(await canEditIn(documentId))) return;
      socket.to(documentId).emit("comment-deleted", { commentId });
    });

    socket.on("disconnect", () => {
      if (userSocketMap.get(userId) === socket.id) {
        userSocketMap.delete(userId);
      }
      Object.keys(docUsers).forEach((docId) => removeFromRoom(docId, socket.id));
    });
  });

  // ---------------------------------------------------------------------
  // Helpers the REST controllers can call through req.app.get("io")
  // ---------------------------------------------------------------------

  // Send a notification to one user
  io.sendNotificationToUser = (userId, notification) => {
    const socketId = userSocketMap.get(userId.toString());
    if (socketId) {
      io.to(socketId).emit("new-notification", notification);
    }
  };

  // Called after a document is shared / re-roled / unshared.
  // Clears cached roles, removes people who lost access, and tells the
  // remaining clients to re-check their own role.
  io.refreshDocumentAccess = async (documentId) => {
    for (const key of roleCache.keys()) {
      if (key.startsWith(`${documentId}:`)) roleCache.delete(key);
    }

    try {
      const sockets = await io.in(documentId).fetchSockets();
      for (const s of sockets) {
        const role = await getRole(documentId, s.data.userId);
        if (!role) {
          s.emit("access-revoked", { documentId });
          s.leave(documentId);
          removeFromRoom(documentId, s.id);
        }
      }
    } catch (err) {
      console.error("refreshDocumentAccess error:", err.message);
    }

    io.to(documentId).emit("access-changed", { documentId });
  };

  return io;
};

function getRandomColor() {
  const colors = ["#8b5cf6", "#3b82f6", "#10b981", "#ec4899", "#f59e0b", "#ef4444"];
  return colors[Math.floor(Math.random() * colors.length)];
}

module.exports = initSocket;
