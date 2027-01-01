import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { git } from "./store.mjs";
import { validatePath, integrate, inspect, checkWorktree } from "./worktree.mjs";

import { model as lunaModel } from "./adapters/luna.mjs";
import { validModel } from "./adapters/codebuddy.mjs";
const tools = ["opencode", "codebuddy", "luna"];
const active = ["starting", "running", "cancelling", "uncertain"];
const validId = id => typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,70}$/.test(id);
function number(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw Error("Invalid numeric limit");
  return value;
}
function plan(ctx, spec) {
  if (!Array.isArray(spec.tasks) || !spec.tasks.length) throw Error("Expected tasks");
  const ids = new Set(ctx.all().map(t => t.id));
  const head = git(ctx.root, ["rev-parse", "HEAD"]).trim();
  const tasks = spec.tasks.map(
    ({
      id,
      goal,
      files,
      context = [],
      deps = [],
      check,
      tool = "auto",
      model,
      routine = false,
    }) => {
      if (
        !validId(id) ||
        typeof routine !== "boolean" ||
        ids.has(id) ||
        ![goal, check].every(s => typeof s === "string" && s.trim()) ||
        !["auto", ...tools].includes(tool) ||
        (model !== undefined && (tool !== "codebuddy" || !validModel(model)))
      )
        throw Error("Invalid or duplicate task");
      ids.add(id);
      if (![files, context, deps].every(Array.isArray) || !files.length || !deps.every(validId))
        throw Error("Invalid task lists");
      const paths = [...files, ...context].map(validatePath);
      if (new Set(paths.map(p => p.toLowerCase())).size !== paths.length)
        throw Error("Duplicate path");
      return {
        id,
        goal,
        files,
        context,
        deps,
        check,
        tool,
        model,
        routine: routine || tool === "luna",
        head,
        attempts: [],
        timeout: number(spec.timeoutSeconds ?? 1800, 1, 86400),
        retries: number(spec.retries ?? 1, 0, 5),
        limit: number(spec.concurrency ?? 2, 1, 8),
      };
    },
  );
  const done = new Set();
  function visit(t, stack = []) {
    if (!t || stack.includes(t.id)) throw Error("Unknown or circular dependency");
    if (done.has(t.id)) return;
    for (const dep of t.deps)
      visit(
        tasks.find(d => d.id === dep),
        [...stack, t.id],
      );
    done.add(t.id);
  }
  tasks.forEach(t => visit(t));
  for (const t of tasks) ctx.save(t, "queued");
  return tasks.map(t => t.id);
}
function conflict(a, b) {
  const overlaps = (writes, reads) =>
    writes.some(p =>
      reads.some(q => {
        p = p.toLowerCase();
        q = q.toLowerCase();
        return p === q || p.startsWith(q + "/") || q.startsWith(p + "/");
      }),
    );
  return overlaps(a.files, [...b.files, ...b.context]) || overlaps(b.files, a.context);
}
function choose(t, all) {
  const available = tools.filter(
    tool => tool !== "luna" && process.env.PATH.split(":").some(dir => existsSync(join(dir, tool))),
  );
  if (
    t.tool === "auto" &&
    t.routine &&
    !t.attempts.length &&
    process.env.PATH.split(":").some(dir => existsSync(join(dir, "codex")))
  )
    return "luna";
  const attempts = all.flatMap(task => task.attempts);
  const scores = tool => {
    const recent = attempts
      .filter(a => a.tool === tool)
      .sort((a, b) => b.started - a.started)
      .slice(0, 5);
    return (
      (t.attempts.at(-1)?.tool === tool ? 10 : 0) +
      recent.reduce(
        (s, a) =>
          s +
          (a.result === "review"
            ? 0
            : ["quota", "permission", "unavailable"].includes(a.result)
              ? 8
              : 1),
        0,
      )
    );
  };
  return t.tool === "auto" ? available.sort((a, b) => scores(a) - scores(b))[0] : t.tool;
}
function dispatch(ctx, id) {
  const all = ctx.all();
  if (id) ctx.get(id);
  const launched = [];
  for (const t of all) {
    if (
      t.state !== "queued" ||
      (id && t.id !== id) ||
      !t.deps.every(dep => ctx.get(dep).state === "accepted")
    )
      continue;
    const busy = all.filter(x => active.includes(x.state) || x.state === "review");
    if (
      busy.length >= Math.min(t.limit, ...busy.map(x => x.limit)) ||
      busy.some(x => conflict(t, x))
    )
      continue;
    const tool = choose(t, all);
    if (!tool) throw Error("No local CLI");
    const token = randomUUID();
    const a = {
      token,
      tool,
      model: tool === "luna" ? lunaModel : tool === "codebuddy" ? t.model : undefined,
      started: Date.now(),
      dir: join(ctx.dir, token),
      costUSD: null,
      input: null,
      output: null,
    };
    t.attempts.push(a);
    ctx.save(t, "starting", tool);
    const worker = spawn(
      process.execPath,
      [fileURLToPath(new URL("./worker.mjs", import.meta.url)), t.id, token],
      { cwd: ctx.root, detached: true, stdio: "ignore" },
    );
    worker.on("error", () => {});
    a.pid = worker.pid;
    worker.unref();
    ctx.save(t);
    launched.push({ id: t.id, tool, model: a.model, pid: a.pid });
  }
  return launched;
}
function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code !== "ESRCH";
  }
}
function reconcile(ctx) {
  for (const t of ctx.all().filter(t => active.includes(t.state))) {
    const a = t.attempts.at(-1);
    if (alive(a.pid)) continue;
    if (alive(a.child)) {
      ctx.save(t, "uncertain");
      continue;
    }
    a.finished = Date.now();
    a.result = t.state === "cancelling" ? "cancelled" : "interrupted";
    ctx.save(t, a.result);
  }
}
function usage(ctx, id) {
  const tasks = id ? [ctx.get(id)] : ctx.all();
  const attempts = tasks.flatMap(t => t.attempts);
  return tools.map(tool => {
    const entries = attempts.filter(a => a.tool === tool);
    const metric = key => {
      const known = entries.map(a => a[key]).filter(Number.isFinite);
      return {
        knownTotal: known.length ? known.reduce((a, b) => a + b, 0) : null,
        unknown: entries.length - known.length,
      };
    };
    return {
      tool,
      attempts: entries.length,
      input: metric("input"),
      output: metric("output"),
      costUSD: metric("costUSD"),
    };
  });
}
function status(ctx) {
  return ctx
    .all()
    .map(
      ({
        id,
        state,
        goal,
        files,
        context,
        deps,
        attempts,
        updated,
        check,
        tool,
        model,
        routine,
        evidence,
      }) => ({
        id,
        state,
        goal,
        files,
        context,
        deps,
        updated,
        check,
        tool,
        model,
        routine,
        evidence,
        attempts: attempts.map(a => ({ ...a, token: undefined })),
      }),
    );
}
export function run(ctx, [command, id, arg, ...rest], spec) {
  return ctx.transaction(() => {
    switch (command) {
      case "plan":
        return plan(ctx, spec);
      case "usage":
        return usage(ctx, id);
      case "status":
        return status(ctx);
      case "resume":
        reconcile(ctx);
        return status(ctx);
      case "dispatch":
        return dispatch(ctx, id);
      case "events":
        return ctx.events(id);
    }
    const t = ctx.get(id);
    const a = t.attempts.at(-1);
    switch (command) {
      case "cancel":
        if (t.state === "starting") {
          a.result = "cancelled";
          ctx.save(t, "cancelled");
        } else if (t.state === "running") ctx.save(t, "cancelling");
        else if (t.state === "queued") ctx.save(t, "cancelled");
        else throw Error("Not cancellable");
        break;
      case "retry":
        if (
          ![
            "interrupted",
            "failed",
            "timeout",
            "unavailable",
            "transient",
            "quota",
            "syntax-error",
            "rejected",
            "cancelled",
          ].includes(t.state) ||
          !["auto", ...tools].includes(arg ?? "auto") ||
          (t.model !== undefined && (arg ?? "auto") !== "codebuddy")
        )
          throw Error("Retry requires a stopped, retryable task");
        t.tool = arg ?? "auto";
        ctx.save(t, "queued");
        break;
      case "diff":
        if (t.state !== "review") throw Error("Not ready");
        return inspect(t, a);
      case "review":
        if (arg === "reject" && t.state === "review") {
          ctx.save(t, "rejected");
          break;
        }
        integrate(ctx, t, arg, rest.join(" "));
        break;
      case "clean": {
        if (active.includes(t.state) || t.state === "review" || t.state === "queued")
          throw Error("Resolve task first");
        const retained = [];
        for (const attempt of t.attempts) {
          if (attempt.cleaned || !existsSync(attempt.dir)) continue;
          const accepted = attempt === a && t.state === "accepted";
          try {
            checkWorktree(t, attempt);
            if (git(attempt.dir, ["ls-files", "--others", "--ignored", "--exclude-standard", "-z"]))
              throw Error("Worktree changed");
            if (accepted && inspect(t, a).digest !== a.digest) throw Error("Worktree changed");
            git(ctx.root, ["worktree", "remove", ...(accepted ? ["--force"] : []), attempt.dir]);
          } catch (error) {
            // Retain evidence from earlier retries without blocking cleanup of the accepted result.
            if (attempt === a) throw error;
            retained.push(attempt.dir);
            continue;
          }
          attempt.cleaned = true;
        }
        ctx.save(t, t.state, retained.length ? "partial cleanup" : "cleaned");
        return { id, state: t.state, retained };
      }
      default:
        throw Error("Unknown command");
    }
    return { id, state: t.state };
  });
}
