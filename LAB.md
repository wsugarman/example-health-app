# Hands-on lab: building with an AI coding agent

Welcome! In this lab you'll use **GitHub Copilot** as a coding partner to extend Example Health. It's
an AI-first electronic health record (EHR) that already uses Copilot _inside_ the product. By the end
you'll have done what product teams do every day with agents. You'll explore an unfamiliar codebase,
shape AI behavior with prompts, ship UI and AI features, plan a larger change, and take it through
review.

**Who it's for:** product managers and other non-engineers. No coding experience is required. Being
comfortable copying commands into a terminal helps.

**Time:** about 2–3 hours for exercises 1–6. Each exercise stands alone once setup is done.

**What you'll practice**

- Writing clear prompts and acceptance criteria for an agent
- Reviewing an agent's plan and diff instead of reading every line
- Using the guardrails a well-run repository provides: instructions, skills, tests, CI, and code review
- Thinking about safety and trust in AI features

---

## Part 0 — Setup (15 minutes)

### Option A: GitHub Codespaces (easiest)

1. On the repository page, click **Code → Codespaces → Create codespace on main**.
2. When the terminal is ready, run `copilot login` and follow the prompts.
3. Run `npm run doctor` and confirm all checks are ✅.

### Option B: Your own computer

1. Install [Node.js](https://nodejs.org) (the LTS version) and [Git](https://git-scm.com).
2. Clone this repository and open a terminal in its folder.
3. Run `npm run setup`. It installs dependencies and the Copilot CLI, then walks you through signing in.

### Try the app

```bash
npm run dev
```

Open http://localhost:3000. The header badge should say **GitHub Copilot connected**.

- Click through the five patients. Notice the problems, medications, vitals, labs, visits, and notes.
- Open **Eleanor Rose Whitfield** and click **"Are there any medication safety concerns?"** Watch the
  activity chips. They show which parts of the chart the AI looked at.
- Ask a follow-up, such as _"Explain that like I'm a new nurse."_ Then ask something off-topic, like
  _"What's the weather?"_

> 💡 **PM lens:** What would make you trust this answer? What would make you _not_ trust it? Keep these
> thoughts. You'll use them in exercises 2 and 5.

### Meet your coding agent

Open a **second terminal** in the repository folder (leave `npm run dev` running) and start Copilot:

```bash
copilot
```

Some things to know:

| Do this                         | To                                                         |
| ------------------------------- | ---------------------------------------------------------- |
| Type a request in plain English | Ask questions or request changes                           |
| `@path/to/file`                 | Point Copilot at a specific file                           |
| `/plan`                         | Have Copilot write a plan before it changes anything       |
| `/agent`                        | Switch to a specialized agent (this repo has two)          |
| `/skills`                       | See the skills this repository teaches Copilot             |
| `/diff`                         | Review the changes Copilot made                            |
| `/rewind`                       | Undo back to an earlier point in the conversation          |
| `!<command>`                    | Run a terminal command yourself, for example `!git status` |

Copilot asks before it runs commands or edits files. Read each request and approve it. That's part of
supervising an agent.

---

## Exercise 1 — Explore with an AI guide ⭐

**Goal:** understand how the product works without reading code line by line.

1. In Copilot, run `/agent` and choose **pm-explainer**. This custom agent (defined in
   `.github/agents/pm-explainer.agent.md`) explains things in plain language and never edits files.
2. Try these prompts:

   ```text
   Explain how a question typed in the chat panel turns into an answer. Include a diagram.
   ```

   ```text
   What stops the AI assistant from reading a different patient's chart, or from running commands on the server?
   ```

   ```text
   Which data is in the FHIR files in data/patients but not shown anywhere in the app yet?
   ```

3. Switch back to the default agent with `/agent`.

**Done when** you can explain to a colleague, in two sentences, how the chat feature works. You should
also have found at least one kind of data the app doesn't show yet. Hint: look at the vaccines.

> 💡 **PM lens:** Open `.github/copilot-instructions.md`. This file is how the team "onboards" every AI
> agent that works on the repository. What would you add to it for your own product?

---

## Exercise 2 — Shape the AI's behavior with a prompt ⭐

**Goal:** change how the in-product assistant answers, without writing code yourself.

Clinicians told us they won't act on an AI answer they can't verify. Product wants every answer to
**show its work**:

- Every fact from the chart gets a short source tag, such as `[Lab · 2026-11-18]` or
  `[Medication list]`, so a clinician can find it in seconds.
- When the chart is missing something that matters to the question, the answer ends with a short
  **Data gaps** list that says what's missing, instead of quietly guessing.

1. **Before:** open **Eleanor Rose Whitfield**, click **New conversation**, and ask:
   _"Is she up to date on her flu shot, and what's driving her recent weight gain?"_ Save the answer
   (copy it into a note).
2. Ask Copilot:

   ```text
   Update the chart assistant's system prompt so every answer shows its work:
   - Tag each fact from the chart with a short source in brackets, for example [Lab · 2026-11-18],
     [Vitals · 2026-11-24], [Medication list], or [Progress note · 2026-11-24].
   - When information relevant to the question isn't in the chart, end with a short "Data gaps" list
     saying what is missing. Don't add the list when nothing relevant is missing.
   Keep all existing safety rules. Then run the tests.
   ```

3. Review the change with `/diff`. Only `src/server/ai/systemPrompt.ts` should change. Why?
4. **After:** the dev server restarts on its own. Click **New conversation** and ask the same question.
   Compare the two answers side by side.
   - Pick two source tags and check them against the chart. Are they right?
   - What's in **Data gaps**? (Hint: the assistant can't see vaccine records yet. You'll fix that in
     Exercise 4.)
