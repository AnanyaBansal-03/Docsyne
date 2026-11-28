// src/pages/Dashboard.jsx
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Plus, FileText, Presentation, ClipboardList, Loader2, FolderOpen, Users, Star, LayoutGrid, List } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API from "../api/axios";
import FileCard, { TYPE_STYLE, openPath, sharingLabel } from "../components/FileCard";
import { timeAgo } from "../utils/timeAgo";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "document", label: "Documents" },
  { id: "report", label: "Reports" },
  { id: "presentation", label: "Presentations" },
];

const CREATE = [
  { type: "document", icon: FileText, title: "New document", desc: "Notes, docs and write-ups", tile: "bg-blue-50 text-blue-600" },
  { type: "report", icon: ClipboardList, title: "New report", desc: "Project and academic reports", tile: "bg-pink-50 text-pink-500" },
  { type: "presentation", icon: Presentation, title: "New presentation", desc: "Slides and pitch decks", tile: "bg-sky-50 text-sky-600" },
];

export default function Dashboard() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState("grid");
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get("search") || "";

  useEffect(() => {
    const fetchRecent = async () => {
      try {
        const res = await API.get("/documents");
        setDocs(res.data);
      } catch (error) {
        console.error("Failed to load recent docs", error);
      } finally {
        setLoading(false);
      }
    };
    fetchRecent();
  }, []);

  const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";  // afternoon ends at 5 PM
  return "Good evening";                    // evening starts at 5 PM
};

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric",
  });

  const toggleFavorite = async (e, doc) => {
    e.stopPropagation();
    try {
      await API.patch(`/documents/${doc._id}`, { isFavorite: !doc.isFavorite });
      setDocs((prev) => prev.map((d) => (d._id === doc._id ? { ...d, isFavorite: !d.isFavorite } : d)));
    } catch (error) {
      console.error(error);
    }
  };

  const trash = async (e, id) => {
    e.stopPropagation();
    if (!window.confirm("Move to trash?")) return;
    try {
      await API.patch(`/documents/${id}`, { isTrashed: true });
      setDocs((prev) => prev.filter((d) => d._id !== id));
    } catch (error) {
      console.error(error);
    }
  };

  const stats = [
    { label: "Total files", value: docs.length, icon: FolderOpen },
    { label: "Shared with team", value: docs.filter((d) => sharingLabel(d) !== "Only you").length, icon: Users },
    { label: "Favorites", value: docs.filter((d) => d.isFavorite).length, icon: Star },
  ];

  const recent = docs
    .filter((d) => filter === "all" || d.type === filter)
    .filter((d) => d.title.toLowerCase().includes(searchQuery.toLowerCase()))
    .slice(0, 9);

  return (
    <div className="mx-auto max-w-5xl p-8">
      {/* Header */}
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            {getGreeting()}, <span className="text-violet-600">{user.name?.split(" ")[0] || "User"}</span> 👋
          </h1>
          <p className="mt-1 text-sm font-medium text-gray-500">
            {today} · What are we creating today?
          </p>
        </div>
        <motion.button whileHover={{ scale: 1.03, y: -1 }} whileTap={{ scale: 0.97 }} onClick={() => navigate("/documents")} className="flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-700">
          <Plus size={16} /> Create new
        </motion.button>
      </div>

      {/* Spotlight Banner */}
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="relative mb-10 overflow-hidden rounded-3xl border border-white/60 bg-[#faf9f6] p-8 shadow-xl">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-violet-300/30 blur-3xl" />
          <div className="absolute top-40 right-0 h-96 w-96 rounded-full bg-emerald-300/30 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-96 w-96 rounded-full bg-blue-300/30 blur-3xl" />
        </div>
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-700 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-600"></span>
              Spotlight
            </span>
            <h2 className="mt-4 text-3xl font-bold leading-tight text-gray-900 md:text-4xl">
              Pick up where you<br />left off, {user.name?.split(" ")[0]}.
            </h2>
            <p className="mt-3 max-w-md text-sm font-medium text-gray-600">
              Your team has been busy. Jump into the latest document and keep the momentum going.
            </p>
          </div>
          <div className="w-full shrink-0 rounded-xl border border-gray-200 bg-white/80 p-3 shadow-md backdrop-blur-sm md:w-72">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
              <div className="flex gap-1">
                <div className="h-2 w-2 rounded-full bg-gray-300" />
                <div className="h-2 w-2 rounded-full bg-gray-300" />
                <div className="h-2 w-2 rounded-full bg-gray-300" />
              </div>
              <span className="text-[10px] font-medium text-gray-400">project-q3.docsyne</span>
            </div>
            <p className="mt-2 text-xs font-mono text-gray-600">
              <span className="text-violet-600 font-bold"># Project Proposal</span><br />
              The new design system will focus on...
              <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-violet-600 align-middle" />
            </p>
          </div>
        </div>
      </motion.div>

      {/* Create cards */}
      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {CREATE.map((item) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.type}
              whileHover={{ y: -2 }}
              onClick={() => navigate("/documents", { state: { openCreate: true, type: item.type } })}
              className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-violet-300 hover:shadow-md"
            >
              <div className={`flex h-14 w-14 items-center justify-center rounded-xl ${item.tile}`}>
                <Icon size={24} />
              </div>
              <div>
                <p className="text-lg font-bold text-gray-900">{item.title}</p>
                <p className="text-sm text-gray-500">{item.desc}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div>
                <p className="text-sm text-gray-500">{s.label}</p>
                <p className="mt-1 text-3xl font-extrabold text-gray-900">{s.value}</p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-50 text-gray-500">
                <Icon size={22} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent files */}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-extrabold text-gray-900">
          {searchQuery ? `Results for "${searchQuery}"` : "Recent files"}
        </h2>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                  filter === f.id ? "bg-violet-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1">
            <button aria-label="Grid view" onClick={() => setView("grid")} className={`rounded-lg p-2 transition ${view === "grid" ? "bg-violet-600 text-white" : "text-gray-400 hover:text-gray-700"}`}>
              <LayoutGrid size={16} />
            </button>
            <button aria-label="List view" onClick={() => setView("list")} className={`rounded-lg p-2 transition ${view === "list" ? "bg-violet-600 text-white" : "text-gray-400 hover:text-gray-700"}`}>
              <List size={16} />
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-16"><Loader2 className="animate-spin text-violet-600" size={28} /></div>
      )}

      {!loading && recent.length === 0 && (
        <div className="mt-6 rounded-2xl border-2 border-dashed border-gray-200 bg-white py-14 text-center text-sm text-gray-500">
          {searchQuery ? `No files match "${searchQuery}"` : "Nothing here yet. Create your first file above."}
        </div>
      )}

      {!loading && recent.length > 0 && view === "grid" && (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {recent.map((doc) => (
            <FileCard key={doc._id} doc={doc} onOpen={(d) => navigate(openPath(d))} onFavorite={toggleFavorite} onTrash={trash} />
          ))}
        </div>
      )}

      {!loading && recent.length > 0 && view === "list" && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          {recent.map((doc) => {
            const style = TYPE_STYLE[doc.type] || TYPE_STYLE.document;
            const Icon = style.icon;
            return (
              <button
                key={doc._id}
                onClick={() => navigate(openPath(doc))}
                className="flex w-full items-center gap-4 border-b border-gray-100 px-5 py-3.5 text-left transition last:border-0 hover:bg-gray-50"
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${style.tile}`}><Icon size={18} /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-gray-900">{doc.title}</p>
                  <p className="text-xs text-gray-500">{style.label} · {timeAgo(doc.updatedAt)}</p>
                </div>
                <span className="hidden text-xs text-gray-500 sm:block">{doc.workspaceId?.name || sharingLabel(doc)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
