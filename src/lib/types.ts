import type { EncryptedPayload } from "@/lib/page-crypto";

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
  content: unknown[] | EncryptedPayload;
  db_schema?: DatabaseSchema;
  position: number;
  is_locked?: boolean;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type DbColumnType = "text" | "number" | "select" | "date" | "checkbox";

export interface DbColumn {
  id: string;
  name: string;
  type: DbColumnType;
  options?: string[];
}

export type DbViewType = "table" | "board" | "calendar";

export interface DatabaseSchema {
  columns?: DbColumn[];
  activeView?: DbViewType;
  groupByColumnId?: string;
  dateColumnId?: string;
}

export interface DatabaseRow {
  id: string;
  user_id: string;
  database_id: string;
  properties: Record<string, string | number | boolean | null>;
  position: number;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Reflection {
  id: string;
  user_id: string;
  entry_date: string;
  mood: string | null;
  prompt: string | null;
  body: string;
  created_at: string;
}

export interface UserProfile {
  user_id: string;
  display_name: string | null;
  theme: "light" | "dark";
}

export interface ScheduleItem {
  id: string;
  user_id: string;
  workspace_id: string | null;
  kind: "task" | "event";
  title: string;
  notes: string | null;
  due_date: string | null;
  starts_at: string | null;
  ends_at: string | null;
  done: boolean;
  created_at: string;
}

export interface Birthday {
  id: string;
  user_id: string;
  name: string;
  birth_date: string;
  notes: string | null;
}

export interface Habit {
  id: string;
  user_id: string;
  name: string;
  emoji: string | null;
  archived: boolean;
  created_at: string;
}

export interface HabitLog {
  habit_id: string;
  user_id: string;
  done_on: string;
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
