import { createHmac, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { and, eq, lt } from "drizzle-orm";
import { db, callingMembers, deletedMemberRecords, memberEmailVerifications, memberSessions } from "@workspace/db";
import {
  CloseMemberAccountBody, CreateMemberSessionBody, UpdateMemberPasswordBody,
  StartMemberSignupVerificationBody, VerifyMemberSignupBody,
  StartMemberPasswordResetBody, VerifyMemberPasswordResetBody,
} from "@workspace/api-zod";
import { isMemberReportBanned, issueMemberSession, memberAuth } from "../lib/memberAuth";
import { leave, sessions } from "../lib/callingState";
import nodemailer from "nodemailer";

const router = Router();
const attempts = new Map<string, { count: number; expires: number }>();
let lastCleanup = 0;

const hashPassword = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, result) => error ? reject(error) : resolve(result));
  });
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const otpStarts = new Map<string, number>();
function otpHash(id: string, code: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Session secret is not configured.");
  return createHmac("sha256", secret).update(`${id}:${code}`).digest("hex");
}
async function sendVerificationEmail(email: string, code: string, purpose: "signup" | "password_reset") {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM || user;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!host || !user || !password || !from || !Number.isInteger(port)) {
    throw new Error("Local SMTP email is not configured.");
  }
  const transport = nodemailer.createTransport({
    host, port, secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass: password },
  });
  await transport.sendMail({
    from, to: email,
    subject: `JobConnect ${purpose === "signup" ? "email verification" : "password reset"} code`,
    text: `Your JobConnect verification code is ${code}.\nThis code expires in 10 minutes and can only be used once.\nIf you did not request this, you can ignore this email.`,
  });
}

function takeOtpStart(ip: string, email: string) {
  const now = Date.now();
  for (const [key, timestamp] of otpStarts) if (timestamp < now - 60 * 60 * 1000) otpStarts.delete(key);
  const key = `${ip}:${email}`;
  const previous = otpStarts.get(key);
  if (previous && now - previous < 60_000) return false;
  otpStarts.set(key, now);
  return true;
}

function takeLoginAttempt(ip: string) {
  const now = Date.now();
  if (attempts.size > 10000) for (const [key, value] of attempts) if (value.expires < now) attempts.delete(key);
  const entry = attempts.get(ip);
  if (!entry || entry.expires < now) { attempts.set(ip, { count: 1, expires: now + 60_000 }); return true; }
  entry.count += 1;
  return entry.count <= 12;
}

router.post("/members/sign-up/verification", async (req, res) => {
  const parsed = StartMemberSignupVerificationBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Check your email, password, name and username." }); return; }
  const input = parsed.data;
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().replace(/^@+/, "");
  const phoneNumber = input.phoneNumber?.trim().replace(/[\s().-]/g, "") || null;
  if (!/^[a-zA-Z0-9_.]{1,30}$/.test(username)) { res.status(400).json({ message: "Use 1–30 letters, numbers, dots or underscores for your username." }); return; }
  if (phoneNumber && !/^\+?\d{7,15}$/.test(phoneNumber)) { res.status(400).json({ message: "Enter a valid phone number or leave it blank." }); return; }
  if (!takeOtpStart(req.ip ?? "unknown", `signup:${email}`)) { res.status(429).json({ message: "Wait a minute before requesting another code." }); return; }
  let verificationStage = "account lookup";
  try {
    const [duplicateEmail] = await db.select({ id: callingMembers.id }).from(callingMembers)
      .where(eq(callingMembers.contactKey, `email:${email}`)).limit(1);
    if (duplicateEmail) { res.status(409).json({ message: "That email is already registered. Log in instead." }); return; }
    const [duplicateUsername] = await db.select({ id: callingMembers.id }).from(callingMembers)
      .where(eq(callingMembers.usernameKey, username.toLowerCase())).limit(1);
    if (duplicateUsername) { res.status(409).json({ message: "That username is already taken." }); return; }
    const id = randomUUID();
    const code = String(randomInt(100000, 1000000));
    const salt = randomBytes(16).toString("hex");
    verificationStage = "password hashing";
    const passwordHash = await hashPassword(input.password, salt);
    verificationStage = "database cleanup";
    await db.delete(memberEmailVerifications).where(lt(memberEmailVerifications.expiresAt, new Date()));
    verificationStage = "saving verification code";
    await db.insert(memberEmailVerifications).values({
      id, email, purpose: "signup", codeHash: otpHash(id, code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS), attempts: 0,
      name: input.name.trim(), username, phoneNumber,
      passwordHash: passwordHash.toString("hex"), passwordSalt: salt,
    }).onConflictDoUpdate({
      target: [memberEmailVerifications.email, memberEmailVerifications.purpose],
      set: {
        id, codeHash: otpHash(id, code), expiresAt: new Date(Date.now() + OTP_TTL_MS),
        attempts: 0, createdAt: new Date(), name: input.name.trim(), username,
        phoneNumber, passwordHash: passwordHash.toString("hex"), passwordSalt: salt,
      },
    });
    verificationStage = "sending email";
    await sendVerificationEmail(email, code, "signup");
    res.set("Cache-Control", "no-store").json({ ok: true });
  } catch (error) {
    const failure = error as { code?: string; cause?: { code?: string } };
    const code = failure.code ?? failure.cause?.code ?? "UNKNOWN";
    req.log.error({ code, stage: verificationStage }, "Member sign-up verification email failed");
    res.status(503).json({ message: `Verification failed at: ${verificationStage} (code: ${code}). Check the API terminal or run pnpm doctor.` });
  }
});

