import { defineConfig } from "drizzle-kit";

// Generates SQL migrations into ./migrations, which wrangler applies to D1
// (`npm run db:migrate:local` / `db:migrate:remote`).
export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./migrations",
  dialect: "sqlite",
});
