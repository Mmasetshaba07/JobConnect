import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, or, sql } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db, callingMembers, communityPosts, memberSessions, postReports } from "@workspace/db";

const sessionDays = 30;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function isMemberReportBanned(memberId: string, username: string) {
  const [result] = await db.select({
    value: sql<number>`count(distinct ${postReports.id})`,
  }).from(postReports)
    .leftJoin(communityPosts, eq(postReports.postId, communityPosts.id))
    .where(or(
      eq(communityPosts.ownerId, memberId),
      eq(postReports.postAuthor, username),
    ));
  return Number(result?.value ?? 0) > 2;
}

export async function issueMemberSession(memberId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000);
  await db.insert(memberSessions).values({ memberId, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt: expiresAt.getTime() };
}

export async function memberAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) { res.status(401).json({ message: "Please sign in to continue." }); return; }
  try {
    const [session] = await db.select({ tokenHash: memberSessions.tokenHash, memberId: memberSessions.memberId })
      .from(memberSessions)
      .innerJoin(callingMembers, eq(memberSessions.memberId, callingMembers.id))
      .where(and(
        eq(memberSessions.tokenHash, hashToken(token)),
        gt(memberSessions.expiresAt, new Date()),
        eq(callingMembers.deactivated, false),
      ))
      .limit(1);
    if (!session) { res.status(401).json({ message: "Your session expired. Please sign in again." }); return; }
    await db.update(callingMembers)
      .set({ lastActiveAt: new Date() })
      .where(eq(callingMembers.id, session.memberId));
    res.locals.memberId = session.memberId;
    res.locals.memberSessionHash = session.tokenHash;
    next();
  } catch {
    res.status(503).json({ message: "The community service is unavailable. Please try again." });
  }
}
