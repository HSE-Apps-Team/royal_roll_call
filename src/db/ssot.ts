import "server-only";
import { drizzle } from "drizzle-orm/neon-http";
import * as ssotSchema from "./ssotSchema";

// The shared hse-ssot database (students and school admins), connected as the restricted
// royals_outreach role. Use the helpers in src/lib/ssot.ts instead of querying this directly.
if (!process.env.SSOT_DATABASE_URL) {
  throw new Error("Missing SSOT_DATABASE_URL");
}

export const ssotDb = drizzle(process.env.SSOT_DATABASE_URL, { schema: ssotSchema });
