import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy and data — Bordet",
  description: "How Bordet handles account, group, and restaurant data.",
};

const copy = {
  en: {
    title: "Privacy and your data",
    intro: "Bordet helps you save restaurant ideas and plan meals with friends. This page explains what the current app stores and who can see it.",
    guestTitle: "Guest use",
    guest: "If you use Bordet without an account, your name, language, restaurant list, and preview groups are kept in this browser's local storage. They are not sent to Bordet's database and are not shared with other people. Clear this browser's site data to remove them.",
    accountTitle: "Accounts and shared groups",
    account: "If you create an account, Supabase Auth stores your email and login credentials. Bordet stores your profile name and language, restaurant lists, group memberships, and 1–6 ratings in the Supabase project configured by the app operator. Group members can see the names and restaurant lists for the groups they share. The app does not store your password.",
    invitationsTitle: "Invitations",
    invitations: "A group invitation stores the recipient's email address and a private link token. The link is usable for seven days and only the invited email address can accept it. The app opens your mail application to send the link; it does not send invitation emails itself. Expired invitation records may remain until the inviter or group owner removes them.",
    searchTitle: "Restaurant search and external links",
    search: "Search text passes through Bordet's search route and is sent to Photon and OpenStreetMap's Overpass service to find restaurant records and available details. When Bordet looks for a restaurant's official website, it also sends the restaurant name and area to Wikidata for an exact-name match. If you choose nearby search, your location is rounded to about 100 metres before it is sent through Bordet to OpenStreetMap to find restaurants within 5 km. Lookups for the same rounded area may be temporarily cached for up to two minutes to reduce repeated provider requests. Bordet does not save your location to your profile or restaurant list. Place information comes from OpenStreetMap contributors. Photos are displayed only when Wikimedia Commons provides reuse terms; credit and license links appear with the image. Map and restaurant website links open third-party services, which have their own privacy policies.",
    rightsTitle: "Export and deletion",
    rights: "Signed-in users can download a JSON copy of their profile, lists, and groups from the account panel. Deleting an account removes its profile, personal lists, ratings, and memberships. Groups owned by that account and their lists are also deleted. Guest data stays in the browser until its site data is cleared.",
    securityTitle: "Security",
    security: "Cloud tables use Supabase row-level security so accounts can only access their own lists and groups they belong to. This page describes the current implementation and is not a substitute for a jurisdiction-specific legal review.",
    contactTitle: "Privacy contact",
    contactEmailMissing: "A contact email for privacy requests has not been configured yet.",
    back: "Back to Bordet",
    change: "Les på norsk",
  },
  nb: {
    title: "Personvern og opplysningene dine",
    intro: "Bordet hjelper deg med å lagre restaurantideer og planlegge middager med venner. Her står det hva appen lagrer, og hvem som kan se opplysningene.",
    guestTitle: "Gjestemodus",
    guest: "Når du bruker Bordet uten konto, lagres navn, språk, restaurantliste og forhåndsvisningsgrupper lokalt i denne nettleseren. Opplysningene sendes ikke til Bordets database og deles ikke med andre. Slett nettleserens nettstedsdata for å fjerne dem.",
    accountTitle: "Kontoer og delte grupper",
    account: "Hvis du oppretter konto, lagrer Supabase Auth e-postadressen og innloggingsopplysningene. Bordet lagrer profilnavn og språk, restaurantlister, gruppemedlemskap og vurderinger fra 1 til 6 i Supabase-prosjektet som appens eier har konfigurert. Medlemmer kan se navnene og restaurantlistene i gruppene de deler. Appen lagrer ikke passordet ditt.",
    invitationsTitle: "Invitasjoner",
    invitations: "En gruppeinvitasjon lagrer mottakerens e-postadresse og en privat lenke. Lenken virker i sju dager, og bare den inviterte e-postadressen kan godta den. Appen åpner e-postprogrammet ditt for å sende lenken; den sender ikke e-post selv. Utløpte invitasjoner kan bli lagret til den som inviterte eller gruppeieren fjerner dem.",
    searchTitle: "Restaurantsøk og eksterne lenker",
    search: "Søketeksten går gjennom Bordets søkerute og sendes til Photon og OpenStreetMaps Overpass-tjeneste for å finne restauranter og tilgjengelige opplysninger. Når Bordet leter etter en restaurants offisielle nettside, sendes også restaurantnavnet og området til Wikidata for å finne et nøyaktig navnetreff. Hvis du velger søk i nærheten, avrundes posisjonen din til omtrent 100 meter før den går gjennom Bordet til OpenStreetMap for å finne restauranter innenfor 5 km. Oppslag for samme avrundede område kan hurtigbufres i opptil to minutter for å redusere gjentatte tjenestekall. Bordet lagrer ikke posisjonen i profilen eller restaurantlisten din. Stedsdata kommer fra OpenStreetMap-bidragsytere. Bilder vises bare når Wikimedia Commons oppgir gjenbruksbetingelser; kreditering og lisens lenkes ved bildet. Kart- og restaurantlenker åpner eksterne tjenester med egne personvernregler.",
    rightsTitle: "Eksport og sletting",
    rights: "Innloggede brukere kan laste ned en JSON-kopi av profil, lister og grupper fra kontopanelet. Sletting av konto fjerner profilen, personlige lister, vurderinger og gruppemedlemskap. Grupper kontoen eier, og listene deres, blir også slettet. Gjestemodusdata blir i nettleseren til nettstedsdataene slettes.",
    securityTitle: "Sikkerhet",
    security: "Skytabellene bruker Supabase radbasert tilgangskontroll, slik at kontoer bare får tilgang til egne lister og grupper de er medlem av. Denne siden beskriver dagens løsning og erstatter ikke en juridisk vurdering for landet appen brukes i.",
    contactTitle: "Personvernkontakt",
    contactEmailMissing: "E-post for personvernforespørsler er ikke konfigurert ennå.",
    back: "Tilbake til Bordet",
    change: "Read in English",
  },
} as const;

