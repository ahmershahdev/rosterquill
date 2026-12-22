export type Role =
  | "Administrator"
  | "Admissions"
  | "Faculty"
  | "Student"
  | "Finance"
  | "Auditor";
export type Value = string | number | boolean | null;
export type Row = Record<string, Value> & { id: string; version: string };
export interface Field {
  key: string;
  label: string;
  type:
    | "text"
    | "email"
    | "number"
    | "date"
    | "time"
    | "select"
    | "textarea"
    | "password"
    | "boolean";
  placeholder?: string;
  required?: boolean;
  options?: readonly string[];
  source?: string;
  default?: Value;
  readonly?: boolean;
  editOnly?: boolean;
  createOnly?: boolean;
  min?: number;
  max?: number;
  step?: number;
  hiddenFor?: Role[];
}
export interface Resource {
  key: string;
  title: string;
  singular: string;
  description: string;
  group: string;
  icon: string;
  read: Role[];
  write: Role[];
  remove?: Role[];
  fields: Field[];
  columns: string[];
}
const A: Role = "Administrator",
  R: Role = "Admissions",
  F: Role = "Faculty",
  S: Role = "Student",
  M: Role = "Finance",
  U: Role = "Auditor";
const all: Role[] = [A, R, F, S, M, U];
const academic: Role[] = [A, R, F, S, U];
const f = (
  key: string,
  label: string,
  placeholder = "",
  extra: Partial<Field> = {},
): Field => ({
  key,
  label,
  type: "text",
  placeholder,
  required: true,
  ...extra,
});
const select = (
  key: string,
  label: string,
  options: string[],
  defaultValue = options[0],
  extra: Partial<Field> = {},
): Field => ({
  key,
  label,
  type: "select",
  options,
  default: defaultValue,
  required: true,
  ...extra,
});
const ref = (
  key: string,
  label: string,
  source: string,
  extra: Partial<Field> = {},
): Field => ({ key, label, source, type: "select", required: true, ...extra });
const date = (
  key: string,
  label: string,
  extra: Partial<Field> = {},
): Field => ({ key, label, type: "date", required: true, ...extra });
const num = (
  key: string,
  label: string,
  min: number,
  max: number,
  value: number,
  step = 1,
): Field => ({
  key,
  label,
  type: "number",
  required: true,
  min,
  max,
  default: value,
  step,
});
const text = (
  key: string,
  label: string,
  placeholder: string,
  required = false,
): Field => ({ key, label, type: "textarea", placeholder, required });
const status = (options: string[], extra: Partial<Field> = {}) =>
  select("status", "Status", options, options[0], extra);
