"use client";

import { useEffect, useRef, useState } from "react";

type FitOptions = {
  min: number;
  max: number;
  initial?: number;
};

// Measures the container width and returns the largest whole-pixel cell size that still fits.
// Fractional track widths snap to uneven pixel widths on scaled displays and read as blurry.
export function useFittedCellSize<T extends HTMLElement = HTMLDivElement>(
  count: number,
  fixedWidth: number,
  gap: number,
  { min, max, initial = max }: FitOptions,
) {
  const ref = useRef<T>(null);
  const [cell, setCell] = useState(initial);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const width = el.clientWidth;
      if (width <= 0) return;
      const fit = Math.floor((width - fixedWidth - count * gap) / count);
      setCell(Math.max(min, Math.min(max, fit)));
    };

    update();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [count, fixedWidth, gap, min, max]);

  return [ref, cell] as const;
}
