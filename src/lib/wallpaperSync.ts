import { createClient } from "@/lib/supabase/client";
import { analyzeWallpaper } from "@/lib/wallpaper";
import { del, get, set } from "idb-keyval";

async function compress(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const toBlob = (type: string) => new Promise<Blob | null>((r) => c.toBlob(r, type, 0.85));
  const webp = await toBlob("image/webp");
  // Some browsers can't encode WebP and silently return PNG: fall back to JPEG.
  return webp && webp.type === "image/webp" ? webp : (await toBlob("image/jpeg"))!;
}

export async function uploadWallpaper(file: File, userId: string, oldPath?: string | null) {
  if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024)
    throw new Error("Choose an image under 15 MB");
  const supabase = createClient();
  const blob = await compress(file);
  const tone = await analyzeWallpaper(URL.createObjectURL(blob));

  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/wallpaper-${Date.now()}.${ext}`; // new name each time = no stale caches
  const up = await supabase.storage.from("wallpapers").upload(path, blob, { contentType: blob.type });
  if (up.error) throw up.error;

  const { error } = await supabase.from("profiles").update({ wallpaper_path: path, wallpaper_tone: tone }).eq("user_id", userId);
  if (error) throw error;

  if (oldPath) {
    await supabase.storage.from("wallpapers").remove([oldPath]);
    await del(`wp:${oldPath}`);
  }
  return { path, tone };
}

export async function wallpaperObjectUrl(path: string): Promise<string | null> {
  let blob = await get<Blob>(`wp:${path}`);
  if (!blob) {
    const { data, error } = await createClient().storage.from("wallpapers").download(path);
    if (error || !data) return null;
    blob = data;
    await set(`wp:${path}`, blob);
  }
  return URL.createObjectURL(blob);
}

export async function applyWallpaper(profile: {
  wallpaper_path?: string | null;
  wallpaper_tone?: string | null;
  glass_strength?: number | null;
}) {
  const root = document.documentElement;
  root.dataset.ui = profile.wallpaper_tone === "light" ? "light" : "dark"; // tone applies even before the image arrives
  if (typeof profile.glass_strength === "number") {
    root.style.setProperty("--glass-a", String(Math.min(0.95, Math.max(0.55, profile.glass_strength))));
  }
  if (!profile.wallpaper_path) {
    root.style.removeProperty("--wallpaper");
    return;
  }
  const url = await wallpaperObjectUrl(profile.wallpaper_path);
  if (url) root.style.setProperty("--wallpaper", `url("${url}")`);
}
