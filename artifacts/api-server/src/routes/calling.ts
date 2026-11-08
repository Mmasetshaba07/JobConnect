import { Router, type Request, type Response, type NextFunction } from "express";
import { randomBytes, scrypt, timingSafeEqual, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, callingMembers, deletedMemberRecords, memberSessions } from "@workspace/db";
import { ConnectCallingBody as connectCallingBody, InviteCallBody as inviteCallBody, UpdateCallBody as updateCallBody, PollCallsQueryParams as pollCallsQueryParams, UpdateCallParams as updateCallParams, CloseCallingAccountBody } from "@workspace/api-zod";
import { busy, calls, finish, leave, newSession, online, poll, publicMember, send, sessions, tokenKey, type LiveSession } from "../lib/callingState";
import { isMemberReportBanned } from "../lib/memberAuth";

const router = Router();
const hashPassword = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, result) => error ? reject(error) : resolve(result));
});
const attempts = new Map<string, { count: number; until: number }>();
function rateLimit(key: string, limit: number) {
  if (attempts.size > 10000) for (const [k, a] of attempts) if (a.until < Date.now()) attempts.delete(k);
  const a = attempts.get(key);
  if (!a || a.until < Date.now()) { attempts.set(key, { count: 1, until: Date.now() + 60000 }); return true; }
  return ++a.count <= limit;
}
function fail(res: Response, status: number, message: string) { res.status(status).json({ message }); }
function auth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const key = token ? tokenKey(token) : "";
  const session = sessions.get(key);
  if (!session || session.expires < Date.now()) { fail(res, 401, "Your calling session expired. Please reconnect."); return; }
  res.locals.session = session;
  res.locals.sessionKey = key;
  next();
}

router.post("/calling/session", async (req, res) => {
  if (!rateLimit(`auth:${req.ip}`, 12)) { fail(res, 429, "Too many attempts. Try again in a minute."); return; }
  const parsed = connectCallingBody.safeParse(req.body);
  if (!parsed.success) { fail(res, 400, "Use a name, username, valid contact and a password of 8–128 characters."); return; }
  const input = parsed.data;
  if (!input.name.trim() || !input.username.trim()) { fail(res, 400, "Enter your name and username."); return; }
  const contact = input.method === "email" ? input.contact.trim().toLowerCase() : input.contact.replace(/[\s()-]/g, "");
  if (input.method === "email" ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) : !/^\+?\d{6,15}$/.test(contact)) {
    fail(res, 400, "Use a valid email address or phone number."); return;
  }
  const contactKey = `${input.method}:${contact}`;
  try {
    let [member] = await db.select().from(callingMembers).where(eq(callingMembers.contactKey, contactKey));
    if (member) {
      const derived = await hashPassword(input.password, member.passwordSalt);
      if (!timingSafeEqual(Buffer.from(member.passwordHash, "hex"), derived)) {
        fail(res, 401, "Calling password does not match. Enter the password used when you first connected calling."); return;
      }
      if (await isMemberReportBanned(member.id, member.username)) {
        await db.update(callingMembers).set({ deactivated: true }).where(eq(callingMembers.id, member.id));
        await db.delete(memberSessions).where(eq(memberSessions.memberId, member.id));
        fail(res, 403, "This account has been banned after receiving more than two reports."); return;
      }
      await db.update(callingMembers).set({ deactivated: false, lastActiveAt: new Date() }).where(eq(callingMembers.id, member.id));
    } else {
      fail(res, 403, "Verify your email and create your JobConnect account before connecting calling.");
      return;
    }
    if (!member) throw new Error("Could not create calling member");
    res.json(newSession(publicMember(member)));
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") fail(res, 409, "That calling username or account already exists. Use its password or choose a different username.");
    else { req.log.error({ code }, "Calling account connection failed"); fail(res, 503, "Calling server is unavailable. Please try again."); }
  }
});

