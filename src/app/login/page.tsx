"use client";

import { createClient } from "@/lib/supabase/client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LoginForm() {
  const searchParams = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(searchParams.get("error") ? "Sign-in failed. Try again." : null);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
      setBusy(false);
    }
  }

  return (
    <div className="glass w-full max-w-sm p-8 text-center">
      <h1 className="mb-2 text-3xl font-semibold tracking-tight">ToDo</h1>
      <p className="mb-8 text-sm" style={{ color: "var(--text-muted)" }}>
        Plan, get reminded, and finish what matters.
      </p>
      {error && (
        <p className="mb-4 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>
      )}
      <button
        onClick={signIn}
        disabled={busy}
        className="w-full rounded-xl border px-4 py-3 text-sm font-medium transition disabled:opacity-60"
        style={{ borderColor: "var(--glass-border)", background: "rgba(255,255,255,.06)" }}
      >
        {busy ? "Redirecting…" : "Continue with Google"}
      </button>
      <p className="mt-6 text-xs" style={{ color: "var(--text-muted)" }}>
        Your data lives in your own Supabase project. No tracking, no ads.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