5. Ask something the chart fully answers, such as _"What are her active medications?"_ There should
   be no Data gaps list. If there is, tell Copilot and have it tighten the prompt.

**Done when** answers include accurate source tags, Data gaps appear only when something relevant is
missing, and `npm test` still passes.

> 💡 **PM lens:** You just changed product behavior with a few sentences of English. Did it make the
> answers more trustworthy, or just longer? How would you measure that across many questions? What
> could an "eval" for this feature look like?

---

## Exercise 3 — Ship a UI feature: the Immunizations card ⭐⭐

**Goal:** go from a feature request to working software, and review the result like a PM.

The FHIR data already includes each patient's vaccines (`Immunization` resources), but the chart
doesn't show them.

1. Write the request as if you were briefing a teammate. Include acceptance criteria:

   ```text
   Add an "Immunizations" card to the patient chart.

   Acceptance criteria:
   - Shows each vaccine with its name and date given, most recent first
   - Shows "No immunizations recorded." when there are none
   - Uses the same card style as the other chart sections
   - Data flows through src/shared/types.ts and a mapper in src/server/fhir/chart.ts, following the
     existing patterns
   - Includes tests for the new mapper
   - npm run check passes
   ```

2. While Copilot works, notice what it reads first. It's following the instructions files and patterns
   in the repository.
3. Review: run `/diff`, then look at the app in the browser. Check Eleanor: when was her last flu shot?
4. If something's off, say what's wrong as you would to a designer or engineer. For example: _"Put the
   card next to Medications and show the dose number for multi-dose vaccines."_

**Done when** the card shows up for every patient and `npm run check` passes.

> 💡 **PM lens:** Which acceptance criteria made the biggest difference to the result? What happened
> with the ones you left vague?

---

## Exercise 4 — Teach the AI a new capability ⭐⭐

**Goal:** understand how AI features get new "senses" through tools.

The assistant still can't see immunizations, even though the UI now can.

1. **Before:** in the app, start a new conversation with Eleanor and ask _"Is she up to date on her flu
   shot?"_ Note the answer. The assistant has no vaccine data, so it can only say it doesn't know or
   guess from hints in visit notes. If you did Exercise 2, vaccine records should show up under
   **Data gaps**.
2. Run `/skills` in Copilot. Find **add-assistant-tool**, a recipe the team wrote so agents add AI tools
   the safe, consistent way. Then ask:

   ```text
   Use the add-assistant-tool skill to give the chart assistant a list_immunizations tool, so it can
   answer questions about vaccines and whether any are overdue. Include a demo mode intent and tests.
   ```

3. **After:** click **New conversation** and ask the same question. Then open Daniel Kim and ask
   _"Is his HPV vaccine series complete?"_
4. Look at the new activity chip in the chat. Then look at the tool's `description` in
   `src/server/ai/chartTools.ts`. That text is how the model decides when to use the tool.

**Done when** the assistant answers vaccine questions using the new tool, and tests pass.

