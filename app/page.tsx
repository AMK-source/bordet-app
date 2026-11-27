"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Compass,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Star,
  Utensils,
  X,
} from "lucide-react";

type Restaurant = {
  id: number | string;
  name: string;
  cuisine: string;
  neighborhood: string;
  note: string;
  status: "Want to try" | "Been there";
  rating?: number;
  color: string;
  symbol: string;
  art?: FoodArt;
};

type FoodArt = "ramen" | "sushi" | "pasta" | "pizza";

type WorldwideRestaurant = {
  id: string;
  name: string;
  cuisine: string;
  neighborhood: string;
  country: string;
  openStreetMapUrl: string;
};

const STORAGE_KEY = "bordet:preview-restaurants:v2";
const LEGACY_STORAGE_KEY = "bordet:preview-restaurants:v1";

const starterRestaurants: Restaurant[] = [
  { id: 1, name: "Bar Amour", cuisine: "French · Wine bar", neighborhood: "Grünerløkka", note: "The tiny place Maya keeps talking about", status: "Want to try", color: "from-rose-200 via-orange-100 to-amber-50", symbol: "🍷", art: "pasta" },
  { id: 2, name: "Hrimnir Ramen", cuisine: "Japanese · Ramen", neighborhood: "Vulkan", note: "Go on a cold evening", status: "Been there", rating: 5, color: "from-amber-200 via-orange-100 to-yellow-50", symbol: "🍜", art: "ramen" },
  { id: 3, name: "Smalhans", cuisine: "Nordic · Seasonal", neighborhood: "St. Hanshaugen", note: "Book the sharing menu", status: "Want to try", color: "from-lime-200 via-emerald-100 to-stone-50", symbol: "🥬", art: "pasta" },
  { id: 4, name: "Little Saigon", cuisine: "Vietnamese · Casual", neighborhood: "Tøyen", note: "Our favorite after-work pho", status: "Been there", rating: 5, color: "from-sky-200 via-cyan-100 to-stone-50", symbol: "🍲", art: "sushi" },
  { id: 5, name: "Betong", cuisine: "Pizza · Natural wine", neighborhood: "Tøyen", note: "Try the seasonal special", status: "Want to try", color: "from-orange-200 via-red-100 to-stone-50", symbol: "🍕", art: "pizza" },
  { id: 6, name: "Kolonialen", cuisine: "European · Bistro", neighborhood: "Bislett", note: "A lovely long-lunch spot", status: "Been there", rating: 4, color: "from-violet-200 via-rose-100 to-stone-50", symbol: "🍽️", art: "pasta" },
];

const filters = ["Everything", "Want to try", "Been there"] as const;
type Filter = (typeof filters)[number];
type Language = "en" | "nb";

const PROFILE_STORAGE_KEY = "bordet:profile:v1";

