import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import net from "node:net";
import { readVerificationCode } from "./email-fixture.mjs";

const base = process.env.RQ_TEST_URL;
const password = process.env.RQ_TEST_PASSWORD;
if (!base || !password)
  throw new Error(
    "Use scripts/verify.ps1 to run against an isolated, seeded development database.",
  );

class Client {
  cookies = new Map();
  token;
  async response(path, method = "GET", body, protectedMutation = true, extraHeaders = {}) {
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
    assert.equal(
      response.status,
      expected,
      `${method} ${path}: ${raw.slice(0, 160)}`,
    );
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
const list = (client, name) => client.json(`/api/${name}/?limit=500`);
const create = (client, name, data) =>
  client.json(`/api/${name}/`, "POST", data);
const update = (client, name, data) =>
  client.json(`/api/${name}/${data.id}`, "PUT", data);
const suffix = randomUUID().slice(0, 8);

function minimalPdf(embeddedFile, activeAction = false) {
  const stream = "BT /F1 12 Tf 10 40 Td (Synthetic test document) Tj ET";
  const catalogFeatures = embeddedFile
    ? " /Names << /EmbeddedFiles << /Names [(test.txt) 6 0 R] >> >>"
    : activeAction ? " /OpenAction << /S /JavaScript /JS () >>" : "";
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R${catalogFeatures} >>`,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  if (embeddedFile) {
    objects.push(
      "<< /Type /Filespec /F (test.txt) /EF << /F 7 0 R >> >>",
      `<< /Type /EmbeddedFile /Length ${embeddedFile.length} >>\nstream\n${embeddedFile}\nendstream`,
    );
  }
  let content = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const crossReference = Buffer.byteLength(content);
  content += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1))
    content += `${String(offset).padStart(10, "0")} 00000 n \n`;
  return (
    content +
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${crossReference}\n%%EOF\n`
  );
}

function harmlessTestPattern() {
  return [
    "X5O!P%@AP[4\\PZX54(P^)7CC)7}",
    "$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!",
    "$H+H*",
  ].join("");
}

async function verifyScanner() {
  const bytes = Buffer.from(harmlessTestPattern(), "ascii");
  const header = Buffer.alloc(4);
  header.writeUInt32BE(bytes.length);
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(
      Number(process.env.Scanner__Port || 3310),
      process.env.Scanner__Host || "127.0.0.1",
      () => {
        socket.write(
          Buffer.concat([
            Buffer.from("zINSTREAM\0"),
            header,
            bytes,
            Buffer.alloc(4),
          ]),
        );
      },
    );
    let response = "";
    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (response.includes("\0")) {
        socket.end();
        resolve(response);
      }
    });
    socket.on("error", reject);
    socket.setTimeout(10000, () => {
      socket.destroy();
      reject(new Error("Scanner timeout"));
    });
  });
}

