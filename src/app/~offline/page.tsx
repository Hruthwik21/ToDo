"use client";

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="glass w-full max-w-sm p-8">
        <h1 className="mb-2 text-xl font-semibold">You&apos;re offline</h1>
        <p className="mb-6 text-sm" style={{ color: "var(--text-muted)" }}>
          This page isn&apos;t cached yet. Your saved data still works from the app — reconnect and try again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="rounded-lg px-4 py-2 text-sm font-medium text-white"
          style={{ background: "var(--accent)" }}
        >
          Try again
        </button>
      </div>
    </main>
  );
}
