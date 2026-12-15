import { deleteTestClubs } from "./helpers/db";

// Clears test clubs a stopped run left behind, so every run starts clean.
// E2E_KEEP_DATA=1 skips this too (for looking at data, or runs side by side that would wipe each other's clubs).
export default async function globalSetup() {
  if (process.env.E2E_KEEP_DATA) return;
  const removed = await deleteTestClubs();
  if (removed) console.log(`Removed ${removed} leftover test clubs.`);
}
