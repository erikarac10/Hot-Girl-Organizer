import { mergeActivityLibrary } from "../../domain/activities.ts";
import { useMemo } from "react";
import { Clock3, Heart, House, PawPrint, Sparkles, Star } from "lucide-react";
import { STORAGE_KEYS } from "../../data/storage.ts";
import { useStoredValue } from "../../data/useStoredValue.ts";
import { dateKey } from "../../domain/dates.ts";
import { dailyCounts, formatMinutes } from "../../domain/history.ts";
import "./DailyStats.css";

type DailyStatsProps = { selectedDate: Date };

function DailyStats({ selectedDate }: DailyStatsProps) {
  const moments = useStoredValue(STORAGE_KEYS.moments);
  const activities = useStoredValue(STORAGE_KEYS.activities);
  const selectedKey = dateKey(selectedDate);
  const counts = useMemo(
    () => dailyCounts(moments, mergeActivityLibrary(activities), selectedKey),
    [moments, activities, selectedKey],
  );

  const stats = [
    { label: "Tings Logged Today", value: counts.moments, icon: Heart, color: "rose" },
    { label: "Time Spent in Motion", value: formatMinutes(counts.minutes), icon: Clock3, color: "peach" },
    { label: "Bestie Moments with Avery", value: counts.avery, icon: PawPrint, color: "mint" },
    { label: "Baddie Maintenance Buffs", value: counts.care, icon: Sparkles, color: "blue" },
    { label: "Domestic Queen Duties", value: counts.home, icon: House, color: "lavender" },
    { label: "Silly Stacks", value: counts.fun, icon: Star, color: "pink" },
  ] as const;

  return (
    <section className="daily-stats" aria-label="Daily statistics">
      {stats.map(({ label, value, icon: Icon, color }) => (
        <div className={`stat-card ${color}`} key={label}>
          <span className="stat-icon" aria-hidden="true"><Icon size={18} /></span>
          <strong className="stat-number">{value}</strong>
          <span className="stat-subtitle">{label}</span>
        </div>
      ))}
    </section>
  );
}

export default DailyStats;
