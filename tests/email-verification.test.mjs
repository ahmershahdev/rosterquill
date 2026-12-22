import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readVerificationCode } from "./email-fixture.mjs";

const base = process.env.RQ_TEST_URL;
const password = process.env.RQ_TEST_PASSWORD;
if (!base || !password || process.env.RQ_TEST_EMAIL !== "1")
  throw new Error("Run scripts/verify.ps1 -Email against an isolated fixture.");

class Client {
  cookies = new Map();
  async request(path, body, method = body === undefined ? "GET" : "POST") {
    const headers = { Accept: "application/json" };
    if (method !== "GET") {
      const response = await this.request("/api/auth/csrf");
      headers["X-CSRF-Token"] = (await response.json()).token;
      headers["Content-Type"] = "application/json";
    }
    headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const response = await fetch(base + path, {
      headers, method, body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, ...value] = cookie.split(";")[0].split("=");
      if (value.join("=")) this.cookies.set(name, value.join("="));
      else this.cookies.delete(name);
    }
    return response;
  }
  async json(path, body, expected = 200, method) {
    const response = await this.request(path, body, method);
    assert.equal(response.status, expected, `${path} returned ${response.status}`);
    return response.status === 204 ? undefined : response.json();
  }
  login(email, expected = 200) {
    return this.json("/api/auth/login", { email, password }, expected);
  }
  verify(challengeId, code) {
    return this.request("/api/auth/verify-email", { challengeId, code });
  }
}

const createAccount = (admin, email) => admin.json("/api/accounts/", {
  name: "Verification fixture", email, role: "Auditor", studentId: null, active: true, password,
});
const uniqueEmail = () => `verify-${randomUUID()}@example.test`;

test("email ownership is required before access and a code can create only one session", async () => {
  const admin = new Client();
  await admin.login("admin@rosterquill.test");
  const email = uniqueEmail();
  const account = await createAccount(admin, email);
  assert.equal(account.emailVerified, false);
  const first = new Client();
  await first.json("/api/auth/login", { email, password: "incorrect-password" }, 401);
  const pending = await first.login(email, 202);
  assert.equal(pending.code, "email_verification_required");
  assert.equal(pending.email, email);
  assert.ok(Date.parse(pending.expiresAt) - Date.now() > 570_000);
  assert.ok(Date.parse(pending.expiresAt) - Date.now() <= 600_000);
  assert.equal((await first.request("/api/auth/me")).status, 401);
  assert.equal((await first.request("/api/dashboard")).status, 401);
  const code = await readVerificationCode(email);
  assert.ok(/^\d{6}$/.test(code));
  const second = new Client();
  const duplicateLogin = await second.login(email, 202);
  assert.equal(duplicateLogin.challengeId, pending.challengeId);
  const competing = await Promise.all([
    first.verify(pending.challengeId, code),
    second.verify(pending.challengeId, code),
  ]);
  assert.equal(competing.filter(response => response.status === 200).length, 1);
  assert.ok(competing.every(response => [200, 400, 409].includes(response.status)));
  assert.equal((await new Client().verify(pending.challengeId, code)).status, 400);
  const winner = competing[0].status === 200 ? first : second;
  const loser = winner === first ? second : first;
  assert.equal((await winner.json("/api/auth/me")).emailVerified, true);
  assert.equal((await loser.request("/api/auth/me")).status, 401);
  assert.equal((await new Client().login(email)).emailVerified, true);

  const current = (await admin.json("/api/accounts/")).find(row => row.id === account.id);
  const replacementEmail = uniqueEmail();
  const changed = await admin.json(`/api/accounts/${account.id}`, {
    ...current, email: replacementEmail,
  }, 200, "PUT");
  assert.equal(changed.emailVerified, false);
  assert.equal((await winner.request("/api/auth/me")).status, 401);
  const changedClient = new Client();
  const replacement = await changedClient.login(replacementEmail, 202);
  assert.ok(replacement.challengeId !== pending.challengeId);
  assert.equal((await changedClient.verify(replacement.challengeId, await readVerificationCode(replacementEmail))).status, 200);
});

test("codes expire after exactly ten minutes, have five attempts and resend replaces the old code", {
  skip: !process.env.RQ_TEST_SQLITE_PATH,
}, async () => {
  const admin = new Client();
  await admin.login("admin@rosterquill.test");
  const email = uniqueEmail();
  await createAccount(admin, email);
  const client = new Client();
  const pending = await client.login(email, 202);
  const code = await readVerificationCode(email);
  const database = new DatabaseSync(process.env.RQ_TEST_SQLITE_PATH);
  const get = database.prepare("SELECT IssuedAt, ExpiresAt, ProtectedDigest, FailedAttempts FROM EmailChallenges WHERE lower(ChallengeId)=lower(?)");
  const date = value => Date.parse(value.replace(" ", "T") + "Z");
  const sqlDate = value => new Date(value).toISOString().replace("T", " ").replace("Z", "");
  try {
    const stored = get.get(pending.challengeId);
    assert.equal(date(stored.ExpiresAt) - date(stored.IssuedAt), 600_000);
    assert.ok(stored.ProtectedDigest !== code);
    assert.equal((await client.request("/api/auth/resend-email-code", { challengeId: pending.challengeId })).status, 429);
    const wrongCode = code === "000000" ? "111111" : "000000";
    for (let attempt = 0; attempt < 5; attempt++)
      assert.equal((await client.verify(pending.challengeId, wrongCode)).status, 400);
    assert.equal(get.get(pending.challengeId).FailedAttempts, 5);
    assert.equal((await client.verify(pending.challengeId, code)).status, 400);
    assert.equal((await client.request("/api/auth/me")).status, 401);

    // Advance only the isolated fixture's issue timestamp to simulate the resend cooldown.
    database.prepare("UPDATE EmailChallenges SET IssuedAt=? WHERE lower(ChallengeId)=lower(?)")
      .run(sqlDate(Date.now() - 61_000), pending.challengeId);
    const replacement = await client.json("/api/auth/resend-email-code", { challengeId: pending.challengeId }, 202);
    const nextCode = await readVerificationCode(email, code);
    assert.ok(nextCode !== code);
    assert.notEqual(replacement.challengeId, pending.challengeId);
    assert.equal((await client.verify(pending.challengeId, code)).status, 400);
    database.prepare("UPDATE EmailChallenges SET ExpiresAt=? WHERE lower(ChallengeId)=lower(?)")
      .run(sqlDate(Date.now() - 1000), replacement.challengeId);
    assert.equal((await client.verify(replacement.challengeId, nextCode)).status, 400);
    assert.equal((await client.request("/api/auth/me")).status, 401);
    database.prepare("UPDATE EmailChallenges SET IssuedAt=? WHERE lower(ChallengeId)=lower(?)")
      .run(sqlDate(Date.now() - 61_000), replacement.challengeId);
    const fresh = await client.login(email, 202);
    assert.equal((await client.verify(fresh.challengeId, await readVerificationCode(email, nextCode))).status, 200);
    assert.equal(get.get(fresh.challengeId), undefined);
  } finally {
    database.close();
  }
});
