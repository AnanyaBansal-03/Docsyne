// backend/utils/documentAccess.js
// One place that decides "who can do what" on a document.
// Used by both the REST controllers and the Socket.IO server.
const Workspace = require("../models/Workspace");

const ROLE_RANK = { viewer: 1, editor: 2, owner: 3 };

// Works for ObjectIds, populated documents and plain strings
const idOf = (value) => (value && value._id ? value._id : value).toString();

// A user's role: owner > direct share (explicit share wins) > workspace role.
// A restricted document (or a blocked user) ignores workspace roles completely.
// Returns "owner" | "editor" | "viewer" | null (no access)
const resolveRole = (doc, userId, workspaceRole = null) => {
  const uid = userId.toString();
  if (idOf(doc.owner) === uid) return "owner";
  const direct = (doc.collaborators || []).find((c) => idOf(c.user) === uid);
  if (direct) return direct.role;
  // blocked people and restricted documents ignore workspace roles completely
  const blocked = (doc.blockedUsers || []).some((b) => idOf(b) === uid);
  if (blocked || doc.restricted) return null;
  return workspaceRole;
};

const getUserRole = async (doc, userId) => {
  let workspaceRole = null;
  if (doc.workspaceId && !doc.restricted) {  // (blocked users are handled in resolveRole)
    const workspace = await Workspace.findById(idOf(doc.workspaceId)).select("members");
    const member = workspace?.members.find((m) => idOf(m.user) === userId.toString());
    if (member) workspaceRole = member.role;
  }
  return resolveRole(doc, userId, workspaceRole);
};

// Can open and read
const hasAccessToDocument = async (doc, userId) =>
  (await getUserRole(doc, userId)) !== null;

// Can change content, comment, save versions
const hasEditAccess = async (doc, userId) => {
  const role = await getUserRole(doc, userId);
  return role === "owner" || role === "editor";
};

// Can add documents to a workspace (editors only)
const canCreateInWorkspace = async (workspaceId, userId) => {
  const workspace = await Workspace.findById(workspaceId).select("members");
  const member = workspace?.members.find((m) => idOf(m.user) === userId.toString());
  return !!member && member.role === "editor";
};

module.exports = {
  ROLE_RANK,
  idOf,
  resolveRole,
  getUserRole,
  hasAccessToDocument,
  hasEditAccess,
  canCreateInWorkspace,
};
