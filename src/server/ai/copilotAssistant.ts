import {
  ToolSet,
  defineTool,
  type CopilotClient,
  type CopilotSession,
  type PermissionHandler,
} from "@github/copilot-sdk";
import type { AssistantStatus } from "../../shared/types";
import type { PatientRecord } from "../fhir/patientRecord";
import type { ChatAssistant, ChatEventSink, ChatTurn } from "./assistant";
import { chartTools, findChartTool } from "./chartTools";
import { createCopilotClient } from "./copilotClient";
import { buildSystemPrompt } from "./systemPrompt";

export interface CopilotAssistantOptions {
  /** Model id to request, for example "gpt-5". Omit to use the account's default model. */
  model?: string;
  /** Conversations idle longer than this are closed and deleted. Defaults to 30 minutes. */
  idleTimeoutMs?: number;
  /** Maximum time to wait for one answer. Defaults to 2 minutes. */
  responseTimeoutMs?: number;
  now?: () => Date;
}

interface Conversation {
  session: CopilotSession;
  patientId: string;
  lastUsed: number;
  busy: boolean;
}

const chartToolNames = new Set(chartTools.map((tool) => tool.name));

/** Tags this app's Copilot sessions so leftovers can be found and deleted. */
const CLIENT_NAME = "example-health";

/**
 * Defense in depth: even though sessions only expose chart tools, reject any permission
 * request that is not one of our read-only chart tools (shell, file writes, URLs, ...).
 */
export const allowChartToolsOnly: PermissionHandler = (request) =>
  request.kind === "custom-tool" && chartToolNames.has(request.toolName)
    ? { kind: "approve-once" }
    : { kind: "reject", feedback: "Only the read-only chart tools are available in this app." };

/**
 * Answers chart questions with GitHub Copilot via the Copilot SDK.
 *
 * The SDK runs the Copilot runtime (the engine behind the Copilot CLI) as a child process
 * and talks to it over JSON-RPC. Each chat conversation is one Copilot session that can
 * only use the chart tools for the selected patient.
 */
export class CopilotAssistant implements ChatAssistant {
  readonly provider = "copilot" as const;

  private readonly client: CopilotClient;
  private readonly detail: string;
  private readonly options: CopilotAssistantOptions;
  private readonly conversations = new Map<string, Promise<Conversation>>();
  private readonly sweepTimer: NodeJS.Timeout;

  private constructor(client: CopilotClient, detail: string, options: CopilotAssistantOptions) {
    this.client = client;
    this.detail = detail;
    this.options = options;
    this.sweepTimer = setInterval(() => void this.closeIdleConversations(), 60_000);
    this.sweepTimer.unref();
  }

  /** Starts the Copilot runtime and verifies the user is signed in. Throws if Copilot is unavailable. */
  static async start(options: CopilotAssistantOptions = {}): Promise<CopilotAssistant> {
    const client = createCopilotClient();
    try {
      await client.start();
      const auth = await client.getAuthStatus();
      if (!auth.isAuthenticated) {
        throw new Error(auth.statusMessage ?? "Not signed in to GitHub Copilot.");
      }
      const detail = `Signed in as ${auth.login ?? "unknown user"}${options.model ? ` · ${options.model}` : ""}`;
      await deleteAbandonedSessions(client);
      return new CopilotAssistant(client, detail, options);
    } catch (error) {
      await client.stop().catch(() => undefined);
      throw error;
    }
  }

  status(): AssistantStatus {
    return { provider: this.provider, detail: this.detail, model: this.options.model };
  }

  async chat(
    { conversationId, record, message, signal }: ChatTurn,
    emit: ChatEventSink,
  ): Promise<void> {
    const conversation = await this.getConversation(conversationId, record);
    // The user may have stopped or left while the session was being created.
    if (signal.aborted) return;
    if (conversation.busy) {
      throw new Error("Copilot is still answering the previous question in this conversation.");
    }
    conversation.busy = true;
    const { session } = conversation;

    const unsubscribe = session.on((event) => {
      if (event.agentId) return;
      switch (event.type) {
        case "assistant.message_delta":
          emit({ type: "delta", messageId: event.data.messageId, text: event.data.deltaContent });
          break;
        case "assistant.message":
          if (event.data.content) {
            emit({ type: "message", messageId: event.data.messageId, text: event.data.content });
          }
          break;
        case "tool.execution_start":
          emit({
            type: "tool",
            name: event.data.toolName,
            label:
              findChartTool(event.data.toolName)?.activityLabel ?? `Using ${event.data.toolName}`,
          });
          break;
      }
    });
    const abort = () => void session.abort().catch(() => undefined);
    signal.addEventListener("abort", abort, { once: true });

    try {
      await session.sendAndWait({ prompt: message }, this.options.responseTimeoutMs ?? 120_000);
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      signal.removeEventListener("abort", abort);
      unsubscribe();
      conversation.busy = false;
      conversation.lastUsed = Date.now();
    }
  }

  async endConversation(conversationId: string): Promise<void> {
    const pending = this.conversations.get(conversationId);
    if (!pending) return;
    this.conversations.delete(conversationId);
    const conversation = await pending.catch(() => undefined);
    if (!conversation) return;
    // Delete the session so chart data doesn't linger in the local Copilot session history.
    await conversation.session.disconnect().catch(() => undefined);
    await this.client.deleteSession(conversation.session.sessionId).catch(() => undefined);
  }

  async dispose(): Promise<void> {
    clearInterval(this.sweepTimer);
    await Promise.all([...this.conversations.keys()].map((id) => this.endConversation(id)));
    await this.client.stop();
  }

  private async getConversation(
    conversationId: string,
    record: PatientRecord,
  ): Promise<Conversation> {
    const existing = this.conversations.get(conversationId);
    if (existing) {
      const conversation = await existing;
      if (conversation.patientId === record.patient.id) return conversation;
      await this.endConversation(conversationId);
    }
    const created = this.createConversation(record);
    this.conversations.set(conversationId, created);
    created.catch(() => this.conversations.delete(conversationId));
    return created;
  }

  private async createConversation(record: PatientRecord): Promise<Conversation> {
    const today = this.options.now?.() ?? new Date();
    const session = await this.client.createSession({
      clientName: CLIENT_NAME,
      model: this.options.model,
      streaming: true,
      systemMessage: { mode: "replace", content: buildSystemPrompt(record, today) },
      // Each tool handler is bound to this patient's record, so the model can only read this chart.
      tools: chartTools.map((tool) =>
        defineTool(tool.name, {
          description: tool.description,
          parameters: tool.parameters,
          skipPermission: true,
          handler: (args) => tool.run(record, args, { today }),
        }),
      ),
      availableTools: new ToolSet().addCustom("*"),
      onPermissionRequest: allowChartToolsOnly,
    });
    return { session, patientId: record.patient.id ?? "", lastUsed: Date.now(), busy: false };
  }

  private async closeIdleConversations(): Promise<void> {
    const cutoff = Date.now() - (this.options.idleTimeoutMs ?? 30 * 60_000);
    for (const [id, pending] of this.conversations) {
      const conversation = await pending.catch(() => undefined);
      if (conversation && !conversation.busy && conversation.lastUsed < cutoff) {
        await this.endConversation(id);
      }
    }
  }
}

/**
 * Chat transcripts contain chart data. Conversations are normally deleted when they end, but a
 * crash or a hot-reload restart can leave some behind in the local Copilot session history.
 */
async function deleteAbandonedSessions(client: CopilotClient): Promise<void> {
  try {
    const sessions = await client.listSessions();
    for (const session of sessions) {
      if (session.clientName === CLIENT_NAME) {
        await client.deleteSession(session.sessionId).catch(() => undefined);
      }
    }
  } catch {
    // Cleanup is best-effort; never block startup on it.
  }
}
