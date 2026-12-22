const form = document.querySelector("#verify-form");
const result = document.querySelector("#verify-result");
const challenge = window.rqBotProtection.create(document.querySelector("#verify-bot-challenge"), "verify_transcript");
let busy = false;
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const button = form.querySelector("button");
  button.disabled = true;
  result.textContent = "Checking the transcript…";
  result.className = "";
  try {
    const bot = await challenge.proof(form.elements.website.value);
    const csrf = await fetch("/api/auth/csrf", { cache: "no-store" });
    if (!csrf.ok) throw new Error("Unable to start verification. Try again.");
    const { token } = await csrf.json();
    const response = await fetch("/api/verify-transcript", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      body: JSON.stringify({ token: form.elements.token.value, bot }),
    });
    const data = await response.json();
    if (data.code === "captcha_challenge") {
      await challenge.requireChallenge();
      result.textContent = "Complete the security check and verify the transcript again.";
      result.className = "error-message";
      return;
    }
    challenge.reset();
    if (!response.ok) throw new Error(data.title || "Verification failed.");
    result.textContent = `Verified · Student ${data.studentNumber} · ${data.assessments} published assessments · Issued ${new Date(data.issuedAt).toLocaleDateString()}`;
    result.className = "success-message";
  } catch (error) {
    challenge.reset();
    result.textContent = error.message || "Unable to verify the transcript.";
    result.className = "error-message";
  } finally {
    busy = false;
    button.disabled = false;
  }
});
