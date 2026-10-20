"use client";

import { createClient } from "@/lib/supabase/client";
import { ensurePushSynced } from "@/lib/push";
import { flush, setOnFlushed } from "@/lib/outbox";
import { useRealtimeSync } from "@/lib/realtime";
import { resetUserIdCache } from "@/lib/items";
import { useProfile } from "@/lib/queries";
import { applyWallpaper } from "@/lib/wallpaperSync";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/calendar", label: "Calendar" },
  { href: "/tasks", label: "Tasks" },
  { href: "/plan", label: "Planner" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const { data: profile } = useProfile();
  const qc = useQueryClient();

  useRealtimeSync(profile?.user_id);

  useEffect(() => {
    void ensurePushSynced();
    void flush(); // replay anything queued while offline
    setOnFlushed(() => void qc.invalidateQueries());
    return () => setOnFlushed(null);
  }, [qc]);

  useEffect(() => {
    if (profile) void applyWallpaper(profile);
  }, [profile?.wallpaper_path, profile?.wallpaper_tone, profile]);

  async function signOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      resetUserIdCache(); // next sign-in may be a different account
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className="glass sticky top-0 z-40 flex items-center gap-1 rounded-none border-x-0 border-t-0 px-3 py-2"
        style={{ borderRadius: 0 }}
      >
        <span className="mr-3 px-2 text-lg font-semibold tracking-tight">ToDo</span>
        <nav className="flex flex-1 flex-wrap items-center gap-1">
          {LINKS.map((l) => {
            const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-lg px-3 py-1.5 text-sm transition"
                style={
                  active
                    ? { background: "var(--glass-border)", color: "var(--text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <button
          onClick={signOut}
          disabled={signingOut}
          className="rounded-lg px-3 py-1.5 text-sm transition disabled:opacity-50"
          style={{ color: "var(--text-muted)" }}
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
