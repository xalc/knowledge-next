"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Search, X } from "lucide-react";

import { autoEntries, scatteredEntries, type DirectoryLink } from "@/lib/nav-directory";
import { adminNav, primaryNav, publicTools } from "@/lib/site-nav";

type UnifiedItem = { label: string; href: string; description?: string };
type UnifiedGroup = { key: string; name: string; where: string; items: UnifiedItem[] };

const unifiedGroups: UnifiedGroup[] = [
  {
    key: "primaryNav",
    name: "主导航",
    where: "页头桌面导航与移动菜单",
    items: primaryNav.map(item => ({ label: item.label, href: item.href })),
  },
  {
    key: "publicTools",
    name: "公开工具",
    where: "/utils 工具箱卡片与首页工具箱",
    items: publicTools.map(tool => ({
      label: tool.title,
      href: tool.href,
      description: tool.description,
    })),
  },
  {
    key: "adminNav",
    name: "后台入口",
    where: "登录后头像下拉菜单",
    items: adminNav.map(item => ({ label: item.label, href: item.href })),
  },
];

const unifiedTotal = unifiedGroups.reduce((count, group) => count + group.items.length, 0);
const scatteredTotal = scatteredEntries.reduce((count, group) => count + group.links.length, 0);
const autoTotal = autoEntries.reduce((count, group) => count + group.links.length, 0);
const totalEntries = unifiedTotal + scatteredTotal + autoTotal;

function includes(text: string, query: string) {
  return text.toLowerCase().includes(query);
}

function PanelLink({ item }: { item: UnifiedItem }) {
  return (
    <Link
      href={item.href}
      className="group -mx-3 block rounded-xl px-3 py-2.5 transition-colors hover:bg-background/10"
    >
      <span className="flex items-center gap-1.5 text-[15px] font-medium leading-6 text-background/90 transition-colors group-hover:text-background">
        {item.label}
        <ArrowRight
          aria-hidden
          className="size-3.5 shrink-0 -translate-x-1 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-70 motion-reduce:transition-none"
        />
      </span>
      {item.description && (
        <span className="mt-0.5 block text-xs leading-5 text-background/60">
          {item.description}
        </span>
      )}
      <span className="font-geek mt-0.5 block break-all text-[11px] leading-4 text-background/55 group-hover:text-background/75">
        {item.href}
      </span>
    </Link>
  );
}

// 文件路径只在斜杠后换行，避免 break-all 把文件名截成两段。
function FilePath({ file }: { file: string }) {
  const segments = file.split("/");
  return (
    <p className="font-geek mt-1.5 break-words text-xs leading-5 text-muted-foreground">
      {segments.map((segment, index) => (
        <span key={index}>
          {segment}
          {index < segments.length - 1 && (
            <>
              /<wbr />
            </>
          )}
        </span>
      ))}
    </p>
  );
}

function EntryTile({ link }: { link: DirectoryLink }) {
  const Icon = link.external ? ArrowUpRight : ArrowRight;
  const className =
    "group flex min-w-[9rem] max-w-full flex-col rounded-xl bg-secondary px-4 py-3 transition-colors hover:bg-brand hover:text-background";
  const body = (
    <>
      <span className="flex items-center gap-2 text-[15px] font-medium leading-5">
        {link.label}
        <Icon
          aria-hidden
          className="size-3.5 shrink-0 opacity-40 transition-transform duration-200 group-hover:opacity-100 motion-safe:group-hover:translate-x-0.5"
        />
      </span>
      <span className="font-geek mt-1 break-all text-[11px] leading-4 text-muted-foreground group-hover:text-background/70">
        {link.href}
      </span>
    </>
  );

  return link.external ? (
    <a href={link.href} target="_blank" rel="noopener noreferrer" className={className}>
      {body}
    </a>
  ) : (
    <Link href={link.href} className={className}>
      {body}
    </Link>
  );
}

