// src/pages/Settings.jsx
import { useRef, useState } from "react";
import { Loader2, Check, Upload, X } from "lucide-react";
import API from "../api/axios";
import Avatar, { BADGE_COLORS, readUser } from "../components/Avatar";

// Shrinks a chosen photo to a small square so it is cheap to store and send
const photoToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const side = Math.min(img.width, img.height);
      canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });

const RULES = [
  { id: "len", label: "8+ characters", test: (p) => p.length >= 8 },
  { id: "upper", label: "One uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { id: "num", label: "One number", test: (p) => /[0-9]/.test(p) },
  { id: "special", label: "One special character", test: (p) => /[^A-Za-z0-9]/.test(p) },
];

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/10 disabled:bg-gray-50 disabled:text-gray-500";

function Message({ kind, children }) {
  if (!children) return null;
  const style =
    kind === "error"
      ? "border-red-100 bg-red-50 text-red-600"
      : "border-emerald-100 bg-emerald-50 text-emerald-700";
  return <div className={`mb-4 rounded-lg border px-3 py-2 text-xs font-medium ${style}`}>{children}</div>;
}

export default function Settings() {
  const stored = readUser();
  const fileRef = useRef(null);

  // Profile
  const [name, setName] = useState(stored.name || "");
  const [color, setColor] = useState(stored.avatarColor || BADGE_COLORS[0]);
  const [avatar, setAvatar] = useState(stored.avatar || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ kind: "", text: "" });

  // Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState({ kind: "", text: "" });

  const profileChanged =
    name.trim().length > 0 &&
    (name.trim() !== (stored.name || "") || color !== (stored.avatarColor || BADGE_COLORS[0]) || avatar !== (stored.avatar || ""));
  const passwordOk = RULES.every((r) => r.test(newPassword));

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setProfileMsg({ kind: "error", text: "Please choose an image file" });
    try {
      setAvatar(await photoToDataUrl(file));
      setProfileMsg({ kind: "", text: "" });
    } catch {
      setProfileMsg({ kind: "error", text: "Couldn't read that image" });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg({ kind: "", text: "" });
    setSavingProfile(true);
    try {
      const res = await API.patch("/me", { name: name.trim(), avatarColor: color, avatar });
      const updated = { ...stored, ...res.data };
      localStorage.setItem("user", JSON.stringify(updated));
      window.dispatchEvent(new Event("user-updated")); // refreshes the sidebar and top bar
      setName(res.data.name);
      setProfileMsg({ kind: "success", text: "Profile updated" });
    } catch (err) {
      setProfileMsg({ kind: "error", text: err.response?.data?.message || "Couldn't update your profile" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg({ kind: "", text: "" });
    if (!passwordOk) return setPasswordMsg({ kind: "error", text: "The new password doesn't meet all the rules yet" });
    if (newPassword !== confirmPassword) {
      return setPasswordMsg({ kind: "error", text: "The two new passwords don't match" });
    }
    setSavingPassword(true);
    try {
      await API.patch("/me/password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg({ kind: "success", text: "Password changed" });
    } catch (err) {
      setPasswordMsg({ kind: "error", text: err.response?.data?.message || "Couldn't change your password" });
    } finally {
      setSavingPassword(false);
    }
  };

  const preview = { name: name || stored.name, avatarColor: color, avatar };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-8 py-10">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">Manage your profile, avatar and account security.</p>
      </div>

      {/* Profile */}
      <section className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900">Profile</h2>
        <p className="mt-1 text-sm text-gray-500">Your name and avatar appear across your workspace and live cursors.</p>

        <div className="mt-5 flex items-center gap-5 rounded-xl border border-gray-200 bg-gray-50 p-5">
          <Avatar user={preview} size={72} />
          <div>
            <div className="flex items-center gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} aria-label="Upload photo file" />
              <button type="button" onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50">
                <Upload size={14} /> Upload photo
              </button>
              {avatar && (
                <button type="button" onClick={() => setAvatar("")}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-500 transition hover:bg-gray-100 hover:text-red-500">
                  <X size={13} /> Remove
                </button>
              )}
            </div>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="text-sm text-gray-500">Badge color:</span>
              {BADGE_COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Badge color ${c}`} onClick={() => setColor(c)}
                  className="h-5 w-5 rounded-full transition hover:scale-110"
                  style={{ background: c, boxShadow: color === c ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : undefined }} />
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-6">
          <Message kind={profileMsg.kind}>{profileMsg.text}</Message>

          <label className="mb-1.5 block text-sm font-semibold text-gray-800" htmlFor="settings-name">Full name</label>
          <input id="settings-name" className={inputClass} value={name} maxLength={60}
            onChange={(e) => setName(e.target.value)} />

          <label className="mb-1.5 mt-5 block text-sm font-semibold text-gray-800" htmlFor="settings-email">Email</label>
          <input id="settings-email" className={inputClass} value={stored.email || ""} disabled />
          <p className="mt-1.5 text-[11px] text-gray-400">Your email is your login, so it can't be changed here.</p>

          <button type="submit" disabled={!profileChanged || savingProfile}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
            {savingProfile ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Save changes
          </button>
        </form>
      </section>

      {/* Password */}
      <section className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900">Change password</h2>
        <p className="mt-1 text-sm text-gray-500">Use a strong password you don't use anywhere else.</p>

        <form onSubmit={handleChangePassword} className="mt-5">
          <Message kind={passwordMsg.kind}>{passwordMsg.text}</Message>

          <input id="settings-current" aria-label="Current password" placeholder="Current password" type="password" autoComplete="current-password" className={inputClass}
            value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />

          <input id="settings-new" aria-label="New password" placeholder="New password" type="password" autoComplete="new-password" className={`${inputClass} mt-3`}
            value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />

          <ul className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1">
            {RULES.map((r) => {
              const ok = r.test(newPassword);
              return (
                <li key={r.id} className={`flex items-center gap-1.5 text-[11px] ${ok ? "text-emerald-600" : "text-gray-400"}`}>
                  <Check size={12} /> {r.label}
                </li>
              );
            })}
          </ul>

          <input id="settings-confirm" aria-label="Confirm new password" placeholder="Confirm new password" type="password" autoComplete="new-password" className={`${inputClass} mt-3`}
            value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />

          <button type="submit" disabled={!currentPassword || !passwordOk || !confirmPassword || savingPassword}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
            {savingPassword ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Update password
          </button>
        </form>
      </section>
    </div>
  );
}
