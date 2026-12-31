import { readFileSync } from "node:fs";
import { open } from "../packages/agent-runner/store.mjs";
import { run } from "../packages/agent-runner/scheduler.mjs";
process.umask(0o077);
const args = process.argv.slice(2);
try {
  if (!args.length || ["help", "--help"].includes(args[0]))
    console.log(
      "pnpm agents plan <file.json|-> | dispatch [id] | status | usage [id] | events ID | resume | diff ID | review ID <digest> <evidence> | review ID reject | retry ID [tool] | cancel ID | clean ID",
    );
  else {
    const spec =
      args[0] === "plan" ? JSON.parse(readFileSync(args[1] === "-" ? 0 : args[1], "utf8")) : null;
    console.log(JSON.stringify(run(await open(), args, spec), null, 2));
  }
} catch (e) {
  console.error(e.message.split("\n")[0]);
  process.exitCode = 1;
}
