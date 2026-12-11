import "server-only";
import { createHash, randomBytes } from "node:crypto";

// One-time link tokens (staff invites, password resets). The link carries the raw token; the
// database only keeps its SHA-256, so a leaked database cannot be turned into working links.

export const newToken = (): string => randomBytes(32).toString("base64url");

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export const INVITE_DAYS = 14;
export const RESET_MINUTES = 60;

export const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
export const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60 * 1000);
