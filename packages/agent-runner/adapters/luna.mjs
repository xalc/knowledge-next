export const model = "gpt-6-luna";
export const args = [
  "exec",
  "--model",
  model,
  "--effort",
  "low",
  "--json",
  "--ephemeral",
  "--sandbox",
  "read-only",
  "--skip-git-repo-check",
  "--no-read-memories",
  "--no-subagents",
  "--web-search",
  "disabled",
  "--ignore-user-config",
  "--disable",
  "apps",
  "--disable",
  "shell_tool",
  "-",
];

export function parse(raw) {
  const events = raw
    .trim()
    .split("\n")
    .map(line => JSON.parse(line));
  const last = events.findLast(e => e.type === "turn.completed" || e.type === "turn.failed");
  const message = events.findLast(
    e => e.type === "item.completed" && e.item?.type === "agent_message",
  );
  return {
    text: message?.item.text,
    session: events.find(e => e.type === "thread.started")?.thread_id,
    input: last?.usage?.input_tokens ?? null,
    output: last?.usage?.output_tokens ?? null,
    costUSD: null,
    error:
      last?.type === "turn.completed"
        ? null
        : last?.error?.message || events.findLast(e => e.type === "error")?.message || "incomplete",
  };
}
