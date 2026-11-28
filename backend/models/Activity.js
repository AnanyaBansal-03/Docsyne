// backend/models/Activity.js
// One line in the activity feed: "who did what, and when", for a document or a workspace.
// Kept in its own collection (not inside the Document) so documents stay small, and it cleans
// itself up: entries older than 90 days are removed by MongoDB automatically.
const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema({
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", default: null },
  documentTitle: { type: String, default: "" }, // title at the time, so the line still reads well after a rename or delete
  documentType: { type: String, default: "" },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  actorName: { type: String, default: "Someone" },
  type: { type: String, required: true },
  detail: { type: String, default: "" }, // extra text: who it was shared with, the comment, the new name...
  createdAt: { type: Date, default: Date.now },
});

activitySchema.index({ documentId: 1, createdAt: -1 });
activitySchema.index({ workspaceId: 1, createdAt: -1 });
activitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

module.exports = mongoose.model("Activity", activitySchema);
