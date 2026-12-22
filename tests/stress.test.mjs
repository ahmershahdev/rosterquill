import assert from "node:assert/strict";
import test from "node:test";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "./http-client.mjs";

const base = new URL(process.env.RQ_TEST_URL || "http://127.0.0.1");
assert.equal(base.hostname, "127.0.0.1", "Stress testing requires an isolated loopback host.");
assert.equal(process.env.RQ_TEST_STRESS, "1", "Run scripts/verify.ps1 -Stress.");
assert.ok(process.env.RQ_TEST_PASSWORD, "An isolated demo password is required.");

const roles = ["admin", "admissions", "faculty", "student", "finance", "auditor", "admin", "admissions", "faculty", "student"];
const paths = ["/api/dashboard", "/api/auth/me"];

async function measure(client, path) {
  const start = performance.now();
  try {
    const response = await client.response(path, "GET", undefined, true, {}, AbortSignal.timeout(15000));
    const body = await response.text();
    if (response.status === 200) assert.ok(JSON.parse(body), `${path} returned an empty response.`);
    if (response.status === 429) assert.ok(Number(response.headers.get("Retry-After")) > 0, "A throttled request needs a Retry-After value.");
    return { status: response.status, ms: performance.now() - start };
  } catch (error) {
    throw new Error(`${path} failed after ${Math.round(performance.now() - start)} ms: ${error.message}`, { cause: error });
  }
}

function report(name, clients, samples, started) {
  const elapsed = performance.now() - started;
  const sorted = samples.map(sample => sample.ms).sort((a, b) => a - b);
  const percentile = fraction => Number(sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)].toFixed(2));
  const counts = {};
  for (const sample of samples) counts[sample.status] = (counts[sample.status] || 0) + 1;
  const result = {
    phase: name,
    clients,
    seconds: Number((elapsed / 1000).toFixed(2)),
    requests: samples.length,
    responses: counts,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
  };
  console.log(JSON.stringify(result));
  return result;
}

async function pacedPhase(name, clients, milliseconds) {
  const started = performance.now();
  const deadline = started + milliseconds;
  const samples = [];
  await Promise.all(clients.map(async (client, index) => {
    let next = started;
    let request = index;
    while (performance.now() < deadline) {
      samples.push(await measure(client, paths[request++ % paths.length]));
      next = Math.max(next + 2000, performance.now() + 250);
      await delay(Math.max(0, Math.min(deadline, next) - performance.now()));
    }
  }));
  const result = report(name, clients.length, samples, started);
  const plannedRequests = clients.length * Math.floor(milliseconds / 2000);
  assert.ok(result.requests >= Math.floor(plannedRequests * 0.9), `${name} must sustain at least 90% of the two-second request cadence.`);
  assert.equal(result.responses[200], result.requests, `${name} must serve every paced request successfully.`);
}

test("isolated multi-role load, sustained traffic, spike, throttling and recovery", { timeout: 240000 }, async () => {
  const clients = [];
  for (const role of roles) {
    const client = new Client();
    const profile = await client.login(role);
    assert.equal(profile.email.toLowerCase(), `${role}@rosterquill.test`);
    clients.push(client);
  }

  await pacedPhase("baseline-5", clients.slice(0, 5), 12000);
  await pacedPhase("ramp-10", clients, 18000);
  await pacedPhase("sustained-10", clients, 60000);

  const started = performance.now();
  const spike = [];
  for (let wave = 0; wave < 4; wave++) {
    spike.push(...await Promise.all(Array.from({ length: 40 }, () => measure(clients[0], "/api/dashboard"))));
  }
  const spikeResult = report("spike", 40, spike, started);
  assert.ok(spikeResult.responses[429] > 0, "The overload spike must activate rate limiting.");
  assert.ok(spike.every(sample => sample.status === 200 || sample.status === 429), "Overload must produce successful or intentionally throttled requests.");

  const publicPage = await fetch(base, { signal: AbortSignal.timeout(15000) });
  assert.equal(publicPage.status, 200, "The information site should remain available after API overload.");
  assert.match(await publicPage.text(), /Rosterquill/i);

  const recoveryStarted = performance.now();
  const recovery = [];
  do {
    const result = await measure(clients[5], "/api/auth/me");
    recovery.push(result);
    assert.ok(result.status === 200 || result.status === 429);
    if (result.status === 200) break;
    await delay(2000);
  } while (performance.now() - recoveryStarted < 70000);
  report("api-recovery", 1, recovery, recoveryStarted);
  assert.equal(recovery.at(-1).status, 200, "An independent session must recover after the quota replenishes.");
});
