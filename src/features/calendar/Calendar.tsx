import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { dateKey, getMonthDays } from "../../domain/dates.ts";
import { getEnergyPercent, MOOD_LABELS } from "../../domain/moods.ts";
import "./Calendar.css";

type CalendarProps = {
  selectedDate: Date;
  onDateSelect: (date: Date) => void;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Calendar({ selectedDate, onDateSelect }: CalendarProps) {
  // A newly selected month starts its own navigation state without an effect/render loop.
  return <MonthCalendar key={`${selectedDate.getFullYear()}-${selectedDate.getMonth()}`} selectedDate={selectedDate} onDateSelect={onDateSelect} />;
}

function MonthCalendar({ selectedDate, onDateSelect }: CalendarProps) {
  const [viewMonth, setViewMonth] = useState(() => {
    const first = new Date(selectedDate);
    first.setDate(1);
    return first;
  });
  const moods = useStoredValue(STORAGE_KEYS.moods);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const days = useMemo(() => getMonthDays(year, month), [year, month]);
  const todayKey = dateKey(new Date());
  const selectedKey = dateKey(selectedDate);
  const monthLabel = viewMonth.toLocaleDateString("en-CA", {
    month: "long",
    year: "numeric",
  });

  function changeMonth(amount: number) {
    setViewMonth(previous =>
      new Date(previous.getFullYear(), previous.getMonth() + amount, 1)
    );
  }

  return (
    <section className="calendar" aria-label="Calendar">
      <div className="calendar-header">
        <div className="calendar-heading">
          <p className="calendar-eyebrow">Six Seven</p>
          <h2>{monthLabel}</h2>
        </div>

        <div className="calendar-navigation">
          <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map(day => <span key={day}>{day}</span>)}
      </div>

      <div className="calendar-grid">
        {days.map(day => {
          const key = dateKey(day);
          const entry = moods[key];
          const mood = entry?.mood && entry.mood in MOOD_LABELS ? entry.mood : undefined;
          const energyPercent = getEnergyPercent(entry);
          const isSelected = key === selectedKey;
          const isToday = key === todayKey;
          const isOutside = day.getMonth() !== month;

          const description = [
            day.toLocaleDateString("en-CA", {
              weekday: "long", month: "long", day: "numeric", year: "numeric",
            }),
            mood ? MOOD_LABELS[mood] : "No mood recorded",
            energyPercent === null ? "No battery recorded" : `${energyPercent}% energy`,
          ].join(" • ");

          return (
            <button
              key={key}
              type="button"
              className={[
                "calendar-day",
                mood ? `mood-${mood} has-mood` : "mood-none",
                isSelected && "selected",
                isToday && "current",
                isOutside && "outside",
              ].filter(Boolean).join(" ")}
              onClick={() => onDateSelect(day)}
              aria-label={description}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              title={description}
            >
              {mood && energyPercent !== null && (
                <span
                  className="calendar-mood-fill"
                  style={{ height: `${energyPercent}%` }}
                  aria-hidden="true"
                />
              )}
              <span className="calendar-day-number" aria-hidden="true">
                {day.getDate()}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default Calendar;
