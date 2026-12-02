// The last step of `npm run deploy`: publish the Worker.
// - Accounts set up (wrangler.jsonc has the D1 database's id): apply new database migrations (migrations/), then deploy
//   the site with its Worker script (sign-in, scores, admin, blog).
// - Not set up yet (the id is still "SET-ME…"): deploy the static site alone, as before, so game deploys never wait on it.
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";

const wrangler = (args) => {
  const r = spawnSync(`npx --yes wrangler@4 ${args}`, { stdio: "inherit", shell: true, env: { ...process.env, CI: "1" } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

// wrangler.jsonc's comments are whole lines; drop them to read it
const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n").replace(/\s+\/\/ .*$/gm, ""));
const db = config.d1_databases?.[0];

if (!db || /SET-ME/.test(db.database_id)) {
  console.log("deploy-worker: accounts are not set up yet (no D1 database id in wrangler.jsonc) — deploying the static site only");
  const { main, vars, d1_databases, r2_buckets, observability, ...rest } = config;
  const { binding, run_worker_first, ...assets } = config.assets;
  void main; void vars; void d1_databases; void r2_buckets; void observability; void binding; void run_worker_first;
  const tmp = "wrangler.static.tmp.json";
  writeFileSync(tmp, JSON.stringify({ ...rest, assets }, null, 2));
  try { wrangler(`deploy -c ${tmp}`); } finally { rmSync(tmp, { force: true }); }
} else {
  wrangler(`d1 migrations apply ${db.database_name} --remote`);
  wrangler("deploy");
}
