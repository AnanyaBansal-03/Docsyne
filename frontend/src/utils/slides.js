// src/utils/slides.js
// The slide model shared by the editor, the thumbnails and present mode.
// slide = { id, layout, title, body, body2, bg, color }
//   layout: "title" | "content" | "two-column" | "section"
//   body / body2: plain text, one bullet per line ("• " at the start of a line)

export const LAYOUTS = [
  { id: "title", label: "Title", hint: "Big title and a subtitle" },
  { id: "content", label: "Title + bullets", hint: "Heading with a list" },
  { id: "two-column", label: "Two columns", hint: "Compare or split ideas" },
  { id: "section", label: "Section", hint: "Divider between parts" },
];

export const THEMES = [
  { id: "white", name: "White", bg: "#ffffff", color: "#111827" },
  { id: "gray", name: "Soft gray", bg: "#f3f4f6", color: "#111827" },
  { id: "warm", name: "Warm", bg: "#fef3c7", color: "#451a03" },
  { id: "mint", name: "Mint", bg: "#dcfce7", color: "#052e16" },
  { id: "sky", name: "Sky", bg: "#dbeafe", color: "#172554" },
  { id: "rose", name: "Rose", bg: "#fce7f3", color: "#500724" },
  { id: "dark", name: "Dark", bg: "#1e1e1e", color: "#ffffff" },
  { id: "violet", name: "Violet", bg: "linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #c026d3 100%)", color: "#ffffff" },
  { id: "ocean", name: "Ocean", bg: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)", color: "#ffffff" },
];

const isDarkBg = (bg = "") => {
  if (bg.includes("gradient")) return true;
  const m = /^#?([0-9a-f]{6})$/i.exec(bg.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 110;
};

// Old presentations only had { content, bg } (one text box). Turn them into the new shape.
export const normalizeSlide = (slide) => {
  if (slide && slide.layout) {
    return { body: "", body2: "", title: "", ...slide, color: slide.color || (isDarkBg(slide.bg) ? "#ffffff" : "#111827") };
  }
  const lines = String(slide?.content || "").split("\n");
  const title = (lines.shift() || "").trim();
  const body = lines.join("\n").trim();
  const bg = slide?.bg || "#ffffff";
  return {
    id: slide?.id || String(Date.now()),
    layout: body ? "content" : "title",
    title,
    body,
    body2: "",
    bg,
    color: isDarkBg(bg) ? "#ffffff" : "#111827",
  };
};

export const normalizeSlides = (slides) => (Array.isArray(slides) ? slides.map(normalizeSlide) : []);

let counter = 0;
export const newSlide = (layout = "content", theme = THEMES[0]) => ({
  id: `${Date.now()}-${counter++}`,
  layout,
  title: layout === "title" ? "Presentation title" : layout === "section" ? "Section title" : "Slide title",
  body: layout === "content" ? "• First point\n• Second point" : layout === "two-column" ? "• Left point" : "",
  body2: layout === "two-column" ? "• Right point" : "",
  bg: theme.bg,
  color: theme.color,
});

// Pressing Enter inside a bullet list continues the list; Enter on an empty bullet ends it
export const continueBullets = (text, caret) => {
  const lineStart = text.lastIndexOf("\n", caret - 1) + 1;
  const lineEndIdx = text.indexOf("\n", caret);
  const lineEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
  const line = text.slice(lineStart, lineEnd);
  if (!line.startsWith("• ")) return null;
  if (line === "• ") {
    // empty bullet: remove it and leave a plain line
    const next = text.slice(0, lineStart) + text.slice(lineEnd);
    return { text: next, caret: lineStart };
  }
  const before = text.slice(0, caret);
  const after = text.slice(caret);
  return { text: `${before}\n• ${after}`, caret: caret + 3 };
};

// Turn every non-empty line into a bullet (or remove the bullets if all lines already have one)
export const toggleBullets = (text) => {
  const lines = text.split("\n");
  const content = lines.filter((l) => l.trim() !== "");
  const allBullets = content.length > 0 && content.every((l) => l.startsWith("• "));
  return lines
    .map((l) => (l.trim() === "" ? l : allBullets ? l.replace(/^• /, "") : l.startsWith("• ") ? l : `• ${l}`))
    .join("\n");
};
