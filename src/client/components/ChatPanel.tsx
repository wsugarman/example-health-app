import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Markdown from "react-markdown";
import type { AssistantStatus, PatientDemographics } from "../../shared/types";
import { endConversation, streamChat } from "../api";

interface UserTurn {
  role: "user";
  id: string;
  text: string;
}

interface AssistantTurn {
  role: "assistant";
  id: string;
  /** One entry per assistant message; a single answer can span several messages around tool calls. */
  parts: { messageId: string; text: string }[];
  /** Labels of the chart tools the assistant used, for example "Reviewing medications". */
  activity: string[];
  error?: string;
  done: boolean;
}

type Turn = UserTurn | AssistantTurn;

export const SUGGESTED_QUESTIONS = [
  "Summarize this patient for a busy clinician.",
  "Are there any medication safety concerns?",
  "Which lab results are abnormal, and how are they trending?",
  "What happened at the most recent visit?",
];

interface ChatPanelProps {
  patient: PatientDemographics;
  assistant?: AssistantStatus;
}

export function ChatPanel({ patient, assistant }: ChatPanelProps) {
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstName = patient.name.split(" ")[0] ?? patient.name;

  // Release the server-side conversation when the user starts over or switches patients.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      void endConversation(conversationId).catch(() => undefined);
    },
    [conversationId],
  );

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [turns]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;

    const turnId = crypto.randomUUID();
    setTurns((current) => [
      ...current,
      { role: "user", id: crypto.randomUUID(), text: message },
      { role: "assistant", id: turnId, parts: [], activity: [], done: false },
    ]);
    setInput("");
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const update = (change: (turn: AssistantTurn) => AssistantTurn) =>
      setTurns((current) =>
        current.map((turn) =>
          turn.id === turnId && turn.role === "assistant" ? change(turn) : turn,
        ),
      );

    try {
      for await (const event of streamChat(
        patient.id,
        { message, conversationId },
        controller.signal,
      )) {
        if (event.type === "delta" || event.type === "message") {
          update((turn) => ({
            ...turn,
            parts: upsertPart(turn.parts, event.messageId, (previous) =>
              event.type === "delta" ? previous + event.text : event.text,
            ),
          }));
        } else if (event.type === "tool") {
          update((turn) =>
            turn.activity.includes(event.label)
              ? turn
              : { ...turn, activity: [...turn.activity, event.label] },
          );
        } else if (event.type === "error") {
          update((turn) => ({ ...turn, error: event.message }));
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        update((turn) => ({
          ...turn,
          error: error instanceof Error ? error.message : String(error),
        }));
      }
    } finally {
      update((turn) => ({ ...turn, done: true }));
      setBusy(false);
      abortRef.current = null;
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send(input);
    }
  }

  function startOver() {
    abortRef.current?.abort();
    setTurns([]);
    setConversationId(crypto.randomUUID());
  }

  const isDemo = assistant?.provider === "demo";

  return (
    <aside className="chat-panel" aria-label="Chart assistant">
      <header className="chat-header">
        <div>
          <h2>{isDemo ? "Chart assistant (demo)" : "Ask Copilot"}</h2>
          <p>
            About <span className="patient-name">{patient.name}</span>&apos;s chart
          </p>
        </div>
        <button
          type="button"
          className="button-secondary"
          onClick={startOver}
          disabled={turns.length === 0}
        >
          New conversation
        </button>
      </header>

      <div className="chat-messages" ref={scrollRef} aria-live="polite">
        {turns.length === 0 ? (
          <div className="chat-empty">
            <p>
              Ask a question about {firstName}. The assistant reads the chart using read-only tools
              and cites what it finds.
            </p>
            <div className="suggestions">
              {SUGGESTED_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="suggestion"
                  onClick={() => void send(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) =>
            turn.role === "user" ? (
              <div key={turn.id} className="message message-user">
                {turn.text}
              </div>
            ) : (
              <AssistantMessage key={turn.id} turn={turn} />
            ),
          )
        )}
      </div>

      <form className="chat-input" onSubmit={onSubmit}>
        <label htmlFor="chat-input" className="visually-hidden">
          Ask about {firstName}&apos;s chart
        </label>
        <textarea
          id="chat-input"
          value={input}
          rows={2}
          placeholder={`Ask about ${firstName}'s chart…`}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {busy ? (
          <button
            type="button"
            className="button-secondary"
            onClick={() => abortRef.current?.abort()}
          >
            Stop
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()}>
            Send
          </button>
        )}
      </form>
      <p className="chat-disclaimer">
        AI answers can be wrong — verify against the chart. All data is synthetic.
      </p>
    </aside>
  );
}

function AssistantMessage({ turn }: { turn: AssistantTurn }) {
  const text = turn.parts.map((part) => part.text).join("\n\n");
  return (
    <div className="message message-assistant">
      {turn.activity.length > 0 && (
        <ul className="activity" aria-label="Chart tools used">
          {turn.activity.map((label) => (
            <li key={label}>🔎 {label}</li>
          ))}
        </ul>
      )}
      {text ? (
        <div className="markdown">
          {/* Images are dropped because loading one sends a request to any URL the model writes,
              which prompt injection could use to leak chart data. */}
          <Markdown disallowedElements={["img"]}>{text}</Markdown>
        </div>
      ) : (
        !turn.done && !turn.error && <p className="thinking">Thinking…</p>
      )}
      {turn.error && (
        <p className="message-error" role="alert">
          {turn.error}
        </p>
      )}
    </div>
  );
}

function upsertPart(
  parts: AssistantTurn["parts"],
  messageId: string,
  change: (previous: string) => string,
): AssistantTurn["parts"] {
  const index = parts.findIndex((part) => part.messageId === messageId);
  if (index === -1) return [...parts, { messageId, text: change("") }];
  return parts.map((part, i) => (i === index ? { ...part, text: change(part.text) } : part));
}
