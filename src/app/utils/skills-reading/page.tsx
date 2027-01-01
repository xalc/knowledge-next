"use client";

import { useEffect, useState } from "react";
import { ToolHeader } from "../tool-header";
import { Copy, Loader2, PlayCircle, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type ToolName =
  | "reading.overview"
  | "reading.trend"
  | "reading.books"
  | "reading.notes"
  | "reading.plan";

const DEFAULT_ARGS: Record<ToolName, Record<string, unknown>> = {
  "reading.overview": { year: new Date().getFullYear() },
  "reading.trend": { year: new Date().getFullYear(), granularity: "month", periodDays: 90 },
  "reading.books": { status: "all", sort: "recent", limit: 20 },
  "reading.notes": { limit: 10 },
  "reading.plan": { year: new Date().getFullYear(), targetHours: 300 },
};

const TOOL_OPTIONS: { value: ToolName; label: string }[] = [
  { value: "reading.overview", label: "年度总览 · reading.overview" },
  { value: "reading.trend", label: "阅读趋势 · reading.trend" },
  { value: "reading.books", label: "书架明细 · reading.books" },
  { value: "reading.notes", label: "笔记状态 · reading.notes" },
  { value: "reading.plan", label: "阅读计划 · reading.plan" },
];

function safeFormat(value: unknown) {
  return JSON.stringify(value, null, 2);
}

export default function ReadingSkillsDebugPage() {
  const [toolName, setToolName] = useState<ToolName>("reading.overview");
  const [argsText, setArgsText] = useState(safeFormat(DEFAULT_ARGS["reading.overview"]));
  const [responseText, setResponseText] = useState("");
  const [toolList, setToolList] = useState("");
  const [action, setAction] = useState<"list" | "call" | null>(null);
  const loading = action !== null;
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setArgsText(safeFormat(DEFAULT_ARGS[toolName]));
    setResponseText("");
    setCopied(false);
    setError("");
  }, [toolName]);

  const loadTools = async () => {
    setAction("list");
    setError("");
    try {
      const response = await fetch("/api/skills/reading", { method: "GET" });
      const data = await response.json();
      setToolList(safeFormat(data));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "加载工具列表失败");
    } finally {
      setAction(null);
    }
  };

  const runTool = async () => {
    setAction("call");
    setResponseText("");
    setError("");
    try {
      const args = JSON.parse(argsText);
      if (!args || typeof args !== "object" || Array.isArray(args))
        throw new Error("请输入 JSON 对象");
      const payload = {
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args,
        },
      };
      const response = await fetch("/api/skills/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      setResponseText(safeFormat(data));
      if (!response.ok || data.error) setError(data.error?.message || "调用失败，请查看响应结果。");
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "调用失败");
    } finally {
      setAction(null);
    }
  };

  const copyCurl = async () => {
    setError("");
    try {
      const args = JSON.parse(argsText);
      if (!args || typeof args !== "object" || Array.isArray(args))
        throw new Error("请输入 JSON 对象");
      const body = safeFormat({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: toolName, arguments: args },
      });
      const curl = [
        "curl -X POST " + window.location.origin + "/api/skills/reading",
        "-H 'Content-Type: application/json'",
        "--data-raw '" + body.replaceAll("'", "'\\''") + "'",
      ].join(" ");
      await navigator.clipboard.writeText(curl);
      setCopied(true);
    } catch (error) {
      setError(
        error instanceof SyntaxError
          ? "JSON 格式有误，请检查参数。"
          : "复制失败，请检查参数与剪贴板权限。",
      );
    }
  };

  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <ToolHeader title="阅读工具调试" backHref="/dashboard" backLabel="管理后台">
        查看工具清单或调用 <code>/api/skills/reading</code> 查询数据。所有操作均为只读。
      </ToolHeader>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <Card className="min-w-0 rounded-none border-x-0 border-b-0 bg-transparent shadow-none">
          <CardHeader className="px-0">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Wrench className="h-4 w-4" />
              调用工具
            </CardTitle>
            <CardDescription>选择工具并填写 JSON 参数。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            <div className="space-y-2">
              <Label htmlFor="toolName">工具名</Label>
              <Select
                value={toolName}
                onValueChange={value => setToolName(value as ToolName)}
                disabled={loading}
              >
                <SelectTrigger id="toolName">
                  <SelectValue placeholder="选择工具" />
                </SelectTrigger>
                <SelectContent>
                  {TOOL_OPTIONS.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="toolArgs">参数（JSON）</Label>
              <Textarea
                id="toolArgs"
                className="min-h-[170px] bg-muted/40 p-4 font-mono leading-6 shadow-none sm:min-h-[220px]"
                value={argsText}
                disabled={loading}
                onChange={event => {
                  setArgsText(event.target.value);
                  setCopied(false);
                  setResponseText("");
                  setError("");
                }}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={runTool} disabled={loading} className="gap-2">
                {action === "call" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlayCircle className="h-4 w-4" />
                )}
                调用工具
              </Button>
              <Button variant="outline" onClick={copyCurl} disabled={loading} className="gap-2">
                <Copy className="h-4 w-4" />
                {copied ? "已复制" : "复制 cURL"}
              </Button>
              <Button variant="ghost" onClick={loadTools} disabled={loading}>
                {action === "list" ? "正在读取…" : "读取工具清单"}
              </Button>
            </div>
            {error ? (
              <p role="alert" className="break-all text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-none border-x-0 border-b-0 bg-transparent shadow-none">
          <CardHeader className="px-0">
            <CardTitle className="text-lg">响应结果</CardTitle>
            <CardDescription>此处显示接口返回的原始 JSON。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            <div className="space-y-2">
              <Label>tools/list</Label>
              <pre
                tabIndex={0}
                aria-label="工具清单"
                className="max-h-[180px] overflow-auto rounded-md border bg-muted/30 p-3 text-xs"
              >
                {toolList || "点击“读取工具清单”查看可用工具"}
              </pre>
            </div>

            <div className="space-y-2">
              <Label>tools/call</Label>
              <pre
                tabIndex={0}
                aria-label="工具调用结果"
                className="max-h-[280px] overflow-auto rounded-md border bg-muted/30 p-3 text-xs"
              >
                {responseText || "点击“调用工具”查看结构化响应"}
              </pre>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
