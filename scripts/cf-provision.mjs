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

const buckets = sh("npx wrangler r2 bucket list");
if (!buckets.includes(`name:           ${BUCKET}`) && !buckets.match(new RegExp(`\\b${BUCKET}\\b`))) {
  console.log(`Creating R2 bucket ${BUCKET}`);
  sh(`npx wrangler r2 bucket create ${BUCKET}`);
}
console.log(`R2 ${BUCKET}: ok`);
