"use client";

import { Button } from "@/components/ui/button";
import {
  BookOpen,
  ChartNoAxesColumn,
  Loader2,
  LockKeyhole,
  RefreshCw,
  UnlockKeyhole,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const targets = [
  { key: "bookshelf", label: "书架与阅读进度", href: "/reading", icon: BookOpen },
  { key: "readingSummary", label: "每日阅读时长", href: "/reading/stats", icon: ChartNoAxesColumn },
];

const messages = {
  ready: "",
  loading: "正在同步，请保持页面打开",
  complete: "同步完成",
  partial: "部分数据未能同步，请查看执行日志",
  skipped: "服务器已关闭写入，本次同步已跳过",
  unauthorized: "登录已失效或当前账号无权限",
  failed: "同步失败，请查看执行日志",
  unknown: "未收到完整结果，请先核对数据再重试",
};

type Outcome = {
  state: keyof typeof messages;
  steps?: { step: string; ok: boolean; missingProgress?: number }[];
};

function readOutcome(log: string): Outcome {
  if (log.startsWith("[SYNC] Unauthorized")) return { state: "unauthorized" };
  if (log.includes("[SYNC][FATAL]")) return { state: "failed" };
  const marker = "[SYNC][RESULT] ";
  const index = log.lastIndexOf(marker);
  if (index === -1) return { state: "unknown" };
  try {
    const result = JSON.parse(log.slice(index + marker.length));
    if (result.skipped === true) return { state: "skipped" };
    if (typeof result.ok !== "boolean" || !Array.isArray(result.steps)) return { state: "unknown" };
    const steps = targets.flatMap(({ key }) => {
      const item = result.steps.find(entry => entry?.step === key && typeof entry.ok === "boolean");
      if (!item) return [];
      // The gateway may report a completed bookshelf step with individual progress failures.
      const missingProgress = Number(/\bprogressFailed=(\d+)/.exec(item.details)?.[1] ?? 0);
      return [{ step: key, ok: item.ok, missingProgress }];
    });
    if (!result.ok || steps.some(step => !step.ok || step.missingProgress > 0)) {
      return { state: steps.some(step => step.ok) ? "partial" : "failed", steps };
    }
    return { state: steps.length === targets.length ? "complete" : "unknown", steps };
  } catch {
    return { state: "unknown" };
  }
}

export default function DashboardPage({ enabled }: { enabled: boolean }) {
  const [log, setLog] = useState("");
  const [outcome, setOutcome] = useState<Outcome>({ state: "ready" });
  const { state, steps } = outcome;
  const loading = state === "loading";
  const canWrite = enabled && state !== "skipped";
  const Lock = canWrite ? UnlockKeyhole : LockKeyhole;

  async function handleStream() {
    if (!canWrite || loading) return;
    setOutcome({ state: "loading" });
    setLog("");
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        setOutcome({ state: "unauthorized" });
        return;
      }
      if (!response.ok || !response.body) {
        setLog(response.ok ? "服务器未返回数据流。" : `请求失败（HTTP ${response.status}）`);
        setOutcome({ state: "unknown" });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        setLog(text);
      }
      text += decoder.decode();
      setLog(text);
      setOutcome(readOutcome(text));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setLog(previous => `${previous}\n连接中断，${reason}`.trim());
      setOutcome({ state: "unknown" });
    }
  }

  return (
    <div className="grid min-w-0 items-start gap-12 [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16 xl:gap-20">
      <section aria-label="后台同步" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl bg-muted/70 p-5 sm:p-6">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2.5 text-lg font-semibold">
              <Lock aria-hidden className="size-5 text-brand" />
              后台写入已{canWrite ? "开启" : "关闭"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {canWrite
                ? "同步将更新数据库，请先确认已备份。"
                : "可在服务器启用写入，或在本地同步。"}
            </p>
          </div>
          {state === "unauthorized" ? (
            <Button asChild className="h-11 px-6 shadow-none">
              <Link href="/auth/signin">重新登录</Link>
            </Button>
          ) : (
            <Button
              onClick={handleStream}
              disabled={!canWrite || loading}
              className="h-11 px-6 shadow-none"
            >
              {loading ? (
                <Loader2 className="motion-safe:animate-spin" aria-hidden />
              ) : (
                <RefreshCw aria-hidden />
              )}
              {loading ? "同步中…" : "立即同步"}
            </Button>
          )}
        </div>
        <h2 className="mt-9 text-xl font-semibold">同步范围</h2>
        <ul className="mt-3 divide-y border-y">
          {targets.map(({ key, label, href, icon: Icon }) => {
            const step = steps?.find(item => item.step === key);
            return (
              <li key={key} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <Link
                  href={href}
                  className="flex min-h-11 items-center gap-3 font-medium hover:text-brand"
                >
                  <Icon className="size-5 text-muted-foreground" aria-hidden />
                  {label}
                </Link>
                {steps && (
                  <span
                    className={
                      step?.ok === false
                        ? "text-sm text-destructive"
                        : "text-sm text-muted-foreground"
                    }
                  >
                    {!step
                      ? "无结果"
                      : !step.ok
                        ? "失败"
                        : step.missingProgress
                          ? `${step.missingProgress} 本进度未更新`
                          : "已完成"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p role="status" className="mt-5 text-sm leading-6 text-muted-foreground">
          {messages[state]}
        </p>
        {(loading || log) && (
          <details key={state} open={state !== "complete"} className="mt-3 rounded-lg border">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">执行日志</summary>
            <pre
              role="log"
              aria-label="同步执行日志"
              aria-live="off"
              aria-busy={loading}
              tabIndex={0}
              className="max-h-80 overflow-y-auto whitespace-pre-wrap break-all rounded-b-lg bg-muted px-4 py-3 text-xs leading-6"
            >
              {log || "等待服务器响应…"}
            </pre>
          </details>
        )}
      </section>
      <aside aria-label="同步策略" className="min-w-0">
        <h2 className="mb-5 text-xl font-semibold">同步策略</h2>
        <dl className="space-y-6 text-sm leading-6 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px] [&_code]:text-foreground [&_dd]:mt-1.5 [&_dd]:text-muted-foreground [&_dt]:font-semibold">
          <div>
            <dt>后台写入</dt>
            <dd>
              默认关闭。此时请求 <code>GET /api/dashboard</code> 会返回 <code>[SYNC][SKIPPED]</code>
              。要启用写入，请在服务器设置
              <code className="mt-2 block w-fit">WEREAD_DASHBOARD_SYNC_ENABLED=true</code>
            </dd>
          </div>
          <div>
            <dt>执行时限</dt>
            <dd>后台同步最多运行 60 秒。耗时较长时，建议改用本地同步。</dd>
          </div>
          <div>
            <dt>本地同步</dt>
            <dd>
              配置 <code>DATABASE_URL</code> 和 <code>WEREAD_API_KEY</code>{" "}
              后，先备份数据库，再运行同步命令。
            </dd>
            <dd className="space-y-1.5 pt-1">
              <code className="block w-fit">pnpm backup:db</code>
              <code className="block w-fit">pnpm sync:weread:gateway</code>
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
