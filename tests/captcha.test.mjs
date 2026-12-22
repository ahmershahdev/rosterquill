import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

const base = process.env.RQ_TEST_URL;
const password = process.env.RQ_TEST_PASSWORD;
if (!base || !password || process.env.RQ_TEST_CAPTCHA !== "1")
  throw new Error("Run scripts/verify.ps1 -Captcha against the isolated fixture.");

const proof = (version, action, scenario) => ({
  version,
  token: `${version}:${action}:${scenario}:${randomUUID()}`,
  website: "",
});

class Client {
  cookies = new Map();
  async request(path, body) {
    const headers = { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") };
    if (body !== undefined) {
      const csrf = await this.request("/api/auth/csrf");
      headers["X-CSRF-Token"] = (await csrf.json()).token;
      headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(base + path, {
      headers,
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, ...value] = cookie.split(";")[0].split("=");
      if (value.join("=")) this.cookies.set(name, value.join("="));
    }
    return response;
  }
  login(bot) {
    return this.request("/api/auth/login", { email: "admin@rosterquill.test", password, bot });
  }
}

test("configured CAPTCHA verifies score, action, origin, replay, fallback and provider failures", async () => {
  const client = new Client();
  const config = await client.request("/api/auth/bot-protection");
  const keys = await config.json();
  assert.deepEqual(Object.keys(keys).sort(), ["enabled", "v2SiteKey", "v3SiteKey"]);
  assert.equal(keys.enabled, true);
  assert.equal(config.headers.get("cache-control"), "no-store");
  const home = await client.request("/");
  const login = await client.request("/workspace/sign-in");
  assert.doesNotMatch(home.headers.get("content-security-policy"), /google\.com/);
  assert.match(login.headers.get("content-security-policy"), /frame-src https:\/\/www\.google\.com\/recaptcha\//);
  assert.match(login.headers.get("content-security-policy"), /'nonce-[^']+'/);
  const reject = async (bot, status = 400, code = "captcha_invalid") => {
    const response = await client.login(bot);
    assert.equal(response.status, status, await response.clone().text());
    assert.equal((await response.json()).code, code);
    assert.equal((await client.request("/api/auth/me")).status, 401);
  };
  await reject(undefined);
  await reject({ ...proof("v3", "login", "ok"), website: "filled" });
  await reject(proof("v3", "verify_transcript", "ok"));
  await reject(proof("v3", "login", "foreign"));
  await reject(proof("v3", "login", "stale"));
  await reject(proof("v3", "login", "malformed"));
  await reject(proof("v3", "login", "invalid"));
  await reject(proof("v3", "login", "quota"), 503, "captcha_unavailable");
  await reject(proof("v3", "login", "down"), 503, "captcha_unavailable");
  await reject(proof("v3", "login", "low"), 422, "captcha_challenge");
  await reject(proof("v2", "login", "foreign"));
  const challenge = proof("v2", "login", "ok");
  assert.equal((await client.login(challenge)).status, 200);
  const replay = new Client();
  assert.equal((await replay.login(challenge)).status, 400);
  const good = proof("v3", "login", "ok");
  const competing = await Promise.all([new Client().login(good), new Client().login(good)]);
  assert.deepEqual(competing.map((r) => r.status).sort(), [200, 400]);
  const verify = await replay.request("/api/verify-transcript", { token: "synthetic", bot: proof("v3", "verify_transcript", "low") });
  assert.equal(verify.status, 422);
  const malformed = await replay.request("/api/verify-transcript", { token: "synthetic", bot: proof("v2", "verify_transcript", "ok") });
  assert.equal(malformed.status, 400);
  assert.match((await malformed.json()).title, /verification code is invalid/i);
});

test("credential work is bounded before contacting the CAPTCHA provider", async () => {
  const contenders = Array.from({ length: 22 }, () => new Client());
  const results = await Promise.all(contenders.map(client => client.login(proof("v3", "login", "hold"))));
  assert.ok(results.some(response => response.status === 429), "Expected admission control to reject surplus credential work");
  assert.ok(results.some(response => response.status === 400), "Expected admitted work to finish");
  assert.ok(results.every(response => [400, 429].includes(response.status)));
  assert.ok(results.find(response => response.status === 429).headers.get("retry-after"));
});
