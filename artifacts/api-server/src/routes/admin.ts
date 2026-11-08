import { Router, type NextFunction, type Request, type Response } from "express";
import { and, asc, count, desc, eq, gte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, callingMembers, communityPosts, deletedMemberRecords, postReports } from "@workspace/db";
import {
  CreateAdminSessionBody,
  CreateAdminSessionResponse,
  GetAdminSessionResponse,
  EndAdminSessionResponse,
  UpdateAdminReportBody,
  UpdateAdminReportParams,
} from "@workspace/api-zod";
import { createAdminAuth, createAdminLoginLimiter } from "../lib/adminAuth";
import { createDatabaseBackup, databaseBackupFilename } from "../lib/databaseBackup";

const router = Router();
const admin = createAdminAuth({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
const allowAttempt = createAdminLoginLimiter();
const reportReporter = alias(callingMembers, "report_reporter");
const reportTarget = alias(callingMembers, "report_target");

async function loadAdminReports(reportId?: string) {
  const [reports, reportCounts] = await Promise.all([
    db.select({
      id: postReports.id,
      postId: postReports.postId,
      postBody: postReports.postBody,
      postAuthor: postReports.postAuthor,
      reporterUsername: sql<string>`COALESCE(${reportReporter.username}, ${postReports.reporterUsername})`,
      reporterName: sql<string>`COALESCE(${reportReporter.name}, ${postReports.reporterUsername})`,
      reportedUsername: sql<string>`COALESCE(${postReports.postAuthor}, ${reportTarget.username}, 'Unknown')`,
      reportedName: sql<string>`COALESCE(${reportTarget.name}, ${postReports.postAuthor}, 'Unknown')`,
      reportedAccountKey: sql<string>`COALESCE(${communityPosts.ownerId}::text, ${postReports.postAuthor})`,
      reason: postReports.reason,
      status: postReports.status,
      createdAt: postReports.createdAt,
      reviewedAt: postReports.reviewedAt,
    })
      .from(postReports)
      .leftJoin(reportReporter, eq(postReports.reporterId, reportReporter.id))
      .leftJoin(communityPosts, eq(postReports.postId, communityPosts.id))
      .leftJoin(reportTarget, eq(communityPosts.ownerId, reportTarget.id))
      .where(reportId ? eq(postReports.id, reportId) : undefined)
      .orderBy(desc(postReports.createdAt))
      .limit(reportId ? 1 : 100),
    db.select({
      reportedAccountKey: sql<string>`COALESCE(${communityPosts.ownerId}::text, ${postReports.postAuthor})`,
      value: count(),
    })
      .from(postReports)
      .leftJoin(communityPosts, eq(postReports.postId, communityPosts.id))
      .groupBy(sql`COALESCE(${communityPosts.ownerId}::text, ${postReports.postAuthor})`),
  ]);
  const countsByAccount = new Map(reportCounts.map(row => [row.reportedAccountKey, row.value]));
  return reports.map(({ reportedAccountKey, ...report }) => ({
    ...report,
    reportCount: countsByAccount.get(reportedAccountKey) ?? 1,
  }));
}

router.use("/admin", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("Pragma", "no-cache");
  next();
});

function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const session = admin.verify(token);
  if (!session) {
    res.status(401).json({ message: "Please enter your admin email and password to log in." });
    return;
  }
  res.locals.adminToken = token;
  res.locals.adminSession = session;
  next();
}

router.post("/admin/session", async (req, res) => {
  if (!allowAttempt(req.ip ?? req.socket.remoteAddress ?? "unknown")) {
    res.set("Retry-After", "60");
    res.status(429).json({ message: "Too many login attempts. Please wait a minute and try again." });
    return;
  }
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
    ? { ...req.body, email: typeof req.body.email === "string" ? req.body.email.trim() : req.body.email }
    : req.body;
  const parsed = CreateAdminSessionBody.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({ message: "Enter a valid email address and a password of no more than 128 characters." });
    return;
  }
  try {
    const result = await admin.login(parsed.data);
    if (result.status === "ok") {
      res.json(CreateAdminSessionResponse.parse(result.session));
    } else if (result.status === "invalid") {
      res.status(401).json({ message: "Incorrect admin email or password." });
    } else if (result.status === "unconfigured") {
      res.status(503).json({ message: "Admin login is not configured. Please contact the app owner." });
    } else {
      res.set("Retry-After", "5");
      res.status(503).json({ message: "Admin login is busy. Please try again in a few seconds." });
    }
  } catch {
    req.log.error("Unable to authenticate administrator");
    res.status(503).json({ message: "Could not complete admin login. Please try again." });
  }
});

