import { useEffect, useRef, useState } from "react";
import type { Reminder } from "../../data/models.ts";
import { readStored, writeStored, writeStoredBatch, STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { dateKey, fromDateKey } from "../../domain/dates.ts";
import { completeReminder } from "./completion.ts";
import { BookHeart, Check, Pencil, Plus, X } from "lucide-react";
import "./Reminders.css";

const STORAGE_KEY = STORAGE_KEYS.reminders;
const COMPLETED_EVENT = "hgo-reminder-handled";
const readReminders = () => readStored(STORAGE_KEY);

function formatDate(value: string): string {
  return fromDateKey(value)?.toLocaleDateString("en-CA", {
    month: "short", day: "numeric", year: "numeric"
  }) ?? value;
}

export default function Reminders() {
  const reminders = useStoredValue(STORAGE_KEY);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function commitReminders(update: (previous: Reminder[]) => Reminder[]): boolean {
    return writeStored(STORAGE_KEY, update(readReminders()));
  }

  useEffect(() => {
    function reset() {
      setDraft("");
      setEditingId(null);
    }
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) reset();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("hgo-data-restored", reset);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hgo-data-restored", reset);
    };
  }, []);

  useEffect(() => {
    if (editingId) inputRef.current?.focus();
  }, [editingId]);

  function resetEditor() {
    setDraft("");
    setEditingId(null);
  }

  function saveReminder() {
    const text = draft.trim();
    if (!text) return;

    const saved = commitReminders(previous => editingId
      ? previous.map(reminder => reminder.id === editingId ? { ...reminder, text } : reminder)
      : [{ id: crypto.randomUUID(), text, done: false }, ...previous]
    );
    if (saved) resetEditor();
  }

  function editReminder(reminder: Reminder) {
    setDraft(reminder.text);
    setEditingId(reminder.id);
  }

  function toggleReminder(reminder: Reminder) {
    const planned = completeReminder(readReminders(), readStored(STORAGE_KEYS.moments), reminder.id, dateKey(new Date()));
    if (!planned) return;
    const saved = writeStoredBatch({
      [STORAGE_KEY]: planned.reminders,
      [STORAGE_KEYS.moments]: planned.moments
    });
    if (saved && planned.detail) {
      window.dispatchEvent(new CustomEvent(COMPLETED_EVENT, { detail: planned.detail }));
    }
  }

  function deleteReminder(id: string) {
    const saved = commitReminders(previous => previous.filter(reminder => reminder.id !== id));
    if (saved && editingId === id) resetEditor();
  }

  const pending = reminders.filter(reminder => !reminder.done);

  return (
    <section className="reminders" aria-labelledby="reminders-title">
      <div className="reminders-heading">
        <div className="reminders-heading-icon" aria-hidden="true"><BookHeart size={19} /></div>
        <div>
          <p className="reminders-eyebrow">working memory outsourcing</p>
          <h2 id="reminders-title">Remembermaxxing</h2>
        </div>
      </div>

      <form className="new-reminder" onSubmit={event => { event.preventDefault(); saveReminder(); }}>
        <div className="reminder-main-row">
          <input
            ref={inputRef}
            aria-label={editingId ? "Edit reminder" : "New reminder"}
            placeholder="e.g. schedule next crashout"
            value={draft}
            onChange={event => setDraft(event.target.value)}
          />
          <button type="submit" disabled={!draft.trim()}>
            <Plus size={17} aria-hidden="true" /> {editingId ? "Save" : "Lock In"}
          </button>
        </div>
      </form>

      {editingId && (
        <button type="button" className="cancel-reminder-edit" onClick={resetEditor}>
          Cancel editing
        </button>
      )}

      <div className="reminder-divider" aria-hidden="true" />

      {pending.length ? (
        <div className="reminder-list">
          {pending.map(reminder => (
            <div className="reminder-row" key={reminder.id}>
              <button
                type="button"
                className="reminder-circle"
                onClick={() => toggleReminder(reminder)}
                aria-label={`Mark ${reminder.text} as handled`}
              >
                <Check size={13} aria-hidden="true" />
              </button>

              <div className="reminder-text">
                {reminder.text}
                {reminder.date && <small>{formatDate(reminder.date)}</small>}
                {reminder.note && <small>{reminder.note}</small>}
              </div>

              <button type="button" className="reminder-icon-button" onClick={() => editReminder(reminder)}
                aria-label={`Edit ${reminder.text}`}>
                <Pencil size={15} aria-hidden="true" />
              </button>
              <button type="button" className="reminder-icon-button" onClick={() => deleteReminder(reminder.id)}
                aria-label={`Delete ${reminder.text}`}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="reminders-empty">
          <div className="reminders-empty-heart" aria-hidden="true">♡</div>
          <strong>chat we might be free</strong>
          <p>we are so back (temporarily)</p>
        </div>
      )}
    </section>
  );
}
