// backend/routes/documentRoutes.js
const express = require("express");
const router = express.Router();
const {
  createDocument,
  getMyDocuments,
  updateDocument,
  deleteDocument,
  getDocumentById,
  createFromTemplate,
  getTemplates,
  addComment,
  updateComment,
  deleteComment,
  createVersion,      // 🆕
  getVersions,        // 🆕
  restoreVersion,     // 🆕
  deleteVersion,
  getShareInfo,       // 🆕
  shareDocument,      // 🆕
  setRestricted,
  unblockUser,
  updateShareRole,    // 🆕
  removeShare,        // 🆕
  getDocumentActivity,
} = require("../controllers/documentController");
const { protect } = require("../middleware/authMiddleware");

router.route("/")
  .post(protect, createDocument)
  .get(protect, getMyDocuments);

router.get("/templates", protect, getTemplates); // before "/:id" so it is not read as an id
router.post("/template", protect, createFromTemplate);

router.route("/:id")
  .get(protect, getDocumentById)
  .patch(protect, updateDocument)
  .delete(protect, deleteDocument);

// Comments
router.post("/:id/comments", protect, addComment);
router.patch("/:id/comments/:commentId", protect, updateComment);
router.delete("/:id/comments/:commentId", protect, deleteComment);

// Activity feed
router.get("/:id/activity", protect, getDocumentActivity);

// 🆕 Versions
router.post("/:id/versions", protect, createVersion);
router.get("/:id/versions", protect, getVersions);
router.post("/:id/versions/:versionId/restore", protect, restoreVersion);
router.delete("/:id/versions/:versionId", protect, deleteVersion);  // 🆕

// 🆕 Sharing
router.get("/:id/share", protect, getShareInfo);
router.post("/:id/share", protect, shareDocument);
router.patch("/:id/restricted", protect, setRestricted);
router.delete("/:id/blocked/:userId", protect, unblockUser);
router.patch("/:id/share/:userId", protect, updateShareRole);
router.delete("/:id/share/:userId", protect, removeShare);

module.exports = router;