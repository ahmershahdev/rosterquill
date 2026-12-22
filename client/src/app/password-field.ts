import { Component, effect, input, signal } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import {
  catchError,
  distinctUntilChanged,
  from,
  map,
  of,
  startWith,
  switchMap,
  tap,
  timer,
} from "rxjs";
import { Icon } from "./icon";
import type { PasswordEstimate } from "./password-estimator";

@Component({
  selector: "rq-password-field",
  standalone: true,
  imports: [ReactiveFormsModule, Icon],
  template: `
    <div class="password-input">
      <input
        [id]="fieldId()"
        [type]="visible() ? 'text' : 'password'"
        [formControl]="control()"
        [autocomplete]="autocomplete()"
        [placeholder]="placeholder()"
        [required]="required()"
        [attr.maxlength]="maxLength()"
        [attr.aria-describedby]="strength() ? fieldId() + '-strength' : null"
        spellcheck="false"
      />
      <button
        type="button"
        class="icon-button password-toggle"
        [attr.aria-label]="(visible() ? 'Hide ' : 'Show ') + toggleLabel()"
        [attr.aria-pressed]="visible()"
        [attr.title]="(visible() ? 'Hide ' : 'Show ') + toggleLabel()"
        (click)="visible.set(!visible())"
      >
        <rq-icon [name]="visible() ? 'eye-off' : 'eye'" />
      </button>
    </div>
    @if (strength()) {
      <div
        class="password-strength"
        [id]="fieldId() + '-strength'"
        [attr.data-strength]="estimate()?.score ?? 'empty'"
      >
        <div class="password-strength-heading">
          <span>Password strength</span>
          <strong role="status" aria-live="polite">{{
            estimate()?.label ||
              (checking()
                ? "Checking…"
                : hasValue()
                  ? "Estimate unavailable"
                  : "Not entered")
          }}</strong>
        </div>
        <div
          class="password-strength-bars"
          role="meter"
          aria-label="Password strength"
          aria-valuemin="0"
          aria-valuemax="5"
          [attr.aria-valuenow]="estimate() ? estimate()!.score + 1 : 0"
          [attr.aria-valuetext]="estimate()?.label || 'No estimate'"
        >
          @for (segment of [0, 1, 2, 3, 4]; track segment) {
            <span
              [class.filled]="estimate() && segment <= estimate()!.score"
            ></span>
          }
        </div>
        @if (estimate()?.feedback) {
          <p class="password-feedback">{{ estimate()!.feedback }}</p>
        }
      </div>
    }
  `,
})
export class PasswordField {
  readonly control = input.required<FormControl>();
  readonly fieldId = input.required<string>();
  readonly placeholder = input("Enter your password");
  readonly autocomplete = input("current-password");
  readonly toggleLabel = input("password");
  readonly required = input(false);
  readonly strength = input(false);
  readonly minimumLength = input(0);
  readonly maxLength = input(256);
  readonly visible = signal(false);
  readonly hasValue = signal(false);
  readonly checking = signal(false);
  readonly estimate = signal<PasswordEstimate | null>(null);

  constructor() {
    effect((onCleanup) => {
      const control = this.control();
      const strength = this.strength();
      const minimumLength = this.minimumLength();
      this.visible.set(false);
      const subscription = control.valueChanges
        .pipe(
          startWith(control.value),
          map((value) => (typeof value === "string" ? value : "")),
          distinctUntilChanged(),
          tap((value) => {
            this.hasValue.set(!!value);
            this.estimate.set(null);
            this.checking.set(strength && !!value);
            if (!value) this.visible.set(false);
          }),
          switchMap((value) =>
            !strength || !value
              ? of(null)
              : timer(150).pipe(
                  switchMap(() =>
                    from(
                      import("./password-estimator").then(
                        ({ estimatePassword }) =>
                          estimatePassword(value, minimumLength),
                      ),
                    ),
                  ),
                  catchError(() => of(null)),
                ),
          ),
        )
        .subscribe((estimate) => {
          this.estimate.set(estimate);
          this.checking.set(false);
        });
      onCleanup(() => subscription.unsubscribe());
    });
  }
}
