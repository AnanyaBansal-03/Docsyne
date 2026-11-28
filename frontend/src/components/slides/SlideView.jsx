// src/components/slides/SlideView.jsx
// Draws one slide. The same component is used for the big editing canvas,
// the thumbnails and present mode. All sizes are in "cqw" (1% of the slide's
// width), so the slide looks identical at any size.
import { continueBullets } from "../../utils/slides";

const BULLET = "• ";

// Static text: lines that start with "• " get a real bullet with a hanging indent
const BodyText = ({ text, size }) => (
  <div style={{ fontSize: `${size}cqw`, lineHeight: 1.35 }}>
    {String(text || "").split("\n").map((line, i) => {
      if (line.startsWith(BULLET)) {
        return (
          <div key={i} style={{ display: "flex", gap: "0.6em", marginBottom: "0.35em" }}>
            <span style={{ opacity: 0.55 }}>•</span>
            <span style={{ flex: 1 }}>{line.slice(BULLET.length)}</span>
          </div>
        );
      }
      return <div key={i} style={{ marginBottom: "0.35em", minHeight: "1em" }}>{line}</div>;
    })}
  </div>
);

const areaStyle = (size, weight = 400) => ({
  fontSize: `${size}cqw`,
  fontWeight: weight,
  lineHeight: 1.3,
  color: "inherit",
  background: "transparent",
  border: "none",
  outline: "none",
  resize: "none",
  width: "100%",
  padding: 0,
  fontFamily: "inherit",
  overflow: "hidden",
});

// Layout numbers, in cqw
const LAYOUT = {
  title: { pad: 8, titleSize: 6.4, bodySize: 2.7, align: "center", justify: "center" },
  section: { pad: 8, titleSize: 6.8, bodySize: 2.6, align: "left", justify: "center" },
  content: { pad: 6, titleSize: 4.2, bodySize: 2.8, align: "left", justify: "flex-start" },
  "two-column": { pad: 6, titleSize: 4.2, bodySize: 2.6, align: "left", justify: "flex-start" },
};

export default function SlideView({ slide, editable = false, onChange, rounded = true }) {
  const L = LAYOUT[slide.layout] || LAYOUT.content;
  const showAccent = slide.layout === "content" || slide.layout === "two-column" || slide.layout === "section";

  const patch = (changes) => onChange && onChange({ ...slide, ...changes });

  const onBodyKeyDown = (field) => (e) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    const el = e.target;
    const result = continueBullets(el.value, el.selectionStart);
    if (!result) return;
    e.preventDefault();
    patch({ [field]: result.text });
    requestAnimationFrame(() => el.setSelectionRange(result.caret, result.caret));
  };

  const titleEl = editable ? (
    <textarea
      aria-label="Slide title"
      value={slide.title}
      rows={slide.layout === "title" || slide.layout === "section" ? 2 : 1}
      placeholder="Click to add a title"
      onChange={(e) => patch({ title: e.target.value.replace(/\n/g, " ") })}
      onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
      className="placeholder:text-current placeholder:opacity-40"
      style={{ ...areaStyle(L.titleSize, 800), textAlign: L.align, fieldSizing: "content" }}
    />
  ) : (
    <div style={{ fontSize: `${L.titleSize}cqw`, fontWeight: 800, lineHeight: 1.2, textAlign: L.align }}>{slide.title}</div>
  );

  const bodyEl = (field, size = L.bodySize, placeholder = "Click to add text") =>
    editable ? (
      <textarea
        aria-label={field === "body2" ? "Right column" : "Slide text"}
        value={slide[field]}
        placeholder={placeholder}
        onChange={(e) => patch({ [field]: e.target.value })}
        onKeyDown={onBodyKeyDown(field)}
        className="placeholder:text-current placeholder:opacity-40"
        style={{ ...areaStyle(size), textAlign: L.align, flex: 1, minHeight: 0 }}
      />
    ) : (
      <div style={{ textAlign: L.align }}><BodyText text={slide[field]} size={size} /></div>
    );

  return (
    <div style={{ containerType: "inline-size", width: "100%" }}>
      <div
        className={rounded ? "overflow-hidden rounded-[1.2%]" : "overflow-hidden"}
        style={{
          aspectRatio: "16 / 9",
          background: slide.bg,
          color: slide.color,
          display: "flex",
          flexDirection: "row",
          padding: `${L.pad}cqw`,
          gap: "4cqw",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: L.justify,
            alignItems: slide.layout === "title" ? "center" : "stretch",
            gap: slide.layout === "title" ? "1.6cqw" : "2cqw",
          }}
        >
          {slide.layout === "section" && (
            <div style={{ width: "6cqw", height: "0.6cqw", borderRadius: 999, background: "currentColor", opacity: 0.6 }} />
          )}
          {titleEl}
          {(slide.layout === "content" || slide.layout === "two-column") && showAccent && (
            <div style={{ width: "5cqw", height: "0.5cqw", borderRadius: 999, background: "currentColor", opacity: 0.35, flexShrink: 0 }} />
          )}

          {slide.layout === "two-column" ? (
            <div style={{ display: "flex", gap: "4cqw", flex: 1, minHeight: 0, width: "100%" }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>{bodyEl("body", L.bodySize, "Left column")}</div>
              <div style={{ width: "0.15cqw", background: "currentColor", opacity: 0.2 }} />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>{bodyEl("body2", L.bodySize, "Right column")}</div>
            </div>
          ) : slide.layout === "title" ? (
            <div style={{ width: "100%", opacity: 0.85, display: "flex", flexDirection: "column" }}>
              {bodyEl("body", L.bodySize, "Add a subtitle")}
            </div>
          ) : (
            <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
              {bodyEl("body", L.bodySize, slide.layout === "section" ? "Add a short line" : "Click to add text")}
            </div>
          )}
        </div>

        {slide.image && (
          <div style={{ width: "34cqw", flexShrink: 0, alignSelf: "center", height: "100%", maxHeight: "100%" }}>
            <img
              src={slide.image}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "1.2cqw", display: "block" }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
