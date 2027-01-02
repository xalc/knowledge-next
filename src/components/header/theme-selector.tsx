"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

const subscribe = () => () => {};

export function ModeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const current = mounted ? resolvedTheme : undefined;
  const dark = current === "dark" || !!current?.endsWith("-dark");

  function toggle() {
    if (!current || current === "light" || current === "dark") {
      setTheme(dark ? "light" : "dark");
    } else {
      setTheme(dark ? current.slice(0, -5) : `${current}-dark`);
    }
  }

  return (
    <button
      type="button"
      aria-label="切换主题"
      aria-pressed={dark}
      title={dark ? "切换到浅色" : "切换到深色"}
      className="grid size-9 place-items-center rounded-md transition-colors hover:bg-accent"
      onClick={toggle}
    >
      {dark ? <Sun className="size-5" /> : <Moon className="size-[19px]" />}
    </button>
  );
}
