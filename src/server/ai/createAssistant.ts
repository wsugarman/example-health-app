import type { ChatAssistant } from "./assistant";
import { CopilotAssistant } from "./copilotAssistant";
import { DemoAssistant } from "./demoAssistant";

export type AssistantSetting = "auto" | "copilot" | "demo";

export interface CreateAssistantOptions {
  /** Value of ASSISTANT_PROVIDER. Defaults to "auto". */
  setting?: string;
  /** Value of COPILOT_MODEL. */
  model?: string;
  log?: (message: string) => void;
}

/**
 * Picks the chat assistant:
 * - "copilot": GitHub Copilot via the Copilot SDK (fails if unavailable)
 * - "demo":    offline keyword rules, no AI
 * - "auto":    Copilot when signed in, otherwise demo mode
 */
export async function createAssistant(
  options: CreateAssistantOptions = {},
): Promise<ChatAssistant> {
  const setting = (options.setting?.trim() || "auto").toLowerCase();
  if (setting !== "auto" && setting !== "copilot" && setting !== "demo") {
    throw new Error(
      `ASSISTANT_PROVIDER must be "auto", "copilot", or "demo" (got "${options.setting}")`,
    );
  }
  if (setting === "demo") {
    return new DemoAssistant({ reason: "Demo mode (ASSISTANT_PROVIDER=demo)", chunkDelayMs: 12 });
  }

  try {
    return await CopilotAssistant.start({ model: options.model?.trim() || undefined });
  } catch (error) {
    if (setting === "copilot") throw error;
    const reason = error instanceof Error ? error.message : String(error);
    options.log?.(`GitHub Copilot is unavailable, using demo mode instead. Reason: ${reason}`);
    options.log?.('Run "npm run doctor" to install and sign in to the Copilot CLI.');
    return new DemoAssistant({
      reason: `Demo mode — Copilot unavailable: ${reason}`,
      chunkDelayMs: 12,
    });
  }
}
