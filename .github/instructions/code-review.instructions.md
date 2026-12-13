---
applyTo: "**"
excludeAgent: "cloud-agent"
---

# Code review guidelines for Example Health

You are reviewing changes to an AI-first EHR sample used to teach product managers agentic development.
Contributors are often new to code. Be kind, concrete, and explain _why_ something matters in one
sentence a non-engineer would understand. Prioritize the issues below and skip pure style nits, since
Prettier and ESLint already cover style.

## Highest priority: patient safety and privacy

- Chart tools in `src/server/ai/chartTools.ts` must be **read-only** and scoped to the current
  patient. Flag any tool that writes data, runs commands, fetches URLs, or accepts a patient id or name.
- Flag changes to `copilotAssistant.ts` that widen `availableTools`, replace `allowChartToolsOnly`, or
  switch away from `mode: "empty"`.
- Flag system prompt changes that let the assistant give definitive diagnoses or treatment orders, or
  that drop the instruction to say when data is missing.
- Flag anything that looks like real patient data (real-looking names with real phone numbers or
  addresses, SSNs) and anything that logs chat messages or patient data.
- Flag secrets, tokens, or `.env` files being committed.
- The app runs on the user's Copilot credentials. Flag changes that listen on all interfaces by
  default, remove or bypass the Host check in `hostCheck.ts`, add CORS headers, return or log tokens,
  or render images or raw HTML from AI output.

## Correctness

- New data shown in the UI should flow through `src/shared/types.ts` and a mapper in `chart.ts`, not
  through raw FHIR in the client.
- FHIR changes must keep `npm run validate:data` passing: valid references, real code systems, no future dates.
- Clinical display: units shown, abnormal values marked with text (not color only), dates formatted.
- New behavior should come with a focused test. Point out the most important missing test case.

## Output

Group findings as **Must fix** (safety, privacy, bugs) and **Consider** (maintainability, UX). If
everything looks good, say so briefly and mention one thing the change did well.