router.post("/members/sign-up/verification/confirm", async (req, res) => {
  const parsed = VerifyMemberSignupBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Enter the email address and six-digit code." }); return; }
  const email = parsed.data.email.trim().toLowerCase();
  try {
    const result = await db.transaction(async tx => {
      const [challenge] = await tx.select().from(memberEmailVerifications)
        .where(and(eq(memberEmailVerifications.email, email), eq(memberEmailVerifications.purpose, "signup")))
        .for("update").limit(1);
      if (!challenge || challenge.expiresAt.getTime() <= Date.now() || challenge.attempts >= OTP_MAX_ATTEMPTS) {
        if (challenge) await tx.delete(memberEmailVerifications).where(eq(memberEmailVerifications.id, challenge.id));
        return { error: "expired" as const };
      }
      const expected = Buffer.from(challenge.codeHash, "hex");
      const actual = Buffer.from(otpHash(challenge.id, parsed.data.code), "hex");
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        await tx.update(memberEmailVerifications).set({ attempts: challenge.attempts + 1 })
          .where(eq(memberEmailVerifications.id, challenge.id));
        return { error: "invalid" as const };
      }
      const [member] = await tx.insert(callingMembers).values({
        contactKey: `email:${email}`, name: challenge.name!, username: challenge.username!,
        usernameKey: challenge.username!.toLowerCase(), phoneNumber: challenge.phoneNumber,
        passwordHash: challenge.passwordHash!, passwordSalt: challenge.passwordSalt!,
      }).returning({ id: callingMembers.id, name: callingMembers.name, username: callingMembers.username });
      await tx.delete(memberEmailVerifications).where(eq(memberEmailVerifications.id, challenge.id));
      return { member };
    });
    if ("error" in result) { res.status(401).json({ message: "That code is invalid or expired. Request a new one." }); return; }
    const session = await issueMemberSession(result.member.id);
    res.set("Cache-Control", "no-store").json({ ...session, member: result.member });
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } }).code
      ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") { res.status(409).json({ message: "That email or username is already registered." }); return; }
    req.log.error({ code }, "Member sign-up verification failed");
    res.status(503).json({ message: "Could not complete sign-up. Please try again." });
  }
});

