import { lstatSync, readFileSync, mkdirSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { git, hash } from "./store.mjs";

export function validatePath(path) {
  if (
    typeof path !== "string" ||
    !path ||
    path.length > 400 ||
    path
      .split("/")
      .some(
        s =>
          !/^[-_a-zA-Z0-9@()[\].\u4e00-\u9fff]+$/.test(s) ||
          s.startsWith(".") ||
          s.endsWith(".") ||
          /^(node_modules|certificates|credentials|secrets?|backups?|id_rsa|id_ed25519)(\.|$)|\.(pem|key|db|sqlite3?|p12|pfx|bak|dump)$|weread_(headers|cookie)/i.test(
            s,
          ),
      ) ||
    /^src\/notes\//i.test(path)
  )
    throw Error("Forbidden path");
  return path;
}
function file(dir, path) {
  let full = dir;
  for (const part of validatePath(path).split("/")) {
    full = join(full, part);
    const stat = lstatSync(full, { throwIfNoEntry: false });
    if (stat && (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())))
      throw Error("Unsafe file");
  }
  return full;
}
export function read(dir, path) {
  const full = file(dir, path);
  if (!existsSync(full)) return null;
  const stat = lstatSync(full);
  if (!stat.isFile() || stat.size > 256 * 1024) throw Error("Expected small text file");
  const text = new TextDecoder("utf8", { fatal: true, ignoreBOM: true }).decode(readFileSync(full));
  if (text.includes("\0")) throw Error("Binary file");
  return text;
}
export function setup(ctx, t, a) {
  const { root, get } = ctx;
  if (git(root, ["rev-parse", "HEAD"]).trim() !== t.head) throw Error("HEAD changed");
  git(root, ["worktree", "add", "--detach", a.dir, t.head]);
  const applied = new Set();
  function apply(id) {
    if (applied.has(id)) return;
    const dep = get(id);
    if (dep.state !== "accepted") throw Error("Dependency unavailable");
    dep.deps.forEach(apply);
    git(a.dir, ["apply", "--index", "-"], dep.patch);
    applied.add(id);
  }
  t.deps.forEach(apply);
  a.base = git(a.dir, ["write-tree"]).trim();
  const files = Object.create(null);
  for (const path of [...t.files, ...t.context]) {
    const value = read(a.dir, path);
    if (value !== read(root, path)) throw Error("Local changes or missing dependency: " + path);
    if (t.context.includes(path) && value === null) throw Error("Missing context: " + path);
    files[path] = value;
  }
  if (JSON.stringify(files).length > 300000) throw Error("Input too large");
  return files;
}
export function applyEdits(t, a, edits) {
  if (!Array.isArray(edits) || !edits.length) throw Error("No edits");
  const changes = new Map();
  for (const e of edits) {
    if (!e || !t.files.includes(e.path)) throw Error("Outside task scope");
    const current = changes.has(e.path) ? changes.get(e.path) : read(a.dir, e.path);
    let next = e.content;
    if ("old" in e) {
      if (
        typeof current !== "string" ||
        typeof e.old !== "string" ||
        !e.old ||
        current.split(e.old).length !== 2 ||
        typeof e.new !== "string"
      )
        throw Error("Non-unique edit");
      next = current.replace(e.old, () => e.new);
    }
    if (
      next !== null &&
      (typeof next !== "string" || next.includes("\0") || Buffer.byteLength(next) > 262144)
    )
      throw Error("Invalid content");
    if (next === null && current === null) throw Error("Missing deletion target");
    changes.set(e.path, next);
  }
  for (const [path, value] of changes) {
    const full = file(a.dir, path);
    if (value === null) unlinkSync(full);
    else {
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, value);
    }
  }
}
export function checkWorktree(t, a) {
  if (
    git(a.dir, ["rev-parse", "--show-toplevel"]).trim() !== a.dir ||
    git(a.dir, ["rev-parse", "--abbrev-ref", "HEAD"]).trim() !== "HEAD" ||
    git(a.dir, ["rev-parse", "HEAD"]).trim() !== t.head ||
    (a.base && git(a.dir, ["diff", "--cached", "--name-only", "-z", a.base]))
  )
    throw Error("Unexpected worktree, commit or staged changes");
}
export function inspect(t, a) {
  checkWorktree(t, a);
  // Snapshot through an isolated index, including untracked files.
  const index = a.dir + ".index";
  const run = args => git(a.dir, args, undefined, { GIT_INDEX_FILE: index });
  try {
    run(["read-tree", a.base]);
    // Reject unrelated files before Git writes their contents into its shared object store.
    const diff = ["diff", "--no-color", "--no-renames", "--no-ext-diff", "--no-textconv", a.base];
    const paths = (
      run([...diff, "--name-only", "-z"]) +
      run(["ls-files", "--others", "--exclude-standard", "-z"])
    )
      .split("\0")
      .filter(Boolean);
    if (!paths.length || paths.some(p => !t.files.includes(p)))
      throw Error("Empty or out-of-scope diff");
    for (const p of paths) read(a.dir, p);
    run(["add", "-A", "--", ...paths]);
    const patch = run([...diff, "--cached", "--binary", "--full-index"]);
    if (!patch) throw Error("Empty diff");
    if (/^(new file mode|new mode) (120000|160000)/m.test(patch)) throw Error("Unsafe file mode");
    return { patch, digest: hash(patch), paths };
  } finally {
    if (existsSync(index)) unlinkSync(index);
  }
}
export function integrate(ctx, t, digest, evidence) {
  const a = t.attempts.at(-1);
  if (t.state !== "review" || !evidence?.trim() || digest !== a.digest)
    throw Error("Review requires current digest and test evidence");
  const { patch } = inspect(t, a);
  if (hash(patch) !== digest || git(ctx.root, ["rev-parse", "HEAD"]).trim() !== t.head)
    throw Error("Stale review");
  for (const path of [...t.files, ...t.context]) {
    const source = git(a.dir, ["ls-tree", a.base, "--", path]);
    const original = source ? git(a.dir, ["show", a.base + ":" + path]) : null;
    if (read(ctx.root, path) !== original) throw Error("Main worktree changed: " + path);
  }
  git(ctx.root, ["apply", "--check", "-"], patch);
  git(ctx.root, ["apply", "-"], patch);
  t.patch = patch;
  t.evidence = evidence;
  ctx.save(t, "accepted");
}
