/**
 * `npm run setup:code-review` — turns on automatic GitHub Copilot code review for pull requests
 * targeting the default branch, using a repository ruleset.
 *
 * Requires the GitHub CLI (`gh`) signed in as a repository admin.
 * https://docs.github.com/copilot/how-tos/copilot-on-github/set-up-copilot/configure-code-review
 *
 * Flags:
 *   --repo owner/name   target repository (defaults to the current directory's GitHub repo)
 *   --dry-run           print the ruleset instead of applying it
 */
import { spawnSync } from "node:child_process";

const RULESET_NAME = "Copilot code review";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const repoFlag = args.indexOf("--repo");
const isWindows = process.platform === "win32";

function gh(ghArgs: string[], input?: string): string {
  const result = spawnSync("gh", ghArgs, { encoding: "utf8", input, shell: isWindows });
  if (result.error) throw new Error('The GitHub CLI ("gh") is required: https://cli.github.com');
  if (result.status !== 0) throw new Error(result.stderr.trim() || `gh ${ghArgs.join(" ")} failed`);
  return result.stdout;
}

const ruleset = {
  name: RULESET_NAME,
  target: "branch",
  enforcement: "active",
  conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
  rules: [
    {
      type: "copilot_code_review",
      parameters: {
        // Review again whenever new commits are pushed to the pull request.
        review_on_push: true,
        // Also review drafts, so authors get early feedback.
        review_draft_pull_requests: true,
      },
    },
  ],
};

try {
  const repo =
    repoFlag !== -1 && args[repoFlag + 1]
      ? args[repoFlag + 1]
      : gh(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]).trim();

  if (dryRun) {
    console.log(`Would apply this ruleset to ${repo}:\n${JSON.stringify(ruleset, null, 2)}`);
    process.exit(0);
  }

  const existing = (
    JSON.parse(gh(["api", `repos/${repo}/rulesets`])) as { id: number; name: string }[]
  ).find((candidate) => candidate.name === RULESET_NAME);
  const body = JSON.stringify(ruleset);
  if (existing) {
    gh(["api", "--method", "PUT", `repos/${repo}/rulesets/${existing.id}`, "--input", "-"], body);
    console.log(`✅ Updated the "${RULESET_NAME}" ruleset on ${repo}.`);
  } else {
    gh(["api", "--method", "POST", `repos/${repo}/rulesets`, "--input", "-"], body);
    console.log(`✅ Created the "${RULESET_NAME}" ruleset on ${repo}.`);
  }
  console.log("   Copilot will now review every pull request to the default branch automatically.");
  console.log(
    "   To request a review on one pull request instead: gh pr edit <number> --add-reviewer @copilot",
  );
} catch (error) {
  console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
  console.error(
    "   You need admin access to the repository. You can also enable this in the web UI:",
  );
  console.error(
    '   Settings → Rules → Rulesets → New branch ruleset → "Automatically request Copilot code review".',
  );
  process.exitCode = 1;
}