router.post("/members/password-reset/verification", async (req, res) => {
  const parsed = StartMemberPasswordResetBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Enter a valid email address." }); return; }
  const email = parsed.data.email.trim().toLowerCase();
  if (!takeOtpStart(req.ip ?? "unknown", `reset:${email}`)) { res.status(429).json({ message: "Wait a minute before requesting another code." }); return; }
  let verificationStage = "account lookup";
  try {
    const [member] = await db.select({ id: callingMembers.id }).from(callingMembers)
      .where(eq(callingMembers.contactKey, `email:${email}`)).limit(1);
    if (member) {
      const id = randomUUID();
      const code = String(randomInt(100000, 1000000));
      verificationStage = "saving verification code";
      await db.insert(memberEmailVerifications).values({
        id, email, purpose: "password_reset", codeHash: otpHash(id, code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS), attempts: 0,
      }).onConflictDoUpdate({
        target: [memberEmailVerifications.email, memberEmailVerifications.purpose],
        set: { id, codeHash: otpHash(id, code), expiresAt: new Date(Date.now() + OTP_TTL_MS), attempts: 0, createdAt: new Date() },
      });
      verificationStage = "sending email";
      await sendVerificationEmail(email, code, "password_reset");
    }
    res.set("Cache-Control", "no-store").json({ ok: true });
  } catch (error) {
    const failure = error as { code?: string; cause?: { code?: string } };
    const code = failure.code ?? failure.cause?.code ?? "UNKNOWN";
    req.log.error({ code, stage: verificationStage }, "Member password reset email failed");
    res.status(503).json({ message: `Verification failed at: ${verificationStage} (code: ${code}). Check the API terminal or run pnpm doctor.` });
  }
});

router.post("/members/password-reset/verification/confirm", async (req, res) => {
  const parsed = VerifyMemberPasswordResetBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Enter the email address, six-digit code and new password." }); return; }
  const email = parsed.data.email.trim().toLowerCase();
  try {
    const salt = randomBytes(16).toString("hex");
    const passwordHash = await hashPassword(parsed.data.newPassword, salt);
    const result = await db.transaction(async tx => {
      const [challenge] = await tx.select().from(memberEmailVerifications)
        .where(and(eq(memberEmailVerifications.email, email), eq(memberEmailVerifications.purpose, "password_reset")))
        .for("update").limit(1);
      if (!challenge || challenge.expiresAt.getTime() <= Date.now() || challenge.attempts >= OTP_MAX_ATTEMPTS) {
        if (challenge) await tx.delete(memberEmailVerifications).where(eq(memberEmailVerifications.id, challenge.id));
        return { error: "expired" as const };
      }
      const expected = Buffer.from(challenge.codeHash, "hex");
      const actual = Buffer.from(otpHash(challenge.id, parsed.data.code), "hex");
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        await tx.update(memberEmailVerifications).set({ attempts: challenge.attempts + 1 })
          .where(eq(memberEmailVerifications.id, challenge.id));
        return { error: "invalid" as const };
      }
      const [member] = await tx.update(callingMembers).set({
        passwordSalt: salt, passwordHash: passwordHash.toString("hex"), deactivated: false,
      }).where(eq(callingMembers.contactKey, `email:${email}`))
        .returning({ id: callingMembers.id });
      if (member) await tx.delete(memberSessions).where(eq(memberSessions.memberId, member.id));
      await tx.delete(memberEmailVerifications).where(eq(memberEmailVerifications.id, challenge.id));
      return member ? { ok: true as const } : { error: "expired" as const };
    });
    if ("error" in result) { res.status(401).json({ message: "That code is invalid or expired. Request a new one." }); return; }
    res.set("Cache-Control", "no-store").json(result);
  } catch (error) {
    req.log.error({ code: (error as { code?: string }).code }, "Member password reset failed");
    res.status(503).json({ message: "Could not reset your password. Please try again." });
  }
});

