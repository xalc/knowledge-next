"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { primaryNav } from "@/lib/site-nav";
import { ModeToggle } from "./theme-selector";
import UserProfile from "./profile";
import { HeaderLogo } from "./header-logo";
import SearchDialog from "./search-dialog";

export default function Header() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    if (!open || !window.matchMedia) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  const navigation = primaryNav.map(({ href, label }) => {
    const active = pathname === href || pathname.startsWith(href + "/");
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex h-11 items-center px-3 text-[15px] transition-colors hover:text-brand md:px-0",
          active
            ? "rounded-md bg-muted font-semibold md:bg-transparent md:after:absolute md:after:inset-x-1 md:after:bottom-0 md:after:h-[3px] md:after:rounded-full md:after:bg-[#f45120]"
            : "text-foreground/75",
        )}
        onClick={() => setOpen(false)}
      >
        {label}
      </Link>
    );
  });
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-md">
      <div className="site-width flex h-[71px] items-center justify-between gap-4 max-[360px]:gap-2">
        <Link
          href="/"
          className="flex items-center gap-2 text-[23px] font-bold tracking-[-0.045em] max-[360px]:gap-1 max-[360px]:text-xl"
        >
          <HeaderLogo className="max-[360px]:w-8" />
          HunterX
        </Link>
        <nav className="hidden items-center md:flex md:gap-6 lg:gap-9" aria-label="主导航">
          {navigation}
        </nav>
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <SearchDialog />
          <span className="mx-1 hidden h-4 w-px bg-border lg:block" />
          <ModeToggle />
          <UserProfile />
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              aria-label="导航菜单"
              className="grid size-9 place-items-center rounded-md hover:bg-accent md:hidden"
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={14}
              className="max-h-[var(--radix-popover-content-available-height)] w-56 overflow-y-auto rounded-xl p-2 md:hidden"
              aria-label="导航菜单"
            >
              <nav aria-label="移动导航">{navigation}</nav>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </header>
  );
}
