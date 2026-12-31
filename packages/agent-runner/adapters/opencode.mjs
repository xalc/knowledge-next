export const args = ["run", "--standalone", "--format", "json"];
export function parse(raw) {
  const events = raw
    .trim()
    .split("\n")
    .map(line => JSON.parse(line));
  const steps = events.filter(e => e.type === "step_finish").map(e => e.part);
  function sum(values) {
    return values.length && values.every(Number.isFinite)
      ? values.reduce((a, b) => a + b, 0)
      : null;
  }
  return {
    session: events.find(e => e.sessionID)?.sessionID,
    text: events
      .filter(e => e.type === "text")
      .map(e => e.part.text)
      .join(""),
    error: JSON.stringify(events.find(e => e.type === "error")?.error),
    costUSD: sum(steps.map(s => s.cost)),
    input: sum(steps.map(s => s.tokens?.input)),
    output: sum(steps.map(s => s.tokens?.output)),
  };
}
