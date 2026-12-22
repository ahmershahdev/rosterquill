import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Only used by local verification tests. The application never exposes a code through its API.
export async function readVerificationCode(email, previous = "") {
  for (let attempt = 0; attempt < 40; attempt++) {
    const inbox = process.env.RQ_TEST_EMAIL_INBOX;
    if (inbox) {
      const response = await fetch(`${inbox}/view/latest.txt?query=${encodeURIComponent(`to:${email}`)}`);
      if (response.ok) {
        const code = (await response.text()).match(/Verification code:\s*(\d{6})/)?.[1];
        if (code && code !== previous) return code;
      }
    } else {
      const directory = process.env.RQ_TEST_MAILBOX;
      if (!directory) throw new Error("Configure an isolated local mailbox with the verification script.");
      const names = await readdir(directory).catch(error => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      const files = await Promise.all(names.filter(name => name.endsWith(".eml")).map(async name => {
        const file = join(directory, name);
        return { file, modified: (await stat(file)).mtimeMs };
      }));
      files.sort((a, b) => b.modified - a.modified);
      for (const { file } of files) {
        const message = await readFile(file, "utf8");
        const recipient = message.split(/\r?\n/).find(line => line.toLowerCase().startsWith("to:"))?.slice(3).trim();
        if (!recipient?.toLowerCase().includes(email.toLowerCase())) continue;
        const code = message.match(/Verification code:\s*(\d{6})/)?.[1];
        if (code && code !== previous) return code;
        break;
      }
    }
    await pause(250);
  }
  throw new Error("The expected local verification email did not arrive.");
}
