---
name: build-and-test
description: Build, lint, test, and run the Example Health app, and diagnose failures. Use this before finishing any code change, when a check or CI fails, or when asked to verify, test, or run the app.
---

# Build and test Example Health

## 1. Make sure dependencies are installed

If `node_modules/` is missing or `package.json` changed, run:

```bash
npm install
```

## 2. Run the full check (the definition of done)

```bash
npm run format   # auto-fix formatting first
npm run check    # format:check → lint → typecheck → validate:data → test → build
```

`npm run check` stops at the first failing step. Fix that step, then re-run the whole check.

| Failing step    | What it means and how to fix it                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| `format:check`  | Run `npm run format`.                                                                                           |
| `lint`          | ESLint rule violations. Read the rule name; common ones: use `import type` for types, remove unused variables.  |
| `typecheck`     | TypeScript errors. Fix the types — do not add `any`, `@ts-ignore`, or non-null assertions just to silence them. |
| `validate:data` | A FHIR bundle in `data/patients/` is invalid. The message names the file, resource, and problem.                |
| `test`          | A Vitest test failed. Re-run just that file: `npx vitest run path/to/file.test.ts`.                             |
| `build`         | The Vite production build failed, usually an import path or a type-only import used as a value.                 |

Run a single test project with `npx vitest run --project server` or `--project client`.

## 3. Try the app

```bash
npm run dev                              # http://localhost:3000, uses Copilot if signed in
npm run dev:demo                         # deterministic demo assistant, no AI needed
```

Smoke-test the API from another terminal:

```bash
curl -s localhost:3000/api/patients | head -c 400
curl -s localhost:3000/api/assistant
curl -sN -X POST localhost:3000/api/patients/maria-santos/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"What medications is she on?","conversationId":"smoke-test-1"}'
```

The chat endpoint streams `data: {...}` lines ending with `{"type":"done"}`.

For UI changes, open http://localhost:3000 in a browser (or a browser tool if you have one), select a
patient, and check the card or behavior you changed. Stop the dev server when you're done.

## 4. If Copilot isn't answering

Run `npm run doctor`. It checks Node.js, installs the Copilot CLI if missing, and checks sign-in. The
app falls back to demo mode when Copilot is unavailable; the header badge shows which mode is active.

## Rules

- Never weaken or delete a test just to make it pass. Fix the code or explain why the test was wrong.
- Never call the real Copilot service from tests; use `DemoAssistant`.
- Report what you ran and the result in your summary.
