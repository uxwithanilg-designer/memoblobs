// `npm run dev:worker`: the built site (out/, from `npm run build:static`) with its Worker, on http://localhost:8787 —
// sign-in, scores, admin and blog against a local database and bucket (in .wrangler/, nothing touches the real ones).
// Local settings go in .dev.vars (not committed); a first run writes one with a test sign-in and a test admin.
import { spawnSync, spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

if (!existsSync(".dev.vars")) {
  writeFileSync(".dev.vars", [
    "# local only (wrangler dev): a test sign-in button on localhost, and the test account it makes is an admin",
    "DEV_LOGIN=1",
    "ADMIN_EMAILS=admin@example.test",
    "SITE_URL=http://localhost:8787",
    "MEDIA_BASE=http://localhost:8787/media",
    "",
  ].join("\n"));
  console.log("dev-worker: wrote .dev.vars (test sign-in on; admin@example.test is an admin)");
}
const run = (args) => spawnSync(`npx --yes wrangler@4 ${args}`, { stdio: "inherit", shell: true, env: { ...process.env, CI: "1" } });
if (run("d1 migrations apply momoblobs --local").status !== 0) process.exit(1);
spawn("npx --yes wrangler@4 dev --local --port 8787 --local-upstream localhost:8787", { stdio: "inherit", shell: true });
