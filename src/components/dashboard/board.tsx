"use client";

import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";

export default function DashboardPage() {
  const [data, setData] = useState("");
  const [loading, setLoading] = useState(false);

  const handleStream = async () => {
    setLoading(true);
    setData("");

    try {
      const response = await fetch("/api/dashboard");
      const reader = response.body?.getReader();

      if (!reader) {
        setData("No response stream returned from /api/dashboard.");
        return;
      }

      const decoder = new TextDecoder("utf-8");
      let accumulatedData = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        accumulatedData += decoder.decode(value, { stream: true });
        setData(accumulatedData);
      }

      accumulatedData += decoder.decode();
      setData(accumulatedData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setData(`[SYNC][FATAL] ${message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1 className="page-title">同步微信读书</h1>
      <p className="mb-8 mt-4 leading-7 text-muted-foreground">
        通过微信读书技能网关更新站内数据。默认关闭写入，点击同步后可在下方查看执行结果。
      </p>
      <Button onClick={handleStream} disabled={loading} className="h-11 px-6 shadow-none">
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
        {loading ? "同步中…" : "立即同步"}
      </Button>
      {(loading || data) && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">同步结果</h2>
          <pre
            role="log"
            aria-busy={loading}
            tabIndex={0}
            className="max-h-96 overflow-y-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-5 text-sm leading-6"
          >
            {data || "等待服务器响应…"}
          </pre>
        </section>
      )}
      <section className="mt-12 border-t pt-7">
        <h2 className="mb-4 text-xl font-semibold">同步策略</h2>
        <dl className="space-y-5 text-sm leading-6 [overflow-wrap:anywhere] [&_code]:text-foreground [&_dd]:text-muted-foreground [&_dt]:font-semibold">
          <div>
            <dt>后台写入</dt>
            <dd>
              默认请求 <code>GET /api/dashboard</code> 会返回 <code>[SYNC][SKIPPED]</code>
              。将环境变量设为 <code>WEREAD_DASHBOARD_SYNC_ENABLED=true</code> 即可启用写入。
            </dd>
          </div>
          <div>
            <dt>本地同步</dt>
            <dd>
              配置 <code>DATABASE_URL</code> 和 <code>WEREAD_API_KEY</code>，先运行{" "}
              <code>pnpm backup:db</code> 备份，再运行 <code>pnpm sync:weread:gateway</code>。
            </dd>
          </div>
          <div>
            <dt>执行时限</dt>
            <dd>后台同步接口的执行时限为 60 秒。耗时更长的任务请在本地运行。</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
