"use client";

import { ToolHeader } from "../tool-header";
import { useRef } from "react";
import { ToolIllustration } from "../tool-illustration";
import { useChat } from "@ai-sdk/react";
import { BookOpen, Award, NotebookPen, Send, CornerDownLeft, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const quickPrompts = [
  { icon: BookOpen, prompt: "根据今年的阅读计划，安排一下本周的阅读。" },
  { icon: Award, prompt: "从我的徽章里找出最擅长的 3 项技能。" },
  { icon: NotebookPen, prompt: "我想改博客，先列出最近的 5 篇文章。" },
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
  const { messages, input, handleInputChange, handleSubmit, append, status, error, stop } = useChat(
    {
      api: "/api/skills-agent",
      maxSteps: 6,
    },
  );

  const waiting = status === "submitted" || status === "streaming";

  const canSubmit = input.trim().length > 0 && !waiting;
  const composer = useRef<HTMLTextAreaElement>(null);

  const submitPrompt = async (prompt: string) => {
    if (waiting) return;
    composer.current?.focus();
    await append({ role: "user", content: prompt });
  };

  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <div className="mx-auto max-w-3xl">
        <div className="relative">
          <ToolHeader title="AI 助手">查询阅读计划、分析徽章，或登录后修改博客信息。</ToolHeader>
          <div className="absolute bottom-0 right-0 hidden sm:block">
            <ToolIllustration name="assistant" />
          </div>
        </div>
        {messages.length > 0 && (
          <div role="log" aria-label="对话记录" className="mb-6 space-y-5 [overflow-wrap:anywhere]">
            {messages.map(message => (
              <div
                key={message.id}
                className={`max-w-[95%] rounded-xl px-4 py-3 text-[15px] ${
                  message.role === "user" ? "ml-auto w-fit bg-muted" : "pl-0"
                }`}
              >
                <div className="mb-2 text-xs opacity-80">
                  {message.role === "user" ? "你" : "AI 助手"}
                </div>

                {message.content ? (
                  <div className="whitespace-pre-wrap leading-7">{message.content}</div>
                ) : (
                  <div className="text-xs opacity-70">
                    {message.toolInvocations?.some(tool => !("result" in tool)) && waiting
                      ? "正在调用工具…"
                      : "工具调用"}
                  </div>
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
          className="sticky bottom-2 z-10 space-y-3 rounded-xl border border-input bg-card p-4 focus-within:border-ring sm:p-5"
          onSubmit={event => {
            event.preventDefault();
            if (!canSubmit) return;
            handleSubmit(event);
          }}
        >
          <Textarea
            ref={composer}
            value={input}
            onChange={handleInputChange}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!canSubmit) return;
                handleSubmit();
              }
            }}
            rows={messages.length ? 2 : 4}
            aria-label="发给 AI 助手的消息"
            placeholder="输入问题或具体的修改要求…"
            className="min-h-[56px] resize-none border-0 p-0 shadow-none focus-visible:ring-0 md:text-base"
          />
          <div className="flex items-center justify-between gap-4">
            <p role="status" className="text-xs text-muted-foreground">
              {waiting
                ? status === "submitted"
                  ? "正在等待回复…"
                  : "正在回复…"
                : "回车发送，Shift + Enter 换行"}
            </p>
            {waiting ? (
              <Button
                key="stop"
                type="button"
                onClick={stop}
                variant="outline"
                className="h-10 gap-2 shadow-none"
              >
                <Square aria-hidden className="size-4" />
                停止
              </Button>
            ) : (
              <Button
                key="send"
                type="submit"
                disabled={!canSubmit}
                className="h-10 gap-2 shadow-none"
              >
                <Send aria-hidden className="size-4" />
                发送
              </Button>
            )}
          </div>
          {error && (
            <p role="alert" className="break-all text-sm text-destructive">
              暂时无法获取回复，请稍后重试。
            </p>
          )}
        </form>
        {!waiting && (
          <details
            key={messages.length ? "chat" : "start"}
            open={!messages.length}
            className="mt-8"
          >
            <summary className="cursor-pointer py-2 text-sm font-medium text-muted-foreground">
              快捷提问
            </summary>
            <div className="mt-2 divide-y border-y">
              {quickPrompts.map(({ prompt, icon: Icon }) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => submitPrompt(prompt)}
                  className="group flex w-full items-center gap-3 py-4 text-left text-sm leading-6 hover:text-brand sm:gap-4 sm:text-base"
                >
                  <Icon aria-hidden className="size-5 shrink-0 text-brand" strokeWidth={1.7} />
                  {prompt}
                  <CornerDownLeft
                    aria-hidden
                    className="ml-auto size-4 shrink-0 text-muted-foreground group-hover:text-brand"
                  />
                </button>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
