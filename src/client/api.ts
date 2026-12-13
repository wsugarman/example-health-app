import type {
  AssistantStatus,
  ChatRequest,
  ChatStreamEvent,
  PatientChart,
  PatientSummary,
} from "../shared/types";

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as T;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

export const fetchPatients = () => getJson<PatientSummary[]>("/api/patients");

export const fetchPatientChart = (id: string) =>
  getJson<PatientChart>(`/api/patients/${encodeURIComponent(id)}`);

export const fetchAssistantStatus = () => getJson<AssistantStatus>("/api/assistant");

export async function endConversation(conversationId: string): Promise<void> {
  await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, { method: "DELETE" });
}

/** Sends a chat message and yields the server-sent events of the streamed answer. */
export async function* streamChat(
  patientId: string,
  request: ChatRequest,
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const response = await fetch(`/api/patients/${encodeURIComponent(patientId)}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok || !response.body) throw new Error(await errorMessage(response));

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      for (const line of block.split("\n")) {
        if (line.startsWith("data: ")) yield JSON.parse(line.slice(6)) as ChatStreamEvent;
      }
    }
  }
}
