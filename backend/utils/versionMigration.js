// backend/utils/versionMigration.js
// Turns the old embedded `versions` array of one document into rows for the
// new Version collection. Kept separate from the script so it can be tested.

const MAX_VERSIONS = 50;

const toVersionRows = (doc, max = MAX_VERSIONS) => {
  const embedded = Array.isArray(doc.versions) ? doc.versions : [];

  return embedded
    .slice()
    .sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0)) // newest first
    .slice(0, max)
    .map((v) => ({
      _id: v._id, // reuse the old id, so re-running the script never duplicates
      documentId: doc._id,
      title: v.title,
      content: v.content,
      slides: v.slides || [],
      savedBy: v.savedBy,
      savedById: v.savedById,
      savedAt: v.savedAt || new Date(),
    }));
};

module.exports = { MAX_VERSIONS, toVersionRows };
