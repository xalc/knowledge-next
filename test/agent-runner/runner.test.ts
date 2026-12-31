// @vitest-environment node
import { it, expect, afterEach } from "vitest";
import { execFileSync, execFile } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const script = resolve("scripts/agents.mjs");
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function fixture() {
  const home = mkdtempSync(join(tmpdir(), "runner-"));
  dirs.push(home);
  const root = join(home, "project");
  mkdirSync(root);
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    HOME: home,
    PATH: home + ":" + process.env.PATH,
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, env });
  git("init", "-q");
  writeFileSync(join(root, "src.txt"), "one");
  git("add", "src.txt");
  git("-c", "user.name=test", "-c", "user.email=t@example.invalid", "commit", "-qm", "init");
  for (const cmd of ["opencode", "codebuddy", "codex"])
    writeFileSync(
      join(home, cmd),
      `#!/usr/bin/env node
const fs=require('node:fs')
const {goal,writable,files}=JSON.parse(fs.readFileSync(0,'utf8').split('\\n').at(-1))
if(goal==='transient'&&!fs.existsSync(process.env.HOME+'/once')){
 fs.writeFileSync(process.env.HOME+'/once','')
 console.error('429'); process.exit(1)
}
if(goal==='quota'){
 console.log(JSON.stringify({type:'error',error:{type:'provider.free-limit',status:429}}))
 process.exit(1)
}
if(goal==='denied'){ console.error('permission denied');process.exit(1) }
const path=goal==='escape'?'../outside':writable[0]
const text=JSON.stringify({edits:[{path,content:(files[path]||'')+'!'}]})
setTimeout(()=>{
 if(process.argv[1].endsWith('/codex')){
 if(!process.argv.includes('gpt-6-luna')||!process.argv.includes('--no-subagents'))process.exit(1)
 console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text}}))
 console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:12,output_tokens:6}}))
 }else if(process.argv[1].endsWith('codebuddy')){
 fs.writeFileSync(process.env.HOME+'/codebuddy-argv-'+goal+'.json',JSON.stringify(process.argv.slice(2)))
 console.log(JSON.stringify([{role:'assistant',providerData:{model:'deepseek-v4.1-flash-free'}},{type:'result',subtype:'success',result:text,total_cost_usd:0.01}]))
 }else console.log(JSON.stringify({type:'text',part:{text}}))
},goal==='slow'?20000:10)
`,
      { mode: 0o700 },
    );
  function run(cmd: string, spec?: unknown) {
    return JSON.parse(
      execFileSync(process.execPath, [script, ...cmd.split(" ")], {
        env,
        cwd: root,
        input: JSON.stringify(spec),
        encoding: "utf8",
        stdio: "pipe",
      }),
    );
  }
  async function wait(id: string, state: string) {
    for (let i = 0; i < 90; i++) {
      const task = run("status").find((x: { id: string }) => x.id === id);
      if (task.state === state) return task.attempts.at(-1);
      await delay(80);
    }
    throw Error(JSON.stringify(run("status")));
  }
  function dispatch() {
    return new Promise<number>((resolve, reject) =>
      execFile(process.execPath, [script, "dispatch"], { env, cwd: root }, (err, out) =>
        err ? reject(err) : resolve(JSON.parse(out).length),
      ),
    );
  }
  return { root, run, wait, dispatch, env };
}
const task = (id: string, goal = "edit", path = id) => ({
  id,
  goal,
  files: [path],
  check: "compare output",
});
it("fills a slot after review, inherits dependency patches and cancels a running job", async () => {
  const { root, run, wait } = fixture();
  run("plan -", {
    tasks: [
      task("a", "edit", "src.txt"),
      task("b", "slow"),
      { ...task("c", "edit", "src.txt"), deps: ["a"] },
    ],
  });
  expect(run("dispatch")).toHaveLength(2);
  expect(run("dispatch")).toHaveLength(0);
  const a = await wait("a", "review");
  expect(run("resume")[0].state).toBe("review");
  expect(run("dispatch")).toHaveLength(0);
  expect(() => run("review a bad verified")).toThrow();
  expect(run("diff a").patch).toContain("+one!");
  run("review a " + a.digest + " verified");
  run("clean a");
  expect(run("dispatch")[0].id).toBe("c");
  const c = await wait("c", "review");
  expect(c.costUSD).toBeNull();
  run("review c " + c.digest + " tested");
  expect(readFileSync(join(root, "src.txt"), "utf8")).toBe("one!!");
  run("cancel b");
  await wait("b", "cancelled");
  expect(run("events b").at(-1).state).toBe("cancelled");
}, 20000);
it("checks cycles, sensitive inputs, overlap, stale changes and out of scope results", async () => {
  const { run, root, wait, env } = fixture();
  for (const value of [
    { ...task("cycle"), deps: ["cycle"] },
    task("bad", "edit", ".env"),
    task("bad", "edit", "../x"),
    task("bad", "edit", "src/notes/private.md"),
    task("bad", "edit", "backups/export.json"),
    task("bad", "edit", "keys/id_ed25519"),
  ]) {
    expect(() => run("plan -", { tasks: [value] })).toThrow();
  }
  run("plan -", { tasks: [task("x"), task("y", "edit", "x"), task("z", "escape")] });
  expect(run("dispatch").map((x: { id: string }) => x.id)).toEqual(["x", "z"]);
  const a = await wait("x", "review");
  await wait("z", "blocked");
  writeFileSync(join(root, "x"), "user");
  expect(() => run("review x " + a.digest + " checked")).toThrow();
  expect(readFileSync(join(root, "x"), "utf8")).toBe("user");
  expect(existsSync(join(root, "outside"))).toBe(false);
  writeFileSync(join(a.dir, "extra"), "unknown");
  expect(() => run("diff x")).toThrow();
  const object = execFileSync("git", ["hash-object", "extra"], {
    cwd: a.dir,
    encoding: "utf8",
    env,
  }).trim();
  expect(() =>
    execFileSync("git", ["cat-file", "-e", object], { cwd: a.dir, stdio: "pipe", env }),
  ).toThrow();
}, 15000);
it("bounds retries, records usage, handles permissions and times out", async () => {
  const { run, wait } = fixture();
  run("plan -", {
    timeoutSeconds: 2,
    tasks: [
      { ...task("a", "transient"), tool: "codebuddy" },
      task("b", "denied"),
      task("c", "slow"),
    ],
  });
  run("dispatch");
  await wait("b", "permission");
  expect(() => run("retry b")).toThrow();
  await wait("a", "queued");
  run("dispatch");
  expect((await wait("a", "review")).costUSD).toBe(0.01);
  await wait("c", "timeout");
  expect(run("status")[0].attempts).toHaveLength(2);
  expect(run("usage a")[1].costUSD).toEqual({ knownTotal: 0.01, unknown: 1 });
}, 15000);
it("passes an explicit CodeBuddy model and rejects invalid model plans", async () => {
  const { run, wait, env } = fixture();
  for (const value of [
    { ...task("auto"), tool: "auto", model: "deepseek-v4.1-flash" },
    { ...task("other"), tool: "opencode", model: "deepseek-v4.1-flash" },
    { ...task("luna"), tool: "luna", model: "deepseek-v4.1-flash" },
    { ...task("unsafe"), tool: "codebuddy", model: "bad model" },
    { ...task("leading"), tool: "codebuddy", model: "-bad" },
  ]) {
    expect(() => run("plan -", { tasks: [value] })).toThrow();
  }
  run("plan -", {
    tasks: [{ ...task("model"), tool: "codebuddy", model: "deepseek-v4.1-flash" }],
  });
  expect(run("dispatch")[0].model).toBe("deepseek-v4.1-flash");
  const a = await wait("model", "review");
  expect(a.model).toBe("deepseek-v4.1-flash");
  expect(a.reportedModel).toBe("deepseek-v4.1-flash-free");
  expect(run("status")[0].model).toBe("deepseek-v4.1-flash");
  const argv = JSON.parse(
    readFileSync(join(String(env.HOME), "codebuddy-argv-edit.json"), "utf8"),
  ) as string[];
  expect(argv).toContain("--model");
  expect(argv[argv.indexOf("--model") + 1]).toBe("deepseek-v4.1-flash");
  expect(argv).toContain("--no-session-persistence");
  expect(argv).toContain("--strict-mcp-config");
  expect(argv[argv.indexOf("--tools") + 1]).toBe("");
  run("review model reject");
  expect(() => run("retry model opencode")).toThrow();
  expect(() => run("retry model")).toThrow();
  run("retry model codebuddy");
  expect(run("dispatch model")[0].model).toBe(a.model);
  const retry = await wait("model", "review");
  run("review model " + retry.digest + " verified");
  expect(run("clean model").retained).toEqual([a.dir]);
  expect(existsSync(retry.dir)).toBe(false);
  expect(readFileSync(join(a.dir, "model"), "utf8")).toBe("!");
}, 15000);
it("refuses changed indexes, stale patches and unexpected files during cleanup", async () => {
  const { run, wait, env, root } = fixture();
  run("plan -", { tasks: [task("change", "edit", "src.txt")] });
  run("dispatch change");
  const a = await wait("change", "review");
  const review = "review change " + a.digest + " verified";
  const git = (...args: string[]) => execFileSync("git", args, { cwd: a.dir, env });
  git("add", "src.txt");
  expect(() => run(review)).toThrow(/staged changes/);
  git("restore", "--staged", "src.txt");
  writeFileSync(join(a.dir, "src.txt"), "different");
  expect(() => run(review)).toThrow(/Stale review/);
  expect(readFileSync(join(root, "src.txt"), "utf8")).toBe("one");
  writeFileSync(join(a.dir, "src.txt"), "one!");
  run(review);
  const extra = join(a.dir, "unexpected.txt");
  writeFileSync(extra, "keep me");
  expect(() => run("clean change")).toThrow();
  expect(readFileSync(extra, "utf8")).toBe("keep me");
  rmSync(extra);
  run("clean change");
  expect(existsSync(a.dir)).toBe(false);
}, 15000);
it("claims a task once across sessions and preserves review after dispatcher exit", async () => {
  const { run, dispatch, wait } = fixture();
  run("plan -", { tasks: [task("one")] });
  expect((await Promise.all([dispatch(), dispatch()])).sort()).toEqual([0, 1]);
  await wait("one", "review");
  expect(run("resume")[0].attempts).toHaveLength(1);
  run("review one reject");
  expect(run("retry one codebuddy").state).toBe("queued");
  expect(run("dispatch")[0].tool).toBe("codebuddy");
  await wait("one", "review");
  expect(run("status")[0].attempts).toHaveLength(2);
}, 15000);
it("does not delegate modified inputs or accept stale context", async () => {
  const { run, wait, root } = fixture();
  run("plan -", {
    tasks: [{ ...task("request"), context: ["src.txt"] }, task("local", "edit", "local.txt")],
  });
  writeFileSync(join(root, "local.txt"), "user data");
  run("dispatch");
  await wait("local", "blocked");
  const a = await wait("request", "review");
  writeFileSync(join(root, "src.txt"), "changed");
  expect(() => run("review request " + a.digest + " checked")).toThrow();
  expect(existsSync(join(root, "request"))).toBe(false);
}, 15000);
it("keeps a quota failure out of automatic retries", async () => {
  const { run, wait } = fixture();
  run("plan -", { tasks: [{ ...task("a", "quota"), tool: "opencode" }] });
  run("dispatch");
  await wait("a", "quota");
  expect(run("dispatch")).toEqual([]);
  expect(run("usage a")[0].costUSD).toEqual({ knownTotal: null, unknown: 1 });
  run("clean a");
}, 15000);
it("reconciles a lost worker conservatively without spawning more requests", () => {
  const { run, root, env } = fixture();
  run("plan -", { tasks: [task("a"), task("b")] });
  // Inject two interrupted records only into the fixture's private SQLite store.
  const store = resolve("packages/agent-runner/store.mjs");
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
 const {open}=await import(process.argv[1])
 const ctx=await open()
 for(const t of ctx.all()){
 t.attempts.push({tool:"opencode",child:t.id==="a"?process.ppid:null})
 ctx.save(t,"running")
 }
 `,
      store,
    ],
    { cwd: root, env },
  );
  const result = run("resume");
  expect(result[0].state).toBe("uncertain");
  expect(result[1].state).toBe("interrupted");
  expect(() => run("retry a")).toThrow();
  expect(run("dispatch")).toEqual([]);
  expect(run("retry b").state).toBe("queued");
});
it("routes only routine tasks to Luna and keeps independent review", async () => {
  const { run, wait, root } = fixture();
  run("plan -", { tasks: [{ ...task("bulk"), routine: true }, task("normal")] });
  const jobs = run("dispatch");
  expect(jobs[0].tool).toBe("luna");
  expect(jobs[1].tool).not.toBe("luna");
  const a = await wait("bulk", "review");
  await wait("normal", "review");
  expect(a.model).toBe("gpt-6-luna");
  expect(a.input).toBe(12);
  expect(a.costUSD).toBeNull();
  expect(existsSync(join(root, "bulk"))).toBe(false);
  run("review bulk " + a.digest + " checked");
  expect(readFileSync(join(root, "bulk"), "utf8")).toBe("!");
}, 15000);
