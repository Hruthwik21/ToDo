export type ItemKind = "TASK" | "EVENT";
export type ItemStatus = "TODO" | "DONE";
export type WallpaperTone = "dark" | "light";

export interface Profile {
  user_id: string;
  timezone: string;
  wallpaper_tone: WallpaperTone | null;
  glass_strength: number;
  wallpaper_path?: string | null;
}

export interface Project {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
}

export interface Item {
  id: string;
  user_id: string;
  project_id: string | null;
  kind: ItemKind;
  title: string;
  notes: string | null;
  start_at: string | null;
  end_at: string | null;
  due_at: string | null;
  all_day: boolean;
  rrule: string | null;
  status: ItemStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Dependency {
  id: string;
  user_id: string;
  dependent_id: string;
  blocker_id: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  item_id: string;
  fire_at: string;
  is_default: boolean;
  claimed_at: string | null;
  sent_at: string | null;
}

export interface PushSub {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_id: string | null;
  label: string | null;
  enabled: boolean;
  last_seen_at: string;
}