const messages = {
  en: {
    appLoading: "Loading your space…",
    language: "Language",
    english: "English",
    norwegian: "Norsk",
    welcomeTitle: "Welcome to Bordet",
    welcomeIntro: "A good table starts with a good list. What should we call you?",
    yourName: "Your name",
    namePlaceholder: "Enter your name",
    profileStored: "Your name and language stay on this browser until accounts are added.",
    continue: "Continue",
    greeting: (name: string) => `Welcome, ${name}!`,
    heroSubtitle: "Your places to try, the meals you loved, all in one place.",
    yourSpace: "Your space",
    dinnerClub: "Dinner Club",
    menu: "Menu",
    restaurants: "Our restaurants",
    planNight: "Plan a night",
    goodFoodPeople: "Good food, good people.",
    keepPlaces: "Keep the places you love in one place, together.",
    addPlace: "Add a place",
    addRestaurant: "Add a restaurant",
    onList: "On your list",
    places: "places",
    stillToExplore: "Still to explore",
    savedForLater: "saved for later",
    yourAverage: "Your average",
    fromRatings: "from {count} ratings",
    myList: "My list",
    findWorldwide: "Find worldwide",
    searchScope: "Search scope",
    filterRestaurants: "Filter restaurants",
    everything: "Everything",
    wantToTry: "Want to try",
    beenThere: "Been there",
    worldSearchHint: "Search restaurant names around the world.",
    searchWorldLabel: "Search restaurants worldwide",
    searchListLabel: "Search your restaurants",
    worldPlaceholder: "Restaurant and city, e.g. ramen in Oslo…",
    listPlaceholder: "Search your places…",
    addToYourList: "Add to your list",
    savedBrowserNotShared: "Saved in this browser. Not shared with a group yet.",
    close: "Close",
    restaurantName: "Restaurant name",
    cuisineStyle: "Cuisine or style",
    neighborhood: "Neighborhood",
    whyGo: "Why do you want to go?",
    savePlace: "Save place",
    cuisineMissing: "Cuisine not added",
    neighborhoodMissing: "Neighborhood not added",
    addedToList: "Added to your list",
    markVisited: "Mark visited",
    yourRating: "Your rating",
    undo: "Undo",
    moveBack: "Move back to want to try",
    remove: "Remove place",
    noPlaces: "No places found",
    tryAnotherSearch: "Try another search or change your filter.",
    searching: "Searching the worldwide restaurant directory…",
    searchFailed: "Restaurant search is temporarily unavailable.",
    enterSearch: "Enter a restaurant name or a cuisine and city to search the world.",
    noWorldResults: "No restaurants found. Try a restaurant name or a city with cuisine, like “sushi in Tokyo”.",
    addressMissing: "Address not listed",
    saveToList: "Save to my list",
    savedToList: "Saved to my list",
    openStreetMap: "OpenStreetMap",
    mapAttribution: "Place data ©",
    mapIncomplete: "Search results may be incomplete.",
    localOnly: "Saved on this browser · Not shared across devices or with a group.",
  },
  nb: {
    appLoading: "Laster inn din side…",
    language: "Språk",
    english: "English",
    norwegian: "Norsk",
    welcomeTitle: "Velkommen til Bordet",
    welcomeIntro: "En god middag starter med en god liste. Hva skal vi kalle deg?",
    yourName: "Navnet ditt",
    namePlaceholder: "Skriv inn navnet ditt",
    profileStored: "Navnet og språket ditt lagres i denne nettleseren inntil kontoer er på plass.",
    continue: "Fortsett",
    greeting: (name: string) => `Velkommen, ${name}!`,
    heroSubtitle: "Stedene du vil prøve, måltidene du likte, samlet på ett sted.",
    yourSpace: "Ditt sted",
    dinnerClub: "Middagsklubben",
    menu: "Meny",
    restaurants: "Restaurantene våre",
    planNight: "Planlegg en kveld",
    goodFoodPeople: "God mat, godt selskap.",
    keepPlaces: "Samle stedene dere liker på ett sted.",
    addPlace: "Legg til et sted",
    addRestaurant: "Legg til restaurant",
    onList: "På listen din",
    places: "steder",
    stillToExplore: "Gjenstår å utforske",
    savedForLater: "lagret til senere",
    yourAverage: "Ditt gjennomsnitt",
    fromRatings: "fra {count} vurderinger",
    myList: "Min liste",
    findWorldwide: "Søk globalt",
    searchScope: "Søkeområde",
    filterRestaurants: "Filtrer restauranter",
    everything: "Alle",
    wantToTry: "Vil prøve",
    beenThere: "Har vært der",
    worldSearchHint: "Søk etter restauranter over hele verden.",
    searchWorldLabel: "Søk etter restauranter globalt",
    searchListLabel: "Søk i restaurantene dine",
    worldPlaceholder: "Restaurant og by, f.eks. ramen i Oslo…",
    listPlaceholder: "Søk i stedene dine…",
    addToYourList: "Legg til på listen din",
    savedBrowserNotShared: "Lagres i denne nettleseren. Deles ikke med en gruppe ennå.",
    close: "Lukk",
    restaurantName: "Restaurantnavn",
    cuisineStyle: "Kjøkken eller stil",
    neighborhood: "Område",
    whyGo: "Hvorfor vil du dra dit?",
    savePlace: "Lagre sted",
    cuisineMissing: "Kjøkken ikke lagt til",
    neighborhoodMissing: "Område ikke lagt til",
    addedToList: "Lagt til på listen din",
    markVisited: "Marker som besøkt",
    yourRating: "Din vurdering",
    undo: "Angre",
    moveBack: "Flytt tilbake til «Vil prøve»",
    remove: "Fjern sted",
    noPlaces: "Ingen steder funnet",
    tryAnotherSearch: "Prøv et annet søk eller endre filteret.",
    searching: "Søker i den globale restaurantoversikten…",
    searchFailed: "Restaurantsøket er midlertidig utilgjengelig.",
    enterSearch: "Skriv inn et restaurantnavn eller kjøkken og by for å søke globalt.",
    noWorldResults: "Ingen restauranter funnet. Prøv et navn eller kjøkken og by, som «sushi i Tokyo». ",
    addressMissing: "Adresse ikke oppgitt",
    saveToList: "Lagre på listen min",
    savedToList: "Lagret på listen min",
    openStreetMap: "OpenStreetMap",
    mapAttribution: "Stedsdata ©",
    mapIncomplete: "Søkeresultatene kan være ufullstendige.",
    localOnly: "Lagret i denne nettleseren · Deles ikke mellom enheter eller med en gruppe.",
  },
} as const;

