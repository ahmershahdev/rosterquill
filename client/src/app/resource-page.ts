import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  ViewChild,
  inject,
  signal,
  computed,
} from "@angular/core";
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Api, ApiError, Lookups, Session, message } from "./api";
import { Field, Resource, Row, Value, findResource } from "./resources";
import { Icon } from "./icon";
import { PasswordField } from "./password-field";

type Mode = "view" | "create" | "edit" | "admit" | "upload" | "remove";
@Component({
  selector: "rq-resource",
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, Icon, PasswordField],
  template: ` @if (resource(); as r) {
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a routerLink="/overview">Overview</a><rq-icon name="chevron" /><span>{{
          r.group
        }}</span
        ><rq-icon name="chevron" /><span aria-current="page">{{
          r.title
        }}</span>
      </nav>
      <div class="page-heading">
        <div>
          <p class="eyebrow">{{ r.group }}</p>
          <h1>{{ r.title }}<span class="heading-dot">.</span></h1>
          <p>{{ r.description }}</p>
        </div>
        <div class="page-actions">
          <button
            class="secondary-button"
            (click)="load()"
            [disabled]="loading()"
          >
            <rq-icon name="refresh" />Refresh
          </button>
          @if (canCreate()) {
            <button class="primary-button" (click)="create()">
              <rq-icon name="plus" />{{
                r.key === "documents"
                  ? "Upload document"
                  : r.key === "receipts"
                    ? "Record payment / refund"
                    : "Add " + r.singular
              }}
            </button>
          }
        </div>
      </div>
      @if (success()) {
        <div class="inline-success" role="status">
          <rq-icon name="check" />{{ success() }}
        </div>
      }
      @if (error()) {
        <div class="inline-error" role="alert">
          {{ error() }}
          <button class="text-button" (click)="load()">Reload records</button>
        </div>
      }
      <section class="panel records-panel">
        <div class="records-toolbar">
          <div class="records-title">
            <span class="metric-icon"><rq-icon [name]="r.icon" /></span>
            <div>
              <h2>{{ r.title }} directory</h2>
              <p>
                {{
                  loading()
                    ? "Loading…"
                    : rows().length +
                      (rows().length === 1 ? " record" : " records") +
                      " on this page"
                }}
              </p>
            </div>
          </div>
          <div class="table-actions">
            <div class="search-box">
              <rq-icon name="search" /><input
                type="search"
                [formControl]="search"
                placeholder="Search this page"
                aria-label="Search displayed records"
              />
            </div>
            @if (canExport() && filtered().length) {
              <button
                class="secondary-button compact-button"
                (click)="exportRows()"
              >
                <rq-icon name="download" />CSV
              </button>
            }
          </div>
        </div>
        @if (loading() && !rows().length) {
          <div class="loading-panel" role="status">
            <span class="spinner"></span>Loading records…
          </div>
        } @else if (!filtered().length) {
          <div class="empty-state">
            <div class="empty-icon"><rq-icon [name]="r.icon" /></div>
            <h3>
              {{ search.value ? "No matching records" : "No records yet" }}
            </h3>
            <p>
              {{
                search.value
                  ? "Try a different search term."
                  : "Records will appear here when they are available."
              }}
            </p>
            @if (search.value) {
              <button class="secondary-button" (click)="search.setValue('')">
                Clear search
              </button>
            } @else if (canCreate() && !error()) {
              <button class="primary-button" (click)="create()">
                <rq-icon name="plus" />{{
                  r.key === "documents"
                    ? "Upload document"
                    : "Add " + r.singular
                }}
              </button>
            }
          </div>
        } @else {
          <div
            class="table-scroll"
            tabindex="0"
            role="region"
            [attr.aria-label]="r.title + ' table'"
          >
            <table>
              <thead>
                <tr>
                  @for (col of r.columns; track col) {
                    <th scope="col">{{ label(col) }}</th>
                  }
                  <th scope="col" aria-label="Actions"></th>
                </tr>
              </thead>
              <tbody>
                @for (row of filtered(); track row.id) {
                  <tr>
                    @for (col of r.columns; track col; let first = $first) {
                      <td [class.first-cell]="first">
                        @if (isStatus(col)) {
                          <span
                            class="status-badge"
                            [class]="badge(row[col])"
                            >{{ display(row, col) }}</span
                          >
                        } @else if (first && isPerson(r.key)) {
                          <span class="person-cell"
                            ><span class="table-avatar">{{
                              initials(display(row, col))
                            }}</span
                            ><strong>{{ display(row, col) }}</strong></span
                          >
                        } @else {
                          <span
                            [class.cell-truncate]="
                              col === 'message' ||
                              col === 'description' ||
                              col === 'notes' ||
                              col === 'feedback' ||
                              col === 'response'
                            "
                            >{{ display(row, col) }}</span
                          >
                        }
                      </td>
                    }
                    <td class="action-cell">
                      <button
                        class="icon-button record-view"
                        (click)="view(row)"
                        [attr.aria-label]="
                          'View ' +
                          r.singular +
                          ' ' +
                          display(row, r.columns[0])
                        "
                        title="View record"
                      >
                        <rq-icon name="chevron" />
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <div class="table-footer">
          <span>{{ filtered().length }} displayed · Page {{ page() + 1 }}</span>
          <div>
            <button
              class="secondary-button compact-button"
              [disabled]="page() === 0 || loading()"
              (click)="turnPage(-1)"
            >
              Previous</button
            ><button
              class="secondary-button compact-button"
              [disabled]="
                rows().length < pageSize || loading() || r.key === 'accounts'
              "
              (click)="turnPage(1)"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    }
    <dialog
      #dialog
      class="record-dialog"
      aria-labelledby="dialog-title"
      (cancel)="cancelDialog($event)"
    >
      @if (resource(); as r) {
        @if (mode(); as activeMode) {
          <div class="dialog-header">
            <div>
              <p class="eyebrow">{{ r.group }}</p>
              <h2 id="dialog-title">{{ dialogTitle() }}</h2>
            </div>
            <button
              type="button"
              class="icon-button"
              aria-label="Close dialog"
              (click)="closeDialog()"
              [disabled]="saving()"
            >
              <rq-icon name="close" />
            </button>
          </div>
          <div class="dialog-body">
            @if (dialogError()) {
              <p role="alert" class="inline-error">{{ dialogError() }}</p>
            }
            @if (activeMode === "view" && selected(); as row) {
              <dl class="detail-grid">
                @for (field of details(); track field.key) {
                  <div>
                    <dt>{{ field.label }}</dt>
                    <dd>{{ display(row, field.key) }}</dd>
                  </div>
                }
              </dl>
              @if (
                r.key === "applicants" &&
                row["status"] === "Accepted" &&
                canWrite()
              ) {
                <div class="workflow-box">
                  <h3>Ready for admission</h3>
                  <p>Create a student record from this accepted application.</p>
                  <button class="primary-button" (click)="admit()">
                    Admit student<rq-icon name="arrow" />
                  </button>
                </div>
              }
              @if (r.key === "documents") {
                <a
                  class="primary-button"
                  [href]="'/api/documents/' + row.id + '/download'"
                  ><rq-icon name="download" />Download PDF</a
                >
              }
              @if (r.key === "students" && canTranscript()) {
                <a
                  class="secondary-button"
                  routerLink="/transcripts"
                  [queryParams]="{ student: row.id }"
                  (click)="closeDialog()"
                  ><rq-icon name="file" />View transcript</a
                >
              }
            } @else if (activeMode === "remove") {
              <p>
                Remove this {{ r.singular }}? Records that have dependent data
                or completed workflows cannot be removed.
              </p>
            } @else {
              <form
                [formGroup]="form"
                id="record-form"
                (ngSubmit)="save()"
                class="record-form"
              >
                @for (field of formFields(); track field.key) {
                  <div
                    class="field"
                    [class.field-wide]="field.type === 'textarea'"
                  >
                    <label [for]="'field-' + field.key"
                      >{{ field.label }}
                      @if (field.required) {
                        <span class="required-mark">*</span>
                      }
                    </label>
                    @if (field.type === "select") {
                      <select
                        [id]="'field-' + field.key"
                        [formControlName]="field.key"
                        [required]="!!field.required"
                      >
                        <option [ngValue]="null">
                          {{
                            field.required
                              ? "Select " + field.label.toLowerCase()
                              : "None"
                          }}
                        </option>
                        @for (option of options(field); track option.id) {
                          <option [ngValue]="option.id">
                            {{ option.label }}
                          </option>
                        }
                      </select>
                    } @else if (field.type === "textarea") {
                      <textarea
                        [id]="'field-' + field.key"
                        [formControlName]="field.key"
                        [placeholder]="field.placeholder || ''"
                        rows="4"
                        [required]="!!field.required"
                      ></textarea>
                    } @else if (field.type === "boolean") {
                      <label class="check-field"
                        ><input
                          type="checkbox"
                          [id]="'field-' + field.key"
                          [formControlName]="field.key"
                        />{{ field.label }}</label
                      >
                    } @else if (field.type === "password") {
                      <rq-password-field
                        [fieldId]="'field-' + field.key"
                        [control]="form.controls[field.key]"
                        [placeholder]="field.placeholder || 'Enter a password'"
                        autocomplete="new-password"
                        [strength]="true"
                        [minimumLength]="12"
                        [maxLength]="128"
                        [required]="!!field.required"
                      />
                    } @else {
                      <input
                        [id]="'field-' + field.key"
                        [type]="field.type"
                        [formControlName]="field.key"
                        [placeholder]="field.placeholder || ''"
                        [required]="!!field.required"
                        [attr.min]="field.min ?? null"
                        [attr.max]="field.max ?? null"
                        [attr.step]="field.step ?? null"
                      />
                    }
                  </div>
                }
                @if (activeMode === "upload") {
                  <div class="field field-wide">
                    <label for="document-file"
                      >PDF document <span class="required-mark">*</span></label
                    ><input
                      id="document-file"
                      type="file"
                      accept="application/pdf,.pdf"
                      (change)="chooseFile($event)"
                      required
                    /><small
                      >Static, unencrypted PDF, up to 5 MB and 100 pages.
                      Files are scanned before storage.</small
                    >
                  </div>
                }
              </form>
            }
          </div>
          <div class="dialog-footer">
            @if (activeMode === "view") {
              <div>
                @if (canRemove()) {
                  <button class="danger-text" (click)="mode.set('remove')">
                    <rq-icon name="trash" />Remove
                  </button>
                }
              </div>
              <div class="footer-actions">
                <button class="secondary-button" (click)="closeDialog()">
                  Close
                </button>
                @if (canEdit()) {
                  <button class="primary-button" (click)="edit()">
                    <rq-icon name="edit" />Edit record
                  </button>
                }
              </div>
            } @else if (activeMode === "remove") {
              <button class="secondary-button" (click)="mode.set('view')">
                Cancel</button
              ><button
                class="danger-button"
                (click)="remove()"
                [disabled]="saving()"
              >
                {{ saving() ? "Removing…" : "Remove record" }}
              </button>
            } @else {
              <button
                class="secondary-button"
                (click)="closeDialog()"
                [disabled]="saving()"
              >
                Cancel</button
              ><button
                class="primary-button"
                type="submit"
                form="record-form"
                [disabled]="
                  saving() ||
                  form.invalid ||
                  (activeMode === 'upload' && !file())
                "
              >
                {{
                  saving()
                    ? "Saving…"
                    : activeMode === "admit"
                      ? "Admit student"
                      : activeMode === "upload"
                        ? "Upload document"
                        : "Save record"
                }}
              </button>
            }
          </div>
        }
      }
    </dialog>`,
})
export class ResourcePage {
  private api = inject(Api);
  private session = inject(Session);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  @ViewChild("dialog", { static: true }) dialog!: ElementRef<HTMLDialogElement>;
  readonly pageSize = 200;
  resource = signal<Resource | null>(null);
  rows = signal<Row[]>([]);
  lookups = signal<Lookups>({});
  page = signal(0);
  loading = signal(false);
  error = signal("");
  success = signal("");
  search = new FormControl("", { nonNullable: true });
  searchValue = signal("");
  filtered = computed(() => {
    const query = this.searchValue().trim().toLowerCase(),
      r = this.resource();
    return !query || !r
      ? this.rows()
      : this.rows().filter((row) =>
          r.columns.some((col) =>
            this.display(row, col).toLowerCase().includes(query),
          ),
        );
  });
  mode = signal<Mode | null>(null);
  selected = signal<Row | null>(null);
  dialogError = signal("");
  saving = signal(false);
  file = signal<File | null>(null);
  formFields = signal<Field[]>([]);
  form = new FormGroup<Record<string, FormControl<Value>>>({});
  private requestId = 0;
  constructor() {
    this.search.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.searchValue.set(value));
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const r = findResource(params.get("resource") || "");
      const role = this.session.user()?.role;
      if (!r || !role || !r.read.includes(role)) {
        void this.router.navigate(["/overview"]);
        return;
      }
      this.resource.set(r);
      this.rows.set([]);
      this.lookups.set({});
      this.page.set(0);
      this.search.setValue("");
      this.success.set("");
      this.closeDialog();
      void this.load();
    });
  }
  private get role() {
    return this.session.user()?.role ?? "Student";
  }
  canWrite() {
    return this.resource()?.write.includes(this.role) ?? false;
  }
  canCreate() {
    const r = this.resource();
    return (
      this.canWrite() && !(this.role === "Student" && r?.key !== "requests")
    );
  }
  canEdit() {
    const r = this.resource(),
      row = this.selected();
    return (
      this.canWrite() &&
      !!r &&
      !!row &&
      !["receipts", "documents"].includes(r.key) &&
      !(r.key === "requests" && this.role === "Student") &&
      !(
        r.key === "grades" &&
        row["status"] === "Published" &&
        this.role === "Faculty"
      ) &&
      !(r.key === "applicants" && row["status"] === "Admitted")
    );
  }
  canRemove() {
    const r = this.resource();
    return (
      !!r &&
      (r.remove ?? r.write).includes(this.role) &&
      !(r.key === "grades" && this.selected()?.["status"] === "Published") &&
      !(r.key === "applicants" && this.selected()?.["status"] === "Admitted")
    );
  }
  canExport() {
    return [
      "Administrator",
      "Auditor",
      "Admissions",
      "Finance",
      "Faculty",
    ].includes(this.role);
  }
  canTranscript() {
    return ["Administrator", "Admissions", "Student", "Auditor"].includes(
      this.role,
    );
  }
  async load() {
    const r = this.resource();
    if (!r) return;
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set("");
    try {
      const [rows, lookups] = await Promise.all([
        this.api.request<Row[]>(
          r.key +
            "/?offset=" +
            this.page() * this.pageSize +
            "&limit=" +
            this.pageSize,
        ),
        this.api.request<Lookups>("lookups"),
      ]);
      if (id === this.requestId) {
        this.lookups.set(lookups);
        this.rows.set(rows);
      }
    } catch (error) {
      if (id === this.requestId) {
        this.error.set(message(error));
        if (error instanceof ApiError && error.status === 401) {
          this.session.invalidate();
          void this.router.navigate(["/sign-in"]);
        }
      }
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }
  turnPage(direction: number) {
    this.page.update((p) => Math.max(0, p + direction));
    this.search.setValue("");
    void this.load();
  }
  label(key: string) {
    return (
      this.resource()?.fields.find((f) => f.key === key)?.label ??
      ({ createdAt: "Created", updatedAt: "Updated" }[key] || key)
    );
  }
  display(row: Row, key: string): string {
    const value = row[key];
    if (value === null || value === undefined || value === "") return "—";
    const field = this.resource()?.fields.find((f) => f.key === key);
    if (field?.source)
      return (
        this.lookups()[field.source]?.find((option) => option.id === value)
          ?.label || "—"
      );
    if (key === "emailVerified") return value ? "Verified" : "Pending";
    if (typeof value === "boolean") return value ? "Active" : "Inactive";
    if (["amount", "paid", "discount"].includes(key))
      return (
        "PKR " +
        new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 }).format(
          Number(value),
        )
      );
    if (key === "length") return `${Math.ceil(Number(value) / 1024)} KB`;
    if (field?.type === "time") return String(value).slice(0, 5);
    if (
      field?.type === "date" ||
      (key.endsWith("At") && String(value).includes("T"))
    ) {
      const date = new Date(String(value));
      if (!Number.isNaN(date.getTime()))
        return new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          ...(String(value).includes("T")
            ? { hour: "2-digit", minute: "2-digit" }
            : { timeZone: "UTC" }),
        }).format(date);
    }
    return String(value);
  }
  isStatus(key: string) {
    return ["status", "active", "kind", "role", "emailVerified"].includes(key);
  }
  badge(value: Value) {
    const text = String(value);
    return text === "true" ||
      [
        "Active",
        "Accepted",
        "Admitted",
        "Enrolled",
        "Present",
        "Published",
        "Paid",
        "Completed",
        "Resolved",
        "Payment",
      ].includes(text)
      ? "status-positive"
      : text === "false" ||
          [
            "Rejected",
            "Absent",
            "Withdrawn",
            "Cancelled",
            "Unpaid",
            "Refund",
          ].includes(text)
        ? "status-negative"
        : [
              "Pending",
              "Review",
              "Partial",
              "Submitted",
              "Late",
              "In progress",
            ].includes(text)
          ? "status-warning"
          : "status-neutral";
  }
  initials(value: string) {
    return value
      .split(" ")
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toUpperCase();
  }
  isPerson(key: string) {
    return ["students", "applicants", "accounts"].includes(key);
  }
  details() {
    const r = this.resource();
    return (
      r?.fields.filter(
        (f) => f.type !== "password" && !f.hiddenFor?.includes(this.role),
      ) ?? []
    );
  }
  options(field: Field) {
    if (field.source) return this.lookups()[field.source] ?? [];
    return (field.options ?? [])
      .filter(
        (value) =>
          !(
            this.role === "Faculty" &&
            this.resource()?.key === "grades" &&
            value === "Published"
          ),
      )
      .map((value) => ({ id: value, label: value }));
  }
  dialogTitle() {
    const r = this.resource()!,
      mode = this.mode();
    return mode === "view"
      ? "View " + r.singular
      : mode === "create"
        ? "Add " + r.singular
        : mode === "edit"
          ? "Edit " + r.singular
          : mode === "admit"
            ? "Admit student"
            : mode === "upload"
              ? "Upload document"
              : "Remove " + r.singular;
  }
  view(row: Row) {
    this.selected.set(row);
    this.open("view");
  }
  create() {
    this.selected.set(null);
    this.file.set(null);
    if (this.resource()?.key === "documents") {
      this.open("upload", [
        {
          key: "studentId",
          label: "Student",
          type: "select",
          source: "students",
          required: true,
        },
      ]);
      return;
    }
    let fields = this.details().filter((f) => !f.readonly && !f.editOnly);
    if (this.resource()?.key === "accounts")
      fields = [
        ...fields,
        {
          key: "password",
          label: "Password",
          type: "password",
          required: true,
          placeholder: "At least 12 characters",
        },
      ];
    this.open("create", fields);
  }
  edit() {
    let fields = this.details().filter((f) => !f.readonly && !f.createOnly);
    if (this.resource()?.key === "accounts")
      fields = [
        ...fields,
        {
          key: "password",
          label: "New password (optional)",
          type: "password",
          placeholder: "Leave blank to keep current password",
        },
      ];
    this.open("edit", fields);
  }
  admit() {
    this.open("admit", [
      {
        key: "batchId",
        label: "Batch",
        type: "select",
        source: "batches",
        required: true,
      },
      {
        key: "studentNumber",
        label: "Student number",
        type: "text",
        required: true,
        placeholder: "e.g. RQ-26-013",
      },
    ]);
  }
  private open(mode: Mode, fields: Field[] = []) {
    this.mode.set(mode);
    this.dialogError.set("");
    this.formFields.set(fields);
    const controls: Record<string, FormControl<Value>> = {};
    for (const field of fields) {
      let value: Value =
        mode === "edit"
          ? (this.selected()?.[field.key] ?? field.default ?? null)
          : (field.default ??
            (field.type === "date"
              ? new Date().toLocaleDateString("en-CA")
              : field.type === "select"
                ? null
                : field.type === "boolean"
                  ? false
                  : field.type === "number"
                    ? 0
                    : ""));
      if (field.type === "time" && typeof value === "string")
        value = value.slice(0, 5);
      const validators = field.required ? [Validators.required] : [];
      if (field.type === "email") validators.push(Validators.email);
      if (field.min !== undefined) validators.push(Validators.min(field.min));
      if (field.max !== undefined) validators.push(Validators.max(field.max));
      if (field.type === "password")
        validators.push(Validators.minLength(12), Validators.maxLength(128));
      controls[field.key] = new FormControl<Value>(value, validators);
    }
    this.form = new FormGroup(controls);
    if (!this.dialog.nativeElement.open) this.dialog.nativeElement.showModal();
  }
  closeDialog() {
    if (this.saving()) return;
    this.mode.set(null);
    this.selected.set(null);
    this.dialogError.set("");
    if (this.dialog?.nativeElement.open) this.dialog.nativeElement.close();
  }
  cancelDialog(event: Event) {
    event.preventDefault();
    this.closeDialog();
  }
  chooseFile(event: Event) {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.[0] ?? null);
  }
  async save() {
    const r = this.resource(),
      mode = this.mode(),
      selected = this.selected();
    if (!r || !mode || this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.dialogError.set("");
    this.success.set("");
    try {
      const body: Record<string, Value> = {
        ...(mode === "edit" ? selected : {}),
        ...this.form.getRawValue(),
      };
      for (const field of this.formFields()) {
        if (field.type === "time" && typeof body[field.key] === "string")
          body[field.key] = String(body[field.key]).slice(0, 5) + ":00";
        if (field.type === "select" && !body[field.key]) body[field.key] = null;
      }
      if (mode === "admit" && selected) {
        await this.api.request(`${r.key}/${selected.id}/admit`, "POST", {
          ...body,
          version: selected.version,
        });
        this.success.set("Student admitted successfully.");
      } else if (mode === "upload") {
        const file = this.file();
        if (!file || file.size > 5242880)
          throw new Error("Choose a PDF file up to 5 MB.");
        const upload = new FormData();
        upload.append("file", file);
        await this.api.request(
          `documents/upload?studentId=${encodeURIComponent(String(body["studentId"]))}`,
          "POST",
          upload,
        );
        this.success.set("Document uploaded successfully.");
      } else {
        await this.api.request(
          mode === "edit" ? `${r.key}/${selected!.id}` : r.key + "/",
          mode === "edit" ? "PUT" : "POST",
          body,
        );
        this.success.set("Record saved successfully.");
      }
      this.saving.set(false);
      this.closeDialog();
      this.page.set(0);
      await this.load();
    } catch (error) {
      this.dialogError.set(message(error));
    } finally {
      this.saving.set(false);
    }
  }
  async remove() {
    const r = this.resource(),
      row = this.selected();
    if (!r || !row || this.saving()) return;
    this.saving.set(true);
    this.dialogError.set("");
    try {
      await this.api.request(
        `${r.key}/${row.id}?version=${encodeURIComponent(row.version)}`,
        "DELETE",
      );
      this.success.set("Record removed.");
      this.saving.set(false);
      this.closeDialog();
      await this.load();
    } catch (error) {
      this.dialogError.set(message(error));
    } finally {
      this.saving.set(false);
    }
  }
  exportRows() {
    const r = this.resource();
    if (!r) return;
    const quote = (value: string) =>
      '"' +
      (/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replaceAll('"', '""') +
      '"';
    const csv = [
      r.columns.map((col) => quote(this.label(col))).join(","),
      ...this.filtered().map((row) =>
        r.columns.map((col) => quote(this.display(row, col))).join(","),
      ),
    ].join("\r\n");
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    );
    link.href = url;
    link.download = `rosterquill-${r.key}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
