export const args = [
  "-p",
  "--output-format",
  "json",
  "--strict-mcp-config",
  "--no-session-persistence",
  "--setting-sources",
  "user",
  "--tools",
  "",
  "--max-turns",
  "3",
];
export function validModel(model) {
  return typeof model === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(model);
}
export function argsFor(model) {
  if (!validModel(model)) throw Error("Invalid model");
  return [...args, "--model", model];
}
export function parse(raw) {
  const data = JSON.parse(raw);
  const result = Array.isArray(data) ? data.findLast(x => x.type === "result") : data;
  const u = result?.usage;
  const provider = Array.isArray(data)
    ? data.findLast(x => x.role === "assistant" && x.providerData?.model)?.providerData
    : result?.providerData;
  return {
    reportedModel: validModel(provider?.model) ? provider.model : undefined,
    text: result?.result,
    session: result?.session_id,
    costUSD: result?.total_cost_usd ?? null,
    input: u?.input_tokens ?? null,
    output: u?.output_tokens ?? null,
    error: result?.permission_denials?.length
      ? "permission denied"
      : result?.is_error || result?.subtype !== "success"
        ? result?.result || "failure"
        : null,
  };
}
