# Architecture overview — kavurma-bi

This document records what exists, not what is planned. Update it in the same
change that alters a component or a boundary.

## Components

| Component | Responsibility | Owner |
|---|---|---|
| `src/` or `cmd/` | Application code | TODO |
| `src/lib/channelStats.js` | Acquisition-channel ranking, derived loss rate and the card-level health summary. Pure functions, unit-tested in `test/channel-stats.test.js` | Repository owner |
| `src/lib/actionQueue.js` | Action queue projection: sort, filtering counts, summary, resolution-note validation, new-action validation and deterministic `AK-` id/item construction. Pure functions, unit-tested in `test/action-queue.test.js` | Repository owner |
| `src/lib/batchCapacity.js` | Weekly capacity bands, skipped-subscriber impact and the live `/partiler` KPI projection (`batchKpis`). Pure functions, unit-tested in `test/batch-capacity.test.js` | Repository owner |
| `src/lib/batchStatus.js` | Batch status lifecycle (`nextBatchStatus`), operator action labels, note length and the actor-only transition gate. Pure functions, unit-tested in `test/batch-status.test.js` | Repository owner |
| `src/lib/authValidation.js` | Client-side email format and required-password checks (`isValidEmail`, `validateSignInInput`) that run before the demo credential lookup. Pure functions, unit-tested in `test/auth-validation.test.js` | Repository owner |
| `src/lib/roles.js` | Role views, actor gates, the three-role permission matrix, the in-session role-switch record and the viewer redirect target. Pure functions, unit-tested in `test/role-switch.test.js` | Repository owner |
| `src/components/CreateActionDialog.jsx` | `+ Yeni aksiyon` modal: subscriber/category/target-date/note form, inline Turkish errors, focus to the first invalid field | Repository owner |
| `.harness/` | Machine-readable project contract and policy | Repository owner |
| `scripts/` | Bootstrap, verification and diagnostic gates | Repository owner |

## Boundaries

- Dependencies point inward: transport and CLI code may depend on domain code,
  never the reverse.
- A gate (`scripts/verify.sh`, policy, managed workflow) is not edited to make a
  change pass.
- External services are reached through an adapter with a typed error and a
  test double; domain code does not know a wire protocol.

## Invariants

List the rules a change must not break. Examples of the form:

- The acquisition-channel card on `/genel-bakis` reads its row order, shares
  and loss figures from `src/lib/channelStats.js`; views format those values and
  never recompute them.
- A new action on `/aksiyonlar` is validated by `validateNewAction` and numbered
  by `nextActionId` from `src/lib/actionQueue.js`; the dialog and the view never
  mint ids or duplicate the note rule.
- `/partiler` renders its KPI strip, capacity reading and skipped-impact
  open-batch counts from one live in-memory `batches` state through
  `batchKpis`, `capacityUtilization` and `skippedImpact`; the view never
  recomputes a total or mutates the demo data module. Status transitions and
  inline notes are actor-only and are not rendered for the viewer role.
- `/giris` validates the email with `validateSignInInput` before the credential
  lookup; a malformed address focuses the email field, marks it
  `aria-invalid="true"` and never shows the failed-credentials message.
- The sign-in permission matrix renders `ROLE_PERMISSIONS` from
  `src/lib/roles.js`; the topbar/sidebar role switcher persists the selected
  role through `buildRoleSwitchRecord` and leaves `/aksiyonlar` through
  `roleSwitchTarget` when the viewer role is chosen.
- Every command in `.harness/project.yaml` is an argv array, never a shell
  string.
- A required check either runs and passes or fails; `not_applicable` requires a
  stated reason.
- No secret value is written to logs, reports or committed files.

## Diagrams

Add a small text diagram when a boundary is not obvious. Keep it accurate.
