# Timesheet and actual workload acceptance

This advanced module extends the agile workspace. Every entry belongs to a tenant/project/task/author, records the real start/end interval and server-computed whole minutes, and is independently reviewed.

- Current authorized project/task scope controls listing and submissions. Read-only contributors only see their own entries. Authorized project approvers see scoped team data.
- Only callers with project task-edit capability can submit. System admins and scoped users with explicit `worklogs.approve` and task management capability may approve/reject another person's entry.
- Overlapping submitted/approved intervals within the tenant are rejected, including across projects; serializable transactions retry rolled-back serialization failures. Intervals must be 1–720 whole minutes, recent (90 days), and not future-dated.
- Author may withdraw submitted entry. Independent approver may approve or reject (reason required); resolved entries immutable. Decisions use expectedUpdatedAt for optimistic concurrency. Audit entries are atomic with mutations.
- Range-limited UI shows submitted, approved and rejected hours, review queue/history and per-person actual workload. Date range filters by UTC start date; user input times are local. Totals represent the full matching database set, detailed list is capped at 200; narrowed ranges improve detailed access.
- Timesheets do not modify editable task actualMinutes, payroll, invoices, utilization targets or billable entitlements. They are independent evidence. Team capacity forecasting (availability/holidays), mentoring/learning, provider webhook/status sync and commercial/customer UAT are still separate modules.
- Existing users can submit with their existing scoped task-edit rights. Company admins may grant the newly seeded worklogs.approve permission to appropriate project leads. No broad role privilege is automatically added.
- Tests: interval and decision rules, scoped query filters, full authenticated browser scenario for concurrent duplicate submission, cross-tenant and read-only denial, own approval rejection, independent approval, stale decision rejection, and Timesheets UI display.