export default function Home() {
  const [language, setLanguage] = useState<Language>("en");
  const [displayName, setDisplayName] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [profileReady, setProfileReady] = useState(false);
  const [restaurants, setRestaurants] = useState(starterRestaurants);
  const [storageReady, setStorageReady] = useState(false);
  const [filter, setFilter] = useState<Filter>("Everything");
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"list" | "world">("list");
  const [worldResults, setWorldResults] = useState<WorldwideRestaurant[]>([]);
  const [searchingWorld, setSearchingWorld] = useState(false);
  const [worldError, setWorldError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [note, setNote] = useState("");
  const t = messages[language];

  useEffect(() => {
    try {
      const savedProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const profile: unknown = JSON.parse(savedProfile);
        if (profile && typeof profile === "object") {
          const storedName = "name" in profile && typeof profile.name === "string" ? profile.name.trim().slice(0, 40) : "";
          const storedLanguage = "language" in profile && profile.language === "nb" ? "nb" : "en";
          setDisplayName(storedName);
          setNameDraft(storedName);
          setLanguage(storedLanguage);
        }
      }
    } catch {
      // Start with the English welcome screen if profile storage is unreadable.
    } finally {
      setProfileReady(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!profileReady) return;
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ name: displayName, language }));
    } catch {
      // The selected language and name remain available for the current session.
    }
  }, [displayName, language, profileReady]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.every(isRestaurant)) setRestaurants(parsed);
      } else {
        const legacySaved = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacySaved) {
          const legacyParsed: unknown = JSON.parse(legacySaved);
          if (Array.isArray(legacyParsed) && legacyParsed.every(isLegacyRestaurant)) {
            setRestaurants(legacyParsed.map((restaurant) => ({
              ...restaurant,
              rating: restaurant.rating === undefined ? undefined : Math.max(1, Math.min(6, Math.round(restaurant.rating * 0.6))),
            })));
          }
        }
      }
    } catch {
      // Keep the preview usable if browser storage is unavailable.
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(restaurants));
    } catch {
      // Changes remain available for this session if storage is blocked or full.
    }
  }, [restaurants, storageReady]);

  useEffect(() => {
    if (searchMode !== "world" || query.trim().length < 2) {
      setWorldResults([]);
      setWorldError("");
      setSearchingWorld(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearchingWorld(true);
      setWorldError("");
      try {
        const response = await fetch(`/api/restaurants/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        if (!response.ok) throw new Error(t.searchFailed);
        const data: { results: WorldwideRestaurant[] } = await response.json();
        setWorldResults(data.results);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setWorldError(t.searchFailed);
      } finally {
        if (!controller.signal.aborted) setSearchingWorld(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [language, query, searchMode, t.searchFailed]);

  const visibleRestaurants = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return restaurants.filter((restaurant) => {
      const matchesFilter = filter === "Everything" || restaurant.status === filter;
      const matchesQuery =
        !normalizedQuery ||
        `${restaurant.name} ${restaurant.cuisine} ${restaurant.neighborhood}`
          .toLowerCase()
          .includes(normalizedQuery);
      return matchesFilter && matchesQuery;
    });
  }, [filter, query, restaurants]);

  function addRestaurant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    setRestaurants((current) => [
      {
        id: Date.now(),
        name: trimmedName,
        cuisine: cuisine.trim() || t.cuisineMissing,
        neighborhood: neighborhood.trim() || t.neighborhoodMissing,
        note: note.trim() || t.addedToList,
        status: "Want to try",
        color: "from-amber-100 via-orange-50 to-stone-50",
        symbol: "✨",
        art: getFoodArt(`${cuisine} ${trimmedName}`),
      },
      ...current,
    ]);
    setName("");
    setCuisine("");
    setNeighborhood("");
    setNote("");
    setFilter("Everything");
    setQuery("");
    setShowForm(false);
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = nameDraft.trim().slice(0, 40);
    if (cleanName) setDisplayName(cleanName);
  }

  function updateRestaurant(id: Restaurant["id"], update: (restaurant: Restaurant) => Restaurant) {
    setRestaurants((current) => current.map((restaurant) => restaurant.id === id ? update(restaurant) : restaurant));
  }

  function saveWorldRestaurant(result: WorldwideRestaurant) {
    setRestaurants((current) => {
      if (current.some((restaurant) => restaurant.id === result.id)) return current;
      return [{
        id: result.id,
        name: result.name,
        cuisine: result.cuisine || "Restaurant",
        neighborhood: [result.neighborhood, result.country].filter(Boolean).join(", "),
        note: "Found in OpenStreetMap",
        status: "Want to try",
        color: "from-amber-100 via-orange-50 to-stone-50",
        symbol: "🍽️",
        art: getFoodArt(`${result.cuisine} ${result.name}`),
      }, ...current];
    });
  }

  const ratedRestaurants = restaurants.filter((restaurant) => restaurant.status === "Been there" && restaurant.rating !== undefined);
  const averageRating = ratedRestaurants.length
    ? (ratedRestaurants.reduce((sum, restaurant) => sum + (restaurant.rating ?? 0), 0) / ratedRestaurants.length).toFixed(1)
    : "—";
  const filterLabels: Record<Filter, string> = {
    Everything: t.everything,
    "Want to try": t.wantToTry,
    "Been there": t.beenThere,
  };

  if (!profileReady) {
    return <main className="flex min-h-screen items-center justify-center bg-[#f5f0e8] text-sm text-[#89867e]">{t.appLoading}</main>;
  }

  if (!displayName) {
    return (
      <main className="min-h-screen bg-[#f5f0e8] px-5 py-6 text-[#302923] sm:px-8">
        <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-[1080px] flex-col">
          <header className="flex items-center justify-between">
            <a href="#home" className="flex items-center gap-2.5 text-xl font-semibold tracking-tight"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#c45b41] text-white"><Utensils size={18} /></span> bordet<span className="-ml-2 text-[#c45b41]">.</span></a>
            <div className="sm:hidden"><LanguagePicker language={language} onChange={setLanguage} /></div>
          </header>
          <div className="flex flex-1 items-center justify-center py-12">
            <form onSubmit={saveProfile} className="w-full max-w-md rounded-[28px] border border-[#ebe8e0] bg-[#fffdf8] p-7 shadow-[0_24px_70px_-45px_rgba(48,43,35,.35)] sm:p-10">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fbf1d9] text-[#bd8420]"><Sparkles size={22} /></div>
              <h1 className="mt-6 text-3xl font-semibold tracking-[-.04em]">{t.welcomeTitle}</h1>
              <p className="mt-2 text-sm leading-6 text-[#858178]">{t.welcomeIntro}</p>
              <label htmlFor="profile-name" className="mt-7 block text-sm font-medium">{t.yourName}</label>
              <input id="profile-name" autoFocus required pattern=".*\S.*" maxLength={40} autoComplete="given-name" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} placeholder={t.namePlaceholder} className="mt-2 h-12 w-full rounded-xl border border-[#e7ddd1] bg-white px-3 text-sm outline-none transition focus:border-[#c45b41] focus:ring-4 focus:ring-[#c45b41]/10" />
              <button type="submit" className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#c45b41] px-4 text-sm font-semibold text-white transition hover:bg-[#a94a36] focus:outline-none focus:ring-4 focus:ring-[#c45b41]/20">{t.continue}<ArrowRight size={16} /></button>
              <p className="mt-5 text-center text-xs leading-5 text-[#9c988f]">{t.profileStored}</p>
            </form>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f0e8] text-[#302923]">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        <aside className="hidden w-[248px] shrink-0 flex-col border-r border-[#e7ddd1] bg-[#faf6ee] px-6 py-7 lg:flex">
          <a href="#home" className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#c45b41] text-white"><Utensils size={18} strokeWidth={2.3} /></span>
            bordet<span className="text-[#c45b41]">.</span>
          </a>
          <div className="mt-12">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[.17em] text-[#a5a198]">{t.yourSpace}</p>
            <button className="mt-3 flex w-full items-center gap-3 rounded-xl bg-[#f0eee8] px-3 py-3 text-left text-sm font-medium">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fffdf8] text-[#c45b41]"><Utensils size={16} /></span>
              {t.dinnerClub} <ChevronDown className="ml-auto text-[#89867e]" size={15} />
            </button>
          </div>
          <nav className="mt-8 space-y-1 text-sm">
            <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.17em] text-[#a5a198]">{t.menu}</p>
            <a href="#restaurants" className="flex items-center gap-3 rounded-xl bg-[#c45b41]/10 px-3 py-2.5 font-medium text-[#a94a36]"><Compass size={17} /> {t.restaurants} <span className="ml-auto text-xs">{restaurants.length}</span></a>
            <a href="#up-next" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[#77746d] hover:bg-[#f0eee8]"><CalendarDays size={17} /> {t.planNight}</a>
          </nav>
          <div className="mt-auto rounded-2xl border border-[#ebe7dd] bg-[#fffdf8] p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fbf1d9] text-[#bd8420]"><Sparkles size={17} /></div>
            <p className="mt-3 text-sm font-semibold">{t.goodFoodPeople}</p>
            <p className="mt-1 text-xs leading-5 text-[#868279]">{t.keepPlaces}</p>
            <button onClick={() => setShowForm(true)} className="mt-3 flex items-center gap-1 text-xs font-semibold text-[#a94a36]">{t.addPlace} <ArrowRight size={13} /></button>
          </div>
        </aside>

        <section id="home" className="min-w-0 flex-1 px-5 pb-12 pt-5 sm:px-8 lg:px-12 lg:pt-8">
          <header className="flex items-center justify-between border-b border-[#e7ddd1] pb-4 lg:hidden">
            <a href="#home" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#c45b41] text-white"><Utensils size={16} /></span> bordet<span className="-ml-2 text-[#c45b41]">.</span></a>
            <LanguagePicker language={language} onChange={setLanguage} />
          </header>

          <div className="mx-auto max-w-[1050px]">
            <div className="relative mb-9 mt-7 overflow-hidden rounded-[28px] border border-[#ead7c7] bg-[#f0e0d1] shadow-[0_18px_50px_-36px_rgba(90,55,38,.38)] sm:mt-10">
              <div className="grid sm:min-h-[270px] sm:grid-cols-[1.05fr_.95fr]">
                <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-8">
                  <div className="hidden items-center justify-between gap-4 sm:flex">
                    <p className="text-xs font-medium text-[#76685e]">{t.dinnerClub} <span className="mx-1.5">/</span> {t.restaurants}</p>
                    <LanguagePicker language={language} onChange={setLanguage} />
                  </div>
                  <p className="text-xs font-medium text-[#76685e] sm:hidden">{t.dinnerClub} <span className="mx-1.5">/</span> {t.restaurants}</p>
                  <h1 className="mt-3 max-w-lg text-[32px] font-semibold leading-tight tracking-[-.04em] text-[#302923] sm:mt-7 sm:text-[40px]">{t.greeting(displayName)}</h1>
                  <p className="mt-2 max-w-md text-sm leading-6 text-[#76685e] sm:text-base">{t.heroSubtitle}</p>
                  <button onClick={() => setShowForm(true)} className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#c45b41] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a94a36] focus:outline-none focus:ring-4 focus:ring-[#c45b41]/20"><Plus size={17} /> {t.addRestaurant}</button>
                </div>
                <div className="relative hidden min-h-[260px] sm:block">
                  <Image src="/bordet-dinner-table.webp" alt="" aria-hidden priority fill sizes="(max-width: 1200px) 45vw, 500px" className="pointer-events-none object-contain object-right-bottom" />
                </div>
                <div className="relative h-[170px] sm:hidden">
                  <Image src="/bordet-dinner-table.webp" alt="" aria-hidden priority fill sizes="100vw" className="pointer-events-none object-contain object-center" />
                </div>
              </div>
            </div>

            <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#ebe8e0] bg-[#fffdf8] p-4 sm:p-5"><p className="text-xs font-medium text-[#89867e]">{t.onList}</p><p className="mt-2 text-2xl font-semibold tracking-tight">{restaurants.length}<span className="ml-2 text-sm font-normal text-[#9c988f]">{t.places}</span></p></div>
              <div className="rounded-2xl border border-[#ebe8e0] bg-[#fffdf8] p-4 sm:p-5"><p className="text-xs font-medium text-[#89867e]">{t.stillToExplore}</p><p className="mt-2 text-2xl font-semibold tracking-tight">{restaurants.filter((item) => item.status === "Want to try").length}<span className="ml-2 text-sm font-normal text-[#9c988f]">{t.savedForLater}</span></p></div>
              <div id="up-next" className="rounded-2xl border border-[#ebe8e0] bg-[#fffdf8] p-4 sm:p-5"><p className="text-xs font-medium text-[#89867e]">{t.yourAverage}</p><p className="mt-2 flex items-center gap-1.5 text-2xl font-semibold tracking-tight"><Star className="fill-[#e8a83e] text-[#e8a83e]" size={19} /> {averageRating}<span className="ml-1 text-sm font-normal text-[#9c988f]">{t.fromRatings.replace("{count}", String(ratedRestaurants.length))}</span></p></div>
            </div>

            <div className="mb-4 flex items-center gap-1 rounded-xl bg-[#eeece6] p-1 sm:w-fit" role="group" aria-label={t.searchScope}>
              <button type="button" aria-pressed={searchMode === "list"} onClick={() => { setSearchMode("list"); setQuery(""); }} className={`rounded-lg px-3 py-2 text-xs font-medium transition ${searchMode === "list" ? "bg-white text-[#292822] shadow-sm" : "text-[#817e76] hover:text-[#292822]"}`}>{t.myList}</button>
              <button type="button" aria-pressed={searchMode === "world"} onClick={() => { setSearchMode("world"); setQuery(""); }} className={`rounded-lg px-3 py-2 text-xs font-medium transition ${searchMode === "world" ? "bg-white text-[#292822] shadow-sm" : "text-[#817e76] hover:text-[#292822]"}`}>{t.findWorldwide}</button>
            </div>

            <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              {searchMode === "list" ? (
                <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-[#eeece6] p-1" role="group" aria-label={t.filterRestaurants}>
                  {filters.map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium transition ${filter === item ? "bg-white text-[#292822] shadow-sm" : "text-[#817e76] hover:text-[#292822]"}`}>{filterLabels[item]}</button>)}
                </div>
              ) : <p className="text-xs text-[#89867e]">{t.worldSearchHint}</p>}
              <div className="flex gap-2">
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#e7ddd1] bg-[#fffdf8] px-3 sm:w-72 sm:flex-none"><Search size={16} className="shrink-0 text-[#99958c]" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={searchMode === "world" ? t.searchWorldLabel : t.searchListLabel} placeholder={searchMode === "world" ? t.worldPlaceholder : t.listPlaceholder} className="w-full bg-transparent text-sm outline-none placeholder:text-[#aaa69c]" /></label>
              </div>
            </div>

            {showForm && <form onSubmit={addRestaurant} className="mb-5 rounded-2xl border border-[#f0c4b5] bg-[#fffdf8] p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center justify-between"><div><p className="font-semibold">{t.addToYourList}</p><p className="mt-1 text-xs text-[#89867e]">{t.savedBrowserNotShared}</p></div><button type="button" onClick={() => setShowForm(false)} aria-label={t.close} className="rounded-lg p-2 text-[#89867e] hover:bg-[#f3f1ec]"><X size={17} /></button></div>
              <div className="grid gap-3 sm:grid-cols-2"><input autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder={t.restaurantName} className="h-11 rounded-xl border border-[#e7ddd1] bg-white px-3 text-sm outline-none focus:border-[#c45b41]" /><input value={cuisine} onChange={(event) => setCuisine(event.target.value)} placeholder={t.cuisineStyle} className="h-11 rounded-xl border border-[#e7ddd1] bg-white px-3 text-sm outline-none focus:border-[#c45b41]" /><input value={neighborhood} onChange={(event) => setNeighborhood(event.target.value)} placeholder={t.neighborhood} className="h-11 rounded-xl border border-[#e7ddd1] bg-white px-3 text-sm outline-none focus:border-[#c45b41]" /><input value={note} onChange={(event) => setNote(event.target.value)} placeholder={t.whyGo} className="h-11 rounded-xl border border-[#e7ddd1] bg-white px-3 text-sm outline-none focus:border-[#c45b41]" /><button type="submit" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#c45b41] px-4 text-sm font-semibold text-white hover:bg-[#a94a36] sm:col-span-2"><Check size={16} /> {t.savePlace}</button></div>
            </form>}

            <div id="restaurants" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {searchMode === "list" && visibleRestaurants.map((restaurant) => <article key={restaurant.id} className="group overflow-hidden rounded-2xl border border-[#eae7df] bg-[#fffdf8] transition hover:-translate-y-0.5 hover:shadow-[0_12px_35px_-20px_rgba(48,43,35,.3)]">
                <div className={`relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-br ${restaurant.color}`}>
                  <span className="absolute -right-5 -top-12 h-40 w-40 rounded-full border border-white/40" /><span className="absolute -bottom-16 -left-7 h-36 w-36 rounded-full border border-white/50" />
                  <FoodIllustration art={restaurant.art ?? getFoodArt(`${restaurant.cuisine} ${restaurant.note}`)} />
                  <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold ${restaurant.status === "Been there" ? "bg-white/85 text-[#4d7754]" : "bg-white/85 text-[#a96a36]"}`}>{restaurant.status === "Been there" ? t.beenThere : t.wantToTry}</span>
                  {restaurant.rating && <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-[11px] font-semibold"><Star className="fill-[#e8a83e] text-[#e8a83e]" size={12} /> {restaurant.rating}</span>}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-.02em]">{restaurant.name}</h2><p className="mt-1 text-xs text-[#89867e]">{restaurant.cuisine}</p></div></div>
                  <div className="mt-4 flex items-center gap-1.5 text-xs text-[#89867e]"><MapPin size={13} className="text-[#c45b41]" /> {restaurant.neighborhood}</div>
                  <p className="mt-3 truncate border-t border-[#f0eee9] pt-3 text-xs text-[#77746d]">“{restaurant.note}”</p>
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#f0eee9] pt-3">
                    {restaurant.status === "Want to try" ? (
                      <>
                        <button onClick={() => updateRestaurant(restaurant.id, (current) => ({ ...current, status: "Been there", rating: current.rating ?? 5 }))} className="rounded-lg bg-[#f1efe9] px-3 py-2 text-xs font-semibold text-[#5f5b52] transition hover:bg-[#e8e5dc]">{t.markVisited}</button>
                        <button aria-label={`${t.remove} ${restaurant.name}`} title={t.remove} onClick={() => setRestaurants((current) => current.filter((item) => item.id !== restaurant.id))} className="rounded-lg p-2 text-[#89867e] hover:bg-[#f1efe9] hover:text-[#b3482a]"><X size={14} /></button>
                      </>
                    ) : (
                      <>
                        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-[#77746d]">{t.yourRating} <input aria-label={`${t.yourRating}: ${restaurant.name}`} type="range" min="1" max="6" step="1" value={restaurant.rating ?? 5} onChange={(event) => updateRestaurant(restaurant.id, (current) => ({ ...current, rating: Number(event.target.value) }))} className="min-w-0 flex-1 accent-[#c45b41]" /></label>
                        <span className="w-7 text-right text-xs font-semibold">{restaurant.rating ?? 5}/6</span>
                        <button aria-label={`${t.moveBack}: ${restaurant.name}`} title={t.moveBack} onClick={() => updateRestaurant(restaurant.id, (current) => ({ ...current, status: "Want to try", rating: undefined }))} className="rounded-lg px-2 py-2 text-[11px] text-[#89867e] hover:bg-[#f1efe9]">{t.undo}</button>
                        <button aria-label={`${t.remove} ${restaurant.name}`} title={t.remove} onClick={() => setRestaurants((current) => current.filter((item) => item.id !== restaurant.id))} className="rounded-lg p-2 text-[#89867e] hover:bg-[#f1efe9] hover:text-[#b3482a]"><X size={14} /></button>
                      </>
                    )}
                  </div>
                </div>
              </article>)}
            </div>
            {searchMode === "list" && visibleRestaurants.length === 0 && <div className="col-span-full rounded-2xl border border-dashed border-[#d9d5cb] bg-[#fffdf8] py-16 text-center"><Search className="mx-auto text-[#aaa69c]" size={22} /><p className="mt-3 text-sm font-medium">{t.noPlaces}</p><p className="mt-1 text-xs text-[#89867e]">{t.tryAnotherSearch}</p></div>}
            {searchMode === "world" && searchingWorld && <p role="status" className="col-span-full rounded-2xl border border-[#eae7df] bg-[#fffdf8] py-12 text-center text-sm text-[#77746d]">{t.searching}</p>}
            {searchMode === "world" && worldError && <p role="alert" className="col-span-full rounded-2xl border border-[#eac9be] bg-[#fffdf8] py-12 text-center text-sm text-[#a14b35]">{worldError}</p>}
            {searchMode === "world" && query.trim().length < 2 && <p className="col-span-full rounded-2xl border border-dashed border-[#d9d5cb] bg-[#fffdf8] py-12 text-center text-sm text-[#77746d]">{t.enterSearch}</p>}
            {searchMode === "world" && query.trim().length >= 2 && !searchingWorld && !worldError && worldResults.length === 0 && <p className="col-span-full rounded-2xl border border-dashed border-[#d9d5cb] bg-[#fffdf8] py-12 text-center text-sm text-[#77746d]">{t.noWorldResults}</p>}
            {searchMode === "world" && worldResults.map((result) => {
              const saved = restaurants.some((restaurant) => restaurant.id === result.id);
              return <article key={result.id} className="overflow-hidden rounded-2xl border border-[#eae7df] bg-[#fffdf8]">
                <div className="flex h-32 items-center justify-center bg-gradient-to-br from-amber-100 via-orange-50 to-stone-50"><FoodIllustration art={getFoodArt(result.cuisine)} /></div>
                <div className="p-4"><h2 className="truncate text-base font-semibold">{result.name}</h2><p className="mt-1 text-xs text-[#89867e]">{result.cuisine}</p><p className="mt-3 flex items-start gap-1.5 text-xs text-[#77746d]"><MapPin size={13} className="mt-0.5 shrink-0 text-[#c45b41]" /> {[result.neighborhood, result.country].filter(Boolean).join(", ") || t.addressMissing}</p><div className="mt-4 flex items-center justify-between border-t border-[#f0eee9] pt-3"><button disabled={saved} onClick={() => saveWorldRestaurant(result)} className="rounded-lg bg-[#f1efe9] px-3 py-2 text-xs font-semibold text-[#5f5b52] disabled:cursor-default disabled:opacity-60">{saved ? t.savedToList : t.saveToList}</button><a href={result.openStreetMapUrl} target="_blank" rel="noreferrer" className="text-xs text-[#89867e] underline decoration-[#c9c4b8] underline-offset-4">{t.openStreetMap}</a></div></div>
              </article>;
            })}
            {searchMode === "world" && <p className="col-span-full mt-1 text-center text-[11px] text-[#a6a298]">{t.mapAttribution} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline underline-offset-2">OpenStreetMap contributors</a> · {t.mapIncomplete}</p>}
            {searchMode === "list" && <p className="col-span-full mt-3 text-center text-[11px] text-[#a6a298]">{t.localOnly}</p>}
          </div>
        </section>
      </div>
    </main>
  );
}

function getFoodArt(description: string): FoodArt {
  const normalized = description.toLowerCase();
  if (/ramen|noodle|pho|soup/.test(normalized)) return "ramen";
  if (/sushi|japan|vietnam|thai/.test(normalized)) return "sushi";
  if (/pizza|pizzeria/.test(normalized)) return "pizza";
  return "pasta";
}

function FoodIllustration({ art }: { art: FoodArt }) {
  const positions: Record<FoodArt, string> = {
    ramen: "0% 0%",
    sushi: "100% 0%",
    pasta: "0% 100%",
    pizza: "100% 100%",
  };

  return <div aria-hidden="true" className="h-[122px] w-[122px] drop-shadow-[0_12px_12px_rgba(81,49,35,.12)]" style={{ backgroundImage: "url('/bordet-food-sprite.webp')", backgroundPosition: positions[art], backgroundRepeat: "no-repeat", backgroundSize: "200% 200%" }} />;
}

function isRestaurant(value: unknown): value is Restaurant {
  if (!value || typeof value !== "object") return false;
  const restaurant = value as Partial<Restaurant>;
  return (typeof restaurant.id === "number" || typeof restaurant.id === "string") &&
    typeof restaurant.name === "string" &&
    typeof restaurant.cuisine === "string" &&
    typeof restaurant.neighborhood === "string" &&
    typeof restaurant.note === "string" &&
    (restaurant.status === "Want to try" || restaurant.status === "Been there") &&
    (restaurant.rating === undefined || (typeof restaurant.rating === "number" && restaurant.rating >= 1 && restaurant.rating <= 6)) &&
    typeof restaurant.color === "string" &&
    typeof restaurant.symbol === "string";
}

function isLegacyRestaurant(value: unknown): value is Restaurant {
  if (!value || typeof value !== "object") return false;
  const restaurant = value as Partial<Restaurant>;
  return (typeof restaurant.id === "number" || typeof restaurant.id === "string") &&
    typeof restaurant.name === "string" &&
    typeof restaurant.cuisine === "string" &&
    typeof restaurant.neighborhood === "string" &&
    typeof restaurant.note === "string" &&
    (restaurant.status === "Want to try" || restaurant.status === "Been there") &&
    (restaurant.rating === undefined || (typeof restaurant.rating === "number" && restaurant.rating >= 1 && restaurant.rating <= 10)) &&
    typeof restaurant.color === "string" &&
    typeof restaurant.symbol === "string";
}

function LanguagePicker({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  const t = messages[language];
  return (
    <label className="inline-flex items-center rounded-lg border border-[#e7ddd1] bg-[#fffdf8] px-2.5">
      <span className="sr-only">{t.language}</span>
      <select aria-label={t.language} value={language} onChange={(event) => onChange(event.target.value as Language)} className="h-9 cursor-pointer bg-transparent text-xs font-medium text-[#55524b] outline-none">
        <option value="en">{t.english}</option>
        <option value="nb">{t.norwegian}</option>
      </select>
    </label>
  );
}
