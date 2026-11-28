// backend/collab.js
// Real-time editing with Yjs (via Hocuspocus), running on the same HTTP server and port as the API.
//
// Why: the old sync sent the whole document on every keystroke, so when two people typed at the
// same time the last message won and the other person's text was lost. Yjs merges every edit
// (like git merging, but per character and instantly), so nobody's typing is ever lost.
//
// How it fits in:
//   - The browser connects to  ws://<backend>/collab  and opens the document by its id.
//   - The server checks the JWT and the person's role (viewers connect read-only).
//   - The collaborative state is saved in MongoDB (Document.ydoc). The plain HTML is saved too
//     (Document.content), so search, version history and templates keep working unchanged.
//   - Documents created before this feature have only HTML: they are converted on first open.
const { Hocuspocus } = require("@hocuspocus/server");
const { TiptapTransformer } = require("@hocuspocus/transformer");
const { generateHTML, generateJSON } = require("@tiptap/html/server");
const { WebSocketServer } = require("ws");
const jwt = require("jsonwebtoken");
const Y = require("yjs");
const { extensions } = require("./utils/editorSchema");

const FIELD = "default"; // the name Tiptap's collaboration extension uses
const COLLAB_PATH = "/collab";

const htmlToYDoc = (html) => {
  const json = generateJSON(html && html.trim() ? html : "<p></p>", extensions);
  return TiptapTransformer.toYdoc(json, FIELD, extensions);
};
const yDocToHtml = (ydoc) => generateHTML(TiptapTransformer.fromYdoc(ydoc, FIELD), extensions);

// deps (all replaceable, which is how the tests run without a database):
//   store:       { load(docId) -> { ydoc, content } | null,  save(docId, { ydoc, content }) }
//   getRole:     async (userId, docId) -> "owner" | "editor" | "viewer" | null
//   verifyToken: async (token) -> { id, name } | null
function createCollab({ store, getRole, verifyToken, onEdited, debounce = 2000, maxDebounce = 10000, quiet = true }) {
  const hocuspocus = new Hocuspocus({
    name: "docsyne",
    quiet,
    debounce,
    maxDebounce,

    // Who is allowed in, and with what rights
    async onAuthenticate({ token, documentName, connectionConfig }) {
      const user = await verifyToken(token);
      if (!user) throw new Error("Not signed in");
      const role = await getRole(user.id, documentName);
      if (!role) throw new Error("No access to this document");
      connectionConfig.readOnly = role === "viewer";
      return { userId: String(user.id), name: user.name, role };
    },

    // Load the saved state when the first person opens a document
    async onLoadDocument({ document, documentName }) {
      const record = await store.load(documentName);
      if (!record) throw new Error("Document not found");

      if (record.ydoc && record.ydoc.length > 0) {
        Y.applyUpdate(document, new Uint8Array(record.ydoc));
        return;
      }

      // An older document: build the collaborative version from its saved HTML.
      Y.applyUpdate(document, Y.encodeStateAsUpdate(htmlToYDoc(record.content)));
      // Save it straight away. If the server restarted before saving, the next load would build a
      // second, different copy and people reconnecting would see their text twice.
      await persist(documentName, document);
    },

    // Debounced: runs a couple of seconds after people stop typing
    async onStoreDocument({ document, documentName, lastContext }) {
      await persist(documentName, document);
      // Tell the activity feed who made the change (not for loading, restoring or other server writes)
      if (onEdited && lastContext && lastContext.userId) {
        try {
          await onEdited({ docId: documentName, userId: lastContext.userId, userName: lastContext.name });
        } catch (e) {
          console.error("Edit activity failed:", e.message);
        }
      }
    },
  });

  async function persist(docName, ydoc) {
    await store.save(docName, {
      ydoc: Buffer.from(Y.encodeStateAsUpdate(ydoc)),
      content: yDocToHtml(ydoc),
    });
  }

  // ---- Used by the REST controllers ----

  // Write the live text to the database right now (before a version snapshot, for example)
  async function flush(docId) {
    const live = hocuspocus.documents.get(String(docId));
    if (live && !live.isLoading) await persist(String(docId), live);
  }

  // Replace the whole text (used by "restore version"). Everyone who has the document open
  // sees the change straight away. Returns true if the document was open.
  async function replaceContent(docId, html) {
    const name = String(docId);
    const live = hocuspocus.documents.get(name);
    if (!live) {
      // Nobody has it open: forget the old collaborative state, it is rebuilt from the HTML next time
      await store.save(name, { ydoc: null, content: html });
      return false;
    }
    const fresh = htmlToYDoc(html).getXmlFragment(FIELD);
    const connection = await hocuspocus.openDirectConnection(name, {});
    try {
      await connection.transact((doc) => {
        const fragment = doc.getXmlFragment(FIELD);
        fragment.delete(0, fragment.length);
        fragment.insert(0, fresh.toArray().map((node) => node.clone()));
      });
    } finally {
      await connection.disconnect();
    }
    await flush(name);
    return true;
  }

  // Sharing changed: close connections that lost access and update read-only for the rest
  async function refreshAccess(docId) {
    const live = hocuspocus.documents.get(String(docId));
    if (!live) return;
    for (const connection of [...live.connections.keys()]) {
      const ctx = connection.context || {};
      const role = ctx.userId ? await getRole(ctx.userId, String(docId)) : null;
      if (!role) {
        connection.close({ code: 4403, reason: "access-revoked" });
      } else {
        ctx.role = role;
        connection.readOnly = role === "viewer";
      }
    }
  }

  // Document deleted: disconnect everyone
  function closeDocument(docId) {
    hocuspocus.closeConnections(String(docId));
  }

  // Attach to the API's HTTP server: only upgrade requests for /collab are taken
  function attach(httpServer) {
    const wss = new WebSocketServer({ noServer: true });

    httpServer.on("upgrade", (request, socket, head) => {
      const path = (request.url || "").split("?")[0];
      if (path !== COLLAB_PATH) return; // Socket.IO handles its own upgrades
      wss.handleUpgrade(request, socket, head, (ws) => {
        const client = hocuspocus.handleConnection(ws, request);
        ws.on("message", (data) => client.handleMessage(data instanceof Uint8Array ? data : new Uint8Array(data)));
        ws.on("close", (code, reason) => client.handleClose({ code, reason: reason ? reason.toString() : "" }));
        ws.on("pong", () => client.touch && client.touch());
        ws.on("error", () => {});
      });
    });
    return wss;
  }

  return { hocuspocus, attach, flush, replaceContent, refreshAccess, closeDocument, persist, COLLAB_PATH };
}

