import { Button } from "@/components/ui/button";
import PopoverWrap from "./popover";
import { HeaderLogo } from "@/components/header/header-logo";
import ThemeSwitcher from "./theme-switcher";
import { ToolHeader } from "../tool-header";

export const metadata = { title: "主题预览" };

const colors = [
  "brand",
  "background",
  "foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "card",
  "card-foreground",
  "destructive",
  "destructive-foreground",
  "border",
  "ring",
];

export default function ThemeChange() {
  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <ToolHeader title="主题预览">选择配色后全站生效，浏览器会保留你的选择。</ToolHeader>
      <ThemeSwitcher />
      <section className="mt-10 border-t pt-7">
        <h2 className="mb-5 text-xl font-semibold">组件</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button>主要按钮</Button>
          <Button variant="destructive">危险操作</Button>
          <Button variant="outline">描边按钮</Button>
          <Button variant="secondary">次要按钮</Button>
          <Button variant="ghost">透明按钮</Button>
          <Button variant="link">链接</Button>
          <PopoverWrap />
        </div>
      </section>
      <section className="mt-10 border-t pt-7">
        <h2 className="mb-5 text-xl font-semibold">主题色</h2>
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(208px,1fr))] gap-4 text-sm">
          {colors.map(color => (
            <li className="flex items-center gap-3" key={color}>
              <span
                className="size-8 shrink-0 rounded-md border"
                style={{ backgroundColor: `hsl(var(--${color}))` }}
              />
              <code className="break-all">{color}</code>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-10 border-t pt-7">
        <h2 className="mb-5 text-xl font-semibold">标志</h2>
        <div className="flex gap-5">
          <HeaderLogo className="h-14 w-[72px]" />
        </div>
      </section>
    </div>
  );
}
