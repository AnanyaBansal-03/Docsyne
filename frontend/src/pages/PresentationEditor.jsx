// src/pages/PresentationEditor.jsx
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Loader2, Plus, Trash2, Share2, Play, Copy, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  ImageIcon, StickyNote, List, X, History, Activity as ActivityIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import API from "../api/axios";
import { goBack } from "../utils/goBack";
import ShareModal from "../components/ShareModal";
import SlideView from "../components/slides/SlideView";
import PresentMode from "../components/slides/PresentMode";
import EditorHeader, { HeaderButton } from "../components/EditorHeader";
import Avatar, { useCurrentUser } from "../components/Avatar";
import VersionsPanel from "../components/VersionsPanel";
import ActivityPanel from "../components/ActivityPanel";
import { LAYOUTS, THEMES, newSlide, normalizeSlides, toggleBullets } from "../utils/slides";

const IconButton = ({ title, onClick, disabled, children, danger }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onClick={onClick}
    disabled={disabled}
    className={`rounded-lg p-2 transition disabled:cursor-not-allowed disabled:opacity-30 ${
      danger ? "text-gray-500 hover:bg-red-50 hover:text-red-500" : "text-gray-500 hover:bg-gray-100 hover:text-gray-900"
    }`}
  >
    {children}
  </button>
);

