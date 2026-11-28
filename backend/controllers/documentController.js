// backend/controllers/documentController.js
const Document = require("../models/Document");
const Workspace = require("../models/Workspace");
const User = require("../models/User");
const Version = require("../models/Version");
const Activity = require("../models/Activity");
const { logActivity, clip } = require("../utils/activity");
const mongoose = require("mongoose"); // Needed for instant notification ID
const { MAX_VERSIONS } = require("../utils/versionMigration");
const { findTemplate, listTemplates, CATEGORY_TYPE } = require("../templates");
const {
  idOf,
  resolveRole,
  getUserRole,
  hasEditAccess,
  canCreateInWorkspace,
} = require("../utils/documentAccess");

// Tells connected sockets that access to a document changed
const refreshSocketAccess = (req, documentId) => {
  const io = req.app.get("io");
  if (io && io.refreshDocumentAccess) io.refreshDocumentAccess(documentId.toString());
  // The live-editing connection (Yjs) needs the same update: drop people who lost access, make viewers read-only
  const collab = req.app.get("collab");
  if (collab) collab.refreshAccess(documentId.toString()).catch((e) => console.error("Collab refresh:", e.message));
};

// @route  POST /api/documents
const createDocument = async (req, res) => {
  try {
    const { title, type, workspaceId } = req.body;

    if (workspaceId && !(await canCreateInWorkspace(workspaceId, req.user._id))) {
      return res.status(403).json({ message: "You don't have permission to add documents to this workspace" });
    }

    const initialSlides = type === "presentation" 
      ? [{ id: "1", content: "Welcome to your new presentation!", bg: "#ffffff" }] 
      : [];

    const doc = await Document.create({
      title: title || "Untitled Document",
      type: type || "document",
      owner: req.user._id,
      workspaceId: workspaceId || null,
      slides: initialSlides,
    });

    // 🆕 SHARE NOTIFICATION
    if (workspaceId) {
      const workspace = await Workspace.findById(workspaceId).populate("members.user");
      const io = req.app.get("io");

      if (workspace) {
        for (const member of workspace.members) {
          if (member.user && member.user._id.toString() !== req.user._id.toString()) {
            const notification = {
              _id: new mongoose.Types.ObjectId(),
              type: "share",
              message: `${req.user.name} created a new ${type} "${doc.title}" in "${workspace.name}"`,
              relatedId: doc._id.toString(),
              read: false,
              createdAt: new Date(),
            };
            
            member.user.notifications.push(notification);
            await member.user.save();

            if (io) {
              io.sendNotificationToUser(member.user._id, notification);
            }
          }
        }
      }
    }

    logActivity({ doc, user: req.user, type: "created" });
    res.status(201).json(doc);
  } catch (error) {
    console.error("Create Doc Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/documents
const getMyDocuments = async (req, res) => {
  try {
    const { workspaceId } = req.query;
    const uid = req.user._id.toString();

    const userWorkspaces = await Workspace.find({
      "members.user": req.user._id,
    }).select("members");

    // workspaceId -> this user's role in it
    const workspaceRoles = {};
    userWorkspaces.forEach((w) => {
      const me = w.members.find((m) => idOf(m.user) === uid);
      if (me) workspaceRoles[w._id.toString()] = me.role;
    });
    const workspaceIds = userWorkspaces.map((w) => w._id);

    const filter = {
      isTrashed: false,
      $or: [
        { owner: req.user._id },
        { "collaborators.user": req.user._id },
        { workspaceId: { $in: workspaceIds }, restricted: { $ne: true }, blockedUsers: { $ne: req.user._id } },
      ],
    };

    if (workspaceId) {
      // Only members may list a workspace's documents
      if (!workspaceRoles[workspaceId]) {
        return res.status(403).json({ message: "Access denied" });
      }
      filter.workspaceId = workspaceId;
      // restricted documents only show for the owner and people shared directly
      filter.$or = [
        { restricted: { $ne: true }, blockedUsers: { $ne: req.user._id } },
        { owner: req.user._id },
        { "collaborators.user": req.user._id },
      ];
    }

    const docs = await Document.find(filter)
      .select("-versions") // legacy field, only present before the migration is run
      .populate("workspaceId", "name color")
      .populate("owner", "name email")
      .sort({ updatedAt: -1 });

    // Tell the frontend what the current user is allowed to do on each document
    const withRoles = docs.map((d) => {
      const wsRole = d.workspaceId ? workspaceRoles[idOf(d.workspaceId)] : null;
      return { ...d.toObject(), myRole: resolveRole(d, req.user._id, wsRole || null) };
    });

    res.json(withRoles);
  } catch (error) {
    console.error("Get My Docs Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  PATCH /api/documents/:id
const updateDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const role = await getUserRole(doc, req.user._id);
    if (!role) return res.status(403).json({ message: "Access denied" });
    if (role === "viewer") {
      return res.status(403).json({ message: "You have view-only access to this document" });
    }
    if (req.body.isTrashed !== undefined && role !== "owner") {
      return res.status(403).json({ message: "Only the owner can move this document to trash" });
    }

    const oldTitle = doc.title;
    const wasTrashed = doc.isTrashed;
    if (req.body.title !== undefined) doc.title = req.body.title;
    if (req.body.isFavorite !== undefined) doc.isFavorite = req.body.isFavorite;
    if (req.body.isTrashed !== undefined) doc.isTrashed = req.body.isTrashed;
    // The text of documents and reports is owned by the live-editing server (Yjs) now. Ignoring it here
    // stops an old cached page from overwriting merged text with a stale copy.
    if (req.body.content !== undefined && doc.type === "presentation") doc.content = req.body.content;
    if (req.body.slides !== undefined) doc.slides = req.body.slides;

    const updatedDoc = await doc.save();

    // Activity feed (one line per kind of change; typing and renaming are merged into one line)
    if (req.body.title !== undefined && doc.title !== oldTitle) {
      logActivity({ doc, user: req.user, type: "renamed", detail: `from "${oldTitle}" to "${doc.title}"`, coalesceMinutes: 10 });
    }
    if (req.body.isTrashed !== undefined && doc.isTrashed !== wasTrashed) {
      logActivity({ doc, user: req.user, type: doc.isTrashed ? "trashed" : "restored" });
    }
    if (req.body.slides !== undefined && doc.type === "presentation") {
      logActivity({ doc, user: req.user, type: "edited", coalesceMinutes: 30 });
    }

    res.json({ ...updatedDoc.toObject(), myRole: role });
  } catch (error) {
    console.error("Update Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  DELETE /api/documents/:id
const deleteDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    if (doc.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can delete this document" });
    }

    await doc.deleteOne();
    // Workspace members see that it was deleted (never for restricted documents, which they couldn't see anyway)
    logActivity({ doc, user: req.user, type: "deleted", workspaceId: doc.restricted ? null : doc.workspaceId });
    await Activity.deleteMany({ documentId: doc._id, type: { $ne: "deleted" } });
    const collab = req.app.get("collab");
    if (collab) collab.closeDocument(doc._id.toString());
    await Version.deleteMany({ documentId: doc._id });
    res.json({ message: "Document deleted permanently" });
  } catch (error) {
    console.error("Delete Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/documents/:id
const getDocumentById = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).select("-versions");
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const role = await getUserRole(doc, req.user._id);
    if (!role) return res.status(403).json({ message: "Access denied" });

    const versionCount = await Version.countDocuments({ documentId: doc._id });

    res.json({ ...doc.toObject(), myRole: role, versionCount });
  } catch (error) {
    console.error("Get Doc By Id Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/documents/templates
// Lists the starter templates (name, description and a preview of each)
const getTemplates = async (req, res) => {
  try {
    res.json(listTemplates());
  } catch (error) {
    console.error("Get Templates Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  POST /api/documents/template   body: { templateId, title?, workspaceId? }
const createFromTemplate = async (req, res) => {
  try {
    const { templateId, title, workspaceId } = req.body;

    const template = findTemplate(templateId);
    if (!template) return res.status(404).json({ message: "Template not found" });

    if (workspaceId && !(await canCreateInWorkspace(workspaceId, req.user._id))) {
      return res.status(403).json({ message: "You don't have permission to add documents to this workspace" });
    }

    const { content = "", slides = [] } = template.build();

    const doc = await Document.create({
      title: title || template.title,
      type: CATEGORY_TYPE[template.category],
      content,
      slides,
      owner: req.user._id,
      workspaceId: workspaceId || null,
    });

    logActivity({ doc, user: req.user, type: "created", detail: `from the "${template.title}" template` });
    res.status(201).json(doc);
  } catch (error) {
    console.error("Create From Template Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  POST /api/documents/:id/comments
const addComment = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const hasAccess = await hasEditAccess(doc, req.user._id);
    if (!hasAccess) return res.status(403).json({ message: "Access denied" });

    const { text, selection } = req.body;
    const newComment = {
      text,
      author: req.user._id,
      authorName: req.user.name,
      resolved: false,
      selection: selection || {},
      replies: [],
    };

    doc.comments.push(newComment);
    await doc.save();

    // 🆕 COMMENT NOTIFICATION + REAL-TIME EMIT
    if (doc.owner.toString() !== req.user._id.toString()) {
      const docOwner = await User.findById(doc.owner);
      if (docOwner) {
        const notification = {
          _id: new mongoose.Types.ObjectId(),
          type: "comment",
          message: `${req.user.name} commented on your document "${doc.title}"`,
          relatedId: doc._id.toString(),
          read: false,
          createdAt: new Date(),
        };
        docOwner.notifications.push(notification);
        await docOwner.save();

        // 🆕 EMIT REAL-TIME NOTIFICATION
        const io = req.app.get("io");
        if (io) {
          io.sendNotificationToUser(docOwner._id, notification);
          console.log("📨 Sent real-time comment notification to:", docOwner.name);
        }
      }
    }

    const createdComment = doc.comments[doc.comments.length - 1];
    logActivity({ doc, user: req.user, type: "commented", detail: text });
    res.status(201).json(createdComment);
  } catch (error) {
    console.error("Add Comment Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  PATCH /api/documents/:id/comments/:commentId
const updateComment = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const hasAccess = await hasEditAccess(doc, req.user._id);
    if (!hasAccess) return res.status(403).json({ message: "Access denied" });

    const comment = doc.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    if (req.body.resolved !== undefined) {
      comment.resolved = req.body.resolved;
    }

    if (req.body.reply) {
      comment.replies.push({
        text: req.body.reply,
        author: req.user._id,
        authorName: req.user.name,
      });
    }

    await doc.save();
    res.json(comment);
  } catch (error) {
    console.error("Update Comment Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  DELETE /api/documents/:id/comments/:commentId
const deleteComment = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const hasAccess = await hasEditAccess(doc, req.user._id);
    if (!hasAccess) return res.status(403).json({ message: "Access denied" });

    const comment = doc.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const ownerId = typeof doc.owner === "object" ? doc.owner._id.toString() : doc.owner.toString();
    const isAuthor = comment.author.toString() === req.user._id.toString();
    const isOwner = ownerId === req.user._id.toString();

    if (!isAuthor && !isOwner) {
      return res.status(403).json({ message: "Not authorized to delete this comment" });
    }

    comment.deleteOne();
    await doc.save();
    res.json({ message: "Comment deleted" });
  } catch (error) {
    console.error("Delete Comment Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ---------------------------------------------------------------------------
// VERSION HISTORY  (each version is its own record in the "versions" collection)
// ---------------------------------------------------------------------------

// The history panel only needs these fields, never the full content
const VERSION_LIST_FIELDS = "title savedBy savedById savedAt";

// Saves the document's current state as a new version, then deletes the oldest
// ones so a document never keeps more than MAX_VERSIONS.
const snapshotDocument = async (doc, user) => {
  const version = await Version.create({
    documentId: doc._id,
    title: doc.title,
    content: doc.content,
    slides: doc.slides,
    savedBy: user.name,
    savedById: user._id,
    savedAt: new Date(),
  });

  const stale = await Version.find({ documentId: doc._id })
    .sort({ savedAt: -1, _id: -1 })
    .skip(MAX_VERSIONS)
    .select("_id");
  if (stale.length > 0) {
    await Version.deleteMany({ _id: { $in: stale.map((v) => v._id) } });
  }

  return version;
};

const versionListItem = (v) => ({
  _id: v._id,
  title: v.title,
  savedBy: v.savedBy,
  savedById: v.savedById,
  savedAt: v.savedAt,
});

// @route  POST /api/documents/:id/versions
const createVersion = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const hasAccess = await hasEditAccess(doc, req.user._id);
    if (!hasAccess) return res.status(403).json({ message: "Access denied" });

    // Save what people are typing right now, so the version isn't a few seconds behind
    const collab = req.app.get("collab");
    if (collab && doc.type !== "presentation") {
      await collab.flush(doc._id.toString());
      doc.content = (await Document.findById(doc._id).select("content")).content;
    }

    const version = await snapshotDocument(doc, req.user);
    logActivity({ doc, user: req.user, type: "version_saved" });
    res.status(201).json(versionListItem(version));
  } catch (error) {
    console.error("Create Version Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/documents/:id/versions   (newest first, without the heavy content)
const getVersions = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).select("owner workspaceId collaborators restricted blockedUsers");
    if (!doc) return res.status(404).json({ message: "Document not found" });

    // Viewers may read the history, so this one only needs view access
    const role = await getUserRole(doc, req.user._id);
    if (!role) return res.status(403).json({ message: "Access denied" });

    const versions = await Version.find({ documentId: doc._id })
      .sort({ savedAt: -1, _id: -1 })
      .limit(MAX_VERSIONS)
      .select(VERSION_LIST_FIELDS);

    res.json(versions);
  } catch (error) {
    console.error("Get Versions Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  POST /api/documents/:id/versions/:versionId/restore
const restoreVersion = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const role = await getUserRole(doc, req.user._id);
    if (role !== "owner" && role !== "editor") {
      return res.status(403).json({ message: "Access denied" });
    }

    if (!mongoose.isValidObjectId(req.params.versionId)) {
      return res.status(404).json({ message: "Version not found" });
    }
    const version = await Version.findOne({ _id: req.params.versionId, documentId: doc._id });
    if (!version) return res.status(404).json({ message: "Version not found" });

    // Keep the current state as a version first, so a restore can be undone
    const collab = req.app.get("collab");
    if (collab && doc.type !== "presentation") {
      await collab.flush(doc._id.toString());
      doc.content = (await Document.findById(doc._id).select("content")).content;
    }
    await snapshotDocument(doc, req.user);

    doc.content = version.content || "";
    doc.slides = version.slides || [];
    doc.title = version.title || doc.title;
    await doc.save();

    // Everyone with the document open sees the restored text immediately
    if (doc.type !== "presentation") {
      if (collab) await collab.replaceContent(doc._id.toString(), doc.content);
      else await Document.updateOne({ _id: doc._id }, { $unset: { ydoc: "" } });
    }

    logActivity({
      doc,
      user: req.user,
      type: "version_restored",
      detail: `the version saved by ${version.savedBy || "someone"} on ${new Date(version.savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
    });
    res.json({ ...doc.toObject(), myRole: role });
  } catch (error) {
    console.error("Restore Version Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  DELETE /api/documents/:id/versions/:versionId
const deleteVersion = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).select("owner workspaceId collaborators restricted blockedUsers");
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const hasAccess = await hasEditAccess(doc, req.user._id);
    if (!hasAccess) return res.status(403).json({ message: "Access denied" });

    if (!mongoose.isValidObjectId(req.params.versionId)) {
      return res.status(404).json({ message: "Version not found" });
    }
    const result = await Version.deleteOne({ _id: req.params.versionId, documentId: doc._id });
    if (result.deletedCount === 0) return res.status(404).json({ message: "Version not found" });

    res.json({ message: "Version deleted" });
  } catch (error) {
    console.error("Delete Version Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ---------------------------------------------------------------------------
// SHARING
// ---------------------------------------------------------------------------

// @route  GET /api/documents/:id/share
const getShareInfo = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id)
      .populate("owner", "name email")
      .populate("collaborators.user", "name email")
      .populate("blockedUsers", "name email")
      .populate("workspaceId", "name");
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const role = await getUserRole(doc, req.user._id);
    if (!role) return res.status(403).json({ message: "Access denied" });

    res.json({
      owner: doc.owner,
      collaborators: doc.collaborators,
      myRole: role,
      workspaceName: doc.workspaceId?.name || null,
      restricted: !!doc.restricted,
      blocked: role === "owner" ? doc.blockedUsers : [],
    });
  } catch (error) {
    console.error("Get Share Info Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  DELETE /api/documents/:id/blocked/:userId   (owner only)
const unblockUser = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).select("owner workspaceId collaborators restricted blockedUsers");
    if (!doc) return res.status(404).json({ message: "Document not found" });
    if (idOf(doc.owner) !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can change this" });
    }
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(404).json({ message: "User not found" });
    }
    await Document.updateOne({ _id: doc._id }, { $pull: { blockedUsers: req.params.userId } });
    const unblocked = await User.findById(req.params.userId);
    logActivity({ doc, user: req.user, type: "unblocked", detail: unblocked ? unblocked.name : "" });
    refreshSocketAccess(req, doc._id);
    res.json({ message: "Unblocked" });
  } catch (error) {
    console.error("Unblock Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  PATCH /api/documents/:id/restricted   body: { restricted: true|false }  (owner only)
const setRestricted = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).select("owner workspaceId collaborators restricted blockedUsers");
    if (!doc) return res.status(404).json({ message: "Document not found" });
    if (idOf(doc.owner) !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can change this" });
    }
    if (typeof req.body.restricted !== "boolean") {
      return res.status(400).json({ message: "restricted must be true or false" });
    }

    const wasRestricted = !!doc.restricted;
    await Document.updateOne({ _id: doc._id }, { $set: { restricted: req.body.restricted } });
    if (wasRestricted !== req.body.restricted) {
      logActivity({ doc, user: req.user, type: req.body.restricted ? "restricted" : "unrestricted" });
    }
    refreshSocketAccess(req, doc._id); // kick out people who just lost access
    res.json({ restricted: req.body.restricted });
  } catch (error) {
    console.error("Set Restricted Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  POST /api/documents/:id/share   body: { email, role }
const shareDocument = async (req, res) => {
  try {
    const { email, role } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });
    if (!["editor", "viewer"].includes(role)) {
      return res.status(400).json({ message: "Role must be editor or viewer" });
    }

    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });
    if (doc.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can share this document" });
    }

    const target = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!target) return res.status(404).json({ message: "No user found with that email" });
    if (target._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: "You already own this document" });
    }

    const existing = doc.collaborators.find(
      (c) => c.user.toString() === target._id.toString()
    );
    if (existing) {
      existing.role = role;
    } else {
      doc.collaborators.push({ user: target._id, role });
    }
    // sharing with someone again lifts any earlier block
    doc.blockedUsers = (doc.blockedUsers || []).filter((b) => b.toString() !== target._id.toString());
    await doc.save();
    logActivity({
      doc,
      user: req.user,
      type: existing ? "role_changed" : "shared",
      detail: `${target.name} as ${role === "editor" ? "an editor" : "a viewer"}`,
    });

    const notification = {
      _id: new mongoose.Types.ObjectId(),
      type: "share",
      message: `${req.user.name} shared "${doc.title}" with you as ${role === "editor" ? "an editor" : "a viewer"}`,
      relatedId: doc._id.toString(),
      read: false,
      createdAt: new Date(),
    };
    target.notifications.push(notification);
    await target.save();

    const io = req.app.get("io");
    if (io) io.sendNotificationToUser(target._id, notification);
    refreshSocketAccess(req, doc._id);

    await doc.populate("collaborators.user", "name email");
    res.status(existing ? 200 : 201).json(doc.collaborators);
  } catch (error) {
    console.error("Share Document Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  PATCH /api/documents/:id/share/:userId   body: { role }
const updateShareRole = async (req, res) => {
  try {
    const { role } = req.body;
    if (!["editor", "viewer"].includes(role)) {
      return res.status(400).json({ message: "Role must be editor or viewer" });
    }

    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });
    if (doc.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the owner can change roles" });
    }

    const collab = doc.collaborators.find((c) => c.user.toString() === req.params.userId);
    if (!collab) return res.status(404).json({ message: "This person isn't a collaborator" });

    collab.role = role;
    await doc.save();
    const roleTarget = await User.findById(req.params.userId);
    logActivity({
      doc,
      user: req.user,
      type: "role_changed",
      detail: `${roleTarget ? roleTarget.name : "someone"} to ${role === "editor" ? "an editor" : "a viewer"}`,
    });
    refreshSocketAccess(req, doc._id);

    await doc.populate("collaborators.user", "name email");
    res.json(doc.collaborators);
  } catch (error) {
    console.error("Update Share Role Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  DELETE /api/documents/:id/share/:userId
// The owner can remove anyone; a collaborator can remove themselves (leave).
const removeShare = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    const isOwner = doc.owner.toString() === req.user._id.toString();
    const isSelf = req.params.userId === req.user._id.toString();
    if (!isOwner && !isSelf) {
      return res.status(403).json({ message: "Only the owner can remove people" });
    }

    doc.collaborators = doc.collaborators.filter(
      (c) => c.user.toString() !== req.params.userId
    );
    // The owner removing someone from a workspace document also blocks them,
    // otherwise they would still get in through their workspace role
    if (isOwner && !isSelf && doc.workspaceId && mongoose.isValidObjectId(req.params.userId)) {
      const already = (doc.blockedUsers || []).some((b) => b.toString() === req.params.userId);
      if (!already) doc.blockedUsers.push(req.params.userId);
    }
    await doc.save();
    if (isSelf) {
      logActivity({ doc, user: req.user, type: "left" });
    } else {
      const removed = mongoose.isValidObjectId(req.params.userId) ? await User.findById(req.params.userId) : null;
      logActivity({ doc, user: req.user, type: "unshared", detail: removed ? removed.name : "" });
    }
    refreshSocketAccess(req, doc._id);

    await doc.populate("collaborators.user", "name email");
    res.json(doc.collaborators);
  } catch (error) {
    console.error("Remove Share Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ---------------------------------------------------------------------------
// ACTIVITY FEED
// ---------------------------------------------------------------------------

const PAGE_SIZE = 30;
const activityItem = (a) => ({
  _id: a._id,
  type: a.type,
  actorId: a.actorId,
  actorName: a.actorName,
  detail: a.detail,
  documentId: a.documentId,
  documentTitle: a.documentTitle,
  documentType: a.documentType,
  createdAt: a.createdAt,
});

// @route  GET /api/documents/:id/activity?before=<ISO date>
// Anyone who can open the document can see what happened on it.
const getDocumentActivity = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Document not found" });
    const doc = await Document.findById(req.params.id).select("owner workspaceId collaborators restricted blockedUsers");
    if (!doc) return res.status(404).json({ message: "Document not found" });
    const role = await getUserRole(doc, req.user._id);
    if (!role) return res.status(403).json({ message: "Access denied" });

    const query = { documentId: doc._id };
    if (req.query.before && !isNaN(new Date(req.query.before))) query.createdAt = { $lt: new Date(req.query.before) };

    const rows = await Activity.find(query).sort({ createdAt: -1, _id: -1 }).limit(PAGE_SIZE + 1);
    res.json({ items: rows.slice(0, PAGE_SIZE).map(activityItem), hasMore: rows.length > PAGE_SIZE });
  } catch (error) {
    console.error("Get Activity Error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  getDocumentActivity,
  createDocument,
  getMyDocuments,
  updateDocument,
  deleteDocument,
  getDocumentById,
  createFromTemplate,
  getTemplates,
  addComment,
  updateComment,
  deleteComment,
  createVersion,
  getVersions,
  restoreVersion,
  deleteVersion,
  getShareInfo,
  setRestricted,
  unblockUser,
  shareDocument,
  updateShareRole,
  removeShare,
};