"use client";

import { useChat } from "@ai-sdk/react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToolHeader } from "../tool-header";

export default function Chat() {
  const { messages, input, handleInputChange, handleSubmit, error, status } = useChat({
    maxSteps: 5,
  });

  const waiting = status === "submitted" || status === "streaming";

  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <div className="mx-auto max-w-2xl">
        <ToolHeader title="对话" />
        <div role="log" aria-label="对话记录" className="space-y-5 [overflow-wrap:anywhere]">
          {messages.map(m => (
            <div
              key={m.id}
              className={`max-w-[92%] whitespace-pre-wrap rounded-lg py-3 ${m.role === "user" ? "ml-auto w-fit bg-muted px-4" : ""}`}
            >
              <div className="mb-2 flex gap-3 text-xs text-muted-foreground">
                {m.role === "user" ? "你" : "AI"}
                {m.createdAt && <time>{new Date(m.createdAt).toLocaleTimeString()}</time>}
              </div>
              {m.content && <p>{m.content}</p>}
              {!!m.toolInvocations?.length && (
                <pre className="mt-2 overflow-x-auto text-xs">
                  {JSON.stringify(m.toolInvocations, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-4 break-all text-sm text-destructive">
            {error.message}
          </p>
        )}
        <form
          onSubmit={handleSubmit}
          className="sticky bottom-0 mt-4 flex gap-3 bg-background py-4"
        >
          <Input
            className="h-11 min-w-0 shadow-none"
            value={input}
            aria-label="消息"
            placeholder="输入消息…"
            onChange={handleInputChange}
          />
          <Button type="submit" className="h-11 shadow-none" disabled={waiting || !input.trim()}>
            发送
          </Button>
        </form>
      </div>
    </div>
  );
}
