// src/components/layout/SearchBox.jsx
// Header search: type to see matching documents and workspaces in a dropdown.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, Loader2, FileText, FileSpreadsheet, Presentation, FolderKanban } from "lucide-react";
import API from "../../api/axios";

const TYPE_ICON = { document: FileText, report: FileSpreadsheet, presentation: Presentation };
const TYPE_LABEL = { document: "Document", report: "Report", presentation: "Presentation" };

// Bold the part of the title that matches what was typed
const Highlight = ({ text, query }) => {
  const q = query.trim();
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i === -1) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-violet-100 px-0.5 text-violet-800">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
};

const timeAgo = (date) => {
  const mins = Math.round((Date.now() - new Date(date)) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString();
};

export default function SearchBox() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState({ documents: [], workspaces: [] });
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(""); // the query the shown results belong to
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);

  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const requestId = useRef(0);

  // One flat list, so arrow keys can move through documents and workspaces
  const items = useMemo(
    () => [
      ...results.documents.map((d) => ({ kind: "doc", data: d })),
      ...results.workspaces.map((w) => ({ kind: "workspace", data: w })),
    ],
    [results]
  );

  // Search 250ms after the person stops typing
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      requestId.current++;
      setResults({ documents: [], workspaces: [] });
      setSearched("");
      setLoading(false);
      setFailed(false);
      return;
    }
    setLoading(true);
    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      try {
        const res = await API.get("/search", { params: { q } });
        if (id !== requestId.current) return; // a newer search replaced this one
        setResults(res.data);
        setSearched(q);
        setActive(0);
        setFailed(false);
      } catch {
        if (id === requestId.current) setFailed(true);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  // Close when clicking elsewhere
  useEffect(() => {
    const onClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Ctrl/Cmd + K focuses the search from anywhere
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (item) => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    if (item.kind === "workspace") navigate(`/documents?workspace=${item.data._id}`);
    else navigate(item.data.type === "presentation" ? `/presentation/${item.data._id}` : `/doc/${item.data._id}`);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      if (items.length) setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length) setActive((a) => (a - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      if (items[active]) {
        e.preventDefault();
        go(items[active]);
      }
    }
  };

  const showPanel = open && query.trim().length > 0;
  const nothingFound = !loading && !failed && searched === query.trim() && items.length === 0;

  const row = (item, index) => {
    const isActive = index === active;
    const base = `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${
      isActive ? "bg-violet-50" : "hover:bg-gray-50"
    }`;
    if (item.kind === "workspace") {
      const w = item.data;
      return (
        <button key={`w-${w._id}`} type="button" role="option" aria-selected={isActive} className={base}
          onMouseEnter={() => setActive(index)} onClick={() => go(item)}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: w.color || "#7c3aed" }}>
            <FolderKanban size={15} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-gray-800"><Highlight text={w.name} query={searched} /></span>
            <span className="block text-[11px] text-gray-400">Workspace</span>
          </span>
        </button>
      );
    }
    const d = item.data;
    const Icon = TYPE_ICON[d.type] || FileText;
    return (
      <button key={`d-${d._id}`} type="button" role="option" aria-selected={isActive} className={base}
        onMouseEnter={() => setActive(index)} onClick={() => go(item)}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
          <Icon size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-800"><Highlight text={d.title} query={searched} /></span>
          <span className="block truncate text-[11px] text-gray-400">
            {TYPE_LABEL[d.type] || "Document"}
            {d.workspace ? ` · ${d.workspace.name}` : ""} · {timeAgo(d.updatedAt)}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="relative w-96 max-w-full" ref={wrapRef}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search documents and workspaces..."
        role="combobox"
        aria-expanded={showPanel}
        aria-autocomplete="list"
        className="w-full rounded-xl border border-gray-200/60 bg-white/50 py-2 pl-9 pr-16 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-500/10"
      />
      <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
        {loading ? (
          <Loader2 size={14} className="animate-spin text-gray-400" />
        ) : query ? (
          <button type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Clear search"
            className="rounded p-0.5 text-gray-400 hover:text-gray-600">
            <X size={14} />
          </button>
        ) : (
          <kbd className="hidden rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-gray-400 sm:block">Ctrl K</kbd>
        )}
      </div>

      {showPanel && (
        <div role="listbox" className="absolute left-0 right-0 top-full z-[999] mt-2 max-h-[26rem] overflow-y-auto rounded-xl border border-gray-100 bg-white p-2 shadow-2xl">
          {failed && <p className="px-3 py-6 text-center text-xs text-red-500">Couldn't search right now. Try again.</p>}

          {!failed && results.documents.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">Documents</p>
              {results.documents.map((d, i) => row({ kind: "doc", data: d }, i))}
            </>
          )}

          {!failed && results.workspaces.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wide text-gray-400">Workspaces</p>
              {results.workspaces.map((w, i) => row({ kind: "workspace", data: w }, results.documents.length + i))}
            </>
          )}

          {nothingFound && (
            <div className="px-3 py-8 text-center">
              <Search size={22} className="mx-auto mb-2 text-gray-300" />
              <p className="text-sm font-semibold text-gray-700">No results for "{query.trim()}"</p>
              <p className="mt-1 text-xs text-gray-400">Check the spelling or try a shorter word.</p>
            </div>
          )}

          {!failed && !nothingFound && items.length === 0 && loading && (
            <p className="px-3 py-6 text-center text-xs text-gray-400">Searching...</p>
          )}
        </div>
      )}
    </div>
  );
}
