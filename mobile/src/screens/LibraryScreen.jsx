import { useMemo, useState } from "react";
import { ChevronRight, Mic, Search } from "lucide-react";
import { formatDate, shortDuration } from "../format";

export default function LibraryScreen({ recordings, onOpen, onRecord }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return recordings;
    return recordings.filter((recording) => {
      const haystack = `${recording.title} ${recording.transcript}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [recordings, query]);

  const totalSeconds = recordings.reduce((sum, item) => sum + (item.durationSec || 0), 0);

  return (
    <div className="screen">
      <div className="stack" style={{ gap: 8 }}>
        <div className="eyebrow">Library</div>
        <h1 className="display small">Your recordings</h1>
        <p className="sub">
          {recordings.length === 0
            ? "Nothing yet."
            : `${recordings.length} ${recordings.length === 1 ? "recording" : "recordings"}${totalSeconds > 0 ? ` · ${shortDuration(totalSeconds)} of speech` : ""}`}
        </p>
      </div>

      {recordings.length > 0 && (
        <div className="search">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles and transcripts"
            aria-label="Search recordings"
            inputMode="search"
          />
        </div>
      )}

      {recordings.length === 0 ? (
        <div className="empty">
          Every recording you make shows up here, with its transcript and notes.
          <br />
          <button className="btn block" style={{ marginTop: 16 }} onClick={onRecord}>
            <Mic size={17} />
            Start a recording
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty">No recording matches “{query.trim()}”.</div>
      ) : (
        <div className="stack">
          {filtered.map((recording) => (
            <button key={recording.id} className="rec" onClick={() => onOpen(recording.id)}>
              <div className="grow">
                <div className="rec-title">{recording.title || "Untitled recording"}</div>
                <div className="rec-snippet">{recording.transcript}</div>
                <div className="rec-meta">
                  {formatDate(recording.createdAt)}
                  {recording.durationSec > 0 ? ` · ${shortDuration(recording.durationSec)}` : ""}
                  {recording.notes?.engine ? ` · ${recording.notes.engine.startsWith("cloud") ? "cloud notes" : "on-device notes"}` : ""}
                </div>
              </div>
              <ChevronRight size={18} color="var(--ovio-text-3)" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
