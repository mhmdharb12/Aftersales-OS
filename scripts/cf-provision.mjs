// Idempotent Cloudflare setup used by the deploy workflow (and runnable locally with a logged-in wrangler):
// makes sure the D1 database and R2 bucket exist, and writes the D1 id into wrangler.jsonc.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const DB_NAME = "aftersales-os";
const BUCKET = "aftersales-os-files";
const sh = (cmd) => execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

const dbs = JSON.parse(sh("npx wrangler d1 list --json"));
let db = dbs.find((d) => d.name === DB_NAME);
if (!db) {
  console.log(`Creating D1 database ${DB_NAME}`);
  sh(`npx wrangler d1 create ${DB_NAME} --location=weur`);
  db = JSON.parse(sh("npx wrangler d1 list --json")).find((d) => d.name === DB_NAME);
}
console.log(`D1 ${DB_NAME}: ${db.uuid}`);
const cfg = readFileSync("wrangler.jsonc", "utf8").replace("00000000-0000-0000-0000-000000000000", db.uuid);
writeFileSync("wrangler.jsonc", cfg);

// R2 must be switched on once in the Cloudflare dashboard (R2 Object Storage → Purchase / Enable, free tier).
// Until then, deploy without the FILES binding so the rest of the app still goes live; uploads return 503.
let buckets;
try {
  buckets = sh("npx wrangler r2 bucket list 2>&1");
} catch (e) {
  const out = String(e.stdout ?? "") + String(e.message ?? "");
  if (!/10042|enable R2/i.test(out)) throw e;
  console.log("::warning::R2 is not enabled on this Cloudflare account. Deploying without file storage (photos, PDFs). Enable R2 in the dashboard and re-run this workflow.");
  writeFileSync("wrangler.jsonc", readFileSync("wrangler.jsonc", "utf8").replace(/^\s*"r2_buckets":.*$/m, ""));
  process.exit(0);
}
if (!new RegExp(`\\b${BUCKET}\\b`).test(buckets)) {
  console.log(`Creating R2 bucket ${BUCKET}`);
  sh(`npx wrangler r2 bucket create ${BUCKET}`);
}
console.log(`R2 ${BUCKET}: ok`);
