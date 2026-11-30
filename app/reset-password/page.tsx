"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Utensils } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const copy = {
  en: {
    title: "Set a new password",
    intro: "Choose a new password for your Bordet account.",
    password: "New password",
    save: "Save password",
    success: "Your password has been updated.",
    error: "This reset link is invalid or expired. Request a new one from your account page.",
    back: "Return to Bordet",
  },
  nb: {
    title: "Velg et nytt passord",
    intro: "Velg et nytt passord for Bordet-kontoen din.",
    password: "Nytt passord",
    save: "Lagre passord",
    success: "Passordet ditt er oppdatert.",
    error: "Lenken er ugyldig eller utløpt. Be om en ny fra kontosiden.",
    back: "Tilbake til Bordet",
  },
};

export default function ResetPasswordPage() {
  const [language, setLanguage] = useState<"en" | "nb">("en");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = copy[language];

  useEffect(() => {
    const languageParam = new URLSearchParams(window.location.search).get("lang");
    if (languageParam === "nb" || languageParam === "en") {
      setLanguage(languageParam);
      return;
    }
    try {
      const stored = window.localStorage.getItem("bordet:profile:v1");
      if (stored) {
        const profile: unknown = JSON.parse(stored);
        if (profile && typeof profile === "object" && "language" in profile && profile.language === "nb") setLanguage("nb");
      }
    } catch {
      // Use English if there is no local language preference.
    }
  }, []);

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (!isSupabaseConfigured()) throw new Error("Supabase is not configured");
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      setSuccess(true);
      setMessage(t.success);
      setPassword("");
    } catch {
      setMessage(t.error);
    } finally {
      setBusy(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f5f2] px-5 text-[#2d2927]">
    <section className="w-full max-w-md rounded-2xl border border-[#e6e0dc] bg-white p-7 shadow-sm">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7a3c47] text-white"><Utensils size={20} /></span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">{t.title}</h1>
      <p className="mt-2 text-sm leading-6 text-[#6e655f]">{t.intro}</p>
      {!success && <form onSubmit={savePassword} className="mt-5">
        <label className="block text-sm font-medium">{t.password}<input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfdb] px-3 text-sm outline-none focus:border-[#92626b]" /></label>
        <button type="submit" disabled={busy} className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg bg-[#7a3c47] px-4 text-sm font-semibold text-white disabled:opacity-60">{busy ? "…" : t.save}<ArrowRight size={16} /></button>
      </form>}
      {message && <p role={success ? "status" : "alert"} className="mt-4 text-sm leading-6 text-[#70424a]">{message}</p>}
      {success && <Link href="/" className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#70424a] underline underline-offset-4">{t.back}<ArrowRight size={15} /></Link>}
    </section>
  </main>;
}
