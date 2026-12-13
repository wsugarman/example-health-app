import os from "node:os";
import path from "node:path";
import { CopilotClient } from "@github/copilot-sdk";

/**
 * Creates a Copilot SDK client configured for this app. Used by the server and by
 * `npm run doctor`, so both check Copilot the same way.
 */
export function createCopilotClient(): CopilotClient {
  // Always use the runtime bundled with the SDK so the protocol versions match, even if
  // another tool has set COPILOT_CLI_PATH to a different Copilot installation.
  const env = { ...process.env };
  delete env.COPILOT_CLI_PATH;

  return new CopilotClient({
    // "empty" mode turns off CLI conveniences (repository instructions, memory, MCP servers,
    // built-in coding tools) that are unsafe or irrelevant for a multi-user web app.
    mode: "empty",
    // Share sign-in state with the Copilot CLI (`copilot login`).
    baseDirectory: process.env.COPILOT_HOME ?? path.join(os.homedir(), ".copilot"),
    env,
    logLevel: "error",
  });
}
