// src/components/RoleBadge.jsx
// Small pill shown on documents you don't own, so it's clear what you can do.
export default function RoleBadge({ role, className = "" }) {
  if (!role || role === "owner") return null;

  const isEditor = role === "editor";
  return (
    <span
      className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
        isEditor ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-700"
      } ${className}`}
    >
      {isEditor ? "Can edit" : "View only"}
    </span>
  );
}
