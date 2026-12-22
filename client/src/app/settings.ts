import { Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { Api, Session, message } from "./api";
import { Icon } from "./icon";
import { PasswordField } from "./password-field";
import { ThemeMode, ThemePreferences } from "./theme";
@Component({
  selector: "rq-settings",
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, Icon, PasswordField],
  template: ` <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a routerLink="/overview">Overview</a><rq-icon name="chevron" /><span
        aria-current="page"
        >Settings</span
      >
    </nav>
    <div class="page-heading">
      <div>
        <p class="eyebrow">YOUR ACCOUNT</p>
        <h1>Settings<span class="heading-dot">.</span></h1>
        <p>Manage your workspace preferences and account security.</p>
      </div>
    </div>
    <div class="settings-grid">
      <section class="panel settings-panel">
        <h2>Account profile</h2>
        <p>
          Your institute administrator manages account information and access.
        </p>
        <dl class="detail-grid">
          <div>
            <dt>Name</dt>
            <dd>{{ user()?.name }}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{{ user()?.email }}</dd>
          </div>
          <div>
            <dt>Email verification</dt>
            <dd>{{ user()?.emailVerified ? "Verified" : "Pending" }}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{{ user()?.role }}</dd>
          </div>
        </dl>
        <h2>Appearance</h2>
        <p>Choose your preferred workspace theme.</p>
        <div class="theme-choices">
          <button
            class="secondary-button"
            [class.selected-theme]="theme() === 'light'"
            (click)="setTheme('light')"
            [attr.aria-pressed]="theme() === 'light'"
          >
            <rq-icon name="sun" />Light</button
          ><button
            class="secondary-button"
            [class.selected-theme]="theme() === 'dark'"
            (click)="setTheme('dark')"
            [attr.aria-pressed]="theme() === 'dark'"
          >
            <rq-icon name="moon" />Dark
          </button>
        </div>
      </section>
      <section class="panel settings-panel">
        <h2>Change password</h2>
        <p>Use a password of at least 12 characters.</p>
        <form [formGroup]="form" (ngSubmit)="changePassword()">
          <div class="field">
            <label for="current">Current password</label>
            <rq-password-field
              fieldId="current"
              [control]="form.controls.currentPassword"
              placeholder="Enter current password"
              toggleLabel="current password"
              [required]="true"
            />
          </div>
          <div class="field">
            <label for="new">New password</label>
            <rq-password-field
              fieldId="new"
              [control]="form.controls.newPassword"
              placeholder="Enter a strong new password"
              autocomplete="new-password"
              toggleLabel="new password"
              [strength]="true"
              [minimumLength]="12"
              [maxLength]="128"
              [required]="true"
            />
          </div>
          <div class="field">
            <label for="confirm">Confirm password</label>
            <rq-password-field
              fieldId="confirm"
              [control]="form.controls.confirm"
              placeholder="Repeat new password"
              autocomplete="new-password"
              toggleLabel="confirmation password"
              [maxLength]="128"
              [required]="true"
            />
          </div>
          @if (error()) {
            <p class="inline-error" role="alert">{{ error() }}</p>
          }
          @if (success()) {
            <p class="inline-success" role="status">{{ success() }}</p>
          }
          <button
            class="primary-button"
            type="submit"
            [disabled]="busy() || form.invalid"
          >
            {{ busy() ? "Updating…" : "Update password" }}
          </button>
        </form>
      </section>
    </div>`,
})
export class Settings {
  private session = inject(Session);
  private api = inject(Api);
  private fb = inject(FormBuilder);
  user = this.session.user;
  private preferences = inject(ThemePreferences);
  theme = this.preferences.theme;
  form = this.fb.nonNullable.group({
    currentPassword: ["", [Validators.required, Validators.maxLength(256)]],
    newPassword: [
      "",
      [
        Validators.required,
        Validators.minLength(12),
        Validators.maxLength(128),
      ],
    ],
    confirm: ["", Validators.required],
  });
  busy = signal(false);
  error = signal("");
  success = signal("");
  setTheme(theme: ThemeMode) {
    this.preferences.set(theme);
  }
  async changePassword() {
    if (this.form.invalid || this.busy()) return;
    const { currentPassword, newPassword, confirm } = this.form.getRawValue();
    this.error.set("");
    this.success.set("");
    if (newPassword !== confirm) {
      this.error.set("New passwords do not match.");
      return;
    }
    this.busy.set(true);
    try {
      await this.api.request("auth/password", "POST", {
        currentPassword,
        newPassword,
      });
      this.api.resetSession();
      this.form.reset();
      this.success.set("Your password has been updated.");
    } catch (error) {
      this.error.set(message(error));
    } finally {
      this.busy.set(false);
    }
  }
}
