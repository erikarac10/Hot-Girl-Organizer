import type { Activity } from "../data/models.ts";

export const STARTER_ACTIVITIES: Activity[] = [
  { id: "avery-pee", name: "Avery morning pee", emoji: "🐾", category: "Avery" },
  { id: "avery-evening", name: "Avery evening pee", emoji: "🌙", category: "Avery" },
  { id: "avery-walk", name: "Walked Avery", emoji: "🐶", category: "Avery", defaultMinutes: 30 },
  { id: "avery-play", name: "Played with Avery", emoji: "🦴", category: "Avery" },
  { id: "avery-brush", name: "Combed Avery", emoji: "🪮", category: "Avery" },
  { id: "avery-teeth", name: "Brushed Avery’s teeth", emoji: "🪥", category: "Avery" },
  { id: "avery-nails", name: "Cut Avery's Nails", emoji: "💅", category: "Avery" },
  { id: "jog", name: "Went for a jog", emoji: "🏃", category: "Movement", defaultMinutes: 20 },
  { id: "workout", name: "Worked out", emoji: "💪", category: "Movement" },
  { id: "stretch", name: "Stretched", emoji: "🧘", category: "Movement" },
  { id: "walk", name: "Went for a walk", emoji: "🚶", category: "Movement" },
  { id: "dishes", name: "Washed dishes", emoji: "🫧", category: "Home" },
  { id: "dishwasher", name: "Loaded the dishwasher", emoji: "🍽️", category: "Home" },
  { id: "put-dishes-away", name: "Put dishes away", emoji: "🍽️", category: "Home" },
  { id: "vacuum-home", name: "Vacuumed the apartment", emoji: "🧹", category: "Home" },
  { id: "vacuum-couch", name: "Vacuumed the couch", emoji: "🛋️", category: "Home" },
  { id: "dust", name: "Dusted", emoji: "🪶", category: "Home" },
  { id: "made-bed", name: "Made the bed", emoji: "🛏️", category: "Home" },
  { id: "tidied", name: "Tidied up", emoji: "🧺", category: "Home" },
  { id: "organized", name: "Organized something", emoji: "🎀", category: "Home" },
  { id: "put-away", name: "Put things away", emoji: "🧺", category: "Home" },
  { id: "garbage", name: "Took out the garbage", emoji: "🗑️", category: "Home" },
  { id: "recycling", name: "Took out the recycling", emoji: "♻️", category: "Home" },
  { id: "clean-bathtub", name: "Cleaned the bathtub", emoji: "🛁", category: "Home" },
  { id: "clean-toilet", name: "Cleaned the toilet", emoji: "🚽", category: "Home" },
  { id: "clean-bathroom-sink", name: "Cleaned the bathroom sink", emoji: "🧽", category: "Home" },
  { id: "clean-mirrors", name: "Cleaned mirrors", emoji: "🪞", category: "Home" },
  { id: "clothes-laundry", name: "Clothes Laundry", emoji: "👚", category: "Home" },
  { id: "bedsheets-laundry", name: "Bedsheets Laundry", emoji: "🛏️", category: "Home" },
  { id: "couch-blankets", name: "Washed couch blankets", emoji: "🧸", category: "Home" },
  { id: "bathroom-towels", name: "Washed bathroom towels", emoji: "🧼", category: "Home" },
  { id: "mop-floor", name: "Mopped floor", emoji: "🪣", category: "Home" },
  { id: "sanitize-surfaces", name: "Sanitized Surfaces", emoji: "🧴", category: "Home" },
  { id: "clean-computer", name: "Cleaned computer", emoji: "🖥️", category: "Home" },
  { id: "shower", name: "Took a shower", emoji: "🛁", category: "Self-care" },
  { id: "hair", name: "Washed my hair", emoji: "🫧", category: "Self-care" },
  { id: "skin", name: "Did skincare", emoji: "🧴", category: "Self-care" },
  { id: "rest", name: "Made time to rest", emoji: "☁️", category: "Self-care" },
  { id: "games", name: "Played video games", emoji: "🎮", category: "Fun" },
  { id: "something-fun", name: "Did something fun", emoji: "🌸", category: "Fun" },
  { id: "creative", name: "Made something", emoji: "🎨", category: "Fun" },
  { id: "read", name: "Read something", emoji: "📖", category: "Fun" },
  { id: "out", name: "Went out", emoji: "🍓", category: "Fun" },
  { id: "email", name: "Took care of an email", emoji: "💌", category: "Life admin" },
  { id: "errand", name: "Ran an errand", emoji: "🛍️", category: "Life admin" }
];

export const ACTIVITY_CATEGORIES = ["Avery", "Movement", "Home", "Self-care", "Fun", "Life admin", "Other"];
/** Merge new built-ins into existing libraries without erasing custom activities or history. */
export function mergeActivityLibrary(saved: Activity[]): Activity[] {
  if (!saved.length) return STARTER_ACTIVITIES;

  const byId = new Map(STARTER_ACTIVITIES.map(activity => [activity.id, activity]));
  const updated = saved.map(activity => {
    if (activity.custom) return activity;
    const current = byId.get(activity.id);
    if (!current) return activity;
    // Only migrate recognizable old built-in labels; never overwrite user edits.
    if (activity.id === "dishes" && activity.name === "Washed the dishes") {
      return { ...activity, name: current.name };
    }
    if (activity.id === "avery-nails" && activity.name === "Trimmed Avery’s nails") {
      return { ...activity, name: current.name, emoji: current.emoji };
    }
    if (activity.id === "dust" && activity.name === "Dusted" && activity.emoji === "✨") {
      return { ...activity, emoji: current.emoji };
    }
    return activity;
  });

  const ids = new Set(updated.map(activity => activity.id));
  const names = new Set(updated.map(activity => activity.name.trim().toLocaleLowerCase()));
  for (const activity of STARTER_ACTIVITIES) {
    if (!ids.has(activity.id) && !names.has(activity.name.toLocaleLowerCase())) {
      updated.push(activity);
    }
  }
  return updated;
}

