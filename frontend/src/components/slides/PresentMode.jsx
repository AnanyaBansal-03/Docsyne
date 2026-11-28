// src/components/slides/PresentMode.jsx
// Full-screen slideshow. Arrow keys / Space / click to move, Esc to leave.
import { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import SlideView from "./SlideView";

export default function PresentMode({ slides, startIndex = 0, onClose }) {
  const [index, setIndex] = useState(Math.min(startIndex, slides.length - 1));
  const last = slides.length - 1;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      else if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.min(last, i + 1));
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last, onClose]);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black" role="dialog" aria-label="Presentation">
      <div style={{ width: "min(100vw, calc(100vh * 16 / 9))" }}>
        <SlideView slide={slides[index]} rounded={false} />
      </div>

      <button onClick={onClose} aria-label="Exit presentation"
        className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white/80 transition hover:bg-white/20 hover:text-white">
        <X size={18} />
      </button>

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 backdrop-blur">
        <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} aria-label="Previous slide"
          className="rounded-full p-1 transition hover:bg-white/20 disabled:opacity-30">
          <ChevronLeft size={16} />
        </button>
        <span>{index + 1} / {slides.length}</span>
        <button onClick={() => setIndex((i) => Math.min(last, i + 1))} disabled={index === last} aria-label="Next slide"
          className="rounded-full p-1 transition hover:bg-white/20 disabled:opacity-30">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
