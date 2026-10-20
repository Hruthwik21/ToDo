"use client";

import { createClient } from "@/lib/supabase/client";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";

const field = "w-full rounded-lg border px-3 py-2 text-sm outline-none";
const fieldStyle = { borderColor: "var(--glass-border)", background: "rgba(0,0,0,.15)", color: "var(--text)" };

function LoginForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [message, setMessage] = useState<string | null>(
    searchParams.get("error") ? "Sign-in failed. Try again." : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"link" | "code" | null>(null);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy("link");
    setError(null);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      setMessage("Check your email for the login link or OTP!");
      setShowCode(true); // offer the code box in case the link is blocked
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the email.");
    } finally {
      setBusy(null);
    }
  }

  async function handleCodeVerify(e: React.FormEvent) {
    e.preventDefault();
    setBusy("code");
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
      if (error) throw error;
      router.push("/"); // session cookie set by verifyOtp
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code.");
      setBusy(null);
    }
  }

  return (
    <div className="glass w-full max-w-sm p-8">
      <h1 className="mb-2 text-center text-3xl font-semibold tracking-tight">ToDo</h1>
      <p className="mb-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Plan, get reminded, and finish what matters.
      </p>

      {error && (
        <p className="mb-4 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>
      )}
      {message && !error && (
        <p className="mb-4 rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--glass-border)", color: "var(--text-muted)" }}>
          {message}
        </p>
      )}

      <form onSubmit={handleEmailLogin} className="space-y-3">
        <input
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className={field}
          style={fieldStyle}
          aria-label="Email address"
        />
        <button
          type="submit"
          disabled={busy === "link"}
          className="w-full rounded-xl border px-4 py-3 text-sm font-medium transition disabled:opacity-60"
          style={{ borderColor: "var(--glass-border)", background: "rgba(255,255,255,.06)" }}
        >
          {busy === "link" ? "Sending link…" : "Send Magic Link / OTP"}
        </button>
      </form>

      {showCode && (
        <form onSubmit={handleCodeVerify} className="mt-6 space-y-3 border-t pt-4" style={{ borderColor: "var(--glass-border)" }}>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Link blocked by your mail app? Enter the 6-digit code from the email instead.
          </p>
          <input
            type="text"
            inputMode="numeric"
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            maxLength={6}
            pattern="\d{6}"
            className={`${field} tabular-nums tracking-[0.4em]`}
            style={fieldStyle}
            aria-label="One-time code"
          />
          <button
            type="submit"
            disabled={busy === "code" || code.length !== 6}
            className="w-full rounded-xl border px-4 py-3 text-sm font-medium transition disabled:opacity-60"
            style={{ borderColor: "var(--glass-border)", background: "var(--accent)", color: "#fff" }}
          >
            {busy === "code" ? "Verifying…" : "Verify code"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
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
