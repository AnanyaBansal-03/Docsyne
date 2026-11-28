// src/components/ActivityPanel.jsx
// "Who did what": a feed for one document (sidebar) or a whole workspace (page section).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { X, Loader2, Activity as ActivityIcon } from "lucide-react";
import API from "../api/axios";
import Avatar from "./Avatar";
import { timeAgo } from "../utils/timeAgo";

const SENTENCES = {
  created: (a) => `created this ${a.documentType === "presentation" ? "presentation" : "document"}${a.detail ? ` ${a.detail}` : ""}`,
  edited: () => "edited the content",
  renamed: (a) => `renamed it ${a.detail}`,
  commented: (a) => `commented: “${a.detail}”`,
  version_saved: () => "saved a version",
  version_restored: (a) => `restored ${a.detail || "an earlier version"}`,
  shared: (a) => `shared it with ${a.detail}`,
  role_changed: (a) => `changed ${a.detail}`,
  unshared: (a) => `removed ${a.detail || "someone"} from it`,
  left: () => "left this document",
  restricted: () => "restricted access to invited people only",
  unrestricted: () => "opened it up to workspace members again",
  unblocked: (a) => `unblocked ${a.detail || "someone"}`,
  trashed: () => "moved it to trash",
  restored: () => "restored it from trash",
  deleted: () => "deleted it permanently",
  workspace_created: (a) => `created the workspace ${a.detail}`,
  member_added: (a) => `added ${a.detail} to the workspace`,
  member_removed: (a) => `removed ${a.detail || "someone"} from the workspace`,
};

export const describeActivity = (a) => (SENTENCES[a.type] ? SENTENCES[a.type](a) : a.type);

const dayLabel = (iso) => {
  const d = new Date(iso);
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(d)) / 86400000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

// props: scope "document" | "workspace", id, onClose (sidebar mode only)
export default function ActivityPanel({ scope = "document", id, onClose }) {
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const base = scope === "workspace" ? `/workspaces/${id}/activity` : `/documents/${id}/activity`;

  // Newest page; also used to refresh while the panel is open
  const refresh = useCallback(async () => {
    try {
      const res = await API.get(base);
      setItems((prev) => {
        // keep older pages the person already loaded
        const seen = new Set(res.data.items.map((i) => i._id));
        const oldest = res.data.items[res.data.items.length - 1];
        const older = oldest ? prev.filter((p) => !seen.has(p._id) && new Date(p.createdAt) < new Date(oldest.createdAt)) : [];
        return [...res.data.items, ...older];
      });
      setHasMore((h) => (h && items.length > res.data.items.length ? h : res.data.hasMore));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  useEffect(() => {
    setItems([]);
    setLoading(true);
    refresh();
    const timer = setInterval(refresh, 20000);
    return () => clearInterval(timer);
  }, [refresh]);

  const loadMore = async () => {
    if (items.length === 0) return;
    setLoadingMore(true);
    try {
      const before = items[items.length - 1].createdAt;
      const res = await API.get(base, { params: { before } });
      setItems((prev) => [...prev, ...res.data.items]);
      setHasMore(res.data.hasMore);
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const groups = [];
  for (const a of items) {
    const label = dayLabel(a.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(a);
    else groups.push({ label, items: [a] });
  }

  const body = (
    <div className="flex-1 overflow-y-auto">
      {loading ? (
        <div className="flex justify-center p-6">
          <Loader2 size={20} className="animate-spin text-gray-400" />
        </div>
      ) : items.length === 0 ? (
        <div className="p-6 text-center">
          <ActivityIcon size={32} className="mx-auto mb-3 text-gray-300" />
          <p className="text-xs text-gray-500">{error ? "Couldn't load activity" : "No activity yet"}</p>
          {!error && <p className="mt-1 text-[10px] text-gray-400">Edits, comments, sharing and versions show up here</p>}
        </div>
      ) : (
        <div className="px-4 pb-4">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="sticky top-0 bg-white py-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">{g.label}</p>
              <ul className="space-y-3">
                {g.items.map((a) => (
                  <li key={a._id} className="flex gap-2.5" data-testid="activity-item">
                    <Avatar user={{ name: a.actorName }} size={26} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-snug text-gray-700">
                        <span className="font-semibold text-gray-900">{a.actorName}</span> {describeActivity(a)}
                      </p>
                      {scope === "workspace" && a.documentTitle && (
                        <p className="mt-0.5 truncate text-[11px]">
                          {a.documentId ? (
                            <Link
                              to={a.documentType === "presentation" ? `/presentation/${a.documentId}` : `/doc/${a.documentId}`}
                              className="font-medium text-violet-600 hover:underline"
                            >
                              {a.documentTitle}
                            </Link>
                          ) : (
                            <span className="text-gray-500">{a.documentTitle}</span>
                          )}
                        </p>
                      )}
                      <p className="mt-0.5 text-[10px] text-gray-400">{timeAgo(a.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {hasMore && (
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="mt-4 w-full rounded-lg border border-gray-200 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-60"
            >
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (scope === "workspace") return body;

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 340, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      className="flex flex-col overflow-hidden border-l border-gray-200 bg-white shadow-xl print:hidden"
    >
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h3 className="text-sm font-bold text-gray-900">Activity</h3>
        <button onClick={onClose} className="rounded-md p-1 text-gray-400 hover:bg-gray-100" aria-label="Close activity">
          <X size={16} />
        </button>
      </div>
      {body}
    </motion.aside>
  );
}
