export interface Workspace {
  id: string;
  user_id: string;
  name: string;
  emoji: string | null;
  color: string;
  position: number;
  created_at: string;
}

export interface PageRecord {
  id: string;
  user_id: string;
  workspace_id: string;
  parent_id: string | null;
  kind: "page" | "database";
  title: string;
  content: unknown[];
  position: number;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export const PASTEL_COLORS: { label: string; hex: string }[] = [
  { label: "Peach", hex: "#F2CDB4" },
  { label: "Sage", hex: "#D5E3BF" },
  { label: "Lavender", hex: "#E4D5F2" },
  { label: "Rose", hex: "#F59EBF" },
  { label: "Butter", hex: "#FDF794" },
  { label: "Mist", hex: "#C8CED1" },
  { label: "Sky", hex: "#ADCAEA" },
  { label: "Beige", hex: "#E9E1D5" },
];

export const WORKSPACE_EMOJIS = [
  "🎀",
  "🗂️",
  "⭐",
  "🦢",
  "🎂",
  "📚",
  "💼",
  "🌿",
  "🕯️",
  "✨",
  "📝",
  "🏡",
  "🎨",
  "☕",
];
