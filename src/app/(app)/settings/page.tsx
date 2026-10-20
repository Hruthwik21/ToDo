"use client";

import { DeviceList } from "@/components/DeviceList";
import { NotificationSettings } from "@/components/NotificationSettings";
import { WallpaperSettings } from "@/components/WallpaperSettings";
import { useProfile } from "@/lib/queries";

export default function SettingsPage() {
  const { data: profile } = useProfile();

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      <section className="glass space-y-4 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Appearance
        </h2>
        <WallpaperSettings />
      </section>

      <section className="glass space-y-4 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Notifications
        </h2>
        <NotificationSettings />
      </section>

      <section className="glass space-y-4 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Devices
        </h2>
        <DeviceList />
      </section>

      <section className="glass space-y-4 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Timezone
        </h2>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          {profile?.timezone ?? "…"}
        </p>
      </section>
    </div>
  );
}