router.get("/admin/session", authenticate, (_req, res) => {
  res.json(GetAdminSessionResponse.parse(res.locals.adminSession));
});

router.delete("/admin/session", authenticate, (_req, res) => {
  admin.revoke(res.locals.adminToken as string);
  res.json(EndAdminSessionResponse.parse({ ok: true }));
});

router.get("/admin/dashboard", authenticate, async (_req, res) => {
  try {
    const activeMemberFilter = eq(callingMembers.deactivated, false);
    const activeSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [members, activeMembers, deactivatedMembers, deletedMembers, posts, availableJobs, unavailableJobs, pendingReports] = await Promise.all([
      db.select({ value: count() }).from(callingMembers),
      db.select({ value: count() }).from(callingMembers).where(and(
        activeMemberFilter,
        gte(sql<Date>`COALESCE(${callingMembers.lastActiveAt}, ${callingMembers.createdAt})`, activeSince),
      )),
      db.select({ value: count() }).from(callingMembers).where(eq(callingMembers.deactivated, true)),
      db.select({ value: count() }).from(deletedMemberRecords),
      db.select({ value: count() })
        .from(communityPosts)
        .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
        .where(activeMemberFilter),
      db.select({ value: count() })
        .from(communityPosts)
        .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
        .where(and(activeMemberFilter, eq(communityPosts.isJob, true), eq(communityPosts.available, true))),
      db.select({ value: count() })
        .from(communityPosts)
        .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
        .where(and(activeMemberFilter, eq(communityPosts.isJob, true), eq(communityPosts.available, false))),
      db.select({ value: count() }).from(postReports).where(eq(postReports.status, "pending")),
    ]);
    const totalMembers = members[0]?.value ?? 0;
    res.set("Cache-Control", "no-store").json({
      totalMembers,
      activeMembers: activeMembers[0]?.value ?? 0,
      deactivatedMembers: deactivatedMembers[0]?.value ?? 0,
      deletedMembers: deletedMembers[0]?.value ?? 0,
      totalPosts: posts[0]?.value ?? 0,
      availableJobs: availableJobs[0]?.value ?? 0,
      unavailableJobs: unavailableJobs[0]?.value ?? 0,
      pendingReports: pendingReports[0]?.value ?? 0,
      asOf: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ message: "Could not load the admin dashboard. Please try again." });
  }
});

router.get("/admin/job-posts", authenticate, async (_req, res) => {
  try {
    const posts = await db.select({
      id: communityPosts.id,
      name: callingMembers.name,
      username: callingMembers.username,
      email: sql<string>`CASE WHEN ${callingMembers.contactKey} LIKE 'email:%' THEN substring(${callingMembers.contactKey} from 7) ELSE '' END`,
      body: communityPosts.body,
      available: communityPosts.available,
      createdAt: communityPosts.createdAt,
    })
      .from(communityPosts)
      .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
      .where(and(eq(communityPosts.isJob, true), eq(callingMembers.deactivated, false)))
      .orderBy(asc(callingMembers.name), asc(communityPosts.createdAt), asc(communityPosts.id));
    res.set("Cache-Control", "no-store").json(posts);
  } catch {
    res.status(503).json({ message: "Could not load the job posted list. Please try again." });
  }
});

router.get("/admin/backup", authenticate, async (_req, res) => {
  try {
    const filename = databaseBackupFilename();
    const file = await createDatabaseBackup(filename);
    res.set({
      "Cache-Control": "no-store",
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"`,
    });
    file.createReadStream().on("error", () => res.destroy()).pipe(res);
  } catch {
    res.status(503).json({ message: "Database backup failed. Please try again." });
  }
});

router.get("/admin/reports", authenticate, async (_req, res) => {
  try {
    const reports = await loadAdminReports();
    res.set("Cache-Control", "no-store").json(reports);
  } catch {
    res.status(503).json({ message: "Could not load post reports. Please try again." });
  }
});

router.patch("/admin/reports/:reportId", authenticate, async (req, res) => {
  const params = UpdateAdminReportParams.safeParse(req.params);
  const parsed = UpdateAdminReportBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ message: "Choose a valid report status." });
    return;
  }
  try {
    const [updated] = await db.update(postReports)
      .set({
        status: parsed.data.status,
        reviewedAt: new Date(),
      })
      .where(eq(postReports.id, params.data.reportId))
      .returning({ id: postReports.id });
    if (!updated) {
      res.status(404).json({ message: "Report not found." });
      return;
    }
    const [report] = await loadAdminReports(updated.id);
    res.set("Cache-Control", "no-store").json(report);
  } catch {
    res.status(503).json({ message: "Could not update this report. Please try again." });
  }
});

export default router;