export const RESOURCES: Resource[] = [
  {
    key: "applicants",
    title: "Applications",
    singular: "application",
    description: "Review applications and welcome your next cohort.",
    group: "Admissions",
    icon: "inbox",
    read: [A, R, U],
    write: [A, R],
    fields: [
      f("name", "Full name", "e.g. Amina Farooq"),
      f("email", "Email address", "e.g. student@example.com", {
        type: "email",
      }),
      f("phone", "Phone number", "e.g. +92 300 1234567", { required: false }),
      ref("programId", "Program", "programs"),
      status(["Pending", "Review", "Accepted", "Rejected"]),
      text("notes", "Review notes", "Add relevant admission notes"),
    ],
    columns: ["name", "email", "programId", "status"],
  },
  {
    key: "students",
    title: "Students",
    singular: "student",
    description: "Manage student profiles and enrollment standing.",
    group: "Admissions",
    icon: "users",
    read: all,
    write: [A, R],
    fields: [
      f("studentNumber", "Student number", "e.g. RQ-26-013"),
      f("name", "Full name", "e.g. Amina Farooq"),
      f("email", "Email address", "student@example.com", {
        type: "email",
        hiddenFor: [F],
      }),
      f("phone", "Phone number", "+92 300 1234567", {
        required: false,
        hiddenFor: [F],
      }),
      f("guardian", "Guardian name", "e.g. Ahmed Farooq", {
        required: false,
        hiddenFor: [F],
      }),
      f("guardianPhone", "Guardian phone", "+92 300 1234567", {
        required: false,
        hiddenFor: [F],
      }),
      ref("batchId", "Batch", "batches"),
      status(["Active", "On leave", "Graduated", "Withdrawn"]),
      date("admittedOn", "Admission date"),
    ],
    columns: ["name", "studentNumber", "batchId", "status"],
  },
  {
    key: "departments",
    title: "Departments",
    singular: "department",
    description: "Organize your institute into academic departments.",
    group: "Institute",
    icon: "building",
    read: all,
    write: [A],
    fields: [
      f("name", "Department name", "e.g. Computing & Technology"),
      f("code", "Department code", "e.g. CT"),
      text("description", "Description", "Briefly describe this department"),
    ],
    columns: ["name", "code", "description"],
  },
  {
    key: "programs",
    title: "Programs",
    singular: "program",
    description: "Define academic programs and their duration.",
    group: "Institute",
    icon: "layers",
    read: all,
    write: [A],
    fields: [
      f("name", "Program name", "e.g. Software Engineering"),
      f("code", "Program code", "e.g. SE"),
      ref("departmentId", "Department", "departments"),
      num("durationMonths", "Duration (months)", 1, 36, 24),
    ],
    columns: ["name", "code", "departmentId", "durationMonths"],
  },
  {
    key: "batches",
    title: "Batches",
    singular: "batch",
    description: "Group students by cohort and academic dates.",
    group: "Institute",
    icon: "layers",
    read: all,
    write: [A, R],
    fields: [
      f("name", "Batch name", "e.g. Cohort 2027"),
      ref("programId", "Program", "programs"),
      date("startsOn", "Start date"),
      date("endsOn", "End date"),
    ],
    columns: ["name", "programId", "startsOn", "endsOn"],
  },
  {
    key: "courses",
    title: "Courses",
    singular: "course",
    description:
      "Maintain your catalogue, faculty assignments and course capacity.",
    group: "Academics",
    icon: "book",
    read: all,
    write: [A],
    fields: [
      f("name", "Course name", "e.g. Web Application Development"),
      f("code", "Course code", "e.g. SE-201"),
      ref("programId", "Program", "programs"),
      ref("facultyId", "Faculty member", "faculty", {
        required: false,
        hiddenFor: [S, F, M],
      }),
      ref("prerequisiteId", "Prerequisite", "courses", { required: false }),
      num("capacity", "Capacity", 1, 500, 30),
      num("credits", "Credits", 1, 24, 3),
    ],
    columns: ["name", "code", "programId", "capacity", "credits"],
  },
  {
    key: "enrollments",
    title: "Enrollments",
    singular: "enrollment",
    description: "Allocate courses and monitor student registration.",
    group: "Academics",
    icon: "check",
    read: academic,
    write: [A, R],
    fields: [
      ref("studentId", "Student", "students"),
      ref("courseId", "Course", "courses"),
      status(["Enrolled", "Completed", "Withdrawn"]),
    ],
    columns: ["studentId", "courseId", "status"],
  },
  {
    key: "timetable",
    title: "Timetable",
    singular: "session",
    description: "Schedule sessions, classrooms and faculty time.",
    group: "Academics",
    icon: "calendar",
    read: academic,
    write: [A],
    fields: [
      ref("courseId", "Course", "courses"),
      f("room", "Classroom", "e.g. LAB 02"),
      date("day", "Date"),
      f("startsAt", "Start time", "", { type: "time", default: "09:00" }),
      f("endsAt", "End time", "", { type: "time", default: "10:30" }),
    ],
    columns: ["courseId", "room", "day", "startsAt", "endsAt"],
  },
  {
    key: "attendance",
    title: "Attendance",
    singular: "attendance record",
    description: "Track participation, absences and authorized corrections.",
    group: "Academics",
    icon: "clipboard",
    read: academic,
    write: [A, F],
    remove: [A],
    fields: [
      ref("enrollmentId", "Enrollment", "enrollments"),
      date("day", "Date"),
      status(["Present", "Absent", "Late", "Excused"]),
      text("notes", "Notes", "Optional reason or correction"),
    ],
    columns: ["enrollmentId", "day", "status", "notes"],
  },
  {
    key: "assessments",
    title: "Assessments",
    singular: "assessment",
    description: "Plan assessments and examination dates.",
    group: "Results",
    icon: "file",
    read: [A, F, S, U],
    write: [A, F],
    remove: [A],
    fields: [
      f("name", "Assessment name", "e.g. Database Systems midterm"),
      ref("courseId", "Course", "courses"),
      date("day", "Date"),
      num("maximumMarks", "Maximum marks", 1, 1000, 100),
      status(["Scheduled", "Completed", "Cancelled"]),
    ],
    columns: ["name", "courseId", "day", "maximumMarks", "status"],
  },
  {
    key: "grades",
    title: "Grades",
    singular: "grade",
    description: "Enter marks, submit them for review and publish results.",
    group: "Results",
    icon: "award",
    read: [A, F, S, U],
    write: [A, F],
    remove: [A],
    fields: [
      ref("assessmentId", "Assessment", "assessments"),
      ref("enrollmentId", "Enrollment", "enrollments"),
      num("marks", "Marks obtained", 0, 1000, 0),
      status(["Draft", "Submitted", "Published"]),
      text("feedback", "Feedback", "Add specific feedback"),
    ],
    columns: ["enrollmentId", "assessmentId", "marks", "status", "feedback"],
  },
  {
    key: "fee-structures",
    title: "Fee structures",
    singular: "fee structure",
    description: "Define standard tuition and fee amounts by program.",
    group: "Finance",
    icon: "wallet",
    read: [A, M, U],
    write: [A, M],
    fields: [
      f("name", "Fee name", "e.g. Semester tuition"),
      ref("programId", "Program", "programs"),
      num("amount", "Amount (PKR)", 1, 100000000, 1000, 0.01),
    ],
    columns: ["name", "programId", "amount"],
  },
  {
    key: "invoices",
    title: "Invoices",
    singular: "invoice",
    description: "Issue student fee invoices and monitor outstanding balances.",
    group: "Finance",
    icon: "receipt",
    read: [A, M, S, U],
    write: [A, M],
    remove: [],
    fields: [
      ref("studentId", "Student", "students", { createOnly: true }),
      ref("feeStructureId", "Fee structure", "fee-structures", {
        createOnly: true,
      }),
      f("description", "Description", "e.g. Semester tuition"),
      date("dueOn", "Due date"),
      {
        ...num("discount", "Discount (PKR)", 0, 100000000, 0, 0.01),
        createOnly: true,
      },
      {
        ...num("amount", "Amount (PKR)", 0, 100000000, 0, 0.01),
        readonly: true,
      },
      { ...num("paid", "Paid (PKR)", 0, 100000000, 0, 0.01), readonly: true },
      { ...status(["Unpaid", "Partial", "Paid"]), readonly: true },
    ],
    columns: ["studentId", "description", "dueOn", "amount", "paid", "status"],
  },
  {
    key: "receipts",
    title: "Receipts",
    singular: "transaction",
    description:
      "Record sandbox fee payments and refunds with a unique reference.",
    group: "Finance",
    icon: "check",
    read: [A, M, S, U],
    write: [A, M],
    remove: [],
    fields: [
      ref("invoiceId", "Invoice", "invoices"),
      num("amount", "Amount (PKR)", 0.01, 100000000, 1000, 0.01),
      f("reference", "Receipt reference", "e.g. RCPT-2027-001"),
      select("kind", "Transaction type", ["Payment", "Refund"]),
    ],
    columns: ["reference", "invoiceId", "kind", "amount", "createdAt"],
  },
  {
    key: "requests",
    title: "Student requests",
    singular: "request",
    description:
      "Track questions, feedback and service requests through resolution.",
    group: "Services",
    icon: "message",
    read: [A, R, S, U],
    write: [A, R, S],
    remove: [],
    fields: [
      ref("studentId", "Student", "students", { hiddenFor: [S], createOnly: true }),
      f("subject", "Subject", "e.g. Transcript request", { createOnly: true }),
      { ...text("message", "Message", "Describe the request", true), createOnly: true },
      status(["Open", "In progress", "Resolved"], { hiddenFor: [S] }),
      {
        ...text("response", "Staff response", "Add a helpful response"),
        hiddenFor: [S],
      },
    ],
    columns: ["subject", "studentId", "status", "response"],
  },
  {
    key: "notices",
    title: "Notices",
    singular: "notice",
    description:
      "Share timely institute announcements with the right audience.",
    group: "Services",
    icon: "bell",
    read: all,
    write: [A, R],
    fields: [
      f("title", "Title", "e.g. Upcoming midterm schedule"),
      text("message", "Announcement", "Write the announcement", true),
      select("audience", "Audience", ["Everyone", ...all]),
      date("expiresOn", "Expires on"),
    ],
    columns: ["title", "audience", "expiresOn", "message"],
  },
  {
    key: "documents",
    title: "Documents",
    singular: "document",
    description: "Manage security-scanned PDF records for individual students.",
    group: "Admissions",
    icon: "file",
    read: [A, R, S, U],
    write: [A, R],
    remove: [A, R],
    fields: [
      f("name", "Filename", "", { readonly: true }),
      ref("studentId", "Student", "students"),
      num("length", "File size", 0, 5242880, 0),
    ],
    columns: ["name", "studentId", "length", "createdAt"],
  },
  {
    key: "accounts",
    title: "Accounts",
    singular: "account",
    description: "Manage account access, roles and student portal credentials.",
    group: "Administration",
    icon: "shield",
    read: [A],
    write: [A],
    remove: [],
    fields: [
      f("name", "Full name", "e.g. Nadia Rahman"),
      f("email", "Email address", "name@example.com", { type: "email" }),
      select("role", "Account role", all),
      ref("studentId", "Student (student role only)", "students", {
        required: false,
      }),
      f("password", "Password", "At least 12 characters", {
        type: "password",
        required: false,
      }),
      {
        key: "active",
        label: "Account active",
        type: "boolean",
        default: true,
      },
      { key: "emailVerified", label: "Email verification", type: "boolean", readonly: true },
    ],
    columns: ["name", "email", "role", "active", "emailVerified"],
  },
  {
    key: "audit",
    title: "Audit log",
    singular: "event",
    description: "Review a chronological record of workspace changes.",
    group: "Administration",
    icon: "shield",
    read: [A, U],
    write: [],
    remove: [],
    fields: [
      f("actor", "Account"),
      f("action", "Action"),
      f("resource", "Resource"),
      f("resourceId", "Resource ID"),
      f("createdAt", "Time"),
    ],
    columns: ["createdAt", "actor", "action", "resource", "resourceId"],
  },
];
export const GROUPS = [
  "Admissions",
  "Institute",
  "Academics",
  "Results",
  "Finance",
  "Services",
  "Administration",
];
export const findResource = (key: string) =>
  RESOURCES.find((r) => r.key === key);
export const canTranscript = (role: Role) =>
  ([A, R, S, U] as Role[]).includes(role);
