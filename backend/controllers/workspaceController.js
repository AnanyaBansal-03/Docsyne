// backend/controllers/workspaceController.js
const Workspace = require("../models/Workspace");
const Document = require("../models/Document");
const User = require("../models/User");
const Activity = require("../models/Activity");
const { logActivity } = require("../utils/activity");
const { getUserRole } = require("../utils/documentAccess");
const mongoose = require("mongoose"); // Needed for temp ID

// @route  POST /api/workspaces
const createWorkspace = async (req, res) => {
  try {
    const { name, description, color } = req.body;
    if (!name) return res.status(400).json({ message: "Workspace name is required" });

    const workspace = await Workspace.create({
      name,
      description: description || "",
      color: color || "#7c3aed",
      owner: req.user._id,
      members: [{ user: req.user._id, role: "editor" }],
    });

    logActivity({ workspaceId: workspace._id, user: req.user, type: "workspace_created", detail: workspace.name });
    res.status(201).json(workspace);
  } catch (error) {
    console.error("Create Workspace Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/workspaces
const getMyWorkspaces = async (req, res) => {
  try {
    const workspaces = await Workspace.find({
      $or: [{ owner: req.user._id }, { "members.user": req.user._id }],
    })
      .populate("owner", "name email")
      .populate("members.user", "name email")
      .sort({ updatedAt: -1 });

    res.json(workspaces);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/workspaces/:id
const getWorkspaceById = async (req, res) => {
  try {
    const workspace = await Workspace.findById(req.params.id)
      .populate("owner", "name email")
      .populate("members.user", "name email");

    if (!workspace) return res.status(404).json({ message: "Workspace not found" });

    const isOwner = workspace.owner._id.toString() === req.user._id.toString();
    const isMember = workspace.members.some(
      (m) => m.user._id.toString() === req.user._id.toString()
    );
    if (!isOwner && !isMember) return res.status(403).json({ message: "Access denied" });

    const documents = await Document.find({
      workspaceId: workspace._id,
      isTrashed: false,
      // restricted documents only show for the owner and people shared directly
      $or: [
        { restricted: { $ne: true }, blockedUsers: { $ne: req.user._id } },
        { owner: req.user._id },
        { "collaborators.user": req.user._id },
      ],
    }).select("-versions").sort({ updatedAt: -1 });

    res.json({ ...workspace.toObject(), documents });
  } catch (error) {
    console.error("Get Workspace Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  POST /api/workspaces/:id/invite
const inviteMember = async (req, res) => {
  try {
    const { email, role } = req.body;
    const workspace = await Workspace.findById(req.params.id);

    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    if (workspace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can invite members" });
    }

    const userToInvite = await User.findOne({ email });
    if (!userToInvite) return res.status(404).json({ message: "No user found with that email" });

    const alreadyMember = workspace.members.some(
      (m) => m.user.toString() === userToInvite._id.toString()
    );
    if (alreadyMember) return res.status(400).json({ message: "User is already a member" });

    // Add to workspace
    workspace.members.push({ user: userToInvite._id, role: role || "editor" });
    await workspace.save();
    logActivity({
      workspaceId: workspace._id,
      user: req.user,
      type: "member_added",
      detail: `${userToInvite.name} as ${(role || "editor") === "editor" ? "an editor" : "a viewer"}`,
    });

    // Create notification for the invited user
    const notification = {
      _id: new mongoose.Types.ObjectId(), // Temp ID for instant frontend render
      type: "invite",
      message: `${req.user.name} invited you to the workspace "${workspace.name}"`,
      relatedId: workspace._id.toString(),
      read: false,
      createdAt: new Date(),
    };

    userToInvite.notifications.push(notification);
    await userToInvite.save();

    // 🆕 Emit real-time notification
    const io = req.app.get("io");
    if (io) {
      io.sendNotificationToUser(userToInvite._id, notification);
    }

    res.json({ message: "Member added successfully", workspace });
  } catch (error) {
    console.error("Invite Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  DELETE /api/workspaces/:id/members/:userId
const removeMember = async (req, res) => {
  try {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    if (workspace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can remove members" });
    }

    workspace.members = workspace.members.filter(
      (m) => m.user.toString() !== req.params.userId
    );
    await workspace.save();
    const removed = mongoose.isValidObjectId(req.params.userId) ? await User.findById(req.params.userId) : null;
    logActivity({ workspaceId: workspace._id, user: req.user, type: "member_removed", detail: removed ? removed.name : "" });

    res.json({ message: "Member removed", workspace });
  } catch (error) {
    console.error("Remove Member Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/workspaces/:id/activity?before=<ISO date>
// Everything that happened in the workspace. Activity on a restricted document only shows for people who can open it.
const PAGE_SIZE = 30;
const getWorkspaceActivity = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Workspace not found" });
    const workspace = await Workspace.findById(req.params.id).select("owner members");
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    const me = req.user._id.toString();
    const isMember = workspace.owner.toString() === me || workspace.members.some((m) => m.user.toString() === me);
    if (!isMember) return res.status(403).json({ message: "Access denied" });

    const query = { workspaceId: workspace._id };
    if (req.query.before && !isNaN(new Date(req.query.before))) query.createdAt = { $lt: new Date(req.query.before) };
    const rows = await Activity.find(query).sort({ createdAt: -1, _id: -1 }).limit(PAGE_SIZE * 2 + 1);

    // Which of these documents can this person open?
    const docIds = [...new Set(rows.filter((r) => r.documentId).map((r) => r.documentId.toString()))];
    const docs = docIds.length
      ? await Document.find({ _id: { $in: docIds } }).select("owner workspaceId collaborators restricted blockedUsers")
      : [];
    const allowed = new Set();
    for (const d of docs) {
      if (await getUserRole(d, req.user._id)) allowed.add(d._id.toString());
    }

    const visible = rows.filter(
      (r) => !r.documentId || r.type === "deleted" || allowed.has(r.documentId.toString())
    );
    const items = visible.slice(0, PAGE_SIZE).map((a) => ({
      _id: a._id, type: a.type, actorId: a.actorId, actorName: a.actorName, detail: a.detail,
      documentId: allowed.has(String(a.documentId)) ? a.documentId : null,
      documentTitle: a.documentTitle, documentType: a.documentType, createdAt: a.createdAt,
    }));
    res.json({ items, hasMore: visible.length > PAGE_SIZE || rows.length > PAGE_SIZE * 2 });
  } catch (error) {
    console.error("Get Workspace Activity Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { createWorkspace, getMyWorkspaces, getWorkspaceById, inviteMember, removeMember, getWorkspaceActivity };