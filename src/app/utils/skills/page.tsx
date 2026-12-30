"use client";

import { ToolHeader } from "../tool-header";
import { useMemo } from "react";
import { useChat } from "@ai-sdk/react";
import { Loader2, Send, CornerDownLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const quickPrompts = [
  "根据今年的阅读计划，安排一下本周的阅读。",
  "从我的徽章里找出最擅长的 3 项技能。",
  "我想改博客，先列出最近的 5 篇文章。",
];

function stringifyToolResult(value: unknown) {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export default function SkillsAssistantPage() {
  const { messages, input, handleInputChange, handleSubmit, append, status, error } = useChat({
    api: "/api/skills-agent",
    maxSteps: 6,
  });

  const waiting = status === "submitted" || status === "streaming";

  const canSubmit = useMemo(() => input.trim().length > 0 && !waiting, [input, waiting]);

  const submitPrompt = async (prompt: string) => {
    if (waiting) return;
    await append({ role: "user", content: prompt });
  };

  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <div className="mx-auto max-w-3xl">
        <ToolHeader title="AI 助手">
          可以查询阅读计划、分析徽章，也可以直接修改博客。修改前需要登录。
        </ToolHeader>
        <section aria-label="示例提问" className="mb-8 divide-y border-y">
          {quickPrompts.map(prompt => (
            <button
              key={prompt}
              className="flex w-full items-center justify-between gap-4 py-4 text-left text-sm leading-6 transition-colors hover:text-brand disabled:opacity-60 sm:text-base"
              onClick={() => submitPrompt(prompt)}
              disabled={waiting}
            >
              {prompt}
              <CornerDownLeft aria-hidden className="size-4 shrink-0 text-brand" />
            </button>
          ))}
        </section>
        {messages.length > 0 && (
          <div role="log" aria-label="对话记录" className="mb-6 space-y-5 [overflow-wrap:anywhere]">
            {messages.map(message => (
              <div
                key={message.id}
                className={`max-w-[92%] rounded-xl px-4 py-3 text-sm ${
                  message.role === "user" ? "ml-auto w-fit bg-muted" : "pl-0"
                }`}
              >
                <div className="mb-2 text-xs opacity-80">
                  {message.role === "user" ? "你" : "AI 助手"}
                </div>

                {message.content ? (
                  <div className="whitespace-pre-wrap leading-relaxed">{message.content}</div>
                ) : (
                  <div className="text-xs opacity-70">（正在调用工具）</div>
                )}

                {message.toolInvocations && message.toolInvocations.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {message.toolInvocations.map(toolInvocation => (
                      <details
                        key={toolInvocation.toolCallId}
                        className="rounded-md border px-3 py-2"
                      >
                        <summary className="cursor-pointer text-xs font-medium">
                          工具 · {toolInvocation.toolName}
                        </summary>
                        {"result" in toolInvocation && (
                          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs">
                            {stringifyToolResult(toolInvocation.result)}
                          </pre>
                        )}
                        {"args" in toolInvocation && (
                          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs opacity-80">
                            {stringifyToolResult(toolInvocation.args)}
                          </pre>
                        )}
                      </details>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <form
          className="sticky bottom-0 space-y-3 rounded-xl border border-input bg-card p-4 focus-within:border-ring"
          onSubmit={event => {
            event.preventDefault();
            if (!canSubmit) return;
            handleSubmit(event);
          }}
        >
          <Textarea
            value={input}
            onChange={handleInputChange}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!canSubmit) return;
                handleSubmit();
              }
            }}
            rows={4}
            aria-label="发给 AI 助手的消息"
            placeholder="输入问题或具体的修改要求…"
            className="min-h-[92px] resize-none border-0 p-0 shadow-none focus-visible:ring-0 md:text-base"
          />
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-muted-foreground">回车发送，Shift + Enter 换行</p>
            <Button type="submit" disabled={!canSubmit} className="h-10 gap-2 shadow-none">
              {waiting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              发送
            </Button>
          </div>
          {error && (
            <p role="alert" className="break-all text-sm text-destructive">
              请求失败，{error.message}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
