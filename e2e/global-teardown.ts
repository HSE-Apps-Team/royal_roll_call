import { deleteTestClubs } from "./helpers/db";

// Every test club is deleted after the run. Set E2E_KEEP_DATA=1 to look at them afterwards.
export default async function globalTeardown() {
  if (process.env.E2E_KEEP_DATA) return;
  await deleteTestClubs();
}
