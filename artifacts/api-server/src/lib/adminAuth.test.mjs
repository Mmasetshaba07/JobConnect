import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createAdminAuth, createAdminLoginLimiter, ADMIN_SESSION_TTL_MS } from "./adminAuth.ts";

const fixture = () => ({ email: "admin@example.test", password: randomBytes(24).toString("hex") });

test("configured credentials authenticate; wrong credentials never create admin access", async () => {
  const config = fixture();
  const auth = createAdminAuth(config);
  assert.equal((await auth.login({ ...config, password: "incorrect-password" })).status, "invalid");
  assert.equal((await auth.login({ ...config, email: "someone@example.test" })).status, "invalid");
  assert.equal(auth.verify(undefined), null);
  assert.equal(auth.verify("a".repeat(64)), null);
  const result = await auth.login({ ...config, email: "  ADMIN@example.test  " });
  assert.equal(result.status, "ok");
  assert.match(result.session.token, /^[a-f0-9]{64}$/);
  assert.equal(auth.verify(result.session.token)?.role, "admin");
  assert.equal(auth.verify(result.session.token)?.email, config.email);
  assert.equal("password" in result.session, false);
  assert.equal("token" in auth.verify(result.session.token), false);
  auth.revoke(result.session.token);
  assert.equal(auth.verify(result.session.token), null);
});

test("sessions expire and cannot be restored after server restart", async () => {
  let time = 5000;
  const config = fixture();
  const auth = createAdminAuth(config, () => time);
  const result = await auth.login(config);
  assert.equal(result.status, "ok");
  assert.equal(result.session.expiresAt, time + ADMIN_SESSION_TTL_MS);
  assert.equal(createAdminAuth(config).verify(result.session.token), null);
  time += ADMIN_SESSION_TTL_MS;
  assert.equal(auth.verify(result.session.token), null);
});

test("unconfigured admin login fails closed", async () => {
  const credentials = fixture();
  assert.equal((await createAdminAuth({}).login(credentials)).status, "unconfigured");
  assert.equal((await createAdminAuth({ ...credentials, password: "short" }).login(credentials)).status, "unconfigured");
});

test("login attempts are limited per source and recover after the window", () => {
  let time = 100;
  const allowed = createAdminLoginLimiter(() => time);
  for (let i = 0; i < 10; i++) assert.equal(allowed("one-source"), true);
  assert.equal(allowed("one-source"), false);
  assert.equal(allowed("other-source"), true);
  time += 60000;
  assert.equal(allowed("one-source"), true);
});
