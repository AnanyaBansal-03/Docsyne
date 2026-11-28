// backend/controllers/authController.js
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Generate JWT token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

// @route  POST /api/signup
// @desc   Register a new user
// @access Public
// The fields the app needs about a user after login / profile changes
const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  avatarColor: u.avatarColor || "#7c3aed",
  avatar: u.avatar || "",
});

const AVATAR_COLORS = ["#7c3aed", "#ec4899", "#2563eb", "#0ea5e9", "#059669", "#f59e0b", "#334155"];
const MAX_AVATAR_CHARS = 80000; // a 128px photo is far smaller than this

const signup = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      name,
      email,
      password: hashedPassword,
    });

    res.status(201).json({
      token: generateToken(newUser._id),
      user: publicUser(newUser),
    });
  } catch (error) {
    console.error("Signup Error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  POST /api/login
// @desc   Authenticate user & return token
// @access Public
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    res.json({
      token: generateToken(user._id),
      user: publicUser(user),
    });
  } catch (error) {
    console.error("Login Error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  GET /api/me
// @desc   Get logged-in user
// @access Private
const getMe = async (req, res) => {
  res.json(req.user);
};

// 🆕 @route  GET /api/me/notifications
// @desc   Get logged-in user's notifications (newest first)
// @access Private
const getMyNotifications = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("notifications");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    // Sort newest first
    const sorted = [...user.notifications].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    res.json(sorted);
  } catch (error) {
    console.error("Get Notifications Error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

// 🆕 @route  PATCH /api/me/notifications/read
// @desc   Mark all notifications as read
// @access Private
const markNotificationsRead = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      $set: { "notifications.$[].read": true },
    });
    res.json({ message: "Notifications marked as read" });
  } catch (error) {
    console.error("Mark Notifications Read Error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  PATCH /api/me   body: { name?, avatarColor?, avatar? }
// @desc   Update the logged-in user's profile (name, badge color, photo; avatar "" removes the photo)
const updateProfile = async (req, res) => {
  try {
    const set = {};

    if (req.body.name !== undefined) {
      const name = String(req.body.name || "").trim();
      if (!name) return res.status(400).json({ message: "Name can't be empty" });
      if (name.length > 60) return res.status(400).json({ message: "Name is too long (max 60 characters)" });
      set.name = name;
    }
    if (req.body.avatarColor !== undefined) {
      if (!AVATAR_COLORS.includes(req.body.avatarColor)) {
        return res.status(400).json({ message: "Pick one of the badge colors" });
      }
      set.avatarColor = req.body.avatarColor;
    }
    if (req.body.avatar !== undefined) {
      const avatar = String(req.body.avatar || "");
      if (avatar && !/^data:image\/(png|jpe?g|webp);base64,/.test(avatar)) {
        return res.status(400).json({ message: "That file isn't a supported image" });
      }
      if (avatar.length > MAX_AVATAR_CHARS) return res.status(400).json({ message: "That photo is too large" });
      set.avatar = avatar;
    }
    if (Object.keys(set).length === 0) return res.status(400).json({ message: "Nothing to update" });

    const user = await User.findByIdAndUpdate(req.user._id, { $set: set }, { new: true });
    res.json(publicUser(user));
  } catch (error) {
    console.error("Update Profile Error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

// @route  PATCH /api/me/password   body: { currentPassword, newPassword }
// @desc   Change the logged-in user's password
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Both passwords are required" });
    }
    const pw = String(newPassword);
    if (pw.length < 8 || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) {
      return res.status(400).json({
        message: "New password needs 8+ characters, an uppercase letter, a number and a special character",
      });
    }

    // req.user was loaded without the password, so fetch it here
    const user = await User.findById(req.user._id);
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) return res.status(400).json({ message: "Current password is incorrect" });

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: "Password updated" });
  } catch (error) {
    console.error("Change Password Error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  signup,
  login,
  getMe,
  getMyNotifications,
  markNotificationsRead,
  updateProfile,
  changePassword,
};