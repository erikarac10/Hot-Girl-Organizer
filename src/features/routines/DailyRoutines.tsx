import { useEffect, useMemo, useState } from "react";
import type { Routine } from "../../data/models.ts";
import { readStored, writeStored, STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { dateKey } from "../../domain/dates.ts";
import Modal from "../../components/ui/Modal";
import { activeOn, defaultRoutines, upgradeRoutines } from "./library.ts";
import { Check, Heart } from "lucide-react";
import "./DailyRoutines.css";

type DailyRoutinesProps = { selectedDate: Date };
type RoutineChanges = Partial<Pick<Routine, "title" | "emoji">>;

const STORAGE_KEY = STORAGE_KEYS.routines;
const DEFAULT_ROUTINES = defaultRoutines(dateKey(new Date()));

function loadRoutines(): Routine[] {
  return upgradeRoutines(readStored(STORAGE_KEY, DEFAULT_ROUTINES), dateKey(new Date()));
}

export default function DailyRoutines({ selectedDate }: DailyRoutinesProps) {
  const savedRoutines = useStoredValue(STORAGE_KEY, DEFAULT_ROUTINES);
  const routines = useMemo(() => upgradeRoutines(savedRoutines, dateKey(new Date())), [savedRoutines]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<Routine[]>([]);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const selectedKey = dateKey(selectedDate);
  const todayKey = dateKey(new Date());

  const visibleRoutines = routines.filter(routine => activeOn(routine, selectedKey));
  const editableRoutines = draft.filter(routine => activeOn(routine, todayKey));
  const hasEmptyTitle = editableRoutines.some(routine => !routine.title.trim());

  function commitRoutines(next: Routine[]): boolean {
    return writeStored(STORAGE_KEY, next);
  }

  useEffect(() => {
    function closeStaleDraft() {
      setEditorOpen(false);
      setPendingDelete(null);
    }
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) closeStaleDraft();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("hgo-data-restored", closeStaleDraft);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hgo-data-restored", closeStaleDraft);
    };
  }, []);

  function toggleRoutine(routine: Routine) {
    const previous = loadRoutines();
    const latest = previous.find(item => item.id === routine.id);
    if (!latest) return;
    const checked = latest.completed.includes(selectedKey);
    const completed = checked
      ? latest.completed.filter(day => day !== selectedKey)
      : [...latest.completed, selectedKey];

    const saved = commitRoutines(previous.map(item =>
      item.id === routine.id ? { ...item, completed } : item
    ));
    if (!saved) return;

    if (!checked) {
      window.dispatchEvent(new CustomEvent("hgo-routine-checked", {
        detail: { title: latest.title, date: selectedKey, completed }
      }));
    }
  }

  function openEditor() {
    setDraft(routines.map(routine => ({ ...routine, completed: [...routine.completed] })));
    setPendingDelete(null);
    setEditorOpen(true);
  }

  function closeEditor() {
    setPendingDelete(null);
    setEditorOpen(false);
  }

  function editRoutine(id: string, changes: RoutineChanges) {
    setDraft(previous => previous.map(routine =>
      routine.id === id ? { ...routine, ...changes } : routine
    ));
  }

  function addRoutine() {
    setDraft(previous => [...previous, {
      id: crypto.randomUUID(),
      title: "",
      emoji: "✿",
      completed: [],
      addedOn: todayKey
    }]);
    setPendingDelete(null);
  }

  function removeRoutine(id: string) {
    const isSaved = routines.some(routine => routine.id === id);
    setDraft(previous => isSaved
      ? previous.map(routine => routine.id === id
          ? { ...routine, removedOn: todayKey }
          : routine)
      : previous.filter(routine => routine.id !== id)
    );
    setPendingDelete(null);
  }

  function saveEditor() {
    if (hasEmptyTitle) return;
    const saved = commitRoutines(draft.map(routine => ({
      ...routine,
      title: routine.title.trim(),
      emoji: routine.emoji.trim() || "✿"
    })));
    if (saved) closeEditor();
  }

  return (
    <section className="daily-routines" aria-labelledby="daily-routines-title">
      <div className="routines-header">
        <div>
          <p className="dailyroutines-eyebrow">mewing maintenance</p>
          <h2 id="daily-routines-title">Daily RoutineMaxxing <span>♡</span></h2>
        </div>
        <div className="routines-header-icon" aria-hidden="true">
          <Heart size={19} />
        </div>
      </div>

      <div className="routines-list">
        {visibleRoutines.map(routine => {
          const checked = routine.completed.includes(selectedKey);
          return (
            <div className="routine-row" key={routine.id}>
              <span className="routine-emoji" aria-hidden="true">{routine.emoji}</span>
              <span className="routine-title">{routine.title}</span>
              <button
                type="button"
                className={`routine-check${checked ? " checked" : ""}`}
                onClick={() => toggleRoutine(routine)}
                aria-label={`${checked ? "Uncheck" : "Check"} ${routine.title}`}
                aria-pressed={checked}
              >
                {checked && <Check size={16} aria-hidden="true" />}
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="routines-add"
        onClick={openEditor}
      >
        ✎ Glaze my routine
      </button>

      {editorOpen && (
        <Modal className="routine-modal" backdropClassName="routine-modal-backdrop" titleId="routine-modal-title" onClose={closeEditor}>
            <div className="routine-modal-header">
              <div>
                <h2 id="routine-modal-title">Glaze My Routine ♡</h2>
                <p>girlhood is a full-time LARP</p>
              </div>
            </div>

            <div className="routine-modal-list">
              {editableRoutines.map(routine => (
                <div className="routine-modal-row" key={routine.id}>
                  <input
                    className="routine-modal-emoji"
                    value={routine.emoji}
                    maxLength={8}
                    aria-label={`Icon for ${routine.title || "new routine"}`}
                    onChange={event => editRoutine(routine.id, { emoji: event.target.value })}
                  />
                  <input
                    className="routine-modal-name"
                    value={routine.title}
                    placeholder="Name your routine..."
                    aria-label="Routine name"
                    onChange={event => editRoutine(routine.id, { title: event.target.value })}
                  />

                  {pendingDelete === routine.id ? (
                    <div className="routine-delete-confirm">
                      <button
                        type="button"
                        className="routine-yeet"
                        onClick={() => removeRoutine(routine.id)}
                        aria-label={`Confirm removal of ${routine.title || "new routine"}`}
                      >
                        Yeet
                      </button>
                      <button
                        type="button"
                        className="routine-yeet-cancel"
                        onClick={() => setPendingDelete(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="routine-modal-delete"
                      onClick={() => setPendingDelete(routine.id)}
                      aria-label={`Remove ${routine.title || "new routine"}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button type="button" className="routine-modal-add" onClick={addRoutine}>
              + Add Tomfoolery
            </button>

            <div className="routine-modal-footer">
              <button type="button" className="routine-modal-cancel" onClick={closeEditor}>
                Nvm Gang
              </button>
              <button
                type="button"
                className="routine-modal-save"
                onClick={saveEditor}
                disabled={hasEmptyTitle}
              >
                We Ball ♡
              </button>
            </div>
        </Modal>
      )}
    </section>
  );
}
