// backend/controllers/searchController.js
const Document = require("../models/Document");
const Workspace = require("../models/Workspace");
const { idOf, resolveRole } = require("../utils/documentAccess");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MAX_DOCS = 8;
const MAX_WORKSPACES = 4;

// @route  GET /api/search?q=text
// Finds documents and workspaces the current user is allowed to see, by name.
const search = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 100);
    if (!q) return res.json({ query: "", documents: [], workspaces: [] });

    const uid = req.user._id.toString();
    const pattern = new RegExp(escapeRegex(q), "i");

    // Workspaces this user belongs to (and the role they have in each)
    const myWorkspaces = await Workspace.find({ "members.user": req.user._id }).select(
      "name color members"
    );
    const workspaceRoles = {};
    myWorkspaces.forEach((w) => {
      const me = w.members.find((m) => idOf(m.user) === uid);
      if (me) workspaceRoles[w._id.toString()] = me.role;
    });
    const workspaceIds = myWorkspaces.map((w) => w._id);

    // Same visibility rules as the documents list: owner, direct share, or
    // workspace member (unless the document is restricted or blocks this user)
    const docs = await Document.find({
      isTrashed: false,
      title: pattern,
      $or: [
        { owner: req.user._id },
        { "collaborators.user": req.user._id },
        { workspaceId: { $in: workspaceIds }, restricted: { $ne: true }, blockedUsers: { $ne: req.user._id } },
      ],
    })
      .select("title type updatedAt workspaceId owner collaborators restricted blockedUsers")
      .populate("workspaceId", "name color")
      .sort({ updatedAt: -1 })
      .limit(40);

    const lower = q.toLowerCase();
    const startsWith = (title) => title.toLowerCase().startsWith(lower);

    const documents = docs
      .map((d) => {
        const wsRole = d.workspaceId ? workspaceRoles[idOf(d.workspaceId)] : null;
        return {
          _id: d._id,
          title: d.title,
          type: d.type,
          updatedAt: d.updatedAt,
          workspace: d.workspaceId ? { _id: d.workspaceId._id, name: d.workspaceId.name } : null,
          myRole: resolveRole(d, req.user._id, wsRole || null),
        };
      })
      .filter((d) => d.myRole) // safety net: never return something the user can't open
      .sort((a, b) => Number(startsWith(b.title)) - Number(startsWith(a.title))) // stable: keeps recent-first
      .slice(0, MAX_DOCS);

    const workspaces = myWorkspaces
      .filter((w) => pattern.test(w.name))
      .sort((a, b) => Number(startsWith(b.name)) - Number(startsWith(a.name)))
      .slice(0, MAX_WORKSPACES)
      .map((w) => ({ _id: w._id, name: w.name, color: w.color }));

    res.json({ query: q, documents, workspaces });
  } catch (error) {
    console.error("Search Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { search };
