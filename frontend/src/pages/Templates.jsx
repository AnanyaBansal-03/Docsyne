// src/pages/Templates.jsx
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Loader2, Layers, X, Eye } from "lucide-react";
import API from "../api/axios";
import SlideView from "../components/slides/SlideView";
import { PagePreview, Thumbnail } from "../components/TemplatePreview";
import { normalizeSlides } from "../utils/slides";

const TABS = [
  { id: "all", label: "All" },
  { id: "document", label: "Documents" },
  { id: "report", label: "Reports" },
  { id: "presentation", label: "Presentations" },
];

const BADGE = {
  document: "bg-blue-50 text-blue-700",
  report: "bg-emerald-50 text-emerald-700",
  presentation: "bg-pink-50 text-pink-700",
};
const BADGE_LABEL = { document: "Document", report: "Report", presentation: "Presentation" };

export default function Templates() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(false);
  const [creating, setCreating] = useState(null);
  const [tab, setTab] = useState("all");

  useEffect(() => {
    API.get("/documents/templates")
      .then((res) => setTemplates(res.data))
      .catch(() => setListError(true))
      .finally(() => setLoadingList(false));
  }, []);

  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e) => e.key === "Escape" && !creating && setPreview(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview, creating]);

  const handleCreate = async (t) => {
    setCreating(t.id);
    try {
      const res = await API.post("/documents/template", {
        templateId: t.id,
        title: t.id === "blank" ? "Untitled Document" : t.title,
      });
      const doc = res.data;
      navigate(doc.type === "presentation" ? `/presentation/${doc._id}` : `/doc/${doc._id}`);
    } catch (error) {
      console.error(error);
      alert("Failed to create from template");
    } finally {
      setCreating(null);
    }
  };

  const visible = tab === "all" ? templates : templates.filter((t) => t.category === tab);
  const count = (id) => (id === "all" ? templates.length : templates.filter((t) => t.category === id).length);

  return (
    <div className="mx-auto max-w-6xl p-8">
      {/* Header */}
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-[#202020]">Start with a template</h1>
        <p className="mt-2 text-sm font-medium text-gray-500">
          Real layouts for documents, reports and presentations. Pick one and start editing.
        </p>
      </div>

      {/* Category tabs */}
      <div className="mb-8 flex flex-wrap items-center justify-center gap-2">
        {TABS.map((c) => (
          <button
            key={c.id}
            onClick={() => setTab(c.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              tab === c.id ? "bg-violet-600 text-white shadow-sm" : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            {c.label} <span className={tab === c.id ? "text-violet-200" : "text-gray-400"}>{count(c.id)}</span>
          </button>
        ))}
      </div>

      {loadingList && (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-violet-600" size={28} /></div>
      )}
      {listError && (
        <p className="py-20 text-center text-sm text-red-500">Couldn't load templates. Please refresh the page.</p>
      )}

      {/* Templates Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((t, i) => (
          <motion.button
            type="button"
            key={t.id}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            onClick={() => setPreview(t)}
            aria-label={`Preview template: ${t.title}`}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-sm transition hover:-translate-y-1 hover:shadow-xl hover:shadow-violet-500/10"
          >
            {t.popular && (
              <span className="absolute right-3 top-3 z-10 rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md">
                Popular
              </span>
            )}

            <div className="h-52 border-b border-gray-100">
              <Thumbnail t={t} />
            </div>

            <div className="p-5">
              <div className="mb-2 flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${BADGE[t.category]}`}>{BADGE_LABEL[t.category]}</span>
                {t.slideCount > 0 && (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-gray-400">
                    <Layers size={11} /> {t.slideCount} slides
                  </span>
                )}
              </div>
              <h3 className="font-bold text-gray-900 transition group-hover:text-violet-600">{t.title}</h3>
              <p className="mt-1 text-xs text-gray-500">{t.desc}</p>
            </div>
          </motion.button>
        ))}
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => !creating && setPreview(null)}
        >
          <div
            role="dialog"
            aria-label={`Preview of ${preview.title}`}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${BADGE[preview.category]}`}>{BADGE_LABEL[preview.category]}</span>
                  {preview.slideCount > 0 && <span className="text-[11px] font-semibold text-gray-400">{preview.slideCount} slides</span>}
                </div>
                <h2 className="text-lg font-extrabold text-gray-900">{preview.title}</h2>
                <p className="text-xs text-gray-500">{preview.desc}</p>
              </div>
              <button onClick={() => setPreview(null)} disabled={!!creating} aria-label="Close preview" className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#eceae4] p-6">
              {preview.type === "presentation" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {normalizeSlides(preview.previewSlides).map((slide, i) => (
                    <div key={slide.id}>
                      <div className="pointer-events-none overflow-hidden rounded-md shadow-md"><SlideView slide={slide} rounded={false} /></div>
                      <p className="mt-1 text-[10px] font-semibold text-gray-500">Slide {i + 1}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mx-auto max-w-xl overflow-hidden rounded-md shadow-md">
                  <PagePreview html={preview.previewHtml || "<p></p>"} full />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-6 py-4">
              <p className="flex items-center gap-1.5 text-[11px] text-gray-400"><Eye size={12} /> Preview only. Nothing is created until you press the button.</p>
              <div className="flex gap-2">
                <button onClick={() => setPreview(null)} disabled={!!creating} className="rounded-lg px-4 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-100">
                  Cancel
                </button>
                <button
                  onClick={() => handleCreate(preview)}
                  disabled={!!creating}
                  className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-70"
                >
                  {creating && <Loader2 size={13} className="animate-spin" />} Use this template
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
