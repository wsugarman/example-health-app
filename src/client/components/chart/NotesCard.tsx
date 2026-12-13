import type { NoteItem } from "../../../shared/types";
import { formatDate } from "../../format";
import { Card } from "./Card";

export function NotesCard({ notes }: { notes: NoteItem[] }) {
  return (
    <Card title="Clinical notes" badge={notes.length} className="card-wide">
      {notes.length === 0 ? (
        <p className="muted">No clinical notes.</p>
      ) : (
        notes.map((note) => (
          <details key={note.id} className="note">
            <summary>
              <strong>{note.title}</strong>
              <span className="muted">
                {" "}
                · {note.type} · {formatDate(note.date)}
                {note.author && ` · ${note.author}`}
              </span>
            </summary>
            <pre className="note-text">{note.text}</pre>
          </details>
        ))
      )}
    </Card>
  );
}
