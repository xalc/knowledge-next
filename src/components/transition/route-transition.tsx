"use client";

import type * as React from "react";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import {
  canClaimNavigationFocus,
  markNavigationTarget,
  noteNavigationClick,
} from "@/lib/utils/navigation-focus";
interface RouteTransitionProps {
  children: React.ReactNode;
}

export function RouteTransition({ children }: RouteTransitionProps) {
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  const motionKey = pathname.split("/")[1];

  // Let the destination page (when it renders) claim focus for its heading.
  if (previousPathname.current !== pathname) markNavigationTarget(pathname);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      noteNavigationClick(target);
    };
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    if (window.location.hash) return;
    const main = document.getElementById("main");
    // Skip if a destination heading already took focus, or if the user moved
    // focus elsewhere while the new page was loading.
    if (!main || main.contains(document.activeElement) || !canClaimNavigationFocus()) return;
    main.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <AnimatePresence mode="sync" initial={false}>
      <motion.div
        key={motionKey}
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.25,
          ease: "easeInOut",
        }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
