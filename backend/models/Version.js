// backend/models/Version.js
// One saved snapshot of a document. Stored in its own collection (not inside
// the Document) so documents stay small and fast to load, and history can be
// loaded only when someone opens the History panel.
const mongoose = require("mongoose");

const versionSchema = new mongoose.Schema({
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Document",
    required: true,
  },
  title: { type: String },
  content: { type: String },
  slides: { type: Array, default: [] },
  savedBy: { type: String }, // user name
  savedById: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  savedAt: { type: Date, default: Date.now },
});

// "newest versions of this document" is the only query we run
versionSchema.index({ documentId: 1, savedAt: -1 });

module.exports = mongoose.model("Version", versionSchema);
