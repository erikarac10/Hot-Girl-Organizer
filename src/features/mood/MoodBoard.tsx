import { type KeyboardEvent, type PointerEvent } from "react";
import type { Mood } from "../../data/models.ts";
import { readStored, writeStored, STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { dateKey } from "../../domain/dates.ts";
import { MOODS, getEnergyPercent, clampPercent, energyLevel } from "../../domain/moods.ts";
import { Heart } from "lucide-react";
import "./MoodBoard.css";

type MoodboardProps = { selectedDate: Date };

const STORAGE_KEY = STORAGE_KEYS.moods;

const SPARKLES = ["✦", "✧", "✦", "·", "✧", "✦", "·"];
const SPARKLE_THRESHOLDS = [0, 0, 12, 27, 42, 58, 73];
export default function Moodboard({ selectedDate }: MoodboardProps) {
  const entries = useStoredValue(STORAGE_KEY);
  const selectedKey = dateKey(selectedDate);
  const entry = entries[selectedKey] ?? {};
  const currentBattery = entry.mood ? getEnergyPercent(entry) : null;
  const energy = currentBattery ?? 0;

  function selectMood(mood: Mood) {
    const latest = readStored(STORAGE_KEY);
    const current = latest[selectedKey] ?? {};
    writeStored(STORAGE_KEY, {
      ...latest,
      [selectedKey]: current.mood === mood
        ? { ...current, mood: undefined, energy: undefined, energyPercent: undefined }
        : { ...current, mood }
    });
  }

  function setBatteryLevel(percent: number) {
    const value = clampPercent(percent);
    const latest = readStored(STORAGE_KEY);
    const current = latest[selectedKey] ?? {};
    if (!current.mood || getEnergyPercent(current) === value) return;
    writeStored(STORAGE_KEY, {
      ...latest,
      [selectedKey]: { ...current, energyPercent: value, energy: energyLevel(value) }
    });
  }

  function updateFromPointer(event: PointerEvent<HTMLDivElement>) {
    if (!entry.mood) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.height) return;
    setBatteryLevel(((bounds.bottom - event.clientY) / bounds.height) * 100);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!entry.mood) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromPointer(event);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      updateFromPointer(event);
    }
  }

  function onBatteryKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!entry.mood) return;
    const steps: Record<string, number> = {
      ArrowUp: 5,
      ArrowRight: 5,
      ArrowDown: -5,
      ArrowLeft: -5
    };

    if (event.key in steps) {
      event.preventDefault();
      const latestEnergy = getEnergyPercent(readStored(STORAGE_KEY)[selectedKey]) ?? 0;
      setBatteryLevel(latestEnergy + steps[event.key]);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setBatteryLevel(event.key === "Home" ? 0 : 100);
    }
  }

  return (
    <section className="moodboard" aria-labelledby="moodboard-title">
      <div className="moodboard-header">
        <div>
          <h2 id="moodboard-title">Vibe Check <span>♡</span></h2>
          <p className="moodboard-description">fr how we doin</p>
        </div>
        <div className="moodboard-icon" aria-hidden="true">
          <Heart size={18} />
        </div>
      </div>

      <div className="moodboard-moods" role="group" aria-label="Mood for selected date">
        {MOODS.map(({ value, label, symbol }) => (
          <button
            type="button"
            key={value}
            className={`moodboard-mood mood-${value}${entry.mood === value ? " selected" : ""}`}
            aria-pressed={entry.mood === value}
            onClick={() => selectMood(value)}
          >
            <span className="moodboard-mood-symbol" aria-hidden="true">{symbol}</span>
            <span className="moodboard-mood-label">{label}</span>
          </button>
        ))}
      </div>

      <div className="moodboard-battery-section">
        <div className="battery-sparkles" aria-hidden="true">
          {SPARKLES.map((symbol, index) => {
            const opacity = index < 2
              ? 0.35 + energy * 0.0055
              : Math.min(0.9, Math.max(0, (energy - SPARKLE_THRESHOLDS[index]) / 25) * 0.9);

            return (
              <span key={index} className="battery-sparkle" style={{ opacity }}>
                {symbol}
              </span>
            );
          })}
        </div>

        <div className="moodboard-battery-area">
          <div className="moodboard-battery">
            <div className="battery-terminal" aria-hidden="true" />
            <div
              className="battery-body"
              role="slider"
              tabIndex={entry.mood ? 0 : -1}
              aria-label="Energy level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={energy}
              aria-valuetext={entry.mood ? `${energy}% energy` : "Select a mood first"}
              aria-orientation="vertical"
              aria-disabled={!entry.mood}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onKeyDown={onBatteryKeyDown}
            >
              <div className="battery-fill" style={{ height: `${energy}%` }} aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
