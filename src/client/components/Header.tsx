import type { AssistantStatus } from "../../shared/types";

export function Header({ assistant }: { assistant?: AssistantStatus }) {
  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          🩺
        </span>
        <div>
          <h1>Example Health</h1>
          <p>AI-first electronic health record</p>
        </div>
      </div>
      {assistant && (
        <div
          className={`assistant-badge assistant-badge-${assistant.provider}`}
          title={assistant.detail}
          role="status"
        >
          <span className="dot" aria-hidden="true" />
          {assistant.provider === "copilot"
            ? "GitHub Copilot connected"
            : "Demo mode — Copilot not connected"}
        </div>
      )}
    </header>
  );
}
