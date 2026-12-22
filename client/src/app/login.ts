import { Component, computed, ElementRef, OnDestroy, ViewChild, inject, signal } from "@angular/core";
import { ReactiveFormsModule, FormBuilder, Validators } from "@angular/forms";
import { Router } from "@angular/router";
import { ApiError, EmailChallenge, Session, message } from "./api";
import { BotController } from "./bot-protection";
import { Icon } from "./icon";
import { PasswordField } from "./password-field";
import { ThemeToggle } from "./theme";

@Component({
  selector: "rq-login",
  standalone: true,
  imports: [ReactiveFormsModule, Icon, PasswordField, ThemeToggle],
  template: ` <main class="login-layout">
    <section class="login-image">
      <img
        src="/assets/campus-solo.webp"
        alt="A student studying in a contemporary academic library"
      />
      <div class="login-image-content">
        <a class="brand light-brand" href="/"
          ><img
            src="/favicon.svg"
            width="40"
            height="40"
            alt=""
          />rosterquill.</a
        >
        <div>
          <p class="eyebrow">THE ACADEMIC WORKSPACE</p>
          <h2>Good education.<br />Better organized.</h2>
          <p>Everything your institute needs, in one considered workspace.</p>
        </div>
      </div>
    </section>
    <section class="login-panel">
      <div class="login-content">
        <div class="login-toolbar">
          <a class="back-link" href="/">← Back to Rosterquill</a>
          <rq-theme-toggle />
        </div>
        @if (emailChallenge(); as pending) {
          <div class="login-heading">
            <span class="login-mark"><img src="/favicon.svg" width="46" height="46" alt="" /></span>
            <h1>Check your email.</h1>
            <p>Enter the six-digit code sent to <strong>{{ pending.email }}</strong>.</p>
          </div>
          <form [formGroup]="codeForm" (ngSubmit)="verifyCode()">
            <div class="field">
              <label for="email-code">Verification code</label>
              <input id="email-code" class="verification-code" type="text" inputmode="numeric"
                autocomplete="one-time-code" formControlName="code" maxlength="6" placeholder="000000" required />
              <small>Each code expires after 10 minutes and allows five attempts.</small>
            </div>
            <div class="verification-meta">
              <span>{{ remainingSeconds() > 0 ? "Expires in " + formatTime(remainingSeconds()) : "Code expired" }}</span>
              @if (pending.inboxUrl) {
                <a [href]="pending.inboxUrl" target="_blank" rel="noopener" class="text-button">Open local inbox <rq-icon name="arrow" /></a>
              }
            </div>
            @if (error()) {
              <p role="alert" class="inline-error">{{ error() }}</p>
            }
            @if (notice()) {
              <p role="status" class="inline-success">{{ notice() }}</p>
            }
            <button class="primary-button login-button" type="submit"
              [disabled]="busy() || codeForm.invalid || remainingSeconds() === 0">
              {{ busy() ? "Verifying…" : "Verify email" }}<rq-icon name="arrow" />
            </button>
          </form>
          <div class="verification-actions">
            <button class="text-button" type="button" (click)="resendCode()"
              [disabled]="busy() || resendSeconds() > 0 || remainingSeconds() === 0">
              {{ resendSeconds() > 0 ? "Resend in " + formatTime(resendSeconds()) : "Resend code" }}
            </button>
            <button class="text-button" type="button" (click)="backToSignIn()" [disabled]="busy()">Back to sign in</button>
          </div>
        } @else {
        <div class="login-heading">
          <span class="login-mark"
            ><img src="/favicon.svg" width="46" height="46" alt=""
          /></span>
          <h1>Welcome back.</h1>
          <p>Sign in to your institute workspace.</p>
        </div>
        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="field">
            <label for="email">Email address</label
            ><input
              id="email"
              type="email"
              formControlName="email"
              autocomplete="username"
              placeholder="you@institute.edu"
              required
            />
          </div>
          <div class="field">
            <label for="password">Password</label>
            <rq-password-field
              fieldId="password"
              [control]="form.controls.password"
              [strength]="true"
              [required]="true"
            />
          </div>
          <div class="bot-trap" aria-hidden="true">
            <label for="login-website">Leave this field empty</label>
            <input id="login-website" type="text" formControlName="website" tabindex="-1" autocomplete="off" />
          </div>
          <div #botChallenge class="bot-challenge" hidden></div>
          @if (error()) {
            <p role="alert" class="inline-error">{{ error() }}</p>
          }
          <button
            class="primary-button login-button"
            type="submit"
            [disabled]="busy() || form.invalid"
          >
            {{ busy() ? "Signing in…" : "Sign in" }}<rq-icon name="arrow" />
          </button>
        </form>
        <p class="login-help">
          Need access? Contact your institute administrator.
        </p>
        }
      </div>
    </section>
  </main>`,
})
export class Login implements OnDestroy {
  @ViewChild("botChallenge") private challengeElement!: ElementRef<HTMLElement>;
  private challenge?: BotController;
  private session = inject(Session);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  form = this.fb.nonNullable.group({
    email: [
      "",
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
    password: ["", [Validators.required, Validators.maxLength(256)]],
    website: [""],
  });
  busy = signal(false);
  error = signal("");
  notice = signal("");
  emailChallenge = signal<EmailChallenge | null>(null);
  private now = signal(Date.now());
  private timer?: ReturnType<typeof setInterval>;
  codeForm = this.fb.nonNullable.group({
    code: ["", [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });
  remainingSeconds = computed(() => this.secondsUntil(this.emailChallenge()?.expiresAt));
  resendSeconds = computed(() => this.secondsUntil(this.emailChallenge()?.resendAvailableAt));
  constructor() {
    void this.session
      .load()
      .then((user) => {
        if (user) void this.router.navigate(["/overview"]);
      })
      .catch(() => {});
  }
  async submit() {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    try {
      const value = this.form.getRawValue();
      this.challenge ??= window.rqBotProtection.create(this.challengeElement.nativeElement, "login");
      const proof = await this.challenge.proof(value.website);
      const emailChallenge = await this.session.login(value.email, value.password, proof);
      if (emailChallenge) {
        this.challenge?.dispose();
        this.challenge = undefined;
        this.form.controls.password.reset();
        this.setChallenge(emailChallenge);
      } else {
        await this.router.navigate(["/overview"]);
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === "captcha_challenge") {
        try {
          await this.challenge?.requireChallenge();
          this.error.set("Complete the security check and sign in again.");
        } catch (challengeError) {
          this.error.set(message(challengeError));
        }
      } else {
        this.challenge?.reset();
        this.error.set(message(error));
      }
    } finally {
      this.busy.set(false);
    }
  }
  private secondsUntil(timestamp: string | undefined) {
    return timestamp ? Math.max(0, Math.ceil((Date.parse(timestamp) - this.now()) / 1000)) : 0;
  }
  formatTime(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
  private setChallenge(challenge: EmailChallenge) {
    this.emailChallenge.set(challenge);
    this.codeForm.reset();
    this.now.set(Date.now());
    this.stopTimer();
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
  }
  private stopTimer() {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
  }
  async verifyCode() {
    const pending = this.emailChallenge();
    if (!pending || this.busy() || this.codeForm.invalid || this.remainingSeconds() === 0) return;
    this.busy.set(true);
    this.error.set("");
    this.notice.set("");
    try {
      await this.session.verifyEmail(pending.challengeId, this.codeForm.controls.code.value);
      await this.router.navigate(["/overview"]);
    } catch (error) {
      this.codeForm.reset();
      this.error.set(message(error));
    } finally {
      this.busy.set(false);
    }
  }
  async resendCode() {
    const pending = this.emailChallenge();
    if (!pending || this.busy() || this.resendSeconds() > 0 || this.remainingSeconds() === 0) return;
    this.busy.set(true);
    this.error.set("");
    this.notice.set("");
    try {
      const replacement = await this.session.resendEmail(pending.challengeId);
      this.setChallenge(replacement);
      this.notice.set("A new verification code was sent.");
    } catch (error) {
      this.error.set(message(error));
    } finally {
      this.busy.set(false);
    }
  }
  backToSignIn() {
    this.stopTimer();
    this.emailChallenge.set(null);
    this.codeForm.reset();
    this.error.set("");
    this.notice.set("");
  }
  ngOnDestroy() {
    this.challenge?.dispose();
    this.stopTimer();
  }
}
