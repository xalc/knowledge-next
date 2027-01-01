import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const hash = data => createHash("sha256").update(data).digest("hex");
export function git(cwd, args, input, extra = {}) {
  // A caller such as a Git hook can export paths belonging to a different checkout.
  const env = { ...process.env };
  for (const key of [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_COMMON_DIR",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_PREFIX",
  ])
    delete env[key];
  return execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
    cwd,
    input,
    env: { ...env, GIT_LITERAL_PATHSPECS: "1", ...extra },
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
}
export async function open() {
  const { DatabaseSync } = await import("node:sqlite").catch(() => {
    throw Error("Node with node:sqlite required (use Node 24)");
  });
  const root = realpathSync(git(process.cwd(), ["rev-parse", "--show-toplevel"]).trim());
  const dir = join(
    realpathSync(homedir()),
    ".local",
    "state",
    "knowledge-next",
    hash(root).slice(0, 24),
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "queue.sqlite"));
  db.exec(`PRAGMA busy_timeout=10000;
 CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, id TEXT, stamp TEXT, state TEXT, detail TEXT);`);
  function transaction(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function all() {
    return db
      .prepare("SELECT data FROM tasks ORDER BY rowid")
      .all()
      .map(r => JSON.parse(r.data));
  }
  function get(id) {
    const row = db.prepare("SELECT data FROM tasks WHERE id=?").get(id || "");
    if (!row) throw Error("Unknown task");
    return JSON.parse(row.data);
  }
  function save(task, state = task.state, detail = "") {
    task.state = state;
    task.updated = new Date().toISOString();
    db.prepare(
      "INSERT INTO tasks VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
    ).run(task.id, JSON.stringify(task));
    db.prepare("INSERT INTO events(id,stamp,state,detail) VALUES (?,?,?,?)").run(
      task.id,
      task.updated,
      state,
      detail,
    );
    return task;
  }
  return {
    root,
    dir,
    transaction,
    all,
    get,
    save,
    events: id => db.prepare("SELECT * FROM events WHERE id=? ORDER BY seq").all(id),
  };
}
