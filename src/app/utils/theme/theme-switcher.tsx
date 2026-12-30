"use client";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

const labels: Record<string, string> = {
  light: "浅色",
  dark: "深色",
  zinc: "浅锌灰",
  "zinc-dark": "深锌灰",
  rose: "浅玫瑰",
  "rose-dark": "深玫瑰",
  yellow: "浅金黄",
  "yellow-dark": "深金黄",
  system: "跟随系统",
};

export default function ThemeSwitcher() {
  const { setTheme, themes, theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="切换主题">
      {themes.map(value => {
        const active = mounted && theme === value;
        return (
          <Button
            key={value}
            variant={active ? "default" : "outline"}
            className="h-10 gap-2 px-3 shadow-none"
            aria-pressed={active}
            onClick={() => setTheme(value)}
          >
            {active && <Check aria-hidden />}
            {labels[value] ?? value}
          </Button>
        );
      })}
    </div>
  );
}
