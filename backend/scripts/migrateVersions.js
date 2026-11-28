// backend/scripts/migrateVersions.js
// ONE-TIME script: moves the version history that used to live inside each
// document into the new "versions" collection, then removes it from the document.
//
// Run it once from the backend folder:   node scripts/migrateVersions.js
// It is safe to run again: already-moved versions are skipped.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const Document = require("../models/Document");
const Version = require("../models/Version");
const { toVersionRows } = require("../utils/versionMigration");

const isOnlyDuplicates = (err) =>
  err.code === 11000 ||
  (Array.isArray(err.writeErrors) &&
    err.writeErrors.length > 0 &&
    err.writeErrors.every((w) => w.code === 11000));

(async () => {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not set. Check backend/.env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  await Version.init(); // make sure the index exists

  // Use the raw collection: `versions` is no longer in the Document schema
  const documents = Document.collection;
  const cursor = documents.find(
    { "versions.0": { $exists: true } },
    { projection: { versions: 1 } }
  );

  let docsDone = 0;
  let versionsMoved = 0;

  for await (const doc of cursor) {
    const rows = toVersionRows(doc);
    try {
      await Version.insertMany(rows, { ordered: false });
      versionsMoved += rows.length;
    } catch (err) {
      if (!isOnlyDuplicates(err)) throw err; // a real failure: stop, keep the old data
    }
    // Only remove the old copy after the new rows are safely stored
    await documents.updateOne({ _id: doc._id }, { $unset: { versions: "" } });
    docsDone++;
  }

  console.log(`Done. Moved ${versionsMoved} versions from ${docsDone} documents.`);
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error("Migration failed. Nothing was deleted for the document it stopped on:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
