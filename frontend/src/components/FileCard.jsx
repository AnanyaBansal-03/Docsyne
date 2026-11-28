// src/components/FileCard.jsx
// One file in the grid: a small preview, the type, when it changed, who can see it, and quick actions.
import { FileText, Presentation, ClipboardList, Star, Trash2, Pencil, FolderKanban, Users } from "lucide-react";
import { canFavorite, canTrash } from "../utils/roles";
import { timeAgo } from "../utils/timeAgo";

export const TYPE_STYLE = {
  document: { label: "Document", icon: FileText, tile: "bg-blue-50 text-blue-600", bar: "bg-blue-400" },
  report: { label: "Report", icon: ClipboardList, tile: "bg-pink-50 text-pink-500", bar: "bg-pink-400" },
  presentation: { label: "Presentation", icon: Presentation, tile: "bg-sky-50 text-sky-600", bar: "bg-sky-400" },
};

export const openPath = (doc) => (doc.type === "presentation" ? `/presentation/${doc._id}` : `/doc/${doc._id}`);

export const sharingLabel = (doc) => {
  if (doc.myRole && doc.myRole !== "owner") return "Shared with you";
  const shared = (doc.collaborators && doc.collaborators.length > 0) || (doc.workspaceId && !doc.restricted);
  return shared ? "Shared" : "Only you";
};

export default function FileCard({ doc, onOpen, onFavorite, onTrash }) {
  const style = TYPE_STYLE[doc.type] || TYPE_STYLE.document;
  const Icon = style.icon;
  const label = sharingLabel(doc);

  return (
    <div
      onClick={() => onOpen(doc)}
      className="group flex cursor-pointer flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/5"
    >
      {/* Mini preview */}
      <div className="mb-4 rounded-xl bg-gray-50 p-4">
        <div className={`mb-3 h-2 w-2/5 rounded-full ${style.bar}`} />
        <div className="mb-2 h-1.5 w-full rounded-full bg-gray-200" />
        <div className="mb-2 h-1.5 w-3/4 rounded-full bg-gray-200" />
        <div className="h-1.5 w-1/2 rounded-full bg-gray-200" />
      </div>

      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.tile}`}>
          <Icon size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-gray-900">{doc.title}</p>
          <p className="truncate text-xs text-gray-500">
            {style.label} · {timeAgo(doc.updatedAt)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="flex min-w-0 items-center gap-1 truncate text-xs text-gray-500">
          {doc.workspaceId?.name ? (
            <>
              <FolderKanban size={12} className="shrink-0" />
              <span className="truncate">{doc.workspaceId.name}</span>
            </>
          ) : label !== "Only you" ? (
            <>
              <Users size={12} className="shrink-0" /> {label}
            </>
          ) : (
            label
          )}
        </span>
        <div className="flex items-center gap-0.5 text-gray-400">
          <button
            title="Open"
            onClick={(e) => { e.stopPropagation(); onOpen(doc); }}
            className="rounded-md p-1.5 transition hover:bg-gray-100 hover:text-gray-700"
          >
            <Pencil size={15} />
          </button>
          {canFavorite(doc) && onFavorite && (
            <button
              title={doc.isFavorite ? "Remove from favorites" : "Add to favorites"}
              onClick={(e) => onFavorite(e, doc)}
              className={`rounded-md p-1.5 transition hover:bg-gray-100 ${doc.isFavorite ? "text-amber-400" : "hover:text-gray-700"}`}
            >
              <Star size={15} fill={doc.isFavorite ? "currentColor" : "none"} />
            </button>
          )}
          {canTrash(doc) && onTrash && (
            <button
              title="Move to trash"
              onClick={(e) => onTrash(e, doc._id)}
              className="rounded-md p-1.5 transition hover:bg-red-50 hover:text-red-500"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
