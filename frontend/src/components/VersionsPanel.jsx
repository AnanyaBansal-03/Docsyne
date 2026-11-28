// src/components/VersionsPanel.jsx
// Version history sidebar, shared by the document and presentation editors.
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { X, Loader2, History, RotateCcw, Trash2 } from "lucide-react";
import API from "../api/axios";

const formatDate = (dateStr) =>
  new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// props: documentId, canEdit, onRestored(updatedDocument), onClose
export default function VersionsPanel({ documentId, canEdit, onRestored, onClose }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const versionCount = versions.length;

  const load = async () => {
    setLoading(true);
    try {
      const res = await API.get(`/documents/${documentId}/versions`);
      setVersions(res.data);
    } catch (error) {
      console.error("Failed to load versions", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  const handleSave = async () => {
    setCreating(true);
    try {
      await API.post(`/documents/${documentId}/versions`);
      await load(); // the server keeps only the newest 50, so reload
    } catch {
      alert("Failed to save version");
    } finally {
      setCreating(false);
    }
  };

  const handleRestore = async (versionId) => {
    if (!window.confirm("Restore this version? Your current changes will be saved as a new version before restoring.")) return;
    try {
      const res = await API.post(`/documents/${documentId}/versions/${versionId}/restore`);
      load();
      if (onRestored) await onRestored(res.data);
      alert("Version restored successfully");
    } catch {
      alert("Failed to restore version");
    }
  };

  const handleDelete = async (versionId) => {
    if (!window.confirm("Delete this version? This cannot be undone.")) return;
    try {
      await API.delete(`/documents/${documentId}/versions/${versionId}`);
      setVersions((prev) => prev.filter((v) => v._id !== versionId));
    } catch (error) {
      alert(error.response?.data?.message || "Failed to delete version");
    }
  };

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 340, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      className="flex flex-col overflow-hidden border-l border-gray-200 bg-white shadow-xl print:hidden"
    >
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h3 className="text-sm font-bold text-gray-900">Version History ({versionCount})</h3>
        <button onClick={onClose} className="rounded-md p-1 text-gray-400 hover:bg-gray-100" aria-label="Close history">
          <X size={16} />
        </button>
      </div>

      {canEdit && (
        <div className="border-b border-gray-100 p-3">
          <button
            onClick={handleSave}
            disabled={creating}
            className="w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-70"
          >
            {creating ? "Saving..." : "📸 Save Version"}
          </button>
          <p className="mt-2 text-center text-[10px] text-gray-500">Snapshot the current state</p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {loading && versions.length === 0 ? (
          <div className="flex justify-center p-6">
            <Loader2 size={20} className="animate-spin text-gray-400" />
          </div>
        ) : versions.length === 0 ? (
          <div className="p-6 text-center">
            <History size={32} className="mx-auto mb-3 text-gray-300" />
            <p className="text-xs text-gray-500">No versions yet</p>
            {canEdit && <p className="mt-1 text-[10px] text-gray-400">Click "Save Version" to create a snapshot</p>}
          </div>
        ) : (
          <div className="space-y-2 p-3">
            {versions.map((version, index) => (
              <div key={version._id} className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-gray-900">{index === 0 ? "Latest" : `v${versionCount - index}`}</p>
                    <p className="text-[10px] text-gray-500">{formatDate(version.savedAt)}</p>
                  </div>
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[9px] font-bold text-violet-700">{version.savedBy}</span>
                </div>
                <p className="mb-2 line-clamp-2 text-[10px] italic text-gray-600">{version.title}</p>
                {canEdit && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleRestore(version._id)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-md bg-emerald-600 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <RotateCcw size={10} /> Restore
                    </button>
                    <button
                      onClick={() => handleDelete(version._id)}
                      className="flex items-center justify-center gap-1 rounded-md bg-red-500 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-red-600"
                      title="Delete version"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.aside>
  );
}
