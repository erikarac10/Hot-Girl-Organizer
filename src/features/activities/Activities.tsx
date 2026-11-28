import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { Activity, Moment } from "../../data/models.ts";
import { readStored, writeStored, writeStoredBatch, STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { dateKey } from "../../domain/dates.ts";
import { mergeActivityLibrary } from "../../domain/activities.ts";
import Modal from "../../components/ui/Modal";
import { validMinutes, type Draft, type EditorMode } from "./editor.ts";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import "./Activities.css";

const ActivityPicker = lazy(() => import("./ActivityPicker"));
const ActivityEditor = lazy(() => import("./ActivityEditor"));

type Props = {
  selectedDate: Date;
};

const MOMENTS_KEY = STORAGE_KEYS.moments;
const ACTIVITIES_KEY = STORAGE_KEYS.activities;

const readMoments = () => readStored(MOMENTS_KEY);
const readActivities = () => mergeActivityLibrary(readStored(ACTIVITIES_KEY));

export default function Activities({ selectedDate }: Props) {
  const moments = useStoredValue(MOMENTS_KEY);
  const savedActivities = useStoredValue(ACTIVITIES_KEY);
  const activities = useMemo(() => mergeActivityLibrary(savedActivities), [savedActivities]);
  const [screen, setScreen] = useState<"pick" | "editor" | null>(null);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Moment | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const selectedKey = dateKey(selectedDate);
  const dayMoments = useMemo(
    () => moments.filter(moment => moment.date === selectedKey),
    [moments, selectedKey]
  );
  const filteredActivities = useMemo(
    () => activities.filter(activity =>
      !activity.hidden &&
      activity.name.toLowerCase().includes(search.trim().toLowerCase())
    ),
    [activities, search]
  );

  function commitMoments(update: (previous: Moment[]) => Moment[]): Moment[] | null {
    const previous = readMoments();
    return writeStored(MOMENTS_KEY, update(previous)) ? previous : null;
  }

  function commitActivities(update: (previous: Activity[]) => Activity[]): boolean {
    return writeStored(ACTIVITIES_KEY, update(readActivities()));
  }

  // Close drafts restored from another dataset before they can overwrite it.
  useEffect(() => {
    function restore() {
      setScreen(null);
      setDraft(null);
      setDeleteTarget(null);
    }
    function onStorage(event: StorageEvent) {
      if (event.key === MOMENTS_KEY || event.key === ACTIVITIES_KEY || event.key === null) restore();
    }
    window.addEventListener("hgo-data-restored", restore);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("hgo-data-restored", restore);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function openPicker() {
    setSearch("");
    setDraft(null);
    setScreen("pick");
  }

  function openEditor(mode: EditorMode, activity?: Activity, moment?: Moment) {
    setDraft({
      mode,
      activityId: moment?.activityId ?? activity?.id ?? null,
      momentId: moment?.id ?? null,
      name: moment?.text ?? activity?.name ?? "",
      emoji: moment?.emoji ?? activity?.emoji ?? "🌸",
      category: moment?.category ?? activity?.category ?? "Self-care",
      minutes: String(moment?.minutes ?? activity?.defaultMinutes ?? ""),
      note: moment?.note ?? activity?.defaultNote ?? ""
    });
    setScreen("editor");
  }

  function saveEditor() {
    if (!draft) return;
    const name = draft.name.trim();
    const minutes = validMinutes(draft.minutes);
    if (!name || minutes === null) return;

    const normalizedMinutes = minutes && minutes > 0 ? minutes : undefined;
    const note = draft.note.trim();
    const isTemplate = draft.mode === "edit-template";
    const isNewTemplate = draft.mode === "new";

    if (isTemplate) {
      if (!draft.activityId || !readActivities().some(a => a.id === draft.activityId)) return;
      const saved = commitActivities(previous => previous.map(activity =>
        activity.id === draft.activityId ? {
          ...activity,
          name,
          emoji: draft.emoji.trim() || "🌸",
          category: draft.category,
          defaultMinutes: normalizedMinutes,
          defaultNote: note || undefined
        } : activity
      ));
      if (saved) setScreen("pick");
      return;
    }

    const activityId = isNewTemplate ? crypto.randomUUID() : draft.activityId;
    if (!activityId && draft.mode !== "edit-log") return;

    const newActivity: Activity | undefined = isNewTemplate && activityId ? {
      id: activityId, name, emoji: draft.emoji.trim() || "\uD83C\uDF38",
      category: draft.category, defaultMinutes: normalizedMinutes,
      defaultNote: note || undefined, custom: true
    } : undefined;

    const original = draft.mode === "edit-log"
      ? readMoments().find(moment => moment.id === draft.momentId)
      : undefined;
    if (draft.mode === "edit-log" && !original) return;

    const moment: Moment = {
      ...original,
      id: original?.id ?? crypto.randomUUID(),
      date: original?.date ?? selectedKey,
      text: name,
      emoji: draft.emoji.trim() || "🌸",
      ...(activityId ? { activityId } : {}),
      category: draft.category,
      minutes: normalizedMinutes,
      note,
      source: original?.source
    };
    const before = readMoments();
    const next = original
      ? before.map(item => item.id === original.id ? moment : item)
      : [...before, moment];
    const saved = newActivity
      ? writeStoredBatch({ [MOMENTS_KEY]: next, [ACTIVITIES_KEY]: [...readActivities(), newActivity] })
      : writeStored(MOMENTS_KEY, next);
    if (!saved) return;
    window.dispatchEvent(new CustomEvent("hgo-moment-saved", { detail: { moment, before } }));
    setScreen(null);
  }

  function removeActivity(id: string) {
    commitActivities(previous =>
      previous.flatMap(activity => {
        if (activity.id !== id) return [activity];

        return activity.custom
          ? []
          : [{ ...activity, hidden: true }];
      })
    );
  }

  function confirmRemoveMoment() {
    if (!deleteTarget) return;
    const saved = commitMoments(previous => previous.filter(moment => moment.id !== deleteTarget.id));
    if (saved) setDeleteTarget(null);
  }

  const isEditing = draft?.mode === "edit-template" || draft?.mode === "edit-log";

  return (
    <section className="activities" aria-labelledby="activities-title">
      <div className="activities-header">
        <div>
          <p className="activities-eyebrow">life lore just dropped</p>
          <h2 id="activities-title">Aura Farming Activities <span className="activities-flower">✿</span></h2>
        </div>
        <button type="button" className="activities-add" onClick={openPicker}>
          <Plus size={16} /> Add Aura Gain
        </button>
      </div>

      {dayMoments.length === 0 ? (
        <div className="activities-empty">
          <span className="activities-heart">♡</span>
          <strong>zero rizz detected</strong>
          <p>prey mentality</p>
        </div>
      ) : (
        <div className="activities-list">
          {dayMoments.map(moment => (
            <div key={moment.id} className={`activities-entry${moment.source === "reminder" ? " from-reminder" : ""}`}>
              <div className="hgo-entry-content">
                <span className="hgo-entry-emoji">{moment.emoji ?? "♡"}</span>
                <div>
                  <strong>{moment.text}</strong>
                  {moment.source === "reminder" && <span className="activities-reminder-badge">✓ Completed reminder</span>}
                  {moment.minutes !== undefined && <small>{moment.minutes} minutes</small>}
                  {moment.note && <p>{moment.note}</p>}
                </div>
              </div>
              <div className="hgo-entry-actions">
                <button type="button" onClick={() => openEditor("edit-log", undefined, moment)} aria-label={`Edit ${moment.text}`}>
                  <Pencil size={15} />
                </button>
                <button type="button" onClick={() => setDeleteTarget(moment)} aria-label={`Delete ${moment.text}`}>
                  <X size={17} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {deleteTarget && (
        <Modal className="hgo-modal activities-delete-modal" titleId="activities-delete-heading" onClose={() => setDeleteTarget(null)}>
            <h2 id="activities-delete-heading">Yeet this memory?</h2>
            <div className="activities-delete-preview">
              <span>{deleteTarget.emoji ?? "♡"}</span>
              <strong>{deleteTarget.text}</strong>
            </div>
            <p className="activities-delete-warning">will be sent to the shadowrealm</p>
            <div className="activities-delete-actions">
              <button type="button" className="activities-delete-cancel" autoFocus onClick={() => setDeleteTarget(null)}>Keep</button>
              <button type="button" className="activities-delete-confirm" onClick={confirmRemoveMoment}>
                <Trash2 size={15} strokeWidth={1.7} /> Girl bye
              </button>
            </div>
        </Modal>
      )}

      {screen && (
        <Modal titleId="activities-editor-heading" onClose={() => setScreen(null)}>
            <div className="hgo-modal-heading">
              <h2 id="activities-editor-heading">
                {screen === "pick" ? "Add Aura Gain" : isEditing ? "Edit Aura" : "Add Aura Gain"}<span> ✿</span>
              </h2>
              <button type="button" className="hgo-icon-button" onClick={() => setScreen(null)} aria-label="Close editor">
                <X size={19} />
              </button>
            </div>

            <Suspense fallback={<p role="status">Loading aura...</p>}>
            {screen === "pick" && <ActivityPicker
              activities={filteredActivities} search={search} onSearchChange={setSearch}
              onSelect={activity => openEditor("log", activity)}
              onEdit={activity => openEditor("edit-template", activity)}
              onDelete={removeActivity} onCreate={() => openEditor("new")}
            />}

            {screen === "editor" && draft && <ActivityEditor
              draft={draft}
              onChange={change => setDraft(previous => previous && ({ ...previous, ...change }))}
              onSubmit={saveEditor}
              onBack={() => setScreen(draft.mode === "edit-log" ? null : "pick")}
            />}
            </Suspense>
        </Modal>
      )}
    </section>
  );
}
