import assert from "node:assert/strict";

const base = process.env.RQ_TEST_URL;
const password = process.env.RQ_TEST_PASSWORD;

export class Client {
  cookies = new Map();
  token;

  async response(path, method = "GET", body, protectedMutation = true, extraHeaders = {}, signal) {
    const headers = { Accept: "application/json", ...extraHeaders };
    if (method !== "GET" && protectedMutation) {
      if (!this.token) this.token = (await this.json("/api/auth/csrf")).token;
      headers["X-CSRF-Token"] = this.token;
    }
    if (body && !(body instanceof FormData))
      headers["Content-Type"] = "application/json";
    if (this.cookies.size)
      headers.Cookie = [...this.cookies]
        .map(([key, value]) => `${key}=${value}`)
        .join("; ");
    const response = await fetch(base + path, {
      method,
      headers,
      body:
        body instanceof FormData
          ? body
          : body === undefined
            ? undefined
            : JSON.stringify(body),
      redirect: "manual",
      signal,
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, ...value] = cookie.split(";")[0].split("=");
      if (/max-age=0/i.test(cookie) || !value.join("="))
        this.cookies.delete(name);
      else this.cookies.set(name, value.join("="));
    }
    return response;
  }

  async json(path, method = "GET", body, expected = 200) {
    const response = await this.response(path, method, body);
    const raw = await response.text();
    assert.equal(response.status, expected, `${method} ${path}: ${raw.slice(0, 160)}`);
    return raw ? JSON.parse(raw) : undefined;
  }

  async login(role) {
    const profile = await this.json("/api/auth/login", "POST", {
      email: `${role}@rosterquill.test`,
      password,
    });
    this.token = undefined;
    return profile;
  }
}
