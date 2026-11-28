// backend/models/User.js
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },

    // Profile look: a badge color (shown behind the initials) and an optional small photo (data URL)
    avatarColor: { type: String, default: "#7c3aed" },
    avatar: { type: String, default: "" },
    
    // 🆕 Notifications
    notifications: [
      {
        type: { type: String, enum: ["invite", "comment", "share"], default: "invite" },
        message: { type: String, required: true },
        relatedId: { type: String },
        read: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now },
      }
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);