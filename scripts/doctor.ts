/**
 * `npm run doctor` — checks that this machine is ready for the lab and fixes what it can.
 *
 *   1. Node.js version
 *   2. GitHub Copilot CLI is installed (offers to install it with npm)
 *   3. Signed in to GitHub Copilot (offers to run `copilot login`)
 *
 * Flags:
 *   --yes, -y   answer "yes" to every prompt (for scripted setup; signing in still needs a terminal)
 *   --check     report only; never install or sign in. Exits 1 if anything is missing.
 */
import { spawnSync } from "node:child_process";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { createCopilotClient } from "../src/server/ai/copilotClient";

const MIN_NODE = [22, 12] as const;
// Global installs ignore the project's .npmrc.
const INSTALL_COMMAND = [
  "npm",
  "install",
  "-g",
  "--registry=https://packagefeedproxy.microsoft.io/npm/",
  "@github/copilot",
] as const;

const args = new Set(process.argv.slice(2));
const assumeYes = args.has("--yes") || args.has("-y");
const checkOnly = args.has("--check");
const isWindows = process.platform === "win32";

const ok = (message: string) => console.log(`  ✅ ${message}`);
const fail = (message: string) => console.log(`  ❌ ${message}`);
const hint = (message: string) => console.log(`     ${message}`);

async function confirm(
  question: string,
  options: { needsTerminal?: boolean } = {},
): Promise<boolean> {
  if (checkOnly) return false;
  if (options.needsTerminal && !stdin.isTTY) return false;
  if (assumeYes) return true;
  if (!stdin.isTTY) return false;
  const readline = createInterface({ input: stdin, output: stdout });
  const answer = (await readline.question(`  👉 ${question} [Y/n] `)).trim().toLowerCase();
  readline.close();
  return answer === "" || answer === "y" || answer === "yes";
}

function run(command: string, commandArgs: readonly string[], inherit = false) {
  return spawnSync(command, commandArgs, {
    encoding: "utf8",
    stdio: inherit ? "inherit" : "pipe",
    // npm and copilot are .cmd shims on Windows, which need a shell to run.
    shell: isWindows,
  });
}

function checkNode(): boolean {
  const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
  if (major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1])) {
    ok(`Node.js ${process.versions.node}`);
    return true;
  }
  fail(`Node.js ${process.versions.node} is too old (need ${MIN_NODE.join(".")} or newer)`);
  hint("Install the current LTS from https://nodejs.org and run this again.");
  return false;
}

function copilotCliVersion(): string | undefined {
  const result = run("copilot", ["--version"]);
  return result.status === 0 ? result.stdout.trim().split("\n")[0] : undefined;
}

async function checkCopilotCli(): Promise<boolean> {
  const version = copilotCliVersion();
  if (version) {
    ok(`GitHub Copilot CLI installed (${version})`);
    return true;
  }
  fail("GitHub Copilot CLI is not installed");
  if (await confirm(`Install it now with "${INSTALL_COMMAND.join(" ")}"?`)) {
    const [command, ...commandArgs] = INSTALL_COMMAND;
    run(command, commandArgs, true);
    const installed = copilotCliVersion();
    if (installed) {
      ok(`GitHub Copilot CLI installed (${installed})`);
      return true;
    }
    fail("The install did not succeed.");
  }
  hint(`Install it with: ${INSTALL_COMMAND.join(" ")}`);
  hint(
    isWindows
      ? "Or: winget install GitHub.Copilot"
      : "Or: curl -fsSL https://gh.io/copilot-install | bash   (macOS: brew install --cask copilot-cli)",
  );
  hint("Docs: https://docs.github.com/copilot/how-tos/copilot-cli");
  return false;
}

async function copilotAuthStatus() {
  const client = createCopilotClient();
  try {
    await client.start();
    return await client.getAuthStatus();
  } finally {
    await client.stop().catch(() => undefined);
  }
}

function describeAuth(authType: string | undefined): string {
  const sources: Record<string, string> = {
    user: "copilot login",
    env: "token from environment variable",
    "gh-cli": "GitHub CLI",
  };
  return authType && sources[authType] ? ` (via ${sources[authType]})` : "";
}

async function checkSignIn(cliInstalled: boolean): Promise<boolean> {
  let status;
  try {
    status = await copilotAuthStatus();
  } catch (error) {
    fail(
      `Could not start the Copilot runtime: ${error instanceof Error ? error.message : String(error)}`,
    );
    hint('Try "npm install" again, then re-run "npm run doctor".');
    return false;
  }
  if (status.isAuthenticated) {
    ok(
      `Signed in to GitHub Copilot as ${status.login ?? "unknown"}${describeAuth(status.authType)}`,
    );
    if (process.env.CODESPACES === "true" && status.authType === "env") {
      hint('In Codespaces, run "copilot login" once so Copilot uses your own account instead of');
      hint("the codespace's built-in token.");
    }
    return true;
  }

  fail(`Not signed in to GitHub Copilot${status.statusMessage ? `: ${status.statusMessage}` : ""}`);
  // Signing in is interactive (browser or device code), so only offer it in a terminal.
  if (
    cliInstalled &&
    (await confirm('Sign in now with "copilot login"?', { needsTerminal: true }))
  ) {
    run("copilot", ["login"], true);
    const after = await copilotAuthStatus().catch(() => undefined);
    if (after?.isAuthenticated) {
      ok(`Signed in to GitHub Copilot as ${after.login ?? "unknown"}`);
      return true;
    }
  }
  hint('Run "copilot login" and follow the prompts, then run "npm run doctor" again.');
  hint(
    "You need a GitHub account with a Copilot license. Tokens in COPILOT_GITHUB_TOKEN, GH_TOKEN, or",
  );
  hint('GITHUB_TOKEN take priority over "copilot login" (classic ghp_ tokens are not supported).');
  return false;
}

console.log("\n🩺 Example Health · environment doctor\n");
const nodeReady = checkNode();
const cliReady = await checkCopilotCli();
const signedIn = await checkSignIn(cliReady);

console.log("");
if (nodeReady && cliReady && signedIn) {
  console.log('🎉 All set! Start the app with "npm run dev" and open http://localhost:3000');
  console.log(
    '   Then try the lab: open LAB.md, or run "copilot" in this folder to start pairing with Copilot.\n',
  );
} else {
  console.log("⚠️  Some checks failed — see the hints above.");
  if (!signedIn)
    console.log('   Until you sign in, "npm run dev" runs the app in demo mode (no AI).');
  if (!cliReady) console.log("   You'll need the Copilot CLI for the lab exercises.");
  console.log("");
  process.exitCode = 1;
}
