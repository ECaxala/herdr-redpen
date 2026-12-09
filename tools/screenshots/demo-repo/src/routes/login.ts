import { Router } from "express";
import { issueSession } from "../auth/session";
import { verifyMagicLink } from "../auth/magic";

export const login = Router();

login.post("/auth/magic/verify", async (req, res) => {
  const user = await verifyMagicLink(req.db, req.body.token);
  if (!user) return res.status(401).json({ error: "invalid_link" });
  const [session, refresh] = await issueSession(req.db, user.id);
  res.cookie("refresh", refresh, { httpOnly: true, sameSite: "strict" });
  res.json({ session: session.id, expiresAt: session.expiresAt });
});
