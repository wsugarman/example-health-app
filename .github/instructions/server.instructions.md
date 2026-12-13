---
applyTo: "src/server/**"
---

# Server (Express + Copilot SDK) guidelines

- Express 5: async route handlers may throw; the error handler in `app.ts` turns errors into JSON.
  Respond with `{ error: string }` and a meaningful status code (400 for bad input, 404 for unknown ids).
- Validate request bodies with `zod` `safeParse` and return 400 with the issue messages.
- `createApp()` must stay free of side effects (no network, no file loading) so tests can build it with
  fakes. Startup work belongs in `index.ts`.
- FHIR mapping belongs in `src/server/fhir/chart.ts`. Use the helpers in `fhir/format.ts`
  (`conceptText`, `conceptCode`, `formatQuantity`, ...) rather than reaching into `coding[0]` directly.
- Mappers take an optional `today: Date` so tests can pin the date. Sort lists in the mapper (most recent
  first, active items first) so every consumer gets the same order.
- Copilot SDK usage lives only in `src/server/ai/`. Sessions use `mode: "empty"`, a replaced system
  prompt, `availableTools: new ToolSet().addCustom("*")`, and the `allowChartToolsOnly` permission
  handler. Do not relax these.
- Chart tools return JSON-serializable data built from the `chart.ts` mappers. Return a short
  `{ message }` object when there is nothing to report, so the model doesn't guess.
- If you add a chart tool, also teach `DemoAssistant` a keyword intent for it so demo mode stays useful.
- Security: `requireAllowedHost` must stay the first middleware in `createApp()`, and `index.ts` must
  keep listening on `127.0.0.1` unless `HOST` is set. Never return or log tokens, and never add CORS.
- Copilot sessions are tagged with `clientName: "example-health"` so leftovers are deleted at startup.
  Keep that tag on every session the app creates.
