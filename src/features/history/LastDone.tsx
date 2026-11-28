import { mergeActivityLibrary } from "../../domain/activities.ts";
import { useMemo, useState, type ChangeEvent } from "react";
import { ArrowUpRight, History, Search } from "lucide-react";
import { STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { fromDateKey, timeAgo } from "../../domain/dates.ts";
import { buildActivityHistory } from "../../domain/history.ts";
import FloatingCat from "./FloatingCat";
import "./LastDone.css";

type LastDoneProps = { onDateSelect: (date: Date) => void };

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  month: "short", day: "numeric", year: "numeric",
});

function formatDate(key: string): string {
  const date = fromDateKey(key);
  return date ? dateFormatter.format(date) : key;
}

export default function LastDone({ onDateSelect }: LastDoneProps) {
  const activities = useStoredValue(STORAGE_KEYS.activities);
  const moments = useStoredValue(STORAGE_KEYS.moments);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activityList = useMemo(() => buildActivityHistory(mergeActivityLibrary(activities), moments), [activities, moments]);
  const query = search.trim().toLowerCase();
  const results = query
    ? activityList.filter(activity => activity.name.toLowerCase().includes(query)).slice(0, 4)
    : [];
  const selectedActivity = activityList.find(activity => activity.id === selectedId);

  function viewDate(key: string) {
    const date = fromDateKey(key);
    if (!date) return;
    onDateSelect(date);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <section className="last-done" aria-labelledby="last-done-title">
      <div className="last-done-heading">
        <div className="last-done-icon" aria-hidden="true">
          <History size={20} />
        </div>
        <div>
          <p className="last-done-eyebrow">caught in 4k moments</p>
          <h2 id="last-done-title">When did I last…?</h2>
        </div>
      </div>

      <label className="last-done-search">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search activity history"
          placeholder="e.g. touch grass"
          value={search}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setSearch(event.target.value);
            setSelectedId(null);
          }}
        />
      </label>

      <FloatingCat />

      {query && (
        <div className="last-done-results">
          {results.length === 0 ? (
            <p className="last-done-no-results">No matching saved activities.</p>
          ) : (
            results.map(activity => (
              <button
                type="button"
                key={activity.id}
                className="last-done-result"
                aria-expanded={selectedId === activity.id}
                onClick={() => setSelectedId(current =>
                  current === activity.id ? null : activity.id
                )}
              >
                <span>{activity.emoji} {activity.name}</span>
                <strong>{timeAgo(activity.moments[0]?.date)}</strong>
              </button>
            ))
          )}
        </div>
      )}

      {selectedActivity && (
        <div className="last-done-history">
          <p className="last-done-history-title">Activity history</p>
          {selectedActivity.moments.length === 0 ? (
            <p className="last-done-no-results">Nothing logged for this activity yet.</p>
          ) : (
            selectedActivity.moments.map(moment => (
              <button
                type="button"
                key={moment.id}
                className="last-done-history-row"
                onClick={() => viewDate(moment.date)}
              >
                <div>
                  <strong>{formatDate(moment.date)}</strong>
                  {moment.minutes !== undefined && (
                    <small>{moment.minutes} minutes</small>
                  )}
                  {moment.note && <p>{moment.note}</p>}
                </div>
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            ))
          )}
        </div>
      )}
    </section>
  );
}
