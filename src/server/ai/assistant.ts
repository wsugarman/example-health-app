import type { AssistantProvider, AssistantStatus, ChatStreamEvent } from "../../shared/types";
import type { PatientRecord } from "../fhir/patientRecord";

export interface ChatTurn {
  /** Client-generated id that groups follow-up questions into one conversation. */
  conversationId: string;
  record: PatientRecord;
  message: string;
  /** Aborted when the user cancels or closes the browser tab. */
  signal: AbortSignal;
}

export type ChatEventSink = (event: Exclude<ChatStreamEvent, { type: "done" }>) => void;

/** Something that can answer questions about a patient's chart. */
export interface ChatAssistant {
  readonly provider: AssistantProvider;
  status(): AssistantStatus;
  /** Answers one user message, streaming events to `emit`. Resolves when the answer is complete. */
  chat(turn: ChatTurn, emit: ChatEventSink): Promise<void>;
  /** Forgets a conversation and releases its resources. */
  endConversation(conversationId: string): Promise<void>;
  dispose(): Promise<void>;
}
