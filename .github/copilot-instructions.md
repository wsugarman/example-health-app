# Copilot instructions for Example Health

Example Health is a sample **AI-first electronic health record (EHR)**. Clinicians pick a patient,
review a chart built from FHIR R4 data, and ask an AI assistant questions about that patient. The
assistant is GitHub Copilot, called through the [Copilot SDK](https://www.npmjs.com/package/@github/copilot-sdk).

This repository is also a **hands-on lab** for product managers learning agentic development (see
`LAB.md`). Many contributors are not professional engineers, so keep changes small, explain them in
plain language, and leave the codebase easy to read.

## Architecture

| Path                   | What lives there                                                                                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/patients/*.json` | One synthetic FHIR R4 `Bundle` per patient. The only data source — there is no database.                                                                                                 |
| `src/server/fhir/`     | Loads and validates bundles (`patientRepository.ts`, `validateBundle.ts`) and maps raw FHIR to UI-friendly shapes (`chart.ts`).                                                          |
| `src/server/ai/`       | The chart assistant: read-only chart tools (`chartTools.ts`), system prompt (`systemPrompt.ts`), Copilot SDK integration (`copilotAssistant.ts`), offline fallback (`demoAssistant.ts`). |
| `src/server/routes/`   | Express JSON API. Chat answers stream as server-sent events.                                                                                                                             |
| `src/shared/types.ts`  | API contracts shared by server and client. Change these first when adding data to the UI.                                                                                                |
| `src/client/`          | React 19 + Vite UI. Chart sections are cards in `components/chart/`; chat is `components/ChatPanel.tsx`.                                                                                 |
| `scripts/`             | `doctor.ts` (environment setup) and `validate-data.ts` (FHIR checks).                                                                                                                    |

Data flow: FHIR bundle → `PatientRecord` (raw FHIR grouped by type) → `chart.ts` mappers → JSON API →
React cards. The AI assistant's tools call the **same** `chart.ts` mappers, so the UI and the AI always
see the same facts.

## Commands

- `npm run dev` — start the app at http://localhost:3000 (API + UI with hot reload, one process).
- `npm run check` — **the definition of done.** Runs format check, lint, typecheck, data validation,
  tests, and the production build. It must pass before you finish.
- `npm test` — run all tests once (Vitest). `npx vitest run <path>` for one file.
- `npm run format` — fix formatting with Prettier. Run it before `npm run check`.
- `npm run validate:data` — validate the FHIR bundles.
- `npm run doctor` — check Node.js, the Copilot CLI, and Copilot sign-in.

Use `npm run dev:demo` (or `ASSISTANT_PROVIDER=demo`) to run without Copilot. Demo mode is deterministic and is what the tests use.

## Conventions

- TypeScript everywhere, `strict` mode. No `any`; prefer `unknown` plus narrowing.
- Use `import type` for type-only imports (lint enforces it).
- Server code is ESM run by `tsx`; import local files without extensions.
- Keep FHIR details on the server. The client only consumes the shapes in `src/shared/types.ts`.
- New chart sections: add a mapper in `chart.ts`, a field on `PatientChart`, and a card component
  registered in `components/chart/ChartView.tsx`.
- New AI capabilities: add a read-only tool in `chartTools.ts` (see the `add-assistant-tool` skill).
- Validate external input (request bodies, tool arguments) with `zod`.
- UI: plain CSS in `src/client/styles.css` using the existing CSS variables; no CSS frameworks.
  Use semantic HTML and accessible labels so tests can query by role.
- Comments explain _why_, not _what_. Short JSDoc on exported functions is welcome.

## Safety rules (always follow)

- **Synthetic data only.** Never add real patient data or anything that looks like real PHI. Use
  fictional names, `555-01xx` phone numbers, and `example.com` emails.
- **Chart tools are read-only and scoped to one patient.** Tool handlers receive the current
  patient's record from the server; never add a tool parameter that selects a patient, and never add
  tools that write data, run commands, or fetch URLs.
- Keep `availableTools` limited to custom tools and keep `allowChartToolsOnly` as the permission handler
  in `copilotAssistant.ts`.
- The assistant supports clinicians; prompts must not let it present diagnoses or treatment orders
  as definitive.
- Never log chat messages or patient data on the server.
- The server uses the signed-in user's Copilot credentials, so keep it local: listen on `127.0.0.1`
  by default, keep the Host check (`hostCheck.ts`) before every route, and don't add CORS headers.
- Never render images or raw HTML from AI output; prompt injection could use them to leak data.
- Never commit secrets or tokens. Configuration goes in `.env` (git-ignored); document new settings
  in `.env.example`.

## Testing expectations

- Add or update tests for behavior you change. Server tests live next to the code as `*.test.ts`;
  client tests as `*.test.tsx` (React Testing Library, jsdom).
- API tests use `supertest` with `createApp()` and a `DemoAssistant`. Never call the real Copilot
  service from tests.
- Pin dates in tests with the `now`/`today` parameters; ages and trends depend on the current date.

## Working style for agents

- Before larger changes, outline a short plan. After changes, run `npm run check` and fix failures.
- For UI changes, start `npm run dev` and look at the result (use a browser tool if you have one).
- Summaries and PR descriptions should be understandable by a product manager: what changed, why, and
  how to try it.
