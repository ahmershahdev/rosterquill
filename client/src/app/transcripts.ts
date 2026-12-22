import { CommonModule } from "@angular/common";
import { Component, inject, OnInit, signal } from "@angular/core";
import { FormControl, ReactiveFormsModule, Validators } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { Api, Lookup, Lookups, Session, message } from "./api";
import { Icon } from "./icon";
import { canTranscript } from "./resources";
interface Transcript {
  name: string;
  studentNumber: string;
  issuedAt: string;
  rows: {
    code: string;
    course: string;
    assessment: string;
    maximumMarks: number;
    marks: number;
  }[];
  token: string;
}
@Component({
  selector: "rq-transcripts",
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, Icon],
  template: `
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a routerLink="/overview">Overview</a><rq-icon name="chevron" /><span
        aria-current="page"
        >Transcripts</span
      >
    </nav>
    <div class="page-heading">
      <div>
        <p class="eyebrow">RESULTS</p>
        <h1>Transcripts<span class="heading-dot">.</span></h1>
        <p>Generate a verifiable transcript of published assessment results.</p>
      </div>
    </div>
    @if (!allowed) {
      <div class="inline-error" role="alert">
        Your role does not have permission to generate transcripts.
      </div>
    } @else {
      <section class="panel transcript-controls">
        <div class="field">
          <label for="transcript-student">Student</label
          ><select id="transcript-student" [formControl]="student">
            <option value="">Select a student</option>
            @for (item of students(); track item.id) {
              <option [value]="item.id">{{ item.label }}</option>
            }
          </select>
        </div>
        <button
          class="primary-button"
          (click)="generate()"
          [disabled]="student.invalid || loading()"
        >
          {{ loading() ? "Generating…" : "Generate transcript"
          }}<rq-icon name="file" />
        </button>
      </section>
      @if (error()) {
        <div class="inline-error" role="alert">{{ error() }}</div>
      }
      @if (result(); as t) {
        <section class="panel transcript-paper" id="transcript">
          <div class="transcript-heading">
            <div class="brand">
              <img
                src="/favicon.svg"
                alt=""
                width="40"
                height="40"
              />rosterquill.
            </div>
            <span>Academic record</span>
          </div>
          <div class="transcript-person">
            <div>
              <h2>{{ t.name }}</h2>
              <p>{{ t.studentNumber }}</p>
            </div>
            <span>Issued {{ t.issuedAt | date: "d MMM y" }}</span>
          </div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Assessment</th>
                  <th scope="col">Marks</th>
                  <th scope="col">Maximum</th>
                </tr>
              </thead>
              <tbody>
                @for (row of t.rows; track $index) {
                  <tr>
                    <td>
                      <strong>{{ row.code }}</strong
                      ><br />{{ row.course }}
                    </td>
                    <td>{{ row.assessment }}</td>
                    <td>{{ row.marks }}</td>
                    <td>{{ row.maximumMarks }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="verification-block">
            <h3><rq-icon name="shield" />Verification code</h3>
            <p>
              Verify this transcript at
              <a href="/verify" target="_blank" rel="noopener"
                >rosterquill.ahmershah.dev/verify</a
              >.
            </p>
            <textarea
              readonly
              rows="4"
              aria-label="Transcript verification code"
              [value]="t.token"
            ></textarea>
            <div class="page-actions print-hide">
              <button class="secondary-button" (click)="copy(t.token)">
                {{ copied() ? "Copied" : "Copy verification code" }}</button
              ><button class="primary-button" (click)="print()">
                <rq-icon name="download" />Print / save PDF
              </button>
            </div>
          </div>
        </section>
      }
    }
  `,
})
export class Transcripts implements OnInit {
  private api = inject(Api);
  private session = inject(Session);
  private route = inject(ActivatedRoute);
  allowed = canTranscript(this.session.user()!.role);
  students = signal<Lookup[]>([]);
  student = new FormControl("", {
    nonNullable: true,
    validators: [Validators.required],
  });
  result = signal<Transcript | null>(null);
  loading = signal(false);
  error = signal("");
  copied = signal(false);
  ngOnInit() {
    this.student.valueChanges.subscribe(() => this.result.set(null));
    if (this.allowed) void this.load();
  }
  async load() {
    try {
      const lookups = await this.api.request<Lookups>("lookups");
      const students = lookups["students"] || [];
      this.students.set(students);
      const requested =
        this.route.snapshot.queryParamMap.get("student") ||
        this.session.user()?.studentId;
      if (requested && students.some((s) => s.id === requested)) {
        this.student.setValue(requested);
        await this.generate();
      }
    } catch (error) {
      this.error.set(message(error));
    }
  }
  async generate() {
    if (this.loading() || this.student.invalid) return;
    const id = this.student.value;
    this.loading.set(true);
    this.error.set("");
    this.result.set(null);
    this.copied.set(false);
    try {
      const result = await this.api.request<Transcript>("transcripts/" + id);
      if (this.student.value === id) this.result.set(result);
    } catch (error) {
      this.error.set(message(error));
    } finally {
      this.loading.set(false);
    }
  }
  async copy(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      this.copied.set(true);
    } catch {
      this.error.set("Select the code in the transcript and copy it manually.");
    }
  }
  print() {
    window.print();
  }
}
