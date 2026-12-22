import { Injectable, signal } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { inject } from "@angular/core";
import { Role } from "./resources";
import { Subject } from "rxjs";
import { BotProof } from "./bot-protection";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  studentId: string | null;
  active: boolean;
  emailVerified: boolean;
  version: string;
}
export interface EmailChallenge {
  code: "email_verification_required";
  challengeId: string;
  email: string;
  expiresAt: string;
  resendAvailableAt: string;
  attemptsRemaining: number;
  inboxUrl: string | null;
}
export interface Lookup {
  id: string;
  label: string;
}
export type Lookups = Record<string, Lookup[]>;
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

@Injectable({ providedIn: "root" })
export class Api {
  readonly sessionExpired = new Subject<void>();
  private csrf: Promise<string> | null = null;
  private generation = 0;
  clearToken() {
    this.csrf = null;
  }
  resetSession() {
    this.generation++;
    this.clearToken();
  }
  private async token(): Promise<string> {
    if (!this.csrf) {
      const pending = this.request<{ token: string }>("auth/csrf")
        .then((result) => result.token)
        .catch((error) => {
          if (this.csrf === pending) this.csrf = null;
          throw error;
        });
      this.csrf = pending;
    }
    return this.csrf;
  }
  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const generation = this.generation;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (method !== "GET") headers["X-CSRF-Token"] = await this.token();
    if (generation !== this.generation)
      throw new ApiError("Your session changed. Please try again.", 409);
    if (body !== undefined && !(body instanceof FormData))
      headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      response = await fetch(`/api/${path}`, {
        method,
        headers,
        body:
          body === undefined
            ? undefined
            : body instanceof FormData
              ? body
              : JSON.stringify(body),
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      throw new ApiError(
        "Connection unavailable. Check your network and try again.",
        0,
      );
    }
    if (!response.ok) {
      if (response.status === 400 && generation === this.generation) this.clearToken();
      if (response.status === 401 && generation === this.generation && path !== "auth/login" && path !== "auth/me")
        this.sessionExpired.next();
      const data = await response.json().catch(() => ({}));
      const fallback =
        response.status === 401
          ? "Your session ended. Sign in again."
          : response.status === 403
            ? "You do not have access to this action."
            : response.status === 429
              ? "Too many requests. Please try again shortly."
              : response.status === 409
                ? "The record changed. Reload and try again."
                : "Unable to complete the request.";
      throw new ApiError(data.title || fallback, response.status, data.code);
    }
    const value = response.status === 204 ? undefined : await response.json();
    if (generation !== this.generation)
      throw new ApiError("Your session changed. Please try again.", 409);
    return value as T;
  }
}

@Injectable({ providedIn: "root" })
export class Session {
  readonly user = signal<User | null>(null);
  private initialized = false;
  private pending?: Promise<User | null>;
  constructor(private api: Api) {
    api.sessionExpired.subscribe(() => this.invalidate());
  }
  async load(): Promise<User | null> {
    if (this.initialized) return this.user();
    if (!this.pending)
      this.pending = this.api
        .request<User>("auth/me")
        .then((user) => {
          if (this.initialized) return this.user();
          this.user.set(user);
          this.initialized = true;
          return user;
        })
        .catch((error) => {
          if (error instanceof ApiError && error.status === 401) {
            this.initialized = true;
            return null;
          }
          throw error;
        })
        .finally(() => (this.pending = undefined));
    return this.pending;
  }
  async login(email: string, password: string, bot: BotProof): Promise<EmailChallenge | null> {
    const result = await this.api.request<User | EmailChallenge>("auth/login", "POST", {
      email,
      password,
      bot,
    });
    if ("code" in result) return result;
    this.acceptUser(result);
    return null;
  }
  async verifyEmail(challengeId: string, code: string) {
    const user = await this.api.request<User>("auth/verify-email", "POST", { challengeId, code });
    this.acceptUser(user);
  }
  resendEmail(challengeId: string) {
    return this.api.request<EmailChallenge>("auth/resend-email-code", "POST", { challengeId });
  }
  private acceptUser(user: User) {
    this.api.resetSession();
    this.user.set(user);
    this.initialized = true;
  }
  async logout() {
    await this.api.request<void>("auth/logout", "POST");
    this.invalidate();
  }
  invalidate() {
    this.api.resetSession();
    this.user.set(null);
    this.initialized = true;
  }
}
export const authGuard: CanActivateFn = async () => {
  const session = inject(Session),
    router = inject(Router);
  try {
    return (await session.load()) ? true : router.createUrlTree(["/sign-in"]);
  } catch {
    return router.createUrlTree(["/sign-in"]);
  }
};
export const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
