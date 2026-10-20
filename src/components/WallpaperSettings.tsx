"use client";

import { createClient } from "@/lib/supabase/client";
import { useProfile } from "@/lib/queries";
import { applyWallpaper, uploadWallpaper } from "@/lib/wallpaperSync";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

export function WallpaperSettings() {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [dragStrength, setDragStrength] = useState<number | null>(null);

  const tone = (profile?.wallpaper_tone as "dark" | "light") ?? "dark";
  const strength = dragStrength ?? (typeof profile?.glass_strength === "number" ? profile.glass_strength : 0.62);

  function applyLocal(nextTone: "dark" | "light", nextStrength: number) {
    const root = document.documentElement;
    root.setAttribute("data-ui", nextTone);
    root.style.setProperty("--glass-a", String(nextStrength));
  }

  async function persist(patch: { wallpaper_tone?: "dark" | "light"; glass_strength?: number }) {
    if (!profile) return false;
    const supabase = createClient();
    const { error } = await supabase.from("profiles").update(patch).eq("user_id", profile.user_id);
    if (error) {
      setMsg(error.message);
      return false;
    }
    await qc.invalidateQueries({ queryKey: ["profile"] });
    return true;
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setBusy(true);
    setMsg(null);
    try {
      const { tone: detected } = await uploadWallpaper(file, profile.user_id, profile.wallpaper_path);
      setMsg(`Wallpaper saved · detected ${detected} tone`);
      const fresh = (await qc.fetchQuery({ queryKey: ["profile"] })) as
        | { wallpaper_path: string | null; wallpaper_tone: string | null }
        | undefined;
      if (fresh) await applyWallpaper(fresh);
      else await qc.invalidateQueries({ queryKey: ["profile"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onTone(next: "dark" | "light") {
    applyLocal(next, strength);
    await persist({ wallpaper_tone: next });
  }

  async function onStrengthCommit(next: number) {
    setDragStrength(null);
    applyLocal(tone, next);
    await persist({ glass_strength: next });
  }

  async function onClear() {
    if (!profile?.wallpaper_path) return;
    setBusy(true);
    const supabase = createClient();
    await supabase.storage.from("wallpapers").remove([profile.wallpaper_path]);
    await supabase.from("profiles").update({ wallpaper_path: null }).eq("user_id", profile.user_id);
    await qc.invalidateQueries({ queryKey: ["profile"] });
    document.documentElement.style.removeProperty("--wallpaper");
    setMsg("Wallpaper cleared.");
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={fileRef} type="file" accept="image/*" onChange={onPick} className="hidden" id="wp-file" />
        <label
          htmlFor="wp-file"
          className="cursor-pointer rounded-lg border px-4 py-2 text-sm"
          style={{ borderColor: "var(--glass-border)", opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "Uploading…" : "Choose wallpaper"}
        </label>
        {profile?.wallpaper_path && (
          <button
            onClick={onClear}
            disabled={busy}
            className="rounded-lg px-3 py-2 text-sm disabled:opacity-60"
            style={{ color: "var(--text-muted)" }}
          >
            Clear
          </button>
        )}
        {msg && (
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            {msg}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-sm" style={{ color: "var(--text-muted)" }}>
          Tone
        </span>
        {(["dark", "light"] as const).map((t) => (
          <button
            key={t}
            onClick={() => onTone(t)}
            className="rounded-lg border px-3 py-1.5 text-sm capitalize"
            style={{
              borderColor: "var(--glass-border)",
              background: tone === t ? "var(--glass-border)" : "transparent",
              color: tone === t ? "var(--text)" : "var(--text-muted)",
            }}
          >
            {t}
          </button>
        ))}
        <span className="ml-auto text-xs" style={{ color: "var(--text-muted)" }}>
          auto-detected on upload
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-sm">
          <span style={{ color: "var(--text-muted)" }}>Glass strength</span>
          <span className="tabular-nums" style={{ color: "var(--text-muted)" }}>
            {strength.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          min={0.55}
          max={0.95}
          step={0.01}
          value={strength}
          onChange={(e) => {
            const v = Number(e.target.value);
            setDragStrength(v);
            applyLocal(tone, v);
          }}
          onPointerUp={() => dragStrength !== null && onStrengthCommit(dragStrength)}
          onKeyUp={() => dragStrength !== null && onStrengthCommit(dragStrength)}
          className="w-full accent-[var(--accent)]"
        />
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Higher = more opaque and easier to read on busy wallpapers. Floor is 0.55 for readability.
        </p>
      </div>
    </div>
  );
}
