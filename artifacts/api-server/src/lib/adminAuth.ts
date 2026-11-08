import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const ADMIN_SESSION_TTL_MS = 15 * 60 * 1000;
const MAX_SESSIONS = 1000;
const MAX_CONCURRENT_HASHES = 4;

type Configuration = { email?: string; password?: string };
type SessionInfo = { email: string; role: "admin"; expiresAt: number };
type LoginResult =
  | { status: "ok"; session: SessionInfo & { token: string } }
  | { status: "invalid" | "unconfigured" | "busy" };

const digest = (value: string) => createHash("sha256").update(value).digest();
const keyFor = (token: string) => digest(token).toString("hex");
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
    (error, hash) => error ? reject(error) : resolve(hash));
});

export function createAdminAuth(configuration: Configuration, now = Date.now) {
  const email = configuration.email?.trim().toLowerCase() ?? "";
  const password = configuration.password ?? "";
  const configured = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    && password.length >= 8 && password.length <= 128;
  const salt = randomBytes(16);
  const expectedEmail = digest(email);
  const expectedPassword = configured ? derive(password, salt).catch(() => null) : Promise.resolve(null);
  const sessions = new Map<string, SessionInfo>();
  let activeHashes = 0;

  function purgeExpired() {
    const time = now();
    for (const [key, session] of sessions) if (session.expiresAt <= time) sessions.delete(key);
  }

  return {
    async login(input: { email: string; password: string }): Promise<LoginResult> {
      if (!configured) return { status: "unconfigured" };
      if (activeHashes >= MAX_CONCURRENT_HASHES) return { status: "busy" };
      activeHashes++;
      try {
        const expected = await expectedPassword;
        if (!expected) return { status: "unconfigured" };
        const candidate = await derive(input.password, salt);
        const passwordMatches = timingSafeEqual(expected, candidate);
        const emailMatches = timingSafeEqual(expectedEmail, digest(input.email.trim().toLowerCase()));
        if (!passwordMatches || !emailMatches) return { status: "invalid" };
        purgeExpired();
        if (sessions.size >= MAX_SESSIONS) return { status: "busy" };
        const token = randomBytes(32).toString("hex");
        const session: SessionInfo = { email, role: "admin", expiresAt: now() + ADMIN_SESSION_TTL_MS };
        sessions.set(keyFor(token), session);
        return { status: "ok", session: { ...session, token } };
      } finally {
        activeHashes--;
      }
    },
    verify(token: string | undefined): SessionInfo | null {
      if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
      const key = keyFor(token);
      const session = sessions.get(key);
      if (!session) return null;
      if (session.expiresAt <= now()) { sessions.delete(key); return null; }
      return { ...session };
    },
    revoke(token: string) {
      sessions.delete(keyFor(token));
    },
  };
}

export function createAdminLoginLimiter(now = Date.now) {
  const entries = new Map<string, { count: number; expiresAt: number }>();
  return (key: string) => {
    const time = now();
    const entry = entries.get(key);
    if (entry && entry.expiresAt > time) return ++entry.count <= 10;
    if (entries.size >= 2000) {
      for (const [ip, window] of entries) if (window.expiresAt <= time) entries.delete(ip);
      if (entries.size >= 2000) return false;
    }
    entries.set(key, { count: 1, expiresAt: time + 60000 });
    return true;
  };
}
