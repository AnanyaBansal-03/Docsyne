// src/components/TemplatePreview.jsx
// Small visual previews of a template: a shrunk document page, or the first slide.
import { useEffect, useRef, useState } from "react";
import SlideView from "./slides/SlideView";
import { normalizeSlides } from "../utils/slides";

// Shows the top of a document page, shrunk to fit the card
const PAGE_WIDTH = 794; // A4 width in px at 96dpi
export function PagePreview({ html, full = false }) {
  const boxRef = useRef(null);
  const innerRef = useRef(null);
  const [scale, setScale] = useState(0.3);
  const [fullHeight, setFullHeight] = useState(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      if (!el.clientWidth) return;
      const next = el.clientWidth / PAGE_WIDTH;
      setScale(next);
      if (full && innerRef.current) setFullHeight(innerRef.current.scrollHeight * next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [full, html]);

  return (
    <div ref={boxRef} className={`relative w-full overflow-hidden bg-white ${full ? "" : "h-full"}`} style={full && fullHeight ? { height: fullHeight } : undefined}>
      <div
        ref={innerRef}
        className="docx-body prose pointer-events-none absolute left-0 top-0 select-none px-16 py-14 text-gray-800"
        style={{ width: PAGE_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left", maxWidth: "none" }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {!full && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent" />}
    </div>
  );
}

export function Thumbnail({ t }) {
  if (t.type === "presentation") {
    const first = normalizeSlides(t.previewSlides)[0];
    return (
      <div className="flex h-full items-center justify-center bg-[#eceae4] p-4">
        <div className="pointer-events-none w-full shadow-lg">{first && <SlideView slide={first} />}</div>
      </div>
    );
  }
  return (
    <div className="h-full bg-[#eceae4] px-6 pt-5">
      <div className="h-full overflow-hidden rounded-t-md shadow-lg">
        <PagePreview html={t.previewHtml} />
      </div>
    </div>
  );
}
