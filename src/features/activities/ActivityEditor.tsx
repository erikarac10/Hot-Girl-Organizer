import { Check } from "lucide-react";
import { ACTIVITY_CATEGORIES } from "../../domain/activities.ts";
import { validMinutes, type Draft } from "./editor.ts";

type Props = {
  draft: Draft;
  onChange: (change: Partial<Draft>) => void;
  onSubmit: () => void;
  onBack: () => void;
};

export default function ActivityEditor({ draft, onChange, onSubmit, onBack }: Props) {
  const validDraftMinutes = validMinutes(draft.minutes);
  return (
    <form onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <label className="hgo-label">Activity name
        <input autoFocus placeholder="e.g. 69-step skincare routine" value={draft.name}
          onChange={event => onChange({ name: event.target.value })} />
      </label>
      <div className="hgo-fields">
        <label>Emoji
          <input value={draft.emoji} maxLength={8}
            onChange={event => onChange({ emoji: event.target.value })} />
        </label>
        <label>Category
          <select value={draft.category}
            onChange={event => onChange({ category: event.target.value })}>
            {[...new Set([...ACTIVITY_CATEGORIES, draft.category])].map(category => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
      </div>
      <label className="hgo-label">{draft.mode === "edit-template" ? "Usual minutes" : "Minutes"} <small>(optional)</small>
        <input type="number" min="0" step="any" placeholder="e.g. 20" value={draft.minutes}
          onChange={event => onChange({ minutes: event.target.value })} />
      </label>
      <label className="hgo-label">{draft.mode === "edit-template" ? "Default note" : "Note"} <small>(optional)</small>
        <textarea rows={4} placeholder="Closing TED Talk" value={draft.note}
          onChange={event => onChange({ note: event.target.value })} />
      </label>
      <div className="hgo-modal-actions">
        <button type="button" onClick={onBack}>
          {draft.mode === "edit-log" ? "Cancel" : "Back"}
        </button>
        <button type="submit" className="hgo-primary"
          disabled={!draft.name.trim() || validDraftMinutes === null}>
          <Check size={16} /> Slay & Save
        </button>
      </div>
    </form>
  );
}