const DEFAULT_PRIVACY_CONTACT_EMAIL = "aron_knott@outlook.com";

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  const language = params.lang === "nb" ? "nb" : "en";
  const t = copy[language];
  const privacyContactEmail = getPrivacyContactEmail();

  return <main className="min-h-screen bg-[#f7f5f2] px-5 py-8 text-[#2d2927] sm:px-8 sm:py-12">
    <article className="mx-auto max-w-3xl rounded-2xl border border-[#e6e0dc] bg-white p-6 shadow-sm sm:p-10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee9e5] pb-5">
        <Link href="/" className="text-sm font-semibold text-[#70424a] underline underline-offset-4">{t.back}</Link>
        <Link href={language === "nb" ? "/privacy" : "/privacy?lang=nb"} className="text-xs font-medium text-[#6e655f] underline underline-offset-4">{t.change}</Link>
      </header>
      <h1 className="mt-7 text-3xl font-semibold tracking-tight">{t.title}</h1>
      <p className="mt-3 text-sm leading-7 text-[#6e655f]">{t.intro}</p>
      <section className="mt-7 space-y-6 text-sm leading-7 text-[#554943]">
        <div><h2 className="font-semibold text-[#312a28]">{t.guestTitle}</h2><p className="mt-1">{t.guest}</p></div>
        <div><h2 className="font-semibold text-[#312a28]">{t.accountTitle}</h2><p className="mt-1">{t.account}</p></div>
        <div><h2 className="font-semibold text-[#312a28]">{t.invitationsTitle}</h2><p className="mt-1">{t.invitations}</p></div>
        <div><h2 className="font-semibold text-[#312a28]">{t.searchTitle}</h2><p className="mt-1">{t.search}</p></div>
        <div><h2 className="font-semibold text-[#312a28]">{t.rightsTitle}</h2><p className="mt-1">{t.rights}</p></div>
        <div><h2 className="font-semibold text-[#312a28]">{t.securityTitle}</h2><p className="mt-1">{t.security}</p></div>
        <div><h2 className="font-semibold text-[#312a28]">{t.contactTitle}</h2>{privacyContactEmail ? <p className="mt-1"><a href={`mailto:${privacyContactEmail}`} className="text-[#70424a] underline underline-offset-4">{privacyContactEmail}</a></p> : <p className="mt-1">{t.contactEmailMissing}</p>}</div>
      </section>
    </article>
  </main>;
}

function getPrivacyContactEmail() {
  const configuredEmail = process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL?.trim();
  if (configuredEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail)) return configuredEmail;
  return DEFAULT_PRIVACY_CONTACT_EMAIL;
}
