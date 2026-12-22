import { CommonModule } from "@angular/common";
import { Component, inject, OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Api, Session, message } from "./api";
import { Icon } from "./icon";
import { Role } from "./resources";

interface Metric {
  label: string;
  value: number;
  resource: string;
  icon: string;
  currency: boolean;
  suffix: string;
}
interface SessionSummary {
  name: string;
  room: string;
  day: string;
  startsAt: string;
  endsAt: string;
}
interface Notice {
  id: string;
  title: string;
  message: string;
  audience: string;
  expiresOn: string;
}
interface Trend {
  day: string;
  present: number;
  total: number;
}
interface DashboardData {
  cards: Metric[];
  sessions: SessionSummary[];
  notices: Notice[];
  trend: Trend[];
}
const actions: Record<Role, { label: string; route: string }> = {
  Administrator: { label: "Review applications", route: "applicants" },
  Admissions: { label: "Review applications", route: "applicants" },
  Faculty: { label: "Mark attendance", route: "attendance" },
  Student: { label: "View my courses", route: "courses" },
  Finance: { label: "Manage invoices", route: "invoices" },
  Auditor: { label: "Open audit log", route: "audit" },
};
@Component({
  selector: "rq-dashboard",
  standalone: true,
  imports: [CommonModule, RouterLink, Icon],
  template: `
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="/">Home</a><rq-icon name="chevron" /><span aria-current="page"
        >Overview</span
      >
    </nav>
    <div class="page-heading">
      <div>
        <p class="eyebrow">INSTITUTE WORKSPACE</p>
        <h1>Overview<span class="heading-dot">.</span></h1>
        <p>Here’s what’s happening across your workspace.</p>
      </div>
      <button class="secondary-button" (click)="load()" [disabled]="loading()">
        <rq-icon name="refresh" />Refresh
      </button>
    </div>
    <section class="welcome-card">
      <div>
        <span class="welcome-kicker"
          ><span class="welcome-dot"></span> YOUR ACADEMIC DAY</span
        >
        <h2>Good {{ greeting }}, {{ firstName }}.</h2>
        <p>Stay on top of your institute's day-to-day priorities.</p>
        <a class="welcome-action" [routerLink]="['/', action.route]"
          >{{ action.label }}<rq-icon name="arrow"
        /></a>
      </div>
      <div class="welcome-art" aria-hidden="true">
        <div class="orbit orbit-one"></div>
        <div class="orbit orbit-two"></div>
        <div class="orbit orbit-three"></div>
        <img src="/favicon.svg" alt="" /><span>RQ</span>
      </div>
    </section>
    @if (error()) {
      <div role="alert" class="inline-error">
        {{ error() }}
        <button class="text-button" (click)="load()">Try again</button>
      </div>
    }
    @if (loading() && !data()) {
      <div class="loading-panel" role="status">
        <span class="spinner"></span>Loading your overview…
      </div>
    }
    @if (data(); as d) {
      <section class="metric-grid" aria-label="Workspace metrics">
        @for (card of d.cards; track card.label) {
          <a class="metric-card" [routerLink]="['/', card.resource]"
            ><div class="metric-top">
              <span class="metric-icon"><rq-icon [name]="card.icon" /></span
              ><rq-icon name="arrow" />
            </div>
            <p>{{ card.label }}</p>
            <strong>{{
              card.currency
                ? "PKR " + (card.value | number: "1.0-2")
                : (card.value | number: "1.0-0") + card.suffix
            }}</strong></a
          >
        }
      </section>
      <div class="dashboard-grid">
        @if (d.trend.length) {
          <section class="panel attendance-panel">
            <div class="panel-heading">
              <div>
                <h2>Attendance overview</h2>
                <p>Last seven days of recorded attendance</p>
              </div>
              <a class="text-button" routerLink="/attendance"
                >View records <rq-icon name="chevron"
              /></a>
            </div>
            <div class="trend-summary">
              <span class="trend-dot"></span><span>Present or late</span
              ><span class="muted">· recorded students</span>
            </div>
            <div class="trend-chart">
              @for (day of d.trend; track day.day) {
                <div class="trend-column">
                  <span class="trend-value">{{
                    day.total ? percent(day) + "%" : "—"
                  }}</span>
                  <div class="bar-track">
                    <svg
                      viewBox="0 0 28 116"
                      preserveAspectRatio="none"
                      role="img"
                      [attr.aria-label]="
                        (day.day | date: 'EEE') +
                        ': ' +
                        day.present +
                        ' of ' +
                        day.total +
                        ' present'
                      "
                    >
                      <rect
                        width="28"
                        height="116"
                        rx="5"
                        class="bar-background"
                      />
                      <rect
                        x="0"
                        [attr.y]="116 - percent(day) * 1.16"
                        width="28"
                        [attr.height]="percent(day) * 1.16"
                        rx="5"
                        class="bar-fill"
                      />
                    </svg>
                  </div>
                  <span>{{ day.day | date: "EEE" }}</span>
                </div>
              }
            </div>
          </section>
        }
        @if (d.trend.length) {
          <section class="panel schedule-panel">
            <div class="panel-heading">
              <div>
                <h2>Upcoming sessions</h2>
                <p>Your academic timetable</p>
              </div>
              <a class="text-button" routerLink="/timetable"
                >Timetable <rq-icon name="chevron"
              /></a>
            </div>
            @if (!d.sessions.length) {
              <div class="empty-compact">
                <rq-icon name="calendar" />
                <p>No upcoming sessions.</p>
              </div>
            }
            @for (item of d.sessions; track $index) {
              <div class="schedule-row">
                <span class="date-block"
                  ><strong>{{ item.day | date: "d" }}</strong
                  ><small>{{ item.day | date: "MMM" }}</small></span
                >
                <div>
                  <strong>{{ item.name }}</strong
                  ><small
                    >{{ shortTime(item.startsAt) }} –
                    {{ shortTime(item.endsAt) }} · {{ item.room }}</small
                  >
                </div>
              </div>
            }
          </section>
        }
        <section class="panel notices-panel">
          <div class="panel-heading">
            <div>
              <h2>Institute notices</h2>
              <p>Announcements for your workspace</p>
            </div>
            <a class="text-button" routerLink="/notices"
              >All notices <rq-icon name="chevron"
            /></a>
          </div>
          @if (!d.notices.length) {
            <div class="empty-compact">
              <rq-icon name="bell" />
              <p>No current notices.</p>
            </div>
          }
          <div class="notice-list">
            @for (notice of d.notices; track notice.id) {
              <article>
                <span class="notice-icon"><rq-icon name="bell" /></span>
                <div>
                  <h3>{{ notice.title }}</h3>
                  <p>{{ notice.message }}</p>
                  <small
                    >Until {{ notice.expiresOn | date: "d MMM" }} ·
                    {{ notice.audience }}</small
                  >
                </div>
              </article>
            }
          </div>
        </section>
      </div>
    }
  `,
})
export class Dashboard implements OnInit {
  private api = inject(Api);
  private session = inject(Session);
  data = signal<DashboardData | null>(null);
  loading = signal(false);
  error = signal("");
  firstName = this.session.user()?.name.split(" ")[0] || "there";
  action = actions[this.session.user()!.role];
  greeting =
    new Date().getHours() < 12
      ? "morning"
      : new Date().getHours() < 18
        ? "afternoon"
        : "evening";
  ngOnInit() {
    void this.load();
  }
  async load() {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set("");
    try {
      this.data.set(await this.api.request<DashboardData>("dashboard"));
    } catch (error) {
      this.error.set(message(error));
    } finally {
      this.loading.set(false);
    }
  }
  percent(day: Trend) {
    return day.total ? Math.round((day.present / day.total) * 100) : 0;
  }
  shortTime(value: string) {
    return value.substring(0, 5);
  }
}
