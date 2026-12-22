# 🩺 Example Health — an AI-first EHR

Example Health is a sample **electronic health record (EHR)** with an AI assistant built in. Pick a
patient and review a chart built from [FHIR R4](https://hl7.org/fhir/R4/) data. Then ask questions like
_"Are there any medication safety concerns?"_ and get answers grounded in the chart.

The assistant is **GitHub Copilot**, called from the server through the
[Copilot SDK](https://www.npmjs.com/package/@github/copilot-sdk).

This repository is also a **hands-on lab for product managers** learning agentic development. Start
with [LAB.md](LAB.md).

![Example Health showing Maria Santos's chart with the Copilot assistant summarizing abnormal labs](docs/screenshot.png)

> [!IMPORTANT]
> All patient data is **synthetic** and for training only. This is not a medical device and must not
> be used for real clinical decisions.

## Quick start

**Prerequisites:** [Node.js](https://nodejs.org) 22.12 or newer (24+ recommended) and a GitHub account
with a [Copilot](https://github.com/features/copilot) license.

If `node --version` isn't found or reports a version below 22.12, download the LTS installer from
[nodejs.org](https://nodejs.org). If you already have the Copilot app or CLI, you can ask it instead:
"Help me install Node.js LTS and verify that `node` and `npm` work." After installing Node.js, open a
fresh terminal and run `node --version` and `npm --version` before continuing.

Package installs use `https://packagefeedproxy.microsoft.io/npm/` as their only npm registry.
Setup and CI need access to that proxy.

```bash
npm run setup   # installs dependencies, installs the Copilot CLI if needed, and helps you sign in
npm run dev     # starts the app at http://localhost:3000
```

`npm run setup` runs the **doctor** (`npm run doctor`), which:

1. checks your Node.js version,
2. installs the [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli) from the
   same npm registry if it isn't installed yet, and
3. checks that you're signed in to Copilot. If you're not, it offers to run `copilot login`.

If Copilot isn't available, the app still runs in **demo mode**, which uses simple keyword rules
instead of AI. The badge in the header shows which mode is active.

**Prefer zero setup?** Open the repository in a GitHub Codespace. The dev container installs
everything; then run `copilot login` and `npm run dev`.

## How the AI assistant works

```mermaid
sequenceDiagram
    participant UI as React UI (ChatPanel)
    participant API as Express API
    participant SDK as Copilot SDK
    participant RT as Copilot runtime
    participant LLM as Model
    UI->>API: POST /api/patients/:id/chat
    API->>SDK: session.send(question)
    SDK->>RT: JSON-RPC
    RT->>LLM: prompt + tool definitions
    LLM-->>RT: call list_medications()
    RT-->>SDK: tool call
    SDK->>API: run chart tool for this patient only
    API-->>SDK: medications (JSON)
    SDK-->>RT: tool result
    RT->>LLM: tool result
    LLM-->>RT: streamed answer
    RT-->>SDK: message deltas
    SDK-->>API: events
    API-->>UI: server-sent events (text and tool activity)
```

- The SDK starts the **Copilot runtime**, the same engine as the Copilot CLI, as a child process. It
  shares your `copilot login` sign-in.
- Each conversation is a Copilot session with a **custom system prompt**
  ([`systemPrompt.ts`](src/server/ai/systemPrompt.ts)). It has access to **only** a handful of
  read-only **chart tools** ([`chartTools.ts`](src/server/ai/chartTools.ts)). It has no shell, file,
  or web access.
- Tool handlers are bound to the selected patient on the server, so the model can't read other
  patients' charts.
- Answers stream back as server-sent events. The UI shows which tools were used ("Reviewing
  medications", "Looking at vitals and lab results").
- Closed conversations are deleted from the local Copilot session history.

## The patients

| Patient                | Age | Story                                                                | Things to ask about                                    |
| ---------------------- | --- | -------------------------------------------------------------------- | ------------------------------------------------------ |
| Maria Elena Santos     | 67  | Type 2 diabetes, hypertension, CKD stage 3a; prefers Spanish         | Metformin dose with falling eGFR; rising A1c           |
| Eleanor Rose Whitfield | 82  | Atrial fibrillation on apixaban, heart failure, knee osteoarthritis  | Over-the-counter ibuprofen; rising NT-proBNP; flu shot |
| James C. Okafor        | 45  | Moderate persistent asthma, recent ED visit for an exacerbation      | Peak flow trend; inhaler step-up                       |
| Priya Raman            | 34  | Hypothyroidism, iron deficiency anemia, migraine; no known allergies | TSH response to the dose change; hemoglobin recovery   |
| Daniel Joon Kim        | 12  | ADHD, peanut allergy with anaphylaxis, mild asthma                   | Growth on a stimulant; HPV vaccine series              |

Each patient is one FHIR `Bundle` in [`data/patients/`](data/patients). Some data, such as
immunizations, is in the FHIR files but not yet shown in the app. That's on purpose, for the lab.

### Medication safety alerts

**Training examples, not clinical guidance.** The chart and both chat modes share two limited
adult checks. Ask “Are there any medication safety concerns?” in a new conversation. Eleanor's
active list includes patient-reported ibuprofen and apixaban. A banner flags possible bleeding
risk if taken together, not proof of concurrent use.

- Oral NSAIDs (ibuprofen, naproxen, diclofenac, celecoxib and meloxicam) with
  [apixaban](https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf),
  [rivaroxaban](https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf)
  or [edoxaban](https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf).
- [Metformin](https://www.ema.europa.eu/en/documents/referral/metformin-article-31-referral-annex-iii_en.pdf)
  with absolute GFR below 30 mL/min, or from 30 to below 45 with a confirmed dose above 1,000 mg/day.
  The latest result is used regardless of age. Unlike the simplified lab exercise, this check does
  not substitute Maria's indexed eGFR for an absolute GFR. Ask in chat to see why it wasn't evaluated.

The rules recognize a limited set of generic tablet and capsule names, not every product or
schedule. No banner means no match, **not** a guarantee of safety. The rules and EU references
are maintained in `src/server/fhir/medicationSafety.ts`; no external lookup runs at chart time.

## Project structure

```text
data/patients/          Synthetic FHIR R4 bundles (one per patient)
src/server/             Express API (run with tsx)
  fhir/                 Load, validate, and map FHIR into UI-friendly shapes
  ai/                   Chart tools, system prompt, Copilot SDK + demo assistants
  routes/               /api/patients, /api/patients/:id/chat, /api/assistant
src/client/             React + Vite UI
  components/chart/     One card per chart section
src/shared/types.ts     API types shared by server and client
scripts/                doctor, data validation, code review setup
.github/                Copilot instructions, skills, agents, workflows
```

## Scripts

| Command                     | What it does                                                                |
| --------------------------- | --------------------------------------------------------------------------- |
| `npm run setup`             | Install dependencies and run the doctor                                     |
| `npm run doctor`            | Check Node.js, install the Copilot CLI if missing, check sign-in            |
| `npm run dev`               | Run the app with hot reload at http://localhost:3000                        |
| `npm run dev:demo`          | Same, but force demo mode (no AI)                                           |
| `npm run check`             | Everything CI runs: format, lint, typecheck, data validation, tests, build  |
| `npm test`                  | Run the tests (Vitest)                                                      |
| `npm run validate:data`     | Validate the FHIR bundles                                                   |
| `npm run build` / `start`   | Production build, then serve it                                             |
| `npm run setup:code-review` | Turn on automatic Copilot code review for pull requests (repository admins) |

Optional settings go in a `.env` file. See [`.env.example`](.env.example) for `PORT`, `HOST`,
`ALLOWED_HOSTS`, `ASSISTANT_PROVIDER` (`auto`, `copilot`, or `demo`), and `COPILOT_MODEL`.

> [!NOTE]
> The app uses **your** Copilot sign-in for every chat, so it only accepts connections from your own
> computer by default. It also rejects requests addressed to unknown host names, to block malicious
> websites from using it through your browser.

## Built for AI-assisted development

The maintainers of this repository work with Copilot every day, and the repository is set up to
make that work well:

| File                                                                                     | Purpose                                                                              |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [`.github/copilot-instructions.md`](.github/copilot-instructions.md)                     | Repository-wide instructions: architecture, commands, conventions, safety rules      |
| [`.github/instructions/`](.github/instructions)                                          | Path-specific instructions for server, client, FHIR data, tests, and **code review** |
| [`.github/skills/`](.github/skills)                                                      | Agent skills: `build-and-test`, `add-fhir-patient`, `add-assistant-tool`             |
| [`.github/agents/`](.github/agents)                                                      | Custom agents: `clinical-safety-reviewer` and `pm-explainer`                         |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml)                                   | CI runs `npm run check` on every push and pull request                               |
| [`.github/workflows/copilot-setup-steps.yml`](.github/workflows/copilot-setup-steps.yml) | Prepares the environment for the Copilot cloud agent                                 |
| [`.github/github-app.yml`](.github/github-app.yml)                                       | Setup and run scripts for the GitHub Copilot app                                     |
| [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE)                                      | Feature requests with acceptance criteria, ready to assign to Copilot                |
| [`.devcontainer/`](.devcontainer)                                                        | Codespaces / dev container with Node.js, the GitHub CLI, and the Copilot CLI         |

### Automatic Copilot code review

Copilot reviews pull requests using the code review instructions in
[`.github/instructions/code-review.instructions.md`](.github/instructions/code-review.instructions.md),
which put patient safety and privacy first. To have Copilot review **every** pull request
automatically, a repository admin runs:

```bash
npm run setup:code-review   # creates a "Copilot code review" ruleset for the default branch
```

You can also enable this under **Settings → Rules → Rulesets** ("Automatically request Copilot code
review"). To request a review on a single pull request instead, run
`gh pr edit <number> --add-reviewer @copilot`.

## Troubleshooting

| Symptom                                           | Fix                                                                                                                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header says **Demo mode — Copilot not connected** | Hover the badge for the reason, then run `npm run doctor`. Restart `npm run dev` after signing in.                                                                                                         |
| `copilot` isn't found after installing            | Open a new terminal so your `PATH` refreshes, or use the install script / Homebrew / WinGet commands the doctor prints.                                                                                    |
| Signed in but still in demo mode                  | A `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, or `GITHUB_TOKEN` variable overrides `copilot login`. Classic `ghp_` tokens aren't supported; unset it or use a fine-grained token with Copilot Requests permission. |
| Port 3000 is in use                               | Set `PORT=3001` in `.env`.                                                                                                                                                                                 |
| "This host is not allowed"                        | Add the host name you're using to `ALLOWED_HOSTS` in `.env`. To open the app from another device, also set `HOST=0.0.0.0`, but anyone on your network can then use your Copilot sign-in.                   |
| A new prompt or tool isn't used                   | Restart the server and click **New conversation**. Existing conversations keep their original setup.                                                                                                       |

## License

[MIT](LICENSE)