> 💡 **PM lens:** Tools are the boundary of what an AI feature can know and do. Every tool here is
> read-only and limited to one patient. Which tools would you _never_ give this assistant, and why?

---

## Exercise 5 — Plan a bigger feature: medication safety alerts ⭐⭐⭐

**Goal:** use plan mode to scope a feature, critique the plan, and then build it.

Clinicians want an alert at the top of the chart when something looks risky. Two examples from the
data:

- **Eleanor:** a patient-reported over-the-counter NSAID (ibuprofen) while on an anticoagulant (apixaban)
- **Maria:** metformin 1000 mg twice daily while her eGFR (kidney function) has dropped to 43

1. Ask for a plan, not code:

   ```text
   /plan Add medication safety alerts to the patient chart. Show a clearly visible alert banner when
   active medications and recent labs match a small set of rules, starting with: NSAID + anticoagulant,
   and metformin when the latest eGFR is below 45. Rules should be easy to read and extend. Label alerts
   as training examples, not clinical guidance. The AI assistant should be able to see the same alerts.
   ```

2. **Review the plan like a PM.** Before approving, ask at least two questions or push back on
   something. For example:
   - _"How will a clinician dismiss or acknowledge an alert? Is that in scope?"_
   - _"What happens if a lab value is old? Should a 2-year-old eGFR trigger the alert?"_
   - _"Show me the acceptance criteria and the test cases you'll write."_
3. Approve the plan and let Copilot build it. Check both patients in the browser.
4. Get a second opinion. Switch with `/agent` to **clinical-safety-reviewer** and ask it to review your
   changes. Address anything it flags as **Do not merge** or **Concerns**.

**Done when** both alerts show for the right patients, no alerts show for the others, and
`npm run check` passes.

> 💡 **PM lens:** Where did plan mode save you time? What did the safety reviewer catch that you
> wouldn't have?

---

## Exercise 6 — Ship it: pull request, CI, and AI code review ⭐⭐

**Goal:** take your work through the same path a production change takes.

1. Ask Copilot to package your work:

   ```text
   Create a new branch, commit my changes with a clear message, push it, and open a pull request.
   Write the PR description for a product audience using the repository's PR template.
   ```

   (You can also use `/pr`.)

2. On GitHub, open the pull request and watch:
   - **CI** runs `npm run check`. Is it green?
   - **Copilot code review** comments on the change, following
     `.github/instructions/code-review.instructions.md`. If automatic review isn't on, click
     **Reviewers → Copilot**, or run `gh pr edit --add-reviewer @copilot`.
3. Pick one review comment. Ask Copilot in the CLI to address it, push, and watch the review update.

**Done when** your pull request has green CI and you've responded to at least one review comment.

> 💡 **PM lens:** The reviewer is also an AI, guided by the team's written priorities. What would you
> put in a code review instruction file for your product?

---

## Bonus challenges

Pick any of these if you have time:

- **Hand off to the cloud agent.** Create a GitHub issue with the **Feature request** template (for
  example, "Show a growth chart for pediatric patients"), assign it to **Copilot**, and review the pull
  request it opens. Compare this to working in the CLI.
- **Add a patient.** Use the **add-fhir-patient** skill: _"Add a new synthetic patient: a 58-year-old
  with COPD and recent pneumonia."_ Run `npm run validate:data`.
- **Before/after AI.** Run `npm run dev:demo` and ask the same questions. Demo mode uses keyword rules
  instead of AI. What's the product difference?
- **Translate for patients.** Maria prefers Spanish. Add a "Patient-friendly summary in the patient's
  preferred language" button. What safety rules should change for a patient-facing answer?
- **Delegate in the background.** In the CLI, try `/delegate` to hand a task to the Copilot cloud agent
  while you keep working.

---

## Facilitator notes

- Each exercise starts from a working app. If a participant gets stuck, `git stash` (or `/rewind`) gets
  them back to a clean state. Exercise 4 is easier after exercise 3 but doesn't depend on it.
- Participants who can't sign in to Copilot can still do the exercises. The in-app assistant falls back
  to demo mode, but they still need the Copilot CLI or another Copilot surface to make code changes.
- For a fully automatic review experience, have a repository admin run `npm run setup:code-review`
  before the session. This turns on automatic Copilot code review for every pull request.
- Good discussion prompts: _When did you trust the agent? When did you have to steer it? What would
  you have to write down for an agent that you'd normally just "know"?_
