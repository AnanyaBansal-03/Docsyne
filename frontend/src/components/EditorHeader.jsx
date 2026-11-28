// src/components/EditorHeader.jsx
// The top bar shared by the document, report and presentation editors.
import { ArrowLeft, Star, Eye, FolderKanban } from "lucide-react";
import { TYPE_STYLE } from "./FileCard";

export function HeaderButton({ onClick, active, icon: Icon, children, primary, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
        primary
          ? "bg-violet-600 text-white shadow-sm hover:bg-violet-700"
          : active
          ? "bg-violet-50 text-violet-600"
          : "text-gray-700 hover:bg-gray-100"
      } ${!primary && !active ? "border border-transparent" : ""}`}
    >
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

const STATUS = {
  synced: { dot: "bg-emerald-500", text: "Synced" },
  saving: { dot: "bg-amber-400", text: "Saving..." },
  offline: { dot: "bg-red-500", text: "Offline, reconnecting..." },
};

export default function EditorHeader({
  type,
  title,
  onTitleChange,
  readOnly,
  onBack,
  isFavorite,
  onToggleFavorite,
  status,
  workspace,
  onOpenWorkspace,
  viewOnly,
  children,
}) {
  const style = TYPE_STYLE[type] || TYPE_STYLE.document;
  const Icon = style.icon;
  const st = STATUS[status];

  return (
    <header className="flex items-center justify-between gap-4 border-b border-gray-200 bg-white px-5 py-3 print:hidden">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button onClick={onBack} aria-label="Back" className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900">
          <ArrowLeft size={18} />
        </button>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.tile}`}>
          <Icon size={20} />
        </div>
        <input
          value={title}
          onChange={onTitleChange}
          readOnly={readOnly}
          placeholder={`Untitled ${style.label.toLowerCase()}`}
          aria-label="Title"
          className="min-w-0 max-w-md flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-lg font-bold text-gray-900 outline-none transition hover:border-gray-200 focus:border-violet-400 read-only:hover:border-transparent"
        />
        {onToggleFavorite && (
          <button
            onClick={onToggleFavorite}
            aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
            className={`rounded-lg p-2 transition hover:bg-gray-100 ${isFavorite ? "text-amber-400" : "text-gray-400 hover:text-gray-700"}`}
          >
            <Star size={18} fill={isFavorite ? "currentColor" : "none"} />
          </button>
        )}
        <span className="hidden rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600 sm:inline">{style.label}</span>
        {st && (
          <span className="hidden items-center gap-1.5 text-sm text-gray-500 md:flex">
            <span className={`h-2 w-2 rounded-full ${st.dot}`} />
            {st.text}
          </span>
        )}
        {workspace?.name && (
          <span
            onClick={onOpenWorkspace}
            className={`hidden cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r ${workspace.color || "from-violet-600 to-fuchsia-600"} px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 lg:flex`}
          >
            <FolderKanban size={12} /> {workspace.name}
          </span>
        )}
        {viewOnly && (
          <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            <Eye size={12} /> View only
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </header>
  );
}