test("Rosterquill role workflows and integrity", async (t) => {
  const anonymous = new Client();
  const admin = new Client(),
    admissions = new Client(),
    faculty = new Client(),
    student = new Client(),
    finance = new Client(),
    auditor = new Client();
  let studentProfile,
    students,
    courses,
    batches,
    programs,
    enrollments,
    invoice,
    transcript;
  await t.test(
    "public SEO, fresh CSP nonce, authentication and CSRF",
    async () => {
      const home = await anonymous.response("/");
      assert.equal(home.status, 200);
      const html = await home.text();
      assert.match(html, /https:\/\/rosterquill\.ahmershah\.dev\//);
      const nonce = home.headers
        .get("content-security-policy")
        .match(/'nonce-([^']+)'/)[1];
      assert.ok(html.includes(`nonce="${nonce}"`));
      assert.notEqual(
        (await anonymous.response("/")).headers.get("content-security-policy"),
        home.headers.get("content-security-policy"),
      );
      assert.match(html, /application\/ld\+json/);
      const styleFingerprint = createHash("sha256")
        .update(await readFile(new URL("../server/Rosterquill/wwwroot/assets/public.css", import.meta.url)))
        .digest("hex").slice(0, 12).toUpperCase();
      assert.ok(html.includes(`/assets/public.css?v=${styleFingerprint}`));
      assert.match(home.headers.get("cache-control"), /no-cache.*must-revalidate/);
      assert.match(html, /\/assets\/campus-solo\.webp/);
      assert.equal((await anonymous.response("/assets/campus-solo.webp")).status, 200);
      assert.equal((await anonymous.response("/assets/campus-portrait.webp")).status, 404);
      const themeScript = await anonymous.response("/assets/theme.js");
      assert.equal(themeScript.status, 200);
      assert.match(themeScript.headers.get("cache-control"), /must-revalidate/);
      const publicRoutes = [
        "/",
        "/platform",
        "/admissions",
        "/academics",
        "/attendance",
        "/assessments",
        "/finance",
        "/student-services",
        "/security",
        "/help",
        "/verify",
        "/privacy",
      ];
      const sitemap = await (await anonymous.response("/sitemap.xml")).text();
      assert.equal([...sitemap.matchAll(/<loc>/g)].length, publicRoutes.length);
      for (const route of publicRoutes) {
        assert.ok(
          sitemap.includes(
            `<loc>https://rosterquill.ahmershah.dev${route}</loc>`,
          ),
        );
        const response = await anonymous.response(route);
        assert.equal(response.status, 200, route);
        const page = await response.text();
        assert.ok(
          page.includes(`href="https://rosterquill.ahmershah.dev${route}"`),
        );
        assert.ok(page.includes("application/ld+json"));
        assert.equal([...page.matchAll(/<h1(?:\s|>)/g)].length, 1);
      }
      const shell = await anonymous.response("/workspace/sign-in");
      assert.equal(shell.headers.get("cache-control"), "no-store");
      assert.equal(shell.headers.get("content-encoding"), null);
      const script = (await shell.text()).match(/src="(main-[A-Z0-9]+\.js)"/)?.[1];
      assert.ok(script, "Workspace shell references a fingerprinted JavaScript bundle");
      const scriptUrl = `${base}/workspace/${script}`;
      for (const encoding of ["gzip", "br"]) {
        const staticScript = await fetch(scriptUrl, { headers: { "Accept-Encoding": encoding } });
        assert.equal(staticScript.status, 200);
        assert.match(staticScript.headers.get("cache-control"), /immutable/);
        assert.equal(staticScript.headers.get("content-encoding"), encoding);
        assert.match(staticScript.headers.get("vary"), /Accept-Encoding/i);
        await staticScript.arrayBuffer();
      }
      const identityResponse = await fetch(scriptUrl, { headers: { "Accept-Encoding": "identity" } });
      const etag = identityResponse.headers.get("etag");
      assert.ok(etag);
      await identityResponse.arrayBuffer();
      const conditionalAsset = await fetch(scriptUrl, {
        headers: { "Accept-Encoding": "identity", "If-None-Match": etag },
      });
      assert.equal(conditionalAsset.status, 304);
      const privateResponse = await fetch(`${base}/api/auth/bot-protection`, { headers: { "Accept-Encoding": "br" } });
      assert.equal(privateResponse.headers.get("cache-control"), "no-store");
      assert.equal(privateResponse.headers.get("content-encoding"), null);
      assert.match(
        await (await anonymous.response("/robots.txt")).text(),
        /Disallow: \/workspace\//,
      );
      assert.match(
        await (await anonymous.response("/sitemap.xml")).text(),
        /rosterquill.ahmershah.dev\/verify/,
      );
      assert.equal((await anonymous.response("/llms-full.txt")).status, 200);
      assert.equal(
        (await anonymous.response("/a-page-that-does-not-exist")).status,
        404,
      );
      assert.equal((await anonymous.response("/api/students/")).status, 401);
      assert.equal(
        (
          await anonymous.response(
            "/api/auth/login",
            "POST",
            { email: "admin@rosterquill.test", password },
            false,
          )
        ).status,
        400,
      );
      await anonymous.json(
        "/api/auth/login",
        "POST",
        { email: "x' OR 1=1 --", password },
        401,
      );
      const loginCredentials = { email: "admin@rosterquill.test", password };
      assert.equal((await anonymous.response("/api/auth/login", "POST", loginCredentials, true, {
        Origin: "https://untrusted.test",
      })).status, 403);
      assert.equal((await anonymous.response("/api/auth/login", "POST", loginCredentials, true, {
        "Sec-Fetch-Site": "cross-site",
      })).status, 403);
      const trapped = await anonymous.response("/api/auth/login", "POST", {
        ...loginCredentials, bot: { website: "bot-filled" },
      });
      assert.equal(trapped.status, 400);
      assert.equal((await trapped.json()).code, "captcha_invalid");
      assert.equal((await anonymous.response("/api/auth/me")).status, 401);
      const verifyTrap = await anonymous.response("/api/verify-transcript", "POST", {
        token: "synthetic", bot: { website: "bot-filled" },
      });
      assert.equal(verifyTrap.status, 400);
      assert.equal((await verifyTrap.json()).code, "captcha_invalid");
      const oversizedRequest = await anonymous.response("/api/auth/login", "POST", {
        email: "admin@rosterquill.test", password: "x".repeat(70 * 1024),
      }, false);
      assert.equal(oversizedRequest.status, 413);
      const oversizedHeader = await fetch(base + "/api/auth/csrf", {
        headers: { "X-Synthetic-Header": "x".repeat(17 * 1024) },
      });
      assert.equal(oversizedHeader.status, 431);
      await admin.login("admin");
      await admissions.login("admissions");
      await faculty.login("faculty");
      studentProfile = await student.login("student");
      await finance.login("finance");
      await auditor.login("auditor");
      const me = await admin.response("/api/auth/me");
      assert.equal(me.headers.get("cache-control"), "no-store");
      assert.equal((await me.json()).role, "Administrator");
      assert.equal((await faculty.response("/api/accounts/")).status, 403);
      assert.equal(
        (
          await student.response("/api/departments/", "POST", {
            name: "Unauthorized",
            code: "NO",
          })
        ).status,
        403,
      );
    },
  );

  await t.test("role projections and account isolation", async () => {
    [students, courses, batches, programs, enrollments] = await Promise.all([
      list(admin, "students"),
      list(admin, "courses"),
      list(admin, "batches"),
      list(admin, "programs"),
      list(admin, "enrollments"),
    ]);
    assert.ok(students.length >= 12);
    const own = await list(student, "students");
    assert.deepEqual(
      own.map((s) => s.id),
      [studentProfile.studentId],
    );
    const facultyStudents = await list(faculty, "students");
    assert.ok(facultyStudents.length > 0);
    assert.ok(facultyStudents.every((s) => !("guardianPhone" in s)));
    assert.ok(
      (await list(student, "grades")).every(
        (g) =>
          g.status === "Published" &&
          enrollments.some(
            (e) =>
              e.id === g.enrollmentId &&
              e.studentId === studentProfile.studentId,
          ),
      ),
    );
    const accounts = await list(admin, "accounts");
    assert.ok(
      accounts.every((a) => !("passwordHash" in a) && !("securityStamp" in a)),
    );
  });

  await t.test("admission workflow and retries", async () => {
    const batch = batches[0];
    const application = await create(admissions, "applicants", {
      name: "Integration Applicant",
      email: `app-${suffix}@example.test`,
      phone: "",
      programId: batch.programId,
      status: "Accepted",
      notes: "Synthetic test",
    });
    const input = {
      batchId: batch.id,
      studentNumber: `T-${suffix}`,
      version: application.version,
    };
    const admissionUrl = `/api/applicants/${application.id}/admit`;
    const raced = await Promise.all([
      admissions.response(admissionUrl, "POST", input),
      admin.response(admissionUrl, "POST", input),
    ]);
    assert.ok(raced.some(response => response.status === 200));
    assert.ok(raced.every(response => [200, 409].includes(response.status)));
    const admitted = await raced.find(response => response.status === 200).json();
    assert.deepEqual(
      await admissions.json(
        `/api/applicants/${application.id}/admit`,
        "POST",
        input,
      ),
      admitted,
    );
    assert.equal(
      (await list(admin, "students")).filter((s) => s.id === admitted.studentId)
        .length,
      1,
    );
    assert.equal((await list(admin, "students")).filter(s => s.studentNumber === input.studentNumber.toUpperCase()).length, 1);
  });

  await t.test(
    "optimistic updates, duplicate constraints, and concurrent capacity",
    async () => {
      const department = await create(admin, "departments", {
        name: "Integration Department ' OR 1=1 --",
        code: `T${suffix}`,
        description: "",
      });
      assert.equal(department.name, "Integration Department ' OR 1=1 --");
      const responses = await Promise.all([
        admin.response(`/api/departments/${department.id}`, "PUT", {
          ...department,
          name: "Updated A",
        }),
        admin.response(`/api/departments/${department.id}`, "PUT", {
          ...department,
          name: "Updated B",
        }),
      ]);
      assert.deepEqual(responses.map((x) => x.status).sort(), [200, 409]);
      assert.equal(
        (
          await admin.response("/api/departments/", "POST", {
            name: "Duplicate",
            code: department.code,
          })
        ).status,
        409,
      );
      const program = programs.find(
        (p) =>
          students.filter((s) =>
            batches.some((b) => b.id === s.batchId && b.programId === p.id),
          ).length >= 2,
      );
      const eligible = students
        .filter((s) =>
          batches.some((b) => b.id === s.batchId && b.programId === program.id),
        )
        .slice(0, 2);
      const course = await create(admin, "courses", {
        name: "Capacity integration",
        code: `C${suffix}`,
        programId: program.id,
        capacity: 1,
        credits: 1,
      });
      const competing = await Promise.all(
        eligible.map((s) =>
          admissions.response("/api/enrollments/", "POST", {
            studentId: s.id,
            courseId: course.id,
            status: "Enrolled",
          }),
        ),
      );
      assert.equal(competing.filter((r) => r.status === 200).length, 1);
      assert.ok(competing.every((r) => [200, 400, 409].includes(r.status)));
      assert.equal(
        (await list(admin, "enrollments")).filter(
          (e) => e.courseId === course.id,
        ).length,
        1,
      );
      const original = (await list(admin, "timetable"))[0];
      assert.equal(
        (
          await admin.response("/api/timetable/", "POST", {
            courseId: original.courseId,
            room: original.room,
            day: original.day,
            startsAt: original.startsAt,
            endsAt: original.endsAt,
          })
        ).status,
        400,
      );
    },
  );

  await t.test("grade moderation and transcript integrity", async () => {
    const grade = (await list(student, "grades"))[0];
    assert.ok(grade);
    assert.equal(
      (
        await faculty.response(`/api/grades/${grade.id}`, "PUT", {
          ...grade,
          marks: grade.marks + 1,
        })
      ).status,
      400,
    );
    transcript = await student.json(
      `/api/transcripts/${studentProfile.studentId}`,
    );
    assert.equal(
      (
        await anonymous.json("/api/verify-transcript", "POST", {
          token: transcript.token,
        })
      ).verified,
      true,
    );
    await anonymous.json(
      "/api/verify-transcript",
      "POST",
      { token: transcript.token + "bad" },
      400,
    );
    await update(admin, "grades", {
      ...grade,
      feedback: "Updated through authorized moderation",
    });
    await anonymous.json(
      "/api/verify-transcript",
      "POST",
      { token: transcript.token },
      409,
    );
    const other = students.find((s) => s.id !== studentProfile.studentId);
    assert.equal(
      (await student.response(`/api/transcripts/${other.id}`)).status,
      404,
    );
  });

  await t.test("sandbox receipt idempotency and balance bounds", async () => {
    invoice = (await list(finance, "invoices")).find(
      (i) => i.amount - i.paid >= 1000,
    );
    assert.ok(invoice);
    const input = {
      invoiceId: invoice.id,
      amount: 100,
      reference: `TEST-${suffix}`,
      kind: "Payment",
    };
    const responses = await Promise.all([
      finance.response("/api/receipts/", "POST", input),
      admin.response("/api/receipts/", "POST", input),
    ]);
    assert.ok(responses.some((r) => r.status === 200));
    assert.ok(responses.every((r) => [200, 409].includes(r.status)));
    const receipt = await create(finance, "receipts", input);
    const repeated = await create(finance, "receipts", input);
    assert.equal(receipt.id, repeated.id);
    let current = (await list(finance, "invoices")).find(
      (i) => i.id === invoice.id,
    );
    assert.equal(current.paid, invoice.paid + 100);
    await finance.json(
      "/api/receipts/",
      "POST",
      { ...input, reference: `OVER-${suffix}`, amount: current.amount },
      400,
    );
    await create(finance, "receipts", {
      ...input,
      reference: `REFUND-${suffix}`,
      kind: "Refund",
    });
    current = (await list(finance, "invoices")).find(
      (i) => i.id === invoice.id,
    );
    assert.equal(current.paid, invoice.paid);
  });

  await t.test(
    "student requests, document validation and audit trail",
    async () => {
      const otherStudent = students.find(
        (s) => s.id !== studentProfile.studentId,
      );
      const request = await create(student, "requests", {
        subject: `Request ${suffix}`,
        message: "Synthetic help request",
        studentId: otherStudent.id,
        status: "Resolved",
      });
      assert.equal(request.studentId, studentProfile.studentId);
      assert.equal(request.status, "Open");
      await update(admissions, "requests", {
        ...request,
        status: "Resolved",
        response: "Resolved by admissions.",
      });
      assert.equal(
        (await list(student, "requests")).find((r) => r.id === request.id)
          .status,
        "Resolved",
      );
      const initialDocuments = await list(admissions, "documents");
      const uploadUrl = `/api/documents/upload?studentId=${studentProfile.studentId}`;
      const invalid = new FormData();
      invalid.append(
        "file",
        new Blob(["invalid"], { type: "application/pdf" }),
        "invalid.pdf",
      );
      assert.equal(
        (
          await admissions.response(
            uploadUrl,
            "POST",
            invalid,
          )
        ).status,
        400,
      );
      const oversized = new FormData();
      oversized.append(
        "file",
        new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "application/pdf" }),
        "oversized.pdf",
      );
      assert.equal((await admissions.response(uploadUrl, "POST", oversized)).status, 400);
      const wrongType = new FormData();
      wrongType.append("file", new Blob([minimalPdf()], { type: "text/plain" }), "wrong.pdf");
      assert.equal((await admissions.response(uploadUrl, "POST", wrongType)).status, 400);
      const real = new FormData();
      real.append(
        "file",
        new Blob([minimalPdf()], { type: "application/pdf" }),
        "synthetic.pdf",
      );
      assert.equal((await student.response(uploadUrl, "POST", real)).status, 403);
      assert.equal((await admissions.response(uploadUrl, "POST", real, false)).status, 400);
      const response = await admissions.response(
        uploadUrl,
        "POST",
        real,
      );
      if (process.env.RQ_TEST_SCANNER === "1") {
        assert.match(await verifyScanner(), /Eicar-Test-Signature FOUND/i);
        assert.equal(response.status, 200, await response.clone().text());
        const document = await response.json();
        const download = await student.response(
          `/api/documents/${document.id}/download`,
        );
        assert.equal(download.status, 200);
        assert.match(download.headers.get("content-disposition"), /attachment/);
        assert.ok((await download.text()).startsWith("%PDF-"));
        const corrupt = new FormData();
        corrupt.append(
          "file",
          new Blob(["%PDF-1.4\n%%EOF"], { type: "application/pdf" }),
          "corrupt.pdf",
        );
        assert.equal(
          (
            await admissions.response(
              `/api/documents/upload?studentId=${studentProfile.studentId}`,
              "POST",
              corrupt,
            )
          ).status,
          400,
        );
        const infected = new FormData();
        infected.append(
          "file",
          new Blob([minimalPdf(harmlessTestPattern())], { type: "application/pdf" }),
          "signature-test.pdf",
        );
        const infectedResponse = await admissions.response(uploadUrl, "POST", infected);
        assert.equal(infectedResponse.status, 400);
        assert.equal((await infectedResponse.json()).title, "This file did not pass security scanning.");
        const attachment = new FormData();
        attachment.append(
          "file",
          new Blob([minimalPdf("Benign attachment")], { type: "application/pdf" }),
          "embedded-file.pdf",
        );
        const attachmentResponse = await admissions.response(uploadUrl, "POST", attachment);
        assert.equal(attachmentResponse.status, 400);
        assert.equal((await attachmentResponse.json()).title, "Upload a static PDF without active actions or embedded files.");
        const action = new FormData();
        action.append("file", new Blob([minimalPdf(undefined, true)], { type: "application/pdf" }), "active-action.pdf");
        assert.equal((await admissions.response(uploadUrl, "POST", action)).status, 400);
        assert.equal((await list(admissions, "documents")).length, initialDocuments.length + 1);
      } else {
        assert.equal(response.status, 503);
        assert.equal((await list(admissions, "documents")).length, initialDocuments.length);
      }
      assert.ok(
        (await list(auditor, "audit")).some(
          (event) => event.action === "Admitted",
        ),
      );
    },
  );

  await t.test("five and ten independent concurrent clients", async () => {
    const roles = [
      "admin",
      "admissions",
      "faculty",
      "student",
      "finance",
      "auditor",
    ];
    for (const count of [5, 10]) {
      const clients = Array.from({ length: count }, () => new Client());
      // Sign in separately so each client holds a unique cookie and session.
      await Promise.all(
        clients.map((client, index) =>
          client.login(roles[index % roles.length]),
        ),
      );
      const times = await Promise.all(
        clients.map(async (client) => {
          const start = performance.now();
          const data = await client.json("/api/dashboard");
          assert.ok(data.cards.length > 0);
          await client.json("/api/auth/me");
          return performance.now() - start;
        }),
      );
      times.sort((a, b) => a - b);
      console.log(
        `${count} clients, dashboard + identity: p50 ${times[Math.ceil(count * 0.5) - 1].toFixed(1)} ms, p95 ${times[Math.ceil(count * 0.95) - 1].toFixed(1)} ms, ${count}/${count} successful`,
      );
    }
  });

  await t.test("session revocation and account lockout", async () => {
    const accountEmail = `race-${suffix}@example.test`;
    await create(admin, "accounts", {
      name: "Concurrent password fixture", email: accountEmail,
      role: "Auditor", studentId: null, password, active: true,
    });
    const firstSignIn = new Client();
    const verification = await firstSignIn.json("/api/auth/login", "POST", { email: accountEmail, password }, 202);
    assert.equal(verification.code, "email_verification_required");
    assert.equal((await firstSignIn.response("/api/auth/me")).status, 401);
    const verificationInput = { challengeId: verification.challengeId, code: await readVerificationCode(accountEmail) };
    const verificationRace = await Promise.all([
      firstSignIn.response("/api/auth/verify-email", "POST", verificationInput),
      new Client().response("/api/auth/verify-email", "POST", verificationInput),
    ]);
    assert.equal(verificationRace.filter(response => response.status === 200).length, 1);
    assert.ok(verificationRace.every(response => [200, 400, 409].includes(response.status)));
    const passwordClients = [new Client(), new Client()];
    for (const client of passwordClients) {
      await client.json("/api/auth/login", "POST", { email: accountEmail, password });
      client.token = undefined;
    }
    const originalCookies = passwordClients.map(client => new Map(client.cookies));
    const newPasswords = [`Race-A-${randomUUID()}`, `Race-B-${randomUUID()}`];
    const changes = await Promise.all(passwordClients.map((client, index) =>
      client.response("/api/auth/password", "POST", { currentPassword: password, newPassword: newPasswords[index] }),
    ));
    assert.equal(changes.filter(response => response.status === 204).length, 1);
    assert.ok(changes.every(response => [204, 400, 401, 409].includes(response.status)));
    const winner = changes.findIndex(response => response.status === 204);
    for (const cookies of originalCookies) {
      const oldSession = new Client();
      oldSession.cookies = cookies;
      assert.equal((await oldSession.response("/api/auth/me")).status, 401);
    }
    assert.equal((await passwordClients[winner].response("/api/auth/me")).status, 200);
    const loginAfterChange = new Client();
    await loginAfterChange.json("/api/auth/login", "POST", {
      email: accountEmail, password: newPasswords[winner],
    });
    await new Client().json("/api/auth/login", "POST", { email: accountEmail, password }, 401);
    const oldCookie = new Map(admin.cookies);
    await admin.json("/api/auth/logout", "POST", undefined, 204);
    const replay = new Client();
    replay.cookies = oldCookie;
    assert.equal((await replay.response("/api/auth/me")).status, 401);
    const attempts = await Promise.all(Array.from({ length: 5 }, () =>
      new Client().response("/api/auth/login", "POST", {
        email: "auditor@rosterquill.test", password: `wrong-${suffix}`,
      }),
    ));
    assert.ok(attempts.every(response => response.status === 401));
    const bad = new Client();
    await bad.json(
      "/api/auth/login",
      "POST",
      { email: "auditor@rosterquill.test", password },
      401,
    );
  });

  await t.test(
    "global rate limiting rejects excessive anonymous API traffic",
    async () => {
      let limited;
      for (let batch = 0; batch < 15 && !limited; batch++) {
        const responses = await Promise.all(
          Array.from({ length: 10 }, () =>
            new Client().response("/api/auth/csrf"),
          ),
        );
        limited = responses.find((response) => response.status === 429);
        assert.ok(
          responses.every(
            (response) => response.status === 200 || response.status === 429,
          ),
        );
      }
      assert.ok(limited, "Expected a rate-limited response");
      assert.ok(limited.headers.get("retry-after"));
    },
  );
});
