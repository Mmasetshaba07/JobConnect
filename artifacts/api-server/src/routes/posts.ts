import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, callingMembers, communityPosts, memberSessions, postReports } from "@workspace/db";
import {
  CreateCommunityPostBody,
  CreatePostReportBody,
  CreatePostReportParams,
  UpdateCommunityPostBody,
  UpdateCommunityPostParams as updateCommunityPostParams,
} from "@workspace/api-zod";
import { memberAuth } from "../lib/memberAuth";
import { isMemberReportBanned } from "../lib/memberAuth";

const router = Router();
router.use(memberAuth);

router.get("/posts", async (_req, res) => {
  try {
    const posts = await db.select({
      id: communityPosts.id, clientId: communityPosts.clientId,
      ownerId: communityPosts.ownerId, author: callingMembers.username,
      body: communityPosts.body, isJob: communityPosts.isJob,
      available: communityPosts.available, likes: communityPosts.likes,
      comments: communityPosts.comments, shares: communityPosts.shares,
      createdAt: communityPosts.createdAt,
    })
      .from(communityPosts)
      .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
      .where(eq(callingMembers.deactivated, false))
      .orderBy(desc(communityPosts.createdAt))
      .limit(200);
    res.set("Cache-Control", "no-store").json(posts);
  } catch {
    res.status(503).json({ message: "Could not load the community feed. Please try again." });
  }
});

router.post("/posts", async (req, res) => {
  const parsed = CreateCommunityPostBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.body.trim()) {
    res.status(400).json({ message: "Add text before sharing this post with the community." });
    return;
  }
  const memberId = res.locals.memberId as string;
  const input = parsed.data;
  try {
    const [post] = await db.insert(communityPosts).values({
      ownerId: memberId, clientId: input.clientId, body: input.body.trim(),
      isJob: input.isJob, available: input.available,
    }).onConflictDoNothing().returning({ id: communityPosts.id });
    const [saved] = await db.select({
      id: communityPosts.id, clientId: communityPosts.clientId,
      ownerId: communityPosts.ownerId, author: callingMembers.username,
      body: communityPosts.body, isJob: communityPosts.isJob,
      available: communityPosts.available, likes: communityPosts.likes,
      comments: communityPosts.comments, shares: communityPosts.shares,
      createdAt: communityPosts.createdAt,
    })
      .from(communityPosts)
      .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
      .where(and(
        eq(communityPosts.ownerId, memberId),
        eq(communityPosts.clientId, input.clientId),
        eq(callingMembers.deactivated, false),
      )).limit(1);
    if (!saved) { res.status(503).json({ message: "Could not publish your post. Please try again." }); return; }
    res.status(post ? 201 : 200).set("Cache-Control", "no-store").json(saved);
  } catch {
    res.status(503).json({ message: "Could not publish your post. Please try again." });
  }
});

router.patch("/posts/:postId", async (req, res) => {
  const params = updateCommunityPostParams.safeParse(req.params);
  const parsed = UpdateCommunityPostBody.safeParse(req.body);
  if (!params.success || !parsed.success || !parsed.data.body.trim()) {
    res.status(400).json({ message: "Add text before saving this post." });
    return;
  }
  const memberId = res.locals.memberId as string;
  try {
    const [post] = await db.update(communityPosts)
      .set({ body: parsed.data.body.trim(), isJob: parsed.data.isJob, available: parsed.data.available })
      .where(and(
        eq(communityPosts.clientId, params.data.postId),
        eq(communityPosts.ownerId, memberId),
      )).returning({ id: communityPosts.id });
    if (!post) { res.status(404).json({ message: "Post not found." }); return; }
    const [updated] = await db.select({
      id: communityPosts.id, clientId: communityPosts.clientId,
      ownerId: communityPosts.ownerId, author: callingMembers.username,
      body: communityPosts.body, isJob: communityPosts.isJob,
      available: communityPosts.available, likes: communityPosts.likes,
      comments: communityPosts.comments, shares: communityPosts.shares,
      createdAt: communityPosts.createdAt,
    }).from(communityPosts)
      .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
      .where(eq(communityPosts.id, post.id)).limit(1);
    res.set("Cache-Control", "no-store").json(updated);
  } catch {
    res.status(503).json({ message: "Could not update your post. Please try again." });
  }
});

router.delete("/posts/:postId", async (req, res) => {
  const params = updateCommunityPostParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ message: "Invalid post." }); return; }
  try {
    const [deleted] = await db.delete(communityPosts)
      .where(and(
        eq(communityPosts.clientId, params.data.postId),
        eq(communityPosts.ownerId, res.locals.memberId as string),
      )).returning({ id: communityPosts.id });
    if (!deleted) { res.status(404).json({ message: "Post not found." }); return; }
    res.json({ ok: true });
  } catch {
    res.status(503).json({ message: "Could not delete your post. Please try again." });
  }
});

router.post("/posts/:postId/reports", async (req, res) => {
  const params = CreatePostReportParams.safeParse(req.params);
  const parsed = CreatePostReportBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ message: "Enter a reason for reporting this post." });
    return;
  }
  const memberId = res.locals.memberId as string;
  try {
    const [post] = await db.select({
      id: communityPosts.id,
      body: communityPosts.body,
      ownerId: communityPosts.ownerId,
      author: callingMembers.username,
    })
      .from(communityPosts)
      .innerJoin(callingMembers, eq(communityPosts.ownerId, callingMembers.id))
      .where(and(
        eq(communityPosts.id, params.data.postId),
        eq(callingMembers.deactivated, false),
      ))
      .limit(1);
    if (!post) {
      res.status(404).json({ message: "This post is no longer available to report." });
      return;
    }
    const [reporter] = await db.select({ username: callingMembers.username })
      .from(callingMembers)
      .where(eq(callingMembers.id, memberId))
      .limit(1);
    if (!reporter) {
      res.status(401).json({ message: "Please sign in again to report this post." });
      return;
    }
    const [report] = await db.insert(postReports).values({
      postId: post.id,
      reporterId: memberId,
      postBody: post.body,
      postAuthor: post.author,
      reporterUsername: reporter.username,
      reason: parsed.data.reason.trim(),
    }).returning({
      id: postReports.id,
      status: postReports.status,
      createdAt: postReports.createdAt,
    });
    if (!report) {
      res.status(503).json({ message: "Could not submit this report. Please try again." });
      return;
    }
    if (await isMemberReportBanned(post.ownerId, post.author)) {
      await db.update(callingMembers).set({ deactivated: true }).where(eq(callingMembers.id, post.ownerId));
      await db.delete(memberSessions).where(eq(memberSessions.memberId, post.ownerId));
    }
    res.status(201).set("Cache-Control", "no-store").json(report);
  } catch {
    res.status(503).json({ message: "Could not submit this report. Please try again." });
  }
});

export default router;
