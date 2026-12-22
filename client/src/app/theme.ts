import { Component, Injectable, inject, signal } from "@angular/core";
import { Icon } from "./icon";

export type ThemeMode = "light" | "dark";

@Injectable({ providedIn: "root" })
export class ThemePreferences {
  readonly theme = signal<ThemeMode>(
    document.documentElement.dataset["theme"] === "dark" ? "dark" : "light",
  );

  set(mode: ThemeMode) {
    this.theme.set(mode);
    document.documentElement.dataset["theme"] = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      mode === "dark" ? "#14201c" : "#f6f5ef",
    );
    try {
      localStorage.setItem("rq-theme", mode);
    } catch {}
  }

  toggle() {
    this.set(this.theme() === "dark" ? "light" : "dark");
  }
}

@Component({
  selector: "rq-theme-toggle",
  standalone: true,
  imports: [Icon],
  template: `<button
    class="icon-button theme-toggle"
    type="button"
    [attr.aria-label]="label"
    [title]="label"
    (click)="preferences.toggle()"
  >
    <rq-icon [name]="preferences.theme() === 'dark' ? 'sun' : 'moon'" />
  </button>`,
})
export class ThemeToggle {
  readonly preferences = inject(ThemePreferences);
  get label() {
    return this.preferences.theme() === "dark"
      ? "Switch to light mode"
      : "Switch to dark mode";
  }
}