router.get("/calling/poll", auth, (req, res) => {
  const parsed = pollCallsQueryParams.safeParse(req.query);
  if (!parsed.success) { fail(res, 400, "Invalid event cursor."); return; }
  const s = res.locals.session as LiveSession;
  s.seen = Date.now();
  res.json(poll(s.member.id, parsed.data.after ?? 0));
});

router.post("/calling/invite", auth, (req, res) => {
  const s = res.locals.session as LiveSession;
  if (!rateLimit(`invite:${s.member.id}`, 15)) { fail(res, 429, "Too many call invitations. Try again in a minute."); return; }
  const parsed = inviteCallBody.safeParse(req.body);
  if (!parsed.success || parsed.data.description.type !== "offer") { fail(res, 400, "A valid call offer is required."); return; }
  const input = parsed.data;
  const recipient = online().find(m => m.id === input.recipientId);
  if (!recipient || recipient.id === s.member.id) { fail(res, 409, "This member is not online. They must connect calling first."); return; }
  if (busy(s.member.id) || busy(recipient.id)) { fail(res, 409, "One of you is already in a call."); return; }
  const id = randomUUID();
  calls.set(id, { id, caller: s.member, callee: recipient, mode: input.mode, active: false, created: Date.now() });
  send(recipient.id, { kind: "incoming", callId: id, mode: input.mode, peer: s.member, description: input.description });
  res.json({ callId: id });
});

router.post("/calling/session/end", auth, (_req, res) => {
  leave(res.locals.sessionKey);
  res.json({ ok: true });
});

router.post("/calling/account/close", auth, async (req, res) => {
  const parsed = CloseCallingAccountBody.safeParse(req.body);
  if (!parsed.success) { fail(res, 400, "Choose delete or deactivate."); return; }
  const me = (res.locals.session as LiveSession).member;
  try {
    await db.transaction(async (tx) => {
      if (parsed.data.action === "delete") {
        await tx.insert(deletedMemberRecords).values({});
        await tx.delete(callingMembers).where(eq(callingMembers.id, me.id));
      } else {
        await tx.update(callingMembers).set({ deactivated: true }).where(eq(callingMembers.id, me.id));
      }
    });
    for (const [key, session] of sessions) if (session.member.id === me.id) leave(key);
    for (const call of calls.values()) if ([call.caller.id, call.callee.id].includes(me.id)) finish(call, "The other account is no longer active.");
    res.json({ ok: true });
  } catch { fail(res, 503, "Could not close the shared calling account. Nothing on this device has been removed. Try again."); }
});

router.post("/calling/:callId", auth, (req, res) => {
  const parsed = updateCallBody.safeParse(req.body);
  const params = updateCallParams.safeParse(req.params);
  if (!parsed.success || !params.success) { fail(res, 400, "Invalid call update."); return; }
  const call = calls.get(params.data.callId);
  if (!call) { fail(res, 404, "This call has ended."); return; }
  const me = (res.locals.session as LiveSession).member;
  if (me.id !== call.caller.id && me.id !== call.callee.id) { fail(res, 403, "You are not part of this call."); return; }
  const { action, description, candidate } = parsed.data;
  if (action === "answer") {
    if (me.id !== call.callee.id) { fail(res, 403, "Only the recipient can answer."); return; }
    if (call.active) { fail(res, 409, "This call was already answered."); return; }
    if (description?.type !== "answer") { fail(res, 400, "A valid answer is required."); return; }
    call.active = true;
    send(call.caller.id, { kind: "accepted", callId: call.id, description });
  } else if (action === "ice") {
    if (!candidate) { fail(res, 400, "A valid network candidate is required."); return; }
    if (!rateLimit(`ice:${me.id}`, 250)) { fail(res, 429, "Too many network updates."); return; }
    send(me.id === call.caller.id ? call.callee.id : call.caller.id, { kind: "ice", callId: call.id, candidate });
  } else if (action === "decline") {
    if (me.id !== call.callee.id || call.active) { fail(res, 403, "Only an incoming call can be declined."); return; }
    finish(call, "Call declined.");
  } else finish(call, "Call ended.");
  res.json({ ok: true });
});
export default router;
