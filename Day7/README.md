# Fleet maintenance CI

This example checks fleet vehicle service health and due dates with a small,
dependency-free Node.js module. The GitHub Actions workflow runs for every
push and pull request. It installs the locked dependencies, lints the source
and tests with ESLint, then runs the maintenance tests. GitHub Actions
discovers workflows only from the repository-root `.github/workflows`
directory; the workflow for this Day7 project is
[`day7-ci.yml`](../.github/workflows/day7-ci.yml), and its steps run in `Day7`.

## Run locally

Requires Node.js 22 or newer. From `Day7`:

```powershell
npm ci
npm run lint
npm test
```

The health calculation distinguishes `overdue`, `due_today`, `due_soon`
(within 30 days), and `current`. It uses calendar dates (`YYYY-MM-DD`) to avoid
time-of-day and timezone shifts in service schedules. Invalid dates and
incomplete vehicle records are rejected.

## Fleet API example

The health helper returns the core fields a fleet endpoint can include when
responding to `GET /api/vehicles/TRUCK-204`:

```json
{
  "data": {
    "vehicleId": "TRUCK-204",
    "nextServiceDue": "2026-12-01",
    "health": "due_today"
  }
}
```

Typical maintenance flow:

```text
Fleet manager
     | records service + next due date
     v
Maintenance API / record store
     | vehicle + nextServiceDue
     v
Health calculation
     | overdue / due_today / due_soon / current
     v
Fleet dashboard + CI regression tests
```

## How CI blocks bad changes

Both `Lint` and `Test` must pass for the workflow check to succeed. For
example, if a code change classifies a service due today as `current`, the
`classifies past due and due-today fleet services separately` test fails.
GitHub marks the workflow run as failed and does not report a passing check.
To prevent merging, configure branch protection or a ruleset on the target
branch to require **Lint and test fleet maintenance logic**; otherwise GitHub
Actions reports failures but does not independently prohibit a merge.

## Verification evidence

Local passing checks and a deliberately failing assertion run are recorded in
[`evidence/verification.txt`](evidence/verification.txt). The failing
assertion is a temporary probe only; it is not part of the CI test suite.
