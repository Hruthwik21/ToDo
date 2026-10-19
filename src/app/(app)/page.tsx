"use client";

import { useProfile } from "@/lib/queries";

export default function TodayPage() {
  const { data: profile } = useProfile();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Today</h1>
      <div className="glass p-4 text-sm" style={{ color: "var(--text-muted)" }}>
        Timezone: {profile?.timezone ?? "…"}
      </div>
    </div>
  );
}