// ---- The real wiring (MongoDB + JWT) ----
function createDefaultCollab() {
  const Document = require("./models/Document");
  const User = require("./models/User");
  const { getUserRole } = require("./utils/documentAccess");

  const store = {
    async load(docId) {
      const doc = await Document.findById(docId).select("+ydoc content type isTrashed");
      if (!doc || doc.type === "presentation") return null; // decks don't use live text editing
      return { ydoc: doc.ydoc, content: doc.content };
    },
    async save(docId, { ydoc, content }) {
      // updateOne with $set: never creates a document (a deleted one stays deleted)
      const update = ydoc ? { $set: { ydoc, content } } : { $set: { content }, $unset: { ydoc: "" } };
      await Document.updateOne({ _id: docId }, update);
    },
  };

  const getRole = async (userId, docId) => {
    const doc = await Document.findById(docId).select("owner workspaceId collaborators restricted blockedUsers type");
    if (!doc || doc.type === "presentation") return null;
    return getUserRole(doc, userId);
  };

  const verifyToken = async (token) => {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("name");
      return user ? { id: user._id.toString(), name: user.name } : null;
    } catch {
      return null;
    }
  };

  const { logActivity } = require("./utils/activity");
  const onEdited = async ({ docId, userId, userName }) => {
    const doc = await Document.findById(docId).select("title type workspaceId");
    if (!doc) return;
    await logActivity({ doc, user: { _id: userId, name: userName }, type: "edited", coalesceMinutes: 30 });
  };

  return createCollab({ store, getRole, verifyToken, onEdited });
}

module.exports = { createCollab, createDefaultCollab, htmlToYDoc, yDocToHtml, FIELD, COLLAB_PATH };
