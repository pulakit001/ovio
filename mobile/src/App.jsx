import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Mic, Settings2 } from "lucide-react";
import { applyTheme } from "./tokens";
import { useSettings } from "./settings";
import { clearRecordings, listRecordings } from "./db";
import RecordScreen from "./screens/RecordScreen";
import LibraryScreen from "./screens/LibraryScreen";
import SettingsScreen from "./screens/SettingsScreen";
import RecordingSheet from "./screens/RecordingSheet";
import { prepareNotesModel } from "./engine/notes";

const TABS = [
  { id: "record", label: "Record", Icon: Mic },
  { id: "library", label: "Library", Icon: BookOpen },
  { id: "settings", label: "Settings", Icon: Settings2 },
];

export default function App() {
  const { settings, update } = useSettings();
  const [tab, setTab] = useState("record");
  const [recordings, setRecordings] = useState([]);
  const [openId, setOpenId] = useState(null);

  // Theme is applied during render so the same pass already uses the palette.
  useMemo(() => applyTheme(settings.theme), [settings.theme]);

  const refresh = useCallback(async () => {
    try {
      setRecordings(await listRecordings());
    } catch (error) {
      console.warn("[ovio-mobile] could not read recordings:", error?.message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // The notes model ships inside the app. Unpack it once in the background,
  // so the first recording never waits for it.
  useEffect(() => {
    prepareNotesModel();
  }, []);

  const handleSaved = useCallback(
    async (id) => {
      await refresh();
      setOpenId(id);
    },
    [refresh]
  );

  const handleDeleted = useCallback(async () => {
    setOpenId(null);
    await refresh();
  }, [refresh]);

  const opened = recordings.find((item) => item.id === openId) || null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <rect x="2" y="7" width="2.4" height="6" rx="1.2" fill="currentColor" />
            <rect x="6.2" y="3.6" width="2.4" height="12.8" rx="1.2" fill="currentColor" />
            <rect x="10.4" y="6" width="2.4" height="8" rx="1.2" fill="var(--ovio-accent)" />
            <rect x="14.6" y="8.4" width="2.4" height="3.2" rx="1.2" fill="currentColor" />
          </svg>
          Ovio
        </div>
        <span className="brand-note">Mobile</span>
      </header>

      <main className="app-main">
        {/* The recorder stays mounted, so a running session survives a look at
            the library or settings. */}
        <div style={{ display: tab === "record" ? "block" : "none", minHeight: "100%" }}>
          <RecordScreen
            lang={settings.lang}
            speechModelId={settings.speechModelId}
            notesProvider={settings.notesProvider}
            apiKey={settings.apiKey}
            cloudModel={settings.cloudModel}
            notesDepth={settings.notesDepth}
            onSaved={handleSaved}
            onOpenSettings={() => setTab("settings")}
          />
        </div>

        {tab === "library" && (
          <LibraryScreen
            recordings={recordings}
            onOpen={setOpenId}
            onRecord={() => setTab("record")}
          />
        )}

        {tab === "settings" && (
          <SettingsScreen
            settings={settings}
            update={update}
            count={recordings.length}
            onClearAll={async () => {
              await clearRecordings();
              await refresh();
            }}
          />
        )}
      </main>

      <nav className="tabbar" aria-label="Main">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`tab${tab === id ? " active" : ""}`}
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
          >
            <Icon size={21} strokeWidth={1.9} />
            {label}
          </button>
        ))}
      </nav>

      {opened && (
        <RecordingSheet
          recording={opened}
          notesProvider={settings.notesProvider}
          apiKey={settings.apiKey}
          cloudModel={settings.cloudModel}
          notesDepth={settings.notesDepth}
          onClose={() => setOpenId(null)}
          onChanged={async () => {
            await refresh();
          }}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
