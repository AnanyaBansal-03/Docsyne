// backend/models/Document.js
const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, default: "Untitled Document" },
    type: { type: String, enum: ["document", "report", "presentation"], default: "document" },
    content: { type: String, default: "" },
    // Live-editing (Yjs) state. Kept out of normal queries because it can be large.
    // `content` above is always kept in sync as plain HTML for search, versions and templates.
    ydoc: { type: Buffer, select: false },
    slides: { type: Array, default: [] },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      default: null,
    },

    // 🆕 Restricted: only the owner and people shared directly can open it,
    // even when it lives in a workspace (workspace membership gives no access)
    restricted: { type: Boolean, default: false },

    // 🆕 People blocked from this document even though they're in its workspace
    // (added when the owner removes a workspace member from the document)
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],

    // 🆕 People this document is shared with directly (besides the owner)
    collaborators: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        role: { type: String, enum: ["editor", "viewer"], default: "viewer" },
        addedAt: { type: Date, default: Date.now },
      },
    ],

    // Comments (existing)
    comments: [
      {
        text: { type: String, required: true },
        author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        authorName: { type: String, required: true },
        resolved: { type: Boolean, default: false },
        selection: {
          from: { type: Number },
          to: { type: Number },
          text: { type: String },
        },
        replies: [
          {
            text: { type: String, required: true },
            author: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
            authorName: { type: String },
            createdAt: { type: Date, default: Date.now },
          },
        ],
        createdAt: { type: Date, default: Date.now },
      },
    ],

    // Version history now lives in its own collection: see models/Version.js

    isFavorite: { type: Boolean, default: false },
    isTrashed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Document", documentSchema);