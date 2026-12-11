import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// Read-only connection to the Royals Outreach database, for showing students' Outreach event
// attendance next to Royal Roll Call's. The role behind OUTREACH_DATABASE_URL can only SELECT the
// club, membership, group and event tables (see sql/outreach-read-only-role.sql), and those tables
// match this app's schema. Null when the variable is not set: Outreach history is then left out.
export const outreachDb = process.env.OUTREACH_DATABASE_URL
  ? drizzle(process.env.OUTREACH_DATABASE_URL, { schema })
  : null;

export type AppDb = NonNullable<typeof outreachDb>;
