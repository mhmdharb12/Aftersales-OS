import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// The app is almost fully dynamic (live job data), so no incremental cache for now.
// Add r2IncrementalCache here if static/ISR pages appear later.
export default defineCloudflareConfig({});
