# Institute workflows

| Area | Implemented journey | Principal roles |
| --- | --- | --- |
| Admissions | Create and review applicant; admit to a valid program/batch; maintain student record and scanned PDF | Administrator, admissions |
| Institute setup | Define departments, programs, cohorts, courses and faculty assignments | Administrator |
| Academics | Allocate available courses, check prerequisites and capacity, schedule classroom sessions and record attendance | Administrator, admissions, assigned faculty |
| Assessment | Configure assessments, record marks, submit and publish grades, produce a protected transcript code | Administrator, assigned faculty |
| Finance | Define fees, create invoice with discount, record idempotent virtual payment, refund within bounds, display outstanding amounts | Administrator, finance |
| Services | Submit student service request, respond and resolve, publish role-specific notices | Student, admissions, administrator |
| Administration | Manage accounts and permissions, review metrics, search and export scoped records, inspect audit events | Administrator, auditor |

## Student and faculty access

Students can view their own learner, enrollment, attendance, published grade, fee and service records. Faculty can work with assigned courses and their learners. The API checks role and record scope independently for every protected operation.

## Transaction examples

- Admission atomically creates the student and links the applicant. Repeated submissions resolve to the existing student.
- Enrollment checks course capacity inside a serializable transaction so competing requests cannot overbook.
- Receipt references are unique and retries preserve the original transaction. Refund and payment bounds preserve invoice totals.
- Optimistic record versions reject stale edits. Credential or role changes invalidate prior sessions.
- Transcript verification checks the signed code against current published grade data, returning limited metadata.

[Requirements and traceability](../REQUIREMENTS.md) · [Home](Home.md)
