"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Utensils } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const copy = {
  en: {
    opening: "Opening your Bordet invitation…",
    invalid: "This invitation link is invalid or incomplete.",
    disabled: "Group invitations are not enabled for this deployment yet.",
    expired: "This invitation has expired or was sent to a different email address.",
    failed: "We could not open this invitation. Please try again.",
    open: "Open Bordet",
  },
  nb: {
    opening: "Åpner Bordet-invitasjonen…",
    invalid: "Invitasjonslenken er ugyldig eller ufullstendig.",
    disabled: "Gruppeinvitasjoner er ikke aktivert for denne appen ennå.",
    expired: "Invitasjonen er utløpt eller sendt til en annen e-postadresse.",
    failed: "Vi kunne ikke åpne invitasjonen. Prøv igjen.",
    open: "Åpne Bordet",
  },
} as const;

export default function InvitePage() {
  const [language, setLanguage] = useState<"en" | "nb">("en");
  const [message, setMessage] = useState<string>(copy.en.opening);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const language = params.get("lang") === "nb" ? "nb" : "en";
    const t = copy[language];
    setLanguage(language);
    setMessage(t.opening);
    const token = params.get("token");
    if (!token || !/^[0-9a-f-]{36}$/i.test(token)) {
      setMessage(t.invalid);
      return;
    }
    if (!isSupabaseConfigured()) {
      setMessage(t.disabled);
      return;
    }

    let client: ReturnType<typeof createClient>;
    try {
      client = createClient();
    } catch {
      setMessage(t.failed);
      return;
    }
    void client.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        window.localStorage.setItem("bordet:pending-invitation:v1", token);
        window.location.replace("/");
        return;
      }
      const { data: groupId, error } = await client.rpc("accept_group_invitation", { invitation_token: token });
      if (error || typeof groupId !== "string") {
        setMessage(t.expired);
        return;
      }
      window.location.replace(`/?group=${encodeURIComponent(groupId)}`);
    }).catch(() => setMessage(t.failed));
  }, []);

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f5f2] px-5 text-[#2d2927]">
    <section className="w-full max-w-md rounded-2xl border border-[#e6e0dc] bg-white p-7 text-center shadow-sm">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#7a3c47] text-white"><Utensils size={20} /></span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">Wine &amp; Dine</h1>
      <p role="status" className="mt-3 text-sm leading-6 text-[#6e655f]">{message}</p>
      <Link href={language === "nb" ? "/?lang=nb" : "/"} className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-[#7a3c47] px-4 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7a3c47]">{copy[language].open}<ArrowRight size={16} /></Link>
    </section>
  </main>;
}
