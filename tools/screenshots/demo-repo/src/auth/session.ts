import { randomBytes, createHash } from "node:crypto";
import type { Db } from "../db";

export const SESSION_TTL = 15 * 60; // seconds
export const REFRESH_TTL = 30 * 24 * 60 * 60;

export interface Session {
  id: string;
  userId: string;
  expiresAt: Date;
  refreshHash: string;
}

/** Issue a new session and its refresh token. */
export async function issueSession(db: Db, userId: string): Promise<[Session, string]> {
  const refresh = randomBytes(32).toString("base64url");
  const session: Session = {
    id: crypto.randomUUID(),
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL * 1000),
    refreshHash: hash(refresh),
  };
  await db.sessions.insert(session);
  return [session, refresh];
}

/** Rotate a refresh token; reuse of an old token revokes the whole family. */
export async function rotate(db: Db, token: string): Promise<[Session, string] | null> {
  const found = await db.sessions.findByRefresh(hash(token));
  if (!found) {
    await db.audit.write({ kind: "refresh_reuse", token: hash(token) });
    return null;
  }
  if (found.expiresAt < new Date()) return null;
  await db.sessions.revoke(found.id);
  return issueSession(db, found.userId);
}

function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
