// src/pages/DocumentEditor.jsx
import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { goBack } from "../utils/goBack";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle, Color } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import {
  Loader2, Bold, Italic, List, ListOrdered, Undo, Redo, Users,
  Underline as UnderlineIcon, Strikethrough, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Quote, Minus, ListChecks, Table as TableIcon, Pilcrow, Heading1, Heading2, Heading3,
  Palette, Highlighter, Link as LinkIcon, Image as ImageIcon, Code, RemoveFormatting, Printer,
  MessageSquare, X, Check, Send, Trash2, History, Share2, Eye,
  PanelsTopLeft, FileText, Maximize2, Activity as ActivityIcon
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import API from "../api/axios";
import { connectSocket } from "../api/socket";
import ShareModal from "../components/ShareModal";
import EditorHeader, { HeaderButton } from "../components/EditorHeader";
import Avatar, { useCurrentUser } from "../components/Avatar";
import VersionsPanel from "../components/VersionsPanel";
import ActivityPanel from "../components/ActivityPanel";

const ToolbarButton = ({ onClick, isActive, disabled, title, children }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onClick={onClick}
    disabled={disabled}
    className={`rounded-lg p-2 transition ${
      isActive ? "bg-violet-50 text-violet-600" : "text-gray-500 hover:bg-gray-100 hover:text-gray-900"
    } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
  >
    {children}
  </button>
);

const Divider = () => <div className="mx-1.5 h-6 w-px bg-gray-200" />;

const TEXT_COLORS = ["#111827", "#6b7280", "#ef4444", "#f97316", "#16a34a", "#2563eb", "#7c3aed", "#ec4899"];
const HIGHLIGHTS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#fed7aa", "#e9d5ff"];

// A small dropdown of color swatches
function ColorMenu({ open, onClose, colors, onPick, clearLabel }) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-20" onClick={onClose} />
      <div className="absolute left-0 top-full z-30 mt-1 w-44 rounded-xl border border-gray-200 bg-white p-2.5 shadow-xl">
        <div className="grid grid-cols-4 gap-2">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => { onPick(c); onClose(); }}
              className="h-7 w-7 rounded-full border border-gray-200 transition hover:scale-110"
              style={{ background: c }}
            />
          ))}
        </div>
        <button type="button" onClick={() => { onPick(null); onClose(); }} className="mt-2.5 w-full rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-100">
          {clearLabel}
        </button>
      </div>
    </>
  );
}

export default function DocumentEditor() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [document, setDocument] = useState(null);
  const [initialContent, setInitialContent] = useState(null);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingStatus, setSavingStatus] = useState("Saved");
  const [liveUsers, setLiveUsers] = useState([]);
  // Real-time editing (Yjs): the shared document and its connection to the server
  const [collab, setCollab] = useState(null);
  const [collabReady, setCollabReady] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const me = useCurrentUser();
  const [pageMode, setPageMode] = useState("standard"); // "standard" | "report" | "wide"
  const [menu, setMenu] = useState(null); // which color menu is open

  // Comments state
  const [comments, setComments] = useState([]);
  const [showComments, setShowComments] = useState(false);
  const [newCommentText, setNewCommentText] = useState("");
  const [activeReplyId, setActiveReplyId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [savedSelection, setSavedSelection] = useState(null);

  // Versions state
  const [showVersions, setShowVersions] = useState(false);
  const [showActivity, setShowActivity] = useState(false);

  // Sharing / roles: "owner" | "editor" | "viewer"
  const [myRole, setMyRole] = useState(null);
  const [showShare, setShowShare] = useState(false);
  const canEdit = myRole === "owner" || myRole === "editor";

  const socketRef = useRef(null);
  const editorRef = useRef(null);
  const leftRef = useRef(false);
  const editorContainerRef = useRef(null);

  // 1. Fetch document
  useEffect(() => {
    const fetchDoc = async () => {
      try {
        const res = await API.get(`/documents/${id}`);
        setDocument(res.data);
        setTitle(res.data.title);
        setInitialContent(res.data.content || "");
        setComments(res.data.comments || []);
        setMyRole(res.data.myRole || "viewer");
        setPageMode(res.data.type === "report" ? "report" : "standard");
      } catch (error) {
        alert("Failed to load document");
        navigate("/documents");
      } finally {
        setLoading(false);
      }
    };
    fetchDoc();
  }, [id, navigate]);

  // 2. Connect socket
  useEffect(() => {
    if (initialContent === null) return;
    const socket = connectSocket();
    socketRef.current = socket;

    const joinRoom = () => {
      setSocketConnected(true);
      socket.emit("join-document", { documentId: id });
    };
    const onDisconnect = () => setSocketConnected(false);

    const onRoomUsers = (users) => {
      setLiveUsers(users.filter((u) => u.id !== socket.id));
    };

    const onCommentAdded = ({ comment }) => setComments((prev) => [...prev, comment]);
    const onCommentUpdated = ({ comment }) =>
      setComments((prev) => prev.map((c) => (c._id === comment._id ? comment : c)));
    const onCommentDeleted = ({ commentId }) =>
      setComments((prev) => prev.filter((c) => c._id !== commentId));

    // --- Sharing / roles (the server is the source of truth) ---
    const leaveDocument = (message) => {
      if (leftRef.current) return;
      leftRef.current = true;
      alert(message);
      navigate("/documents");
    };
    const onDocumentRole = ({ documentId, role }) => {
      if (documentId === id) setMyRole(role);
    };
    const onJoinDenied = ({ documentId }) => {
      if (documentId === id) leaveDocument("You don't have access to this document.");
    };
    const onAccessRevoked = ({ documentId }) => {
      if (documentId === id) leaveDocument("Your access to this document was removed.");
    };
    const onAccessChanged = ({ documentId }) => {
      if (documentId !== id) return;
      API.get(`/documents/${id}/share`)
        .then((res) => setMyRole(res.data.myRole))
        .catch(() => leaveDocument("Your access to this document was removed."));
    };

    // The socket is shared across pages, so it may already be connected
    if (socket.connected) joinRoom();
    socket.on("connect", joinRoom);
    socket.on("disconnect", onDisconnect);
    socket.on("room-users", onRoomUsers);
    socket.on("comment-added", onCommentAdded);
    socket.on("comment-updated", onCommentUpdated);
    socket.on("comment-deleted", onCommentDeleted);
    socket.on("document-role", onDocumentRole);
    socket.on("join-denied", onJoinDenied);
    socket.on("access-revoked", onAccessRevoked);
    socket.on("access-changed", onAccessChanged);

    return () => {
      socket.emit("leave-document", { documentId: id });
      socket.off("connect", joinRoom);
      socket.off("disconnect", onDisconnect);
      socket.off("room-users", onRoomUsers);
      socket.off("comment-added", onCommentAdded);
      socket.off("comment-updated", onCommentUpdated);
      socket.off("comment-deleted", onCommentDeleted);
      socket.off("document-role", onDocumentRole);
      socket.off("join-denied", onJoinDenied);
      socket.off("access-revoked", onAccessRevoked);
      socket.off("access-changed", onAccessChanged);
    };
  }, [id, initialContent, navigate]);

  // 2b. Live editing connection. Everyone edits one shared Yjs document, so simultaneous typing merges
  // instead of one person's text overwriting the other's.
  const loadedDoc = initialContent !== null && !!myRole;
  const docType = document?.type;
  useEffect(() => {
    if (!loadedDoc || docType === "presentation") return;
    leftRef.current = false;
    const ydoc = new Y.Doc();
    const base = (import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, "") : "http://localhost:5000").replace(/^http/, "ws");
    const provider = new HocuspocusProvider({
      url: `${base}/collab`,
      name: id,
      document: ydoc,
      token: localStorage.getItem("token") || "",
    });

    const onStatus = ({ status }) => {
      if (status === "connected") setSavingStatus("Saved");
      else setSavingStatus("Offline");
    };
    const onSynced = () => setCollabReady(true);
    const onUnsynced = ({ number }) => {
      if (provider.status === "connected") setSavingStatus(number > 0 ? "Saving..." : "Saved");
    };
    const onAuthFailed = () => {
      if (leftRef.current) return;
      leftRef.current = true;
      alert("You don't have access to this document.");
      navigate("/documents");
    };
    const onClose = ({ event }) => {
      if (event?.code === 4403 && !leftRef.current) {
        leftRef.current = true;
        alert("Your access to this document was removed.");
        navigate("/documents");
      }
    };
    provider.on("status", onStatus);
    provider.on("synced", onSynced);
    provider.on("unsyncedChanges", onUnsynced);
    provider.on("authenticationFailed", onAuthFailed);
    provider.on("close", onClose);

    // If the connection is slow, show the page anyway; it fills in when the connection arrives
    const showAnyway = setTimeout(() => setCollabReady(true), 4000);

    setCollab({ ydoc, provider });
    return () => {
      clearTimeout(showAnyway);
      provider.destroy();
      ydoc.destroy();
      setCollab(null);
      setCollabReady(false);
    };
  }, [id, loadedDoc, docType, navigate]);

  // 3. Initialize editor
  const myColor = me.avatarColor || "#7c3aed";

  const editor = useEditor(
    {
      extensions: collab
        ? [
            StarterKit.configure({ undoRedo: false, link: { openOnClick: false } }), // undo/redo comes from Collaboration (per-person undo)
            Collaboration.configure({ document: collab.ydoc }),
            CollaborationCaret.configure({
              provider: collab.provider,
              user: { name: me.name || "Someone", color: myColor },
            }),
            TextAlign.configure({ types: ["heading", "paragraph"] }),
            TextStyle,
            Color,
            Highlight.configure({ multicolor: true }),
            Image,
            Table,
            TableRow,
            TableHeader,
            TableCell,
            TaskList,
            TaskItem.configure({ nested: true }),
          ]
        : [StarterKit],
      shouldRerenderOnTransaction: true, // keeps the toolbar buttons in sync with the cursor
      editable: canEdit,
      editorProps: {
        attributes: {
          class: "docx-body prose prose-lg max-w-none focus:outline-none min-h-[500px] text-gray-800",
        },
      },
      onSelectionUpdate: ({ editor }) => {
        const { from, to } = editor.state.selection;
        if (from !== to) {
          setSavedSelection({
            from,
            to,
            text: editor.state.doc.textBetween(from, to, " "),
          });
        }
      },
    },
    [collab]
  );

  useEffect(() => {
    if (editor) editorRef.current = editor;
  }, [editor]);

  // Keep the editor's read-only state in sync with the user's role
  // (the role can change live when the owner edits sharing).
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(canEdit, false);
  }, [editor, canEdit]);

  const handleTitleChange = async (e) => {
    if (!canEdit) return;
    const newTitle = e.target.value;
    setTitle(newTitle);
    setSavingStatus("Saving...");
    try {
      await API.patch(`/documents/${id}`, { title: newTitle });
      setSavingStatus("Saved");
    } catch (error) {
      setSavingStatus("Error saving");
    }
  };

  // Comments handlers
  const handleAddComment = async () => {
    if (!savedSelection || !savedSelection.text.trim()) {
      alert("Please select some text in the editor first");
      return;
    }
    if (!newCommentText.trim()) {
      alert("Comment cannot be empty");
      return;
    }
    try {
      const res = await API.post(`/documents/${id}/comments`, {
        text: newCommentText,
        selection: {
          from: savedSelection.from,
          to: savedSelection.to,
          text: savedSelection.text.slice(0, 100),
        },
      });
      setComments([...comments, res.data]);
      setNewCommentText("");
      setShowComments(true);
      setSavedSelection(null);
      if (socketRef.current) {
        socketRef.current.emit("comment-added", { documentId: id, comment: res.data });
      }
    } catch (error) {
      alert("Failed to add comment");
    }
  };

  const handleResolveComment = async (commentId, resolved) => {
    try {
      const res = await API.patch(`/documents/${id}/comments/${commentId}`, { resolved });
      setComments(comments.map((c) => (c._id === commentId ? res.data : c)));
      if (socketRef.current) {
        socketRef.current.emit("comment-updated", { documentId: id, comment: res.data });
      }
    } catch (error) {
      alert("Failed to update comment");
    }
  };

  const handleReply = async (commentId) => {
    if (!replyText.trim()) return;
    try {
      const res = await API.patch(`/documents/${id}/comments/${commentId}`, { reply: replyText });
      setComments(comments.map((c) => (c._id === commentId ? res.data : c)));
      setReplyText("");
      setActiveReplyId(null);
      if (socketRef.current) {
        socketRef.current.emit("comment-updated", { documentId: id, comment: res.data });
      }
    } catch (error) {
      alert("Failed to reply");
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm("Delete this comment?")) return;
    try {
      await API.delete(`/documents/${id}/comments/${commentId}`);
      setComments(comments.filter((c) => c._id !== commentId));
      if (socketRef.current) {
        socketRef.current.emit("comment-deleted", { documentId: id, commentId });
      }
    } catch (error) {
      const msg = error.response?.data?.message || "Failed to delete comment";
      alert(msg);
    }
  };

  // After a restore the new text arrives through the live connection; only the title needs updating here
  const handleRestored = (restored) => {
    setDocument((prev) => ({ ...prev, title: restored.title }));
    setTitle(restored.title);
  };

  if (loading || !editor || !collab || !collabReady) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#faf9f6]">
        <Loader2 className="animate-spin text-violet-600" size={40} />
      </div>
    );
  }

  const totalOnline = Math.max(1, liveUsers.length);
  const text = editor.getText();
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const status = savingStatus === "Offline" ? "offline" : savingStatus === "Saving..." ? "saving" : "synced";
  const pageWidth = pageMode === "wide" ? 1180 : 860;

  const setLink = () => {
    const previous = editor.getAttributes("link").href || "";
    const url = window.prompt("Link address", previous);
    if (url === null) return;
    if (url.trim() === "") return editor.chain().focus().extendMarkRange("link").unsetLink().run();
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };
  const addImage = () => {
    const url = window.prompt("Image address (a web link to the picture)");
    if (url && url.trim()) editor.chain().focus().setImage({ src: url.trim() }).run();
  };
  const toggleFavorite = async () => {
    const next = !document?.isFavorite;
    setDocument((prev) => ({ ...prev, isFavorite: next }));
    try {
      await API.patch(`/documents/${id}`, { isFavorite: next });
    } catch {
      setDocument((prev) => ({ ...prev, isFavorite: !next }));
    }
  };

  return (
    <div className="flex h-screen flex-col bg-[#faf9f6] print:h-auto">
      <EditorHeader
        type={document?.type}
        title={title}
        onTitleChange={handleTitleChange}
        readOnly={!canEdit}
        onBack={() => goBack(navigate)}
        isFavorite={!!document?.isFavorite}
        onToggleFavorite={canEdit ? toggleFavorite : null}
        status={status}
        workspace={document?.workspaceId}
        onOpenWorkspace={() => navigate(`/workspace/${document.workspaceId._id}`)}
        viewOnly={!canEdit}
      >
        {socketConnected && liveUsers.length > 0 && (
          <div className="mr-1 flex items-center -space-x-2" title={`${totalOnline} here now`}>
            {liveUsers.map((u) => (
              <div key={u.id} className="group relative">
                <div
                  className="flex h-8 w-8 cursor-default items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-sm"
                  style={{ background: u.color }}
                >
                  {u.initial}
                </div>
                <div className="pointer-events-none absolute left-1/2 top-full z-50 mt-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1 text-[10px] font-semibold text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
                  {u.name}
                </div>
              </div>
            ))}
          </div>
        )}
        <Avatar user={me} size={34} ring className="mr-2" />
        <HeaderButton icon={Printer} onClick={() => window.print()}>Print</HeaderButton>
        <HeaderButton icon={MessageSquare} active={showComments} onClick={() => { setShowComments(!showComments); setShowVersions(false); setShowActivity(false); }}>
          Comments{comments.length > 0 ? ` (${comments.length})` : ""}
        </HeaderButton>
        <HeaderButton icon={History} active={showVersions} onClick={() => { setShowVersions(!showVersions); setShowComments(false); setShowActivity(false); }}>
          History
        </HeaderButton>
        <HeaderButton icon={ActivityIcon} active={showActivity} onClick={() => { setShowActivity(!showActivity); setShowComments(false); setShowVersions(false); }}>
          Activity
        </HeaderButton>
        <HeaderButton icon={Share2} primary onClick={() => setShowShare(true)}>
          {myRole === "owner" ? "Share" : "People"}
        </HeaderButton>
      </EditorHeader>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-gray-200 bg-white px-5 py-2 print:hidden">
          <ToolbarButton title="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}><Undo size={17} /></ToolbarButton>
          <ToolbarButton title="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}><Redo size={17} /></ToolbarButton>
          <Divider />
          <ToolbarButton title="Paragraph" onClick={() => editor.chain().focus().setParagraph().run()} isActive={editor.isActive("paragraph")}><Pilcrow size={17} /></ToolbarButton>
          <ToolbarButton title="Heading 1" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} isActive={editor.isActive("heading", { level: 1 })}><Heading1 size={17} /></ToolbarButton>
          <ToolbarButton title="Heading 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} isActive={editor.isActive("heading", { level: 2 })}><Heading2 size={17} /></ToolbarButton>
          <ToolbarButton title="Heading 3" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} isActive={editor.isActive("heading", { level: 3 })}><Heading3 size={17} /></ToolbarButton>
          <Divider />
          <ToolbarButton title="Bold" onClick={() => editor.chain().focus().toggleBold().run()} isActive={editor.isActive("bold")}><Bold size={17} /></ToolbarButton>
          <ToolbarButton title="Italic" onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive("italic")}><Italic size={17} /></ToolbarButton>
          <ToolbarButton title="Underline" onClick={() => editor.chain().focus().toggleUnderline().run()} isActive={editor.isActive("underline")}><UnderlineIcon size={17} /></ToolbarButton>
          <ToolbarButton title="Strikethrough" onClick={() => editor.chain().focus().toggleStrike().run()} isActive={editor.isActive("strike")}><Strikethrough size={17} /></ToolbarButton>
          <div className="relative">
            <ToolbarButton title="Text color" onClick={() => setMenu(menu === "color" ? null : "color")} isActive={menu === "color"}><Palette size={17} /></ToolbarButton>
            <ColorMenu open={menu === "color"} onClose={() => setMenu(null)} colors={TEXT_COLORS} clearLabel="Default color"
              onPick={(c) => (c ? editor.chain().focus().setColor(c).run() : editor.chain().focus().unsetColor().run())} />
          </div>
          <div className="relative">
            <ToolbarButton title="Highlight" onClick={() => setMenu(menu === "highlight" ? null : "highlight")} isActive={menu === "highlight" || editor.isActive("highlight")}><Highlighter size={17} /></ToolbarButton>
            <ColorMenu open={menu === "highlight"} onClose={() => setMenu(null)} colors={HIGHLIGHTS} clearLabel="Remove highlight"
              onPick={(c) => (c ? editor.chain().focus().setHighlight({ color: c }).run() : editor.chain().focus().unsetHighlight().run())} />
          </div>
          <Divider />
          <ToolbarButton title="Align left" onClick={() => editor.chain().focus().setTextAlign("left").run()} isActive={editor.isActive({ textAlign: "left" })}><AlignLeft size={17} /></ToolbarButton>
          <ToolbarButton title="Align center" onClick={() => editor.chain().focus().setTextAlign("center").run()} isActive={editor.isActive({ textAlign: "center" })}><AlignCenter size={17} /></ToolbarButton>
          <ToolbarButton title="Align right" onClick={() => editor.chain().focus().setTextAlign("right").run()} isActive={editor.isActive({ textAlign: "right" })}><AlignRight size={17} /></ToolbarButton>
          <ToolbarButton title="Justify" onClick={() => editor.chain().focus().setTextAlign("justify").run()} isActive={editor.isActive({ textAlign: "justify" })}><AlignJustify size={17} /></ToolbarButton>
          <Divider />
          <ToolbarButton title="Bullet list" onClick={() => editor.chain().focus().toggleBulletList().run()} isActive={editor.isActive("bulletList")}><List size={17} /></ToolbarButton>
          <ToolbarButton title="Numbered list" onClick={() => editor.chain().focus().toggleOrderedList().run()} isActive={editor.isActive("orderedList")}><ListOrdered size={17} /></ToolbarButton>
          <ToolbarButton title="Checklist" onClick={() => editor.chain().focus().toggleTaskList().run()} isActive={editor.isActive("taskList")}><ListChecks size={17} /></ToolbarButton>
          <Divider />
          <ToolbarButton title="Link" onClick={setLink} isActive={editor.isActive("link")}><LinkIcon size={17} /></ToolbarButton>
          <ToolbarButton title="Image" onClick={addImage}><ImageIcon size={17} /></ToolbarButton>
          <ToolbarButton title="Quote" onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive("blockquote")}><Quote size={17} /></ToolbarButton>
          <ToolbarButton title="Code" onClick={() => editor.chain().focus().toggleCode().run()} isActive={editor.isActive("code")}><Code size={17} /></ToolbarButton>
          <ToolbarButton title="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} isActive={editor.isActive("table")}><TableIcon size={17} /></ToolbarButton>
          <ToolbarButton title="Divider line" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={17} /></ToolbarButton>
          <Divider />
          <ToolbarButton title="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><RemoveFormatting size={17} /></ToolbarButton>
        </div>
      )}

      {canEdit && editor.isActive("table") && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-gray-200 bg-violet-50/60 px-5 py-1.5 text-[11px] font-semibold text-violet-700 print:hidden">
          <span className="mr-1 text-gray-500">Table:</span>
          <button className="rounded-md px-2 py-1 hover:bg-violet-100" onClick={() => editor.chain().focus().addRowAfter().run()}>+ Row</button>
          <button className="rounded-md px-2 py-1 hover:bg-violet-100" onClick={() => editor.chain().focus().addColumnAfter().run()}>+ Column</button>
          <button className="rounded-md px-2 py-1 hover:bg-violet-100" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Header row</button>
          <button className="rounded-md px-2 py-1 text-red-600 hover:bg-red-50" onClick={() => editor.chain().focus().deleteRow().run()}>Delete row</button>
          <button className="rounded-md px-2 py-1 text-red-600 hover:bg-red-50" onClick={() => editor.chain().focus().deleteColumn().run()}>Delete column</button>
          <button className="rounded-md px-2 py-1 text-red-600 hover:bg-red-50" onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</button>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden print:block print:overflow-visible">
        {/* Page */}
        <div className="flex-1 overflow-y-auto px-4 py-8 print:overflow-visible print:p-0">
          <div
            className="editor-page mx-auto min-h-[calc(100%-1rem)] rounded-2xl border border-gray-200 bg-white px-14 py-12 shadow-sm transition-[max-width] print:max-w-none print:border-0 print:p-0 print:shadow-none"
            style={{ maxWidth: pageWidth }}
          >
            {!canEdit && (
              <div className="mb-6 flex items-center gap-2 border-b border-gray-100 pb-3 text-xs font-medium text-gray-500 print:hidden">
                <Eye size={14} className="shrink-0 text-amber-600" />
                You have view-only access. Changes from collaborators appear here live.
              </div>
            )}

            {pageMode === "report" && (
              <div className="mb-8 flex items-baseline justify-between border-b border-gray-200 pb-3">
                <span className="text-xs font-bold uppercase tracking-widest text-pink-500">Report</span>
                <span className="truncate pl-4 text-sm text-gray-500">{title}</span>
              </div>
            )}

            <div className="relative" ref={editorContainerRef}>
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>

        {/* Versions Sidebar */}
        <AnimatePresence>
          {showVersions && (
            <VersionsPanel documentId={id} canEdit={canEdit} onRestored={handleRestored} onClose={() => setShowVersions(false)} />
          )}
        </AnimatePresence>

        {/* Activity Sidebar */}
        <AnimatePresence>
          {showActivity && <ActivityPanel scope="document" id={id} onClose={() => setShowActivity(false)} />}
        </AnimatePresence>

        {/* Comments Sidebar */}
        <AnimatePresence>
          {showComments && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="flex flex-col overflow-hidden border-l border-gray-200 bg-white shadow-xl print:hidden"
            >
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
                <h3 className="text-sm font-bold text-gray-900">
                  Comments ({comments.length})
                </h3>
                <button
                  onClick={() => setShowComments(false)}
                  className="rounded-md p-1 text-gray-400 hover:bg-gray-100"
                >
                  <X size={16} />
                </button>
              </div>

              {canEdit ? (
                <div className="border-b border-gray-100 p-3">
                  {savedSelection && (
                    <div className="mb-2 rounded-md border-l-2 border-violet-400 bg-violet-50 px-2 py-1.5 text-[10px] italic text-gray-600 line-clamp-2">
                      "{savedSelection.text.slice(0, 80)}"
                      {savedSelection.text.length > 80 ? "..." : ""}
                    </div>
                  )}

                  <textarea
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    placeholder="Write your comment..."
                    className="w-full rounded-lg border border-gray-200 p-2 text-xs resize-none outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-500/20"
                    rows={3}
                  />
                  <button
                    onClick={handleAddComment}
                    className="mt-2 w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-700"
                  >
                    Add Comment
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 border-b border-gray-100 bg-amber-50/60 p-3 text-[11px] font-medium text-amber-700">
                  <Eye size={13} className="shrink-0" />
                  View-only access: you can read comments but not add them.
                </div>
              )}

              <div className="flex-1 overflow-y-auto">
                {comments.length === 0 ? (
                  <div className="p-6 text-center">
                    <MessageSquare size={32} className="mx-auto mb-3 text-gray-300" />
                    <p className="text-xs text-gray-500">No comments yet</p>
                    {canEdit && (
                      <p className="mt-1 text-[10px] text-gray-400">
                        Select text in the editor to start a discussion
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 p-3">
                    {comments.map((comment) => (
                      <div
                        key={comment._id}
                        className={`rounded-xl border p-3 ${
                          comment.resolved
                            ? "border-gray-100 bg-gray-50 opacity-70"
                            : "border-violet-100 bg-violet-50/30"
                        }`}
                      >
                        {comment.selection?.text && (
                          <div className="mb-2 border-l-2 border-violet-400 bg-white px-2 py-1 text-[10px] italic text-gray-600">
                            "{comment.selection.text}"
                          </div>
                        )}

                        <div className="mb-1.5 flex items-center gap-1.5">
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-[8px] font-bold text-white">
                            {comment.authorName?.[0]?.toUpperCase()}
                          </div>
                          <span className="text-xs font-semibold text-gray-900">
                            {comment.authorName}
                          </span>
                        </div>

                        <p className="text-xs text-gray-700">{comment.text}</p>

                        {comment.replies?.length > 0 && (
                          <div className="mt-2 space-y-1.5 border-t border-gray-200 pt-2">
                            {comment.replies.map((reply) => (
                              <div key={reply._id} className="pl-2 border-l-2 border-gray-200">
                                <p className="text-[10px] font-semibold text-gray-600">{reply.authorName}</p>
                                <p className="text-[10px] text-gray-500">{reply.text}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {canEdit && (
                          <div className="mt-2 flex items-center gap-2">
                            {!comment.resolved && (
                              <button
                                onClick={() => handleResolveComment(comment._id, true)}
                                className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600 hover:underline"
                              >
                                <Check size={10} /> Resolve
                              </button>
                            )}
                            <button
                              onClick={() => setActiveReplyId(comment._id)}
                              className="text-[10px] font-semibold text-violet-600 hover:underline"
                            >
                              Reply
                            </button>
                            <button
                              onClick={() => handleDeleteComment(comment._id)}
                              className="ml-auto flex items-center gap-1 text-[10px] font-semibold text-red-500 hover:underline"
                            >
                              <Trash2 size={10} /> Delete
                            </button>
                          </div>
                        )}

                        {activeReplyId === comment._id && (
                          <div className="mt-2 flex gap-1">
                            <input
                              type="text"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Reply..."
                              className="flex-1 rounded-md border border-gray-200 px-2 py-1 text-[10px] outline-none focus:border-violet-400"
                              onKeyDown={(e) => e.key === "Enter" && handleReply(comment._id)}
                            />
                            <button
                              onClick={() => handleReply(comment._id)}
                              className="rounded-md bg-violet-600 p-1 text-white hover:bg-violet-700"
                            >
                              <Send size={10} />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <footer className="flex items-center justify-between border-t border-gray-200 bg-white px-5 py-2 text-xs text-gray-500 print:hidden">
        <span>
          {wordCount} {wordCount === 1 ? "word" : "words"} <span className="ml-3">{text.length} characters</span>
        </span>
        <div className="flex items-center gap-1">
          {[
            { id: "standard", label: "Standard", icon: FileText },
            { id: "report", label: "Report", icon: PanelsTopLeft },
            { id: "wide", label: "Wide", icon: Maximize2 },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setPageMode(m.id)}
                aria-pressed={pageMode === m.id}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                  pageMode === m.id ? "bg-violet-50 text-violet-600" : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                <Icon size={13} /> {m.label}
              </button>
            );
          })}
        </div>
      </footer>

      <ShareModal
        documentId={id}
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        onLeft={() => navigate("/documents")}
      />
    </div>
  );
}
