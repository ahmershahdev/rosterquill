import { createServer } from "node:http";

const port = Number(process.env.RQ_CAPTCHA_PROVIDER_PORT);
const used = new Set();
if (!port) throw new Error("Supply the isolated CAPTCHA fixture port.");

createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/siteverify") {
    response.writeHead(404).end();
    return;
  }
  let body = "";
  for await (const chunk of request) body += chunk;
  const form = new URLSearchParams(body);
  const token = form.get("response") || "";
  const [version, action, scenario] = token.split(":");
  const send = (data) => response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  if (form.get("secret") !== (version === "v3" ? process.env.Recaptcha__V3SecretKey : process.env.Recaptcha__V2SecretKey)) {
    send({ success: false, "error-codes": ["invalid-input-secret"] });
    return;
  }
  if (scenario === "down") {
    response.writeHead(503).end();
    return;
  }
  if (used.has(token)) {
    send({ success: false, "error-codes": ["timeout-or-duplicate"] });
    return;
  }
  used.add(token);
  if (scenario === "invalid") {
    send({ success: false, "error-codes": ["invalid-input-response"] });
    return;
  }
  if (scenario === "hold") {
    await new Promise(resolve => setTimeout(resolve, 3500));
    send({ success: false, "error-codes": ["invalid-input-response"] });
    return;
  }
  const verdict = {
    success: true,
    hostname: scenario === "foreign" ? "untrusted.test" : "rosterquill.test",
    challenge_ts: new Date(Date.now() - (scenario === "stale" ? 180_000 : 0)).toISOString(),
  };
  if (version === "v3") {
    verdict.action = action;
    verdict.score = scenario === "low" ? 0.1 : scenario === "malformed" ? 12 : 0.9;
  }
  if (scenario === "quota") verdict["error-codes"] = ["Over free quota."];
  send(verdict);
}).listen(port, "127.0.0.1");
