"use client";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";

const choices = [
  ["light", "浅色"],
  ["zinc", "浅锌灰"],
  ["rose", "浅玫瑰"],
  ["yellow", "浅金黄"],
  ["dark", "深色"],
  ["zinc-dark", "深锌灰"],
  ["rose-dark", "深玫瑰"],
  ["yellow-dark", "深金黄"],
];

export default function ThemeSwitcher() {
  const { setTheme, theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const active = mounted ? theme : null;
  return (
    <section aria-label="切换主题">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">配色</h2>
        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm hover:bg-muted aria-pressed:bg-muted"
          aria-pressed={active === "system"}
          onClick={() => setTheme("system")}
        >
          <Monitor aria-hidden className="size-4" />
          跟随系统
          {active === "system" && <Check className="size-4" aria-hidden />}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 sm:gap-6">
        {choices.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="group rounded-lg text-left"
            aria-pressed={active === value}
            onClick={() => setTheme(value)}
          >
            <span
              aria-hidden
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border bg-background px-4 py-4 text-foreground sm:px-5 sm:py-6",
                value,
                active === value
                  ? "outline outline-2 outline-offset-2 outline-current"
                  : "group-hover:border-current",
              )}
            >
              <span className="font-serif text-2xl font-bold sm:text-3xl">Aa</span>
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="h-1.5 w-4/5 rounded bg-foreground" />
                <span className="h-1.5 rounded bg-muted-foreground/50" />
                <span className="mt-1 h-3 w-1/2 rounded-sm bg-primary" />
              </span>
            </span>
            <span className="mt-2 flex h-6 items-center justify-between text-sm font-medium">
              {label}
              {active === value && <Check aria-hidden className="size-4 text-brand" />}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
