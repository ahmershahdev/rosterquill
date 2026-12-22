import { Component, computed, effect, inject, signal } from "@angular/core";
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { CommonModule } from "@angular/common";
import { Session, message } from "./api";
import { GROUPS, RESOURCES, canTranscript } from "./resources";
import { Icon } from "./icon";
import { ThemeToggle } from "./theme";

@Component({
  selector: "rq-shell",
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, Icon, ThemeToggle],
  template: ` <div class="workspace-layout" [class.nav-open]="menuOpen()">
    <a href="#workspace-main" class="skip-link">Skip to content</a>
    @if (menuOpen()) {
      <button
        class="nav-overlay"
        aria-label="Close navigation"
        (click)="menuOpen.set(false)"
      ></button>
    }
    <aside class="sidebar" aria-label="Workspace navigation">
      <a
        class="brand workspace-brand"
        routerLink="/overview"
        (click)="menuOpen.set(false)"
        ><img src="/favicon.svg" width="38" height="38" alt="" /><span
          >rosterquill<span class="brand-dot">.</span
          ><small>INSTITUTE WORKSPACE</small></span
        ></a
      >
      <div class="workspace-label">
        <span class="workspace-emblem">RQ</span
        ><span
          ><strong>Rosterquill Institute</strong
          ><small>{{ user()?.role }}</small></span
        >
      </div>
      <nav class="side-nav" aria-label="Main navigation">
        <div class="nav-group">
          <a
            routerLink="/overview"
            routerLinkActive="active"
            (click)="menuOpen.set(false)"
            ><rq-icon name="dashboard" />Overview</a
          >
        </div>
        @for (group of groups(); track group.name) {
          <div class="nav-group">
            <p>{{ group.name }}</p>
            @for (item of group.items; track item.key) {
              <a
                [routerLink]="['/', item.key]"
                routerLinkActive="active"
                (click)="menuOpen.set(false)"
                ><rq-icon [name]="item.icon" />{{ item.title }}</a
              >
            }
            @if (group.name === "Results" && showTranscripts()) {
              <a
                routerLink="/transcripts"
                routerLinkActive="active"
                (click)="menuOpen.set(false)"
                ><rq-icon name="file" />Transcripts</a
              >
            }
          </div>
        }
        @if (showTranscripts() && !hasResults()) {
          <div class="nav-group">
            <p>Results</p>
            <a
              routerLink="/transcripts"
              routerLinkActive="active"
              (click)="menuOpen.set(false)"
              ><rq-icon name="file" />Transcripts</a
            >
          </div>
        }
      </nav>
      <div class="sidebar-bottom">
        <a
          routerLink="/settings"
          routerLinkActive="active"
          (click)="menuOpen.set(false)"
          ><rq-icon name="settings" />Settings</a
        ><button (click)="logout()" [disabled]="loggingOut()">
          <rq-icon name="logout" />Sign out
        </button>
      </div>
    </aside>
    <div class="workspace-body">
      <header class="topbar">
        <button
          class="icon-button menu-toggle"
          aria-label="Open navigation"
          (click)="menuOpen.set(true)"
        >
          <rq-icon name="menu" />
        </button>
        <div class="topbar-context">
          <span class="online-dot"></span><span>Institute management</span>
        </div>
        <div class="topbar-right">
          <time>{{ today | date: "EEE, d MMM y" }}</time>
          <rq-theme-toggle />
          <a
            class="profile-link"
            routerLink="/settings"
            aria-label="Account settings"
            ><span class="avatar">{{ initials() }}</span
            ><span
              ><strong>{{ user()?.name }}</strong
              ><small>{{ user()?.role }}</small></span
            ><rq-icon name="chevron"
          /></a>
        </div>
      </header>
      @if (logoutError()) {
        <div class="inline-error" role="alert">{{ logoutError() }}</div>
      }
      <main id="workspace-main" class="workspace-main"><router-outlet /></main>
      <footer class="workspace-footer">
        <span>Rosterquill Institute Workspace</span
        ><a href="/privacy" target="_blank" rel="noopener">Privacy</a>
      </footer>
    </div>
  </div>`,
})
export class Shell {
  private session = inject(Session);
  private router = inject(Router);
  user = this.session.user;
  menuOpen = signal(false);
  loggingOut = signal(false);
  logoutError = signal("");
  today = new Date();
  initials = computed(
    () =>
      this.user()
        ?.name.split(" ")
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase() || "RQ",
  );
  groups = computed(() =>
    GROUPS.map((name) => ({
      name,
      items: RESOURCES.filter(
        (r) =>
          r.group === name && this.user() && r.read.includes(this.user()!.role),
      ),
    })).filter((group) => group.items.length),
  );
  showTranscripts = computed(
    () => !!this.user() && canTranscript(this.user()!.role),
  );
  hasResults = computed(() => this.groups().some((g) => g.name === "Results"));
  constructor() {
    effect(() => {
      if (!this.user()) void this.router.navigate(["/sign-in"]);
    });
  }
  async logout() {
    this.loggingOut.set(true);
    this.logoutError.set("");
    try {
      await this.session.logout();
      await this.router.navigate(["/sign-in"]);
    } catch (error) {
      this.logoutError.set(message(error));
    } finally {
      this.loggingOut.set(false);
    }
  }
}