export default function PresentationEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useCurrentUser();
  const [title, setTitle] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [slides, setSlides] = useState([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false); // only save after a real change
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [panel, setPanel] = useState(null); // "history" | "activity" | null

  // Sharing / roles: "owner" | "editor" | "viewer"
  const [myRole, setMyRole] = useState(null);
  const [showShare, setShowShare] = useState(false);
  const canEdit = myRole === "owner" || myRole === "editor";

  // Fetch document
  useEffect(() => {
    const fetchDoc = async () => {
      try {
        const res = await API.get(`/documents/${id}`);
        setTitle(res.data.title);
        setIsFavorite(!!res.data.isFavorite);
        setWorkspace(res.data.workspaceId || null);
        const loaded = normalizeSlides(res.data.slides);
        setSlides(loaded.length > 0 ? loaded : [newSlide("title")]);
        setMyRole(res.data.myRole || "viewer");
      } catch {
        alert("Failed to load presentation");
        navigate("/documents");
      } finally {
        setLoading(false);
      }
    };
    fetchDoc();
  }, [id, navigate]);

  // Save to backend (debounced). Viewers never save.
  useEffect(() => {
    if (loading || !dirty || slides.length === 0 || !canEdit) return;

    setSaving(true);
    const timeout = setTimeout(async () => {
      try {
        await API.patch(`/documents/${id}`, { slides });
        setSaving(false);
        setDirty(false);
      } catch (err) {
        console.error(err);
      }
    }, 800);
    return () => clearTimeout(timeout);
  }, [slides, dirty, id, loading, canEdit]);

  // After "Restore" in History: load the restored slides and title from the server
  const handleRestored = async () => {
    const res = await API.get(`/documents/${id}`);
    setTitle(res.data.title);
    const loaded = normalizeSlides(res.data.slides);
    setSlides(loaded.length > 0 ? loaded : [newSlide("title")]);
    setActiveSlide(0);
    setDirty(false); // these slides came from the server, nothing to save
  };

  // Every change goes through here so the autosave knows something changed
  const changeSlides = (next) => {
    setSlides(next);
    setDirty(true);
  };

  const addSlide = (layout) => {
    const current = slides[activeSlide];
    // New slides keep the look of the slide before them
    const theme = current ? { bg: current.bg, color: current.color } : THEMES[0];
    const slide = { ...newSlide(layout, theme), bg: theme.bg, color: theme.color };
    const next = [...slides.slice(0, activeSlide + 1), slide, ...slides.slice(activeSlide + 1)];
    changeSlides(next);
    setActiveSlide(activeSlide + 1);
    setShowAddMenu(false);
  };

  const duplicateSlide = (index) => {
    const copy = { ...slides[index], id: `${Date.now()}-copy` };
    changeSlides([...slides.slice(0, index + 1), copy, ...slides.slice(index + 1)]);
    setActiveSlide(index + 1);
  };

  const deleteSlide = (index) => {
    if (slides.length === 1) return alert("At least one slide is required");
    changeSlides(slides.filter((_, i) => i !== index));
    setActiveSlide(Math.max(0, index - 1));
  };

  const moveSlide = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    [next[index], next[target]] = [next[target], next[index]];
    changeSlides(next);
    setActiveSlide(target);
  };

  const updateSlide = (index, slide) => changeSlides(slides.map((s, i) => (i === index ? slide : s)));

  const updateTitle = async (e) => {
    if (!canEdit) return;
    const newTitle = e.target.value;
    setTitle(newTitle);
    try {
      await API.patch(`/documents/${id}`, { title: newTitle });
    } catch (err) {
      console.error(err);
    }
  };

  const toggleFavorite = async () => {
    const next = !isFavorite;
    setIsFavorite(next);
    try {
      await API.patch(`/documents/${id}`, { isFavorite: next });
    } catch {
      setIsFavorite(!next);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#faf9f6]">
        <Loader2 className="animate-spin text-violet-600" size={40} />
      </div>
    );
  }

  const currentSlide = slides[activeSlide];
  const layoutLabel = LAYOUTS.find((l) => l.id === currentSlide.layout)?.label || "";

  const setImage = () => {
    if (currentSlide.image) return updateSlide(activeSlide, { ...currentSlide, image: "" });
    const url = window.prompt("Image address (a web link to the picture)");
    if (url && url.trim()) updateSlide(activeSlide, { ...currentSlide, image: url.trim() });
  };

  return (
    <div className="flex h-screen flex-col bg-[#faf9f6]">
      <EditorHeader
        type="presentation"
        title={title}
        onTitleChange={updateTitle}
        readOnly={!canEdit}
        onBack={() => goBack(navigate)}
        isFavorite={isFavorite}
        onToggleFavorite={canEdit ? toggleFavorite : null}
        status={saving ? "saving" : "synced"}
        workspace={workspace}
        onOpenWorkspace={() => navigate(`/workspace/${workspace._id}`)}
        viewOnly={!canEdit}
      >
        <Avatar user={me} size={34} ring className="mr-2" />
        <HeaderButton icon={Play} onClick={() => setPresenting(true)}>Present</HeaderButton>
        <HeaderButton icon={History} active={panel === "history"} onClick={() => setPanel(panel === "history" ? null : "history")}>
          History
        </HeaderButton>
        <HeaderButton icon={ActivityIcon} active={panel === "activity"} onClick={() => setPanel(panel === "activity" ? null : "activity")}>
          Activity
        </HeaderButton>
        <HeaderButton icon={Share2} primary onClick={() => setShowShare(true)}>
          {myRole === "owner" ? "Share" : "People"}
        </HeaderButton>
      </EditorHeader>

      {/* Slide toolbar */}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-1 border-b border-gray-200 bg-white px-5 py-2">
          <div className="relative">
            <button
              onClick={() => setShowAddMenu((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-violet-50 px-3 py-1.5 text-sm font-semibold text-violet-600 transition hover:bg-violet-100"
            >
              <Plus size={15} /> Add slide
            </button>
            {showAddMenu && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setShowAddMenu(false)} />
                <div className="absolute left-0 top-full z-30 mt-1 w-56 rounded-xl border border-gray-100 bg-white p-1.5 shadow-xl">
                  {LAYOUTS.map((l) => (
                    <button key={l.id} onClick={() => addSlide(l.id)} className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-violet-50">
                      <span className="text-xs font-bold text-gray-800">{l.label}</span>
                      <span className="text-[11px] text-gray-400">{l.hint}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <IconButton title="Duplicate slide" onClick={() => duplicateSlide(activeSlide)}><Copy size={16} /></IconButton>
          <IconButton title="Move up" onClick={() => moveSlide(activeSlide, -1)} disabled={activeSlide === 0}><ChevronUp size={16} /></IconButton>
          <IconButton title="Move down" onClick={() => moveSlide(activeSlide, 1)} disabled={activeSlide === slides.length - 1}><ChevronDown size={16} /></IconButton>
          <IconButton title="Delete slide" onClick={() => deleteSlide(activeSlide)} danger><Trash2 size={16} /></IconButton>

          <div className="mx-2 h-6 w-px bg-gray-200" />
          <label className="flex items-center gap-2 text-sm text-gray-500">
            Layout:
            <select
              value={currentSlide.layout}
              onChange={(e) => updateSlide(activeSlide, { ...currentSlide, layout: e.target.value })}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm font-medium text-gray-800 outline-none focus:border-violet-400"
            >
              {LAYOUTS.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>
          </label>

          <div className="mx-2 h-6 w-px bg-gray-200" />
          <span className="text-sm text-gray-500">Theme:</span>
          <div className="ml-1 flex items-center gap-1.5">
            {THEMES.map((theme) => (
              <button
                key={theme.id}
                title={theme.name}
                aria-label={`${theme.name} background`}
                onClick={() => updateSlide(activeSlide, { ...currentSlide, bg: theme.bg, color: theme.color })}
                className={`h-6 w-6 rounded-full border transition hover:scale-110 ${
                  currentSlide.bg === theme.bg ? "border-violet-600 ring-2 ring-violet-200" : "border-gray-300"
                }`}
                style={{ background: theme.bg }}
              />
            ))}
          </div>

          <div className="mx-2 h-6 w-px bg-gray-200" />
          <button onClick={setImage} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition hover:bg-gray-100 ${currentSlide.image ? "bg-violet-50 text-violet-600" : "text-gray-600"}`}>
            {currentSlide.image ? <X size={15} /> : <ImageIcon size={15} />} {currentSlide.image ? "Remove image" : "Image"}
          </button>
          <button
            onClick={() =>
              updateSlide(activeSlide, {
                ...currentSlide,
                body: toggleBullets(currentSlide.body || ""),
                body2: toggleBullets(currentSlide.body2 || ""),
              })
            }
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-100"
          >
            <List size={15} /> Bullets
          </button>
          <button onClick={() => setShowNotes((v) => !v)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition hover:bg-gray-100 ${showNotes ? "bg-violet-50 text-violet-600" : "text-gray-600"}`}>
            <StickyNote size={15} /> Notes
          </button>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Thumbnails */}
        <aside className="flex w-64 shrink-0 flex-col overflow-y-auto border-r border-gray-200 bg-white p-4">
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {slides.map((slide, i) => (
                <motion.button
                  type="button"
                  key={slide.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  onClick={() => setActiveSlide(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  className={`block w-full rounded-xl border-2 p-2 text-left transition ${
                    activeSlide === i ? "border-violet-500 bg-violet-50/40" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <p className="mb-1.5 text-xs font-semibold text-gray-600">Slide {i + 1}</p>
                  <div className="pointer-events-none overflow-hidden rounded-lg"><SlideView slide={slide} /></div>
                </motion.button>
              ))}
            </AnimatePresence>
            {canEdit && (
              <button
                onClick={() => addSlide("content")}
                className="flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 py-8 text-sm font-medium text-gray-500 transition hover:border-violet-400 hover:text-violet-600"
              >
                <Plus size={18} /> New slide
              </button>
            )}
          </div>
        </aside>

        {/* Canvas */}
        <main className="flex flex-1 flex-col items-center overflow-y-auto px-8 py-8">
          <div className="w-full max-w-5xl shadow-xl" style={{ borderRadius: "1.2%" }}>
            <SlideView
              key={currentSlide.id}
              slide={currentSlide}
              editable={canEdit}
              onChange={(s) => updateSlide(activeSlide, s)}
            />
          </div>
          <div className="mt-4 flex w-full max-w-5xl items-center justify-between">
            <p className="text-sm text-gray-500">
              Slide {activeSlide + 1} of {slides.length} · {layoutLabel}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveSlide((i) => Math.max(0, i - 1))}
                disabled={activeSlide === 0}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                onClick={() => setActiveSlide((i) => Math.min(slides.length - 1, i + 1))}
                disabled={activeSlide === slides.length - 1}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-40"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {(showNotes || (!canEdit && currentSlide.notes)) && (
            <div className="mt-5 w-full max-w-5xl rounded-xl border border-gray-200 bg-white p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
                <StickyNote size={13} /> Speaker notes
              </p>
              <textarea
                aria-label="Speaker notes"
                value={currentSlide.notes || ""}
                readOnly={!canEdit}
                onChange={(e) => updateSlide(activeSlide, { ...currentSlide, notes: e.target.value })}
                placeholder="Write what you want to say on this slide. Only you and your team see this, never the audience."
                rows={3}
                className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-violet-400"
              />
            </div>
          )}
        </main>

        <AnimatePresence>
          {panel === "history" && (
            <VersionsPanel documentId={id} canEdit={canEdit} onRestored={handleRestored} onClose={() => setPanel(null)} />
          )}
          {panel === "activity" && <ActivityPanel scope="document" id={id} onClose={() => setPanel(null)} />}
        </AnimatePresence>
      </div>

      <ShareModal
        documentId={id}
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        onLeft={() => navigate("/documents")}
      />

      {presenting && <PresentMode slides={slides} startIndex={activeSlide} onClose={() => setPresenting(false)} />}
    </div>
  );
}
