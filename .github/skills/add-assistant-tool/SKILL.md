---
name: add-assistant-tool
description: Give the AI chart assistant a new capability by adding a read-only chart tool (for example immunizations, care gaps, or drug-interaction checks). Use when asked to let the assistant answer a new kind of question or see new data.
---

# Add a chart tool to the AI assistant

The assistant (GitHub Copilot via the Copilot SDK) can only see what its **chart tools** return. Tools
live in `src/server/ai/chartTools.ts`. The Copilot assistant and the offline demo assistant both use
them.

## Steps

1. **Decide what the tool returns.** If the data isn't mapped yet, add a mapper in
   `src/server/fhir/chart.ts` (and a type in `src/shared/types.ts`). Reuse mappers so the UI and the AI
   see the same facts.
2. **Add the tool** to the `chartTools` array with `defineChartTool`:

   ```ts
   defineChartTool({
     name: "list_immunizations", // snake_case verb_noun
     description: "List the patient's immunizations with dates, most recent first.", // the model reads this to decide when to call the tool
     activityLabel: "Checking immunizations", // shown in the chat UI while the tool runs
     parameters: z.object({}), // zod schema; use .describe() on fields
     run: (record) => toImmunizations(record),
   }),
   ```

   - Handlers receive the current patient's `record`. **Never** add a parameter that selects a patient.
   - Tools must be **read-only**: no writes, shell commands, or network calls.
   - Return `{ message: "No … recorded." }` when there's nothing to report.
   - Keep the output compact: only the fields the model needs.

3. **Teach demo mode**: add an intent to `INTENTS` in `src/server/ai/demoAssistant.ts` with a keyword
   regex, the tool name, and a small Markdown renderer.
4. **Mention it in the system prompt** (`src/server/ai/systemPrompt.ts`) only if the assistant needs
   guidance on _when_ or _how_ to use it, for example "check immunizations when asked about preventive care".
5. **Test it** in `src/server/ai/chartTools.test.ts`: call `findChartTool("...")!.run(record, {}, { today })`
   against a real bundle and assert on the result. Add a demo-assistant test if you added an intent.
6. Run `npm run check`, then try it in the app: `npm run dev`, click **New conversation**, and ask a
   question that needs the new tool. The activity chip should show your `activityLabel`.

## Ideas that fit this pattern

- `list_immunizations`: immunization history from the `Immunization` resources (already in the data).
- `find_care_gaps`: overdue vaccines or labs computed from dates.
- `check_drug_interactions`: flag known risky combinations among active medications using a small,
  clearly labeled rule list (for teaching only, not a clinical reference).