function AutoLink({ link }: { link: DirectoryLink }) {
  const className =
    "inline-flex items-center gap-1 text-[15px] font-medium text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:decoration-brand";
  const body = (
    <>
      {link.label}
      {link.external && <ArrowUpRight aria-hidden className="size-3.5" />}
    </>
  );

  return link.external ? (
    <a href={link.href} target="_blank" rel="noopener noreferrer" className={className}>
      {body}
    </a>
  ) : (
    <Link href={link.href} className={className}>
      {body}
    </Link>
  );
}

export function NavDirectory() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtering = q.length > 0;

  const filteredUnified = unifiedGroups
    .map(group => {
      const groupHit = includes(`${group.name} ${group.key} ${group.where}`, q);
      return {
        ...group,
        items: groupHit
          ? group.items
          : group.items.filter(item =>
              includes(`${item.label} ${item.href} ${item.description ?? ""}`, q),
            ),
      };
    })
    .filter(group => group.items.length > 0);

  const filteredScattered = scatteredEntries
    .map(group => {
      const headerHit = includes(`${group.area} ${group.file}`, q);
      return {
        ...group,
        links: headerHit
          ? group.links
          : group.links.filter(link => includes(`${link.label} ${link.href}`, q)),
      };
    })
    .filter(group => group.links.length > 0);

  const filteredAuto = autoEntries
    .map(group => {
      const headerHit = includes(`${group.area} ${group.source}`, q);
      return {
        ...group,
        links: headerHit
          ? group.links
          : group.links.filter(link => includes(`${link.label} ${link.href}`, q)),
      };
    })
    .filter(group => group.links.length > 0);

  const hits =
    filteredUnified.reduce((count, group) => count + group.items.length, 0) +
    filteredScattered.reduce((count, group) => count + group.links.length, 0) +
    filteredAuto.reduce((count, group) => count + group.links.length, 0);

  const hasUnified = filteredUnified.length > 0;
  const hasScattered = filteredScattered.length > 0;
  const hasAuto = filteredAuto.length > 0;

  const toc = [
    {
      id: "unified",
      label: "统一管理",
      count: unifiedTotal,
      hint: <code className="font-geek">src/lib/site-nav.ts</code>,
      visible: hasUnified,
    },
    {
      id: "scattered",
      label: "散落的入口",
      count: scatteredTotal,
      hint: `${scatteredEntries.length} 处文件`,
      visible: hasScattered,
    },
    {
      id: "auto",
      label: "自动生成",
      count: autoTotal,
      hint: `${autoEntries.length} 类数据源`,
      visible: hasAuto,
    },
  ];

  return (
    <div>
      <nav aria-label="本页目录" className="grid grid-cols-3 gap-x-4 gap-y-6 sm:gap-x-6">
        {toc.map(entry => {
          const body = (
            <>
              <span className="font-literary block text-[2.25rem] font-bold tabular-nums leading-none sm:text-[2.75rem]">
                {entry.count}
              </span>
              <span className="mt-2.5 flex items-center gap-1.5 text-sm font-semibold transition-colors group-hover:text-brand sm:mt-3 sm:text-[15px]">
                {entry.label}
                <ArrowDown
                  aria-hidden
                  className="hidden size-3.5 -translate-y-0.5 opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-60 motion-reduce:transition-none sm:block"
                />
              </span>
              <span className="mt-1 hidden text-xs text-muted-foreground sm:block">
                {entry.hint}
              </span>
            </>
          );

          return entry.visible ? (
            <a key={entry.id} href={`#${entry.id}`} className="group block">
              {body}
            </a>
          ) : (
            <div key={entry.id} className="opacity-40">
              {body}
            </div>
          );
        })}
      </nav>

      <div className="mt-9 flex flex-col gap-4 sm:mt-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <label htmlFor="nav-filter" className="sr-only">
            筛选入口
          </label>
          <input
            id="nav-filter"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="筛选入口、路径或文件…"
            className="h-11 w-full rounded-full bg-secondary pl-11 pr-10 text-[15px] text-foreground placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清空筛选输入"
              className="absolute right-2.5 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
        <p className="text-sm tabular-nums text-muted-foreground" aria-live="polite">
          {filtering ? `命中 ${hits} / ${totalEntries} 个入口` : `共 ${totalEntries} 个入口`}
        </p>
      </div>

      <div className="mt-10 space-y-14 sm:mt-12 sm:space-y-16">
        {filtering && hits === 0 ? (
          <div className="rounded-3xl bg-secondary/60 px-6 py-16 text-center">
            <p className="text-base font-medium">没有匹配「{query.trim()}」的入口</p>
            <p className="mt-1 text-sm text-muted-foreground">试试入口名称、路径或文件名。</p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-5 inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
            >
              清除筛选
            </button>
          </div>
        ) : (
          <>
            {hasUnified && (
              <section
                id="unified"
                aria-labelledby="unified-title"
                className="scroll-mt-24 rounded-3xl bg-foreground p-6 text-background sm:p-9 lg:p-10"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <h2
                    id="unified-title"
                    className="font-literary text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]"
                  >
                    统一管理
                  </h2>
                  <code className="font-geek text-xs text-background/60">src/lib/site-nav.ts</code>
                </div>
                <p className="mt-3 max-w-xl text-sm leading-6 text-background/65">
                  改这一个文件，页头、工具箱、首页和头像菜单同时生效。
                </p>
                <div className="mt-8 grid gap-8 md:grid-cols-3 md:gap-6 lg:gap-10">
                  {filteredUnified.map(group => (
                    <div key={group.key}>
                      <h3 className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-[15px] font-semibold">{group.name}</span>
                        <code className="font-geek text-[11px] text-background/55">
                          {group.key}
                        </code>
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-background/60">{group.where}</p>
                      <ul className="mt-3 space-y-0.5">
                        {group.items.map(item => (
                          <li key={item.href}>
                            <PanelLink item={item} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {hasScattered && (
              <section id="scattered" aria-labelledby="scattered-title" className="scroll-mt-24">
                <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                  <div>
                    <h2
                      id="scattered-title"
                      className="font-literary text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]"
                    >
                      散落的入口
                    </h2>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
                      这些链接直接写在各自组件里。要改文案或地址，按下面的文件路径去改。
                    </p>
                  </div>
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {scatteredEntries.length} 处文件 · {scatteredTotal} 个入口
                  </p>
                </header>
                <div>
                  {filteredScattered.map(group => (
                    <div
                      key={group.area}
                      className="grid gap-3 py-7 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]"
                    >
                      <div>
                        <h3 className="text-[17px] font-semibold leading-snug">{group.area}</h3>
                        <FilePath file={group.file} />
                      </div>
                      <ul className="flex flex-wrap content-start gap-2">
                        {group.links.map(link => (
                          <li key={link.href + link.label}>
                            <EntryTile link={link} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {hasAuto && (
              <section
                id="auto"
                aria-labelledby="auto-title"
                className="scroll-mt-24 rounded-3xl bg-secondary/60 p-6 sm:p-9 lg:p-10"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <h2
                    id="auto-title"
                    className="font-literary text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]"
                  >
                    自动生成
                  </h2>
                  <p className="text-sm text-muted-foreground">新增内容后自动出现，不用手改</p>
                </div>
                <ul className="mt-6 grid gap-6">
                  {filteredAuto.map(group => (
                    <li
                      key={group.area}
                      className="grid gap-2 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto] md:items-baseline md:gap-6"
                    >
                      <h3 className="text-[15px] font-semibold leading-6">{group.area}</h3>
                      <p className="text-sm leading-6 text-muted-foreground">{group.source}</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {group.links.map(link => (
                          <AutoLink key={link.href + link.label} link={link} />
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
