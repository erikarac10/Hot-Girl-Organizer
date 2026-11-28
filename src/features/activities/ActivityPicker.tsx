import { useState } from "react";
import { Pencil, Search, X } from "lucide-react";
import type { Activity } from "../../data/models.ts";

type Props = {
  activities: Activity[];
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  onDelete: (id: string) => void;
  onCreate: () => void;
};

export default function ActivityPicker({ activities, search, onSearchChange, onSelect, onEdit, onDelete, onCreate }: Props) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  return (
    <>
      <div className="hgo-search">
        <Search size={17} aria-hidden="true" />
        <input autoFocus type="search" placeholder="what were we farming?" aria-label="Search activities"
          value={search} onChange={event => onSearchChange(event.target.value)} />
      </div>
      <div className="hgo-activity-list">
        {activities.map(activity => (
          <div className="hgo-activity-option" key={activity.id}>
            <button type="button" className="hgo-select-activity" onClick={() => onSelect(activity)}>
              <span className="hgo-activity-emoji">{activity.emoji}</span>
              <span>{activity.name}</span>
            </button>
            <div className="hgo-custom-actions">
              {pendingDeleteId === activity.id ? (
                <div className="hgo-inline-delete">

                  <button
                    type="button"
                    className="hgo-delete-yes"
                    onClick={() => {
                      onDelete(activity.id);
                      setPendingDeleteId(null);
                    }}
                  >
                    Delete
                  </button>

                  <button
                    type="button"
                    className="hgo-delete-no"
                    onClick={() => setPendingDeleteId(null)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(activity)}
                    aria-label={`Edit ${activity.name}`}
                  >
                    <Pencil size={14} />
                  </button>

                  <button
                    type="button"
                    className="hgo-delete-x"
                    onClick={() => setPendingDeleteId(activity.id)}
                    aria-label={`Delete ${activity.name}`}
                  >
                    <X size={13} strokeWidth={2} />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        {activities.length === 0 && <p className="hgo-no-results">No matching activities. Make your own below!</p>}
      </div>
      <button type="button" className="hgo-create-link" onClick={() => onCreate()}>
        + New Aura Farming Method
      </button>
    </>
  );
}
