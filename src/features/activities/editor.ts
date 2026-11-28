export type EditorMode = "new" | "log" | "edit-template" | "edit-log";
export type Draft = {
  mode: EditorMode;
  activityId: string | null;
  momentId: string | null;
  name: string;
  emoji: string;
  category: string;
  minutes: string;
  note: string;
};

export function validMinutes(input: string): number | undefined | null {
  if (!input.trim()) return undefined;
  const number = Number(input);
  return Number.isFinite(number) && number >= 0 ? number : null;
}