router.post("/members/session", async (req, res) => {
  if (!takeLoginAttempt(req.ip ?? "unknown")) {
    res.status(429).json({ message: "Too many sign-in attempts. Try again in a minute." });
    return;
  }
  const parsed = CreateMemberSessionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Check your account details and try again." }); return; }

  const input = parsed.data;
  const contact = input.method === "email"
    ? input.contact.trim().toLowerCase()
    : input.contact.replace(/[\s().-]/g, "");
  if (input.intent === "register" && (
    (input.method === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))
    || (input.method === "phone" && !/^\+?\d{7,15}$/.test(contact))
  )) {
    res.status(400).json({ message: "Enter a valid email address or phone number." });
    return;
  }
  const contactKey = `${input.method}:${contact}`;

  if (input.intent === "register") { res.status(400).json({ message: "Verify your email before creating an account." }); return; }

  try {
    const [member] = await db.select().from(callingMembers)
      .where(eq(callingMembers.contactKey, contactKey)).limit(1);
    if (!member) { res.status(404).json({ message: "No account was found with those details. Sign up first." }); return; }
    const derived = await hashPassword(input.password, member.passwordSalt);
    const expected = Buffer.from(member.passwordHash, "hex");
    if (expected.length !== derived.length || !timingSafeEqual(expected, derived)) {
      res.status(401).json({ message: "That password is not correct." });
      return;
    }
    if (await isMemberReportBanned(member.id, member.username)) {
      await db.update(callingMembers).set({ deactivated: true }).where(eq(callingMembers.id, member.id));
      await db.delete(memberSessions).where(eq(memberSessions.memberId, member.id));
      res.status(403).json({ message: "This account has been banned after receiving more than two reports." });
      return;
    }
    await db.update(callingMembers).set({ deactivated: false, lastActiveAt: new Date() })
      .where(eq(callingMembers.id, member.id));
    const session = await issueMemberSession(member.id);
    res.set("Cache-Control", "no-store").json({
      ...session,
      member: { id: member.id, name: member.name, username: member.username },
    });
  } catch (error) {
    req.log.error({ code: (error as { code?: string }).code }, "Community account sign-in failed");
    res.status(503).json({ message: "The community service is unavailable. Please try again." });
  }
});

router.delete("/members/session", memberAuth, async (_req, res) => {
  try {
    await db.delete(memberSessions).where(and(
      eq(memberSessions.tokenHash, res.locals.memberSessionHash as string),
      eq(memberSessions.memberId, res.locals.memberId as string),
    ));
    res.json({ ok: true });
  } catch {
    res.status(503).json({ message: "Could not safely end the community session. Try again." });
  }
});

router.patch("/members/password", memberAuth, async (req, res) => {
  const parsed = UpdateMemberPasswordBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Enter your current password and a new password of 8–128 characters." }); return; }
  const memberId = res.locals.memberId as string;
  try {
    const [member] = await db.select().from(callingMembers).where(eq(callingMembers.id, memberId)).limit(1);
    if (!member) { res.status(404).json({ message: "Account not found." }); return; }
    const currentHash = await hashPassword(parsed.data.currentPassword, member.passwordSalt);
    const expected = Buffer.from(member.passwordHash, "hex");
    if (expected.length !== currentHash.length || !timingSafeEqual(expected, currentHash)) {
      res.status(401).json({ message: "Your current password is not correct." });
      return;
    }
    const salt = randomBytes(16).toString("hex");
    const passwordHash = await hashPassword(parsed.data.newPassword, salt);
    await db.update(callingMembers).set({
      passwordSalt: salt,
      passwordHash: passwordHash.toString("hex"),
    }).where(eq(callingMembers.id, memberId));
    res.set("Cache-Control", "no-store").json({ ok: true });
  } catch (error) {
    req.log.error({ code: (error as { code?: string }).code }, "Community account password update failed");
    res.status(503).json({ message: "Could not change your password. Please try again." });
  }
});

router.post("/members/account", memberAuth, async (req, res) => {
  const parsed = CloseMemberAccountBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Check your account closure details." }); return; }
  const memberId = res.locals.memberId as string;
  try {
    const [member] = await db.select().from(callingMembers).where(eq(callingMembers.id, memberId)).limit(1);
    if (!member) { res.status(404).json({ message: "Account not found." }); return; }
    const derived = await hashPassword(parsed.data.password, member.passwordSalt);
    const expected = Buffer.from(member.passwordHash, "hex");
    if (expected.length !== derived.length || !timingSafeEqual(expected, derived)) {
      res.status(401).json({ message: "Enter your correct current password to confirm." });
      return;
    }
    for (const [key, session] of sessions) if (session.member.id === memberId) leave(key);
    await db.transaction(async (tx) => {
      await tx.delete(memberSessions).where(eq(memberSessions.memberId, memberId));
      if (parsed.data.action === "delete") {
        await tx.insert(deletedMemberRecords).values({});
        await tx.delete(callingMembers).where(eq(callingMembers.id, memberId));
      } else {
        await tx.update(callingMembers).set({ deactivated: true })
          .where(eq(callingMembers.id, memberId));
      }
    });
    res.json({ ok: true });
  } catch {
    res.status(503).json({ message: "Could not close this account. Please try again." });
  }
});

export default router;
