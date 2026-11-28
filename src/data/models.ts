export type Activity = {
  id: string;
  name: string;
  emoji: string;
  category: string;
  defaultMinutes?: number;
  defaultNote?: string;
  custom?: boolean;
  hidden?: boolean;
};

export type Moment = {
  id: string;
  date: string;
  text: string;
  emoji?: string;
  activityId?: string;
  category?: string;
  minutes?: number;
  note?: string;
  source?: "reminder";
};

export type Routine = {
  id: string;
  title: string;
  emoji: string;
  completed: string[];
  addedOn?: string;
  removedOn?: string;
};

export type Reminder = {
  id: string;
  text: string;
  done: boolean;
  date?: string;
  note?: string;
  completedOn?: string;
};

export type Mood = "amazing" | "good" | "calm" | "meh" | "anxious" | "rough";
export type Energy = "low" | "medium" | "high";
export type MoodEntry = {
  mood?: Mood;
  energy?: Energy;
  energyPercent?: number;
  note?: string;
};
export type MoodHistory = Record<string, MoodEntry>;
export type CelebrationHistory = Record<string, string[]>;
