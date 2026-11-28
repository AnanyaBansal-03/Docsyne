// backend/utils/activity.js
// Writes lines to the activity feed. It never throws: a problem with the feed must never break
// the real action (saving, sharing...) that triggered it.
const Activity = require("../models/Activity");

const TYPES = [
  "created", "edited", "renamed", "commented", "version_saved", "version_restored",
  "shared", "role_changed", "unshared", "left", "restricted", "unrestricted", "unblocked",
  "trashed", "restored", "deleted",
  "workspace_created", "member_added", "member_removed",
];

const idOf = (v) => (v && v._id ? String(v._id) : v ? String(v) : null);
const clip = (text, n = 120) => {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};

// doc: anything with _id, title, type, workspaceId.  user: anything with _id/id and name.
// coalesceMinutes: if the same person already has the same kind of line this recent, just refresh it
// (typing for an hour is one "edited" line, not hundreds).
async function logActivity({ doc, workspaceId, user, type, detail = "", coalesceMinutes = 0 }) {
  try {
    if (!TYPES.includes(type)) return null;
    const actorId = idOf(user && (user._id || user.id));
    if (!actorId) return null;

    const documentId = doc ? idOf(doc._id) : null;
    const entry = {
      documentId,
      documentTitle: doc ? clip(doc.title, 80) : "",
      documentType: doc ? doc.type || "" : "",
      workspaceId: idOf(workspaceId !== undefined ? workspaceId : doc && doc.workspaceId),
      actorId,
      actorName: (user && user.name) || "Someone",
      type,
      detail: clip(detail),
    };

    if (coalesceMinutes > 0 && documentId) {
      const since = new Date(Date.now() - coalesceMinutes * 60 * 1000);
      const recent = await Activity.findOne({ documentId, actorId, type, createdAt: { $gte: since } }).sort({ createdAt: -1 });
      if (recent) {
        await Activity.updateOne(
          { _id: recent._id },
          { $set: { createdAt: new Date(), documentTitle: entry.documentTitle, ...(detail ? { detail: entry.detail } : {}) } }
        );
        return recent;
      }
    }
    return await Activity.create(entry);
  } catch (error) {
    console.error("Activity log failed:", error.message);
    return null;
  }
}

module.exports = { logActivity, TYPES, clip };
