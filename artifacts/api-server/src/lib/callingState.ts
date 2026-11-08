import { createHash, randomBytes } from "node:crypto";
import type { CallingEvent, CallingMember } from "@workspace/api-zod";

export type LiveSession = { member: CallingMember; seen: number; expires: number };
export type LiveCall = { id: string; caller: CallingMember; callee: CallingMember; mode: "voice" | "video"; active: boolean; created: number };
export const sessions = new Map<string, LiveSession>();
export const calls = new Map<string, LiveCall>();
const events = new Map<string, { seq: number; event: CallingEvent }[]>();
let sequence = 0;
export const tokenKey = (token: string) => createHash("sha256").update(token).digest("hex");

export function publicMember(member: CallingMember): CallingMember {
  return { id: member.id, name: member.name, username: member.username };
}
export function newSession(member: CallingMember) {
  const token = randomBytes(32).toString("hex");
  sessions.set(tokenKey(token), { member: publicMember(member), seen: Date.now(), expires: Date.now() + 24 * 60 * 60 * 1000 });
  return { token, member: publicMember(member), cursor: sequence };
}
export function send(memberId: string, event: CallingEvent) {
  const queue = events.get(memberId) ?? [];
  queue.push({ seq: ++sequence, event });
  events.set(memberId, queue.slice(-200));
}
export function busy(memberId: string) {
  return [...calls.values()].some(c => c.caller.id === memberId || c.callee.id === memberId);
}
export function finish(call: LiveCall, reason: string) {
  if (!calls.delete(call.id)) return;
  send(call.caller.id, { kind: "ended", callId: call.id, reason });
  send(call.callee.id, { kind: "ended", callId: call.id, reason });
}
export function online() {
  const unique = new Map<string, CallingMember>();
  for (const s of sessions.values()) if (s.seen > Date.now() - 20000) unique.set(s.member.id, s.member);
  return [...unique.values()];
}
export function poll(memberId: string, after: number) {
  return { members: online().filter(m => m.id !== memberId), events: (events.get(memberId) ?? []).filter(e => e.seq > after).map(e => e.event), cursor: sequence };
}
export function leave(key: string) {
  const s = sessions.get(key);
  sessions.delete(key);
  if (s && !online().some(m => m.id === s.member.id)) {
    for (const call of calls.values()) if ([call.caller.id, call.callee.id].includes(s.member.id)) finish(call, "The other person disconnected.");
  }
}
const cleanup = setInterval(() => {
  for (const [key, s] of sessions) if (s.expires < Date.now() || s.seen < Date.now() - 10 * 60 * 1000) leave(key);
  const available = new Set(online().map(m => m.id));
  for (const c of calls.values()) {
    if (!available.has(c.caller.id) || !available.has(c.callee.id)) finish(c, "The other person disconnected.");
    else if (!c.active && c.created < Date.now() - 45000) finish(c, "No answer.");
  }
  for (const id of events.keys()) if (![...sessions.values()].some(s => s.member.id === id)) events.delete(id);
}, 5000);
cleanup.unref();
