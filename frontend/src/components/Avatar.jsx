// src/components/Avatar.jsx
// A round avatar: the person's photo if they uploaded one, otherwise their initials on their badge color.
import { useEffect, useState } from "react";

export const BADGE_COLORS = ["#7c3aed", "#ec4899", "#2563eb", "#0ea5e9", "#059669", "#f59e0b", "#334155"];

export const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

// The logged-in user, kept fresh when Settings changes the name, photo or color
export function useCurrentUser() {
  const [user, setUser] = useState(readUser);
  useEffect(() => {
    const onUpdated = () => setUser(readUser());
    window.addEventListener("user-updated", onUpdated);
    return () => window.removeEventListener("user-updated", onUpdated);
  }, []);
  return user;
}

export const initialsOf = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function Avatar({ user, size = 36, ring = false, className = "" }) {
  const color = user?.avatarColor || BADGE_COLORS[0];
  const style = {
    width: size,
    height: size,
    fontSize: Math.max(10, Math.round(size * 0.38)),
    background: user?.avatar ? "#e5e7eb" : color,
    boxShadow: ring ? `0 0 0 2px #fff, 0 0 0 4px ${color}` : undefined,
  };
  return (
    <div
      className={`flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-bold text-white ${className}`}
      style={style}
      title={user?.name}
    >
      {user?.avatar ? (
        <img src={user.avatar} alt={user?.name || "Profile"} className="h-full w-full object-cover" />
      ) : (
        initialsOf(user?.name)
      )}
    </div>
  );
}
