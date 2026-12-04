# Day 10: Testing a Recipe Planning App

This task demonstrates unit testing for recipe substitution and grocery-list
rules, plus an integration test for `POST /api/grocery-list`.

## Setup

Requires Node.js 18 or newer. No external packages are needed.

```powershell
cd Day10
npm test
npm start
```

The API test uses an ephemeral local port, so it does not conflict with
`npm start`. The normal server listens on `http://127.0.0.1:3001`.

## Business-rule unit tests

1. **Scaled substitution:** Replacing butter with olive oil uses a 0.75 ratio,
   preventing the recipe from calling for too much oil.
2. **Incompatible allergy/diet tag:** Oat milk is withheld from a gluten-tagged
   request, preventing an unsafe or unwanted substitution.
3. **Grocery aggregation:** Ingredient names are trimmed and lowercased before
   merging, while quantities in different units remain separate.

## API integration test

The integration test starts the real HTTP server on an ephemeral port and sends
a JSON `POST` request. It asserts the status, content type, and aggregated
response shape, covering routing, JSON parsing, business logic, and serialization
without mocking those components.

## Bugs prevented

- Incorrect substitution amounts caused by a fixed 1:1 ratio.
- Unsafe or contradictory substitutions that ignore dietary tags.
- Duplicate grocery rows and accidental addition across unlike units.
- Broken route wiring, JSON handling, status codes, or response serialization.

## Trade-off

These tests favor a dependency-free, in-process HTTP server and fast feedback.
They do not exercise browsers, a production database, or real external services.
The trade-off is intentional: the suite is deterministic and catches local
business/API regressions cheaply, while a later end-to-end suite would verify
the deployed UI and infrastructure.

## Verification output

The exact passing test output is recorded in
[`evidence/test-output.txt`](evidence/test-output.txt).
