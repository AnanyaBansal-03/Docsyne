// src/components/ShareModal.jsx
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, UserPlus, Loader2, Crown, LogOut, FolderKanban, Lock } from "lucide-react";
import API from "../api/axios";

const ROLE_LABEL = { editor: "Can edit", viewer: "Can view" };

const Avatar = ({ name }) => (
  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm font-bold text-white shadow-sm">
    {name?.[0]?.toUpperCase() || "?"}
  </div>
);

export default function ShareModal({ documentId, isOpen, onClose, onLeft }) {
  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");

  const [info, setInfo] = useState(null); // { owner, collaborators, myRole }
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isOwner = info?.myRole === "owner";

  // Load the people list every time the dialog opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setNotice("");
    API.get(`/documents/${documentId}/share`)
      .then((res) => !cancelled && setInfo(res.data))
      .catch((err) => !cancelled && setError(err.response?.data?.message || "Couldn't load sharing details"))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [isOpen, documentId]);

  const handleUnblock = async (userId) => {
    setError("");
    setNotice("");
    try {
      await API.delete(`/documents/${documentId}/blocked/${userId}`);
      setInfo((prev) => ({ ...prev, blocked: prev.blocked.filter((b) => b._id !== userId) }));
      setNotice("Unblocked: they can open this again through the workspace");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't unblock");
    }
  };

  const handleToggleRestricted = async () => {
    const next = !info.restricted;
    setError("");
    setNotice("");
    try {
      await API.patch(`/documents/${documentId}/restricted`, { restricted: next });
      setInfo((prev) => ({ ...prev, restricted: next }));
      setNotice(next ? "Restricted: only the people above can open this" : "Restriction removed");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't change this setting");
    }
  };

  const setCollaborators = (collaborators) => setInfo((prev) => ({ ...prev, collaborators }));

  const handleShare = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await API.post(`/documents/${documentId}/share`, { email: email.trim(), role });
      setCollaborators(res.data);
      setNotice(`Shared with ${email.trim()}`);
      setEmail("");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't share the document");
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    setError("");
    setNotice("");
    try {
      const res = await API.patch(`/documents/${documentId}/share/${userId}`, { role: newRole });
      setCollaborators(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't change the role");
    }
  };

  const handleRemove = async (userId, isSelf) => {
    const question = isSelf
      ? "Leave this document? You'll lose access unless it's shared with you again."
      : info?.workspaceName
        ? "Remove this person from the document? They'll be blocked from it even though they're in the workspace."
        : "Remove this person's access?";
    if (!window.confirm(question)) return;
    setError("");
    setNotice("");
    try {
      const res = await API.delete(`/documents/${documentId}/share/${userId}`);
      setCollaborators(res.data);
      if (isSelf && onLeft) onLeft();
      if (!isSelf) {
        // the owner removing a workspace member also blocks them: reload the list
        const fresh = await API.get(`/documents/${documentId}/share`);
        setInfo(fresh.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't remove access");
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Share</h2>
                <p className="text-xs text-gray-500">
                  {isOwner ? "Choose who can open this and what they can do." : "People with access to this document."}
                </p>
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
              {/* Invite form (owner only) */}
              {isOwner && (
                <form onSubmit={handleShare} className="mb-5">
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Add people by email"
                      className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/10"
                    />
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs font-semibold text-gray-700 outline-none focus:border-violet-400"
                    >
                      <option value="editor">Can edit</option>
                      <option value="viewer">Can view</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-60"
                  >
                    {busy ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
                    Share
                  </button>
                  <p className="mt-2 text-[11px] text-gray-400">They need a Docsyne account with that email.</p>
                </form>
              )}

              {error && (
                <div className="mb-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{error}</div>
              )}
              {notice && (
                <div className="mb-4 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">{notice}</div>
              )}

              {/* People */}
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="animate-spin text-violet-600" size={26} />
                </div>
              ) : (
                info && (
                  <div>
                    <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">People with access</h3>
                    <ul className="space-y-1">
                      {/* Owner */}
                      <li className="flex items-center gap-3 rounded-lg px-2 py-2">
                        <Avatar name={info.owner?.name} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {info.owner?.name}
                            {info.owner?._id === currentUser.id && <span className="font-normal text-gray-400"> (you)</span>}
                          </p>
                          <p className="truncate text-xs text-gray-500">{info.owner?.email}</p>
                        </div>
                        <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                          <Crown size={11} /> Owner
                        </span>
                      </li>

                      {/* Collaborators */}
                      {info.collaborators.map((c) => {
                        const uid = c.user?._id;
                        const isSelf = uid === currentUser.id;
                        return (
                          <li key={c._id || uid} className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-gray-50">
                            <Avatar name={c.user?.name} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-gray-900">
                                {c.user?.name}
                                {isSelf && <span className="font-normal text-gray-400"> (you)</span>}
                              </p>
                              <p className="truncate text-xs text-gray-500">{c.user?.email}</p>
                            </div>

                            {isOwner ? (
                              <div className="flex items-center gap-1">
                                <select
                                  value={c.role}
                                  onChange={(e) => handleRoleChange(uid, e.target.value)}
                                  className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-semibold text-gray-700 outline-none focus:border-violet-400"
                                >
                                  <option value="editor">Can edit</option>
                                  <option value="viewer">Can view</option>
                                </select>
                                <button
                                  onClick={() => handleRemove(uid, false)}
                                  title="Remove access"
                                  className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-500"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-bold text-gray-600">
                                  {ROLE_LABEL[c.role]}
                                </span>
                                {isSelf && (
                                  <button
                                    onClick={() => handleRemove(uid, true)}
                                    title="Leave this document"
                                    className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-500"
                                  >
                                    <LogOut size={14} />
                                  </button>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    {info.collaborators.length === 0 && (
                      <p className="mt-3 rounded-lg bg-gray-50 px-3 py-3 text-center text-xs text-gray-500">
                        Only the owner has direct access so far.
                      </p>
                    )}

                    {isOwner && info.blocked?.length > 0 && (
                      <div className="mt-4">
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">Blocked from this document</p>
                        <ul className="space-y-1">
                          {info.blocked.map((b) => (
                            <li key={b._id} className="flex items-center justify-between rounded-lg bg-red-50 px-3 py-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-gray-800">{b.name}</p>
                                <p className="truncate text-xs text-gray-500">{b.email}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleUnblock(b._id)}
                                className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
                              >
                                Unblock
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {info.workspaceName && (
                      <div className="mt-4 rounded-lg bg-violet-50 px-3 py-2.5 text-xs text-violet-700">
                        <div className="flex items-start gap-2">
                          {info.restricted ? <Lock size={14} className="mt-0.5 shrink-0" /> : <FolderKanban size={14} className="mt-0.5 shrink-0" />}
                          <span>
                            {info.restricted ? (
                              <>Restricted: members of <strong>{info.workspaceName}</strong> can't open this unless they're listed above.</>
                            ) : (
                              <>Members of <strong>{info.workspaceName}</strong> can also open this, based on their role in that workspace.</>
                            )}
                          </span>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={handleToggleRestricted}
                            className="mt-2 w-full rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 shadow-sm ring-1 ring-violet-200 transition hover:bg-violet-100"
                          >
                            {info.restricted ? "Remove restriction" : "Restrict to people listed above"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
