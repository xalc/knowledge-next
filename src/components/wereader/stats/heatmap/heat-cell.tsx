import { cn } from "@/lib/utils";
import { getGridCellFillClasses } from "../utils";

// Rendered as an SVG rect with crispEdges so cell borders snap to device pixels;
// plain CSS backgrounds on fractional-width grid tracks look blurry on scaled displays.
export default function HeatCell({ level, className }: { level: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden
      className={cn("block size-full", className)}
    >
      <rect width="100" height="100" rx="18" className={getGridCellFillClasses(level)} />
    </svg>
  );
}
