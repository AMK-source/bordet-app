"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleUserRound,
  Crown,
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  Star,
  Utensils,
  UsersRound,
  X,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { loadCloudSpace, persistRestaurantChanges } from "@/lib/cloud-space";

type Restaurant = {
  id: string;
  name: string;
  cuisine: string;
  neighborhood: string;
  note: string;
  status: "Want to try" | "Been there";
  rating?: number;
  ratingAverage?: number;
  ratingCount?: number;
  ratingDetails?: Array<{ name: string; score: number }>;
  color: string;
  symbol: string;
  externalPlaceId?: string;
  address?: string;
  websiteUrl?: string;
  imageUrl?: string;
  imageAttribution?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSourceUrl?: string;
  mapUrl?: string;
  openStreetMapUrl?: string;
  latitude?: number;
  longitude?: number;
};

type WorldwideRestaurant = {
  id: string;
  name: string;
  cuisine: string;
  address: string;
  neighborhood: string;
  country: string;
  openStreetMapUrl: string;
  websiteUrl?: string;
  imageUrl?: string;
  imageAttribution?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSourceUrl?: string;
  latitude: number;
  longitude: number;
  distanceMeters?: number;
};

type WorldEntryDraft = {
  note: string;
  websiteUrl: string;
};

type GroupMember = {
  id: string;
  name: string;
  email: string;
  role: "owner" | "member";
};

type DiningGroup = {
  id: string;
  name: string;
  members: GroupMember[];
  restaurants: Restaurant[];
};

type LegacyRestaurant = Omit<Restaurant, "id"> & { id: number | string };

const STORAGE_KEY = "bordet:preview-restaurants:v2";
const LEGACY_STORAGE_KEY = "bordet:preview-restaurants:v1";

const filters = ["Everything", "Want to try", "Been there"] as const;
type Filter = (typeof filters)[number];
type Language = "en" | "nb";
type MobileTab = "list" | "groups" | "search" | "profile";
type CloudUser = { id: string; email: string; fullName: string };

const PROFILE_STORAGE_KEY = "bordet:profile:v1";
const GROUPS_STORAGE_KEY = "bordet:groups:v1";
const PENDING_INVITATION_KEY = "bordet:pending-invitation:v1";

const messages = {
  en: {
    appLoading: "Loading your space…",
    retry: "Retry",
    skipToContent: "Skip to content",
    cloudSync: "Your account, groups, and lists sync across devices.",
    cloudNotConfigured: "Cloud accounts are not enabled yet. Guest mode saves only in this browser.",
    cloudSetup: "Add your Supabase project URL and public key, then apply the database migration to enable accounts and sharing.",
    account: "Account",
    email: "Email address",
    password: "Password",
    createAccount: "Create account",
    signIn: "Sign in",
    signOut: "Sign out",
    switchToLogin: "Already have an account? Sign in",
    switchToSignup: "New to Bordet? Create an account",
    forgotPassword: "Forgot your password?",
    resetEmailSent: "Password reset instructions have been sent to your email.",
    verificationSent: "Check your email to confirm your account, then sign in.",
    authError: "We could not sign you in. Check your details and try again.",
    cloudSyncError: "We could not save that change to your account. Try again in a moment.",
    photoSchemaRequired: "To sync a licensed restaurant photo, apply the photo-credits migration from the project README in Supabase.",
    groupCloudNote: "This list is shared with the members of your group.",
    groupAverage: "Group average",
    inviteReady: "Invitation ready for {email}. Send it to let them join this group.",
    sendGroupInvitation: "Create invitation",
    copyInvitation: "Copy invitation link",
    inviteCopied: "Invitation link copied",
    sendInvitationEmail: "Open email",
    invitationEmailSubject: "Join our Bordet dinner group",
    invitationEmailBody: (groupName: string, link: string) => `Join ${groupName} on Bordet: ${link}`,
    invitationExpired: "This invitation is invalid or has expired.",
    invitationAccepted: "You joined the group. Sign in to see its restaurant list.",
    invitationSignIn: "Sign in with the invited email address to accept this group invitation.",
    openBordet: "Open Bordet",
    downloadMyData: "Download my data",
    deleteAccount: "Delete account",
    deleteAccountConfirm: "Delete your account and personal data? Groups you own and their restaurant lists will also be deleted.",
    deleteAccountFailed: "We could not delete this account. Please contact support.",
    privacyPolicy: "Privacy and data",
    language: "Language",
    english: "English",
    norwegian: "Norsk",
    welcomeTitle: "Wine & Dine",
    welcomeIntro: "A good table starts with a good list. What should we call you?",
    welcomeLandingTitle: "Wine & Dine",
    welcomeLead: "Your next great meal starts here.",
    welcomeBack: (name: string) => `Good to have you back, ${name}.`,
    welcomeImageAlt: "A seaside restaurant terrace overlooking the Amalfi coast",
    enterBordet: "Enter Bordet",
    yourName: "Your name",
    namePlaceholder: "Enter your name",
    profileStored: "Guest details stay on this browser only.",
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
    nearbyPlaceholder: "Restaurant or cuisine near you…",
    searchNearMe: "Near me",
    nearbyActive: "Nearby · 5 km",
    nearbyHint: "Your location is rounded before search. Bordet does not save it to your profile or restaurant list.",
    locationDenied: "Location is unavailable. Allow location access and try again.",
    locationUnsupported: "Location search is not available in this browser.",
    locating: "Finding your location…",
    searchingNearby: "Finding restaurants near you…",
    distanceAway: (distance: string) => `${distance} away`,
    directions: "Directions",
    listPlaceholder: "Search your places…",
    addToYourList: "Add to your list",
    savedBrowserNotShared: "Saved in this browser. Not shared with a group yet.",
    close: "Close",
    restaurantName: "Restaurant name",
    cuisineStyle: "Cuisine or style",
    neighborhood: "Neighborhood",
    whyGo: "Comment or note",
    commentPlaceholder: "Add a comment about this restaurant…",
    websitePlaceholder: "https://example.com",
    foundInDirectory: "Found in OpenStreetMap",
    websiteLookupHint: "Leave this blank and Bordet will try to find the website from the restaurant name and area.",
    findingWebsite: "Looking for the website…",
    websiteLookupNotFound: "Restaurant added. No website was found; you can edit the restaurant to add one later.",
    restaurantAlreadySaved: (name: string) => `${name} is already in this list. Open the existing entry to edit it.`,
    editRestaurant: "Edit restaurant",
    saveChanges: "Save changes",
    savePlace: "Save place",
    cuisineMissing: "Cuisine not added",
    restaurantType: "Restaurant",
    neighborhoodMissing: "Neighborhood not added",
    addedToList: "Added to your list",
    markVisited: "Mark visited",
    yourRating: "Your rating",
    ratingScale: ["Very poor", "Poor", "Fair", "Good", "Very good", "Excellent"],
    rateScore: (name: string, score: number, label: string) => `Rate ${name}: ${score} of 6, ${label}`,
    memberRatings: (count: number) => `${count} ${count === 1 ? "member rating" : "member ratings"}`,
    groupRating: "Group rating",
    ratingsCount: (count: number) => count === 1 ? "1 rating" : `${count} ratings`,
    rate: "Rate",
    notRated: "Not rated yet",
    undo: "Undo",
    moveBack: "Move back to want to try",
    remove: "Remove place",
    noPlaces: "No places found",
    tryAnotherSearch: "Try another search or change your filter.",
    searching: "Searching the worldwide restaurant directory…",
    searchFailed: "Restaurant search is temporarily unavailable.",
    goToDashboard: "Go to my restaurant dashboard",
    enterSearch: "Enter a restaurant name or a cuisine and city to search the world.",
    noWorldResults: "No restaurants found. Try a restaurant name or a city with cuisine, like “sushi in Tokyo”.",
    addressMissing: "Address not listed",
    photoUnavailable: "No photo with reuse details listed",
    photoBy: "Photo by",
    photoSource: "Source",
    website: "Restaurant website",
    websiteNotListed: "Website not listed",
    saveToList: "Save to my list",
    savedToList: "Saved to my list",
    openStreetMap: "OpenStreetMap",
    mapAttribution: "Place data ©",
    mapIncomplete: "Search results may be incomplete.",
    localOnly: "Saved on this browser · Not shared across devices or with a group.",
    myRestaurants: "My restaurants",
    yourGroups: "Your groups",
    createGroup: "Create a group",
    noGroups: "Your group lists will appear here.",
    groupPageTitle: (name: string) => name,
    groupPageDescription: "A shared shortlist for the next great dinner.",
    sharedList: "Shared restaurant list",
    createGroupTitle: "Start a group list",
    createGroupIntro: "Give your dinner group a name. You can add friends next.",
    groupName: "Group name",
    groupNamePlaceholder: "e.g. Friday dinner club",
    addFriend: "Add a friend",
    addFriends: "Add friends",
    friendName: "Friend’s name",
    friendEmail: "Email address",
    inviteToGroup: "Add to group",
    members: "Members",
    noMembers: "No other members yet",
    memberPending: "Added in this preview",
    groupPreviewNote: "Preview mode: groups, member profiles, and restaurant lists are saved only in this browser. Friend invitations and live sharing need account setup.",
    profile: "Profile",
    navList: "List",
    navGroups: "Groups",
    navSearch: "Search",
    navProfile: "Profile",
    navAdd: "Add",
    openGroup: "Open group",
    saveProfile: "Save profile",
    owner: "Owner",
    member: "Member",
    addedPlaces: "Places in this group",
    profilePreview: "Profile preview",
    cancel: "Cancel",
    create: "Create group",
    currentGroup: "Current group",
    removeMember: "Remove member",
    saveToGroup: "Add to group list",
    savedToGroup: "On group list",
    friendAlreadyAdded: "This email is already in the group.",
    groupEmptyTitle: "Your group list is ready",
    groupEmptyDescription: "Search for a restaurant or add a place to start planning together.",
  },
  nb: {
    appLoading: "Laster inn din side…",
    retry: "Prøv igjen",
    skipToContent: "Hopp til innholdet",
    cloudSync: "Kontoen, gruppene og listene dine synkroniseres mellom enheter.",
    cloudNotConfigured: "Skydeling er ikke aktivert ennå. Gjestemodus lagrer bare i denne nettleseren.",
    cloudSetup: "Legg inn Supabase-URL og offentlig nøkkel, og kjør databasemigreringen for å aktivere kontoer og deling.",
    account: "Konto",
    email: "E-postadresse",
    password: "Passord",
    createAccount: "Opprett konto",
    signIn: "Logg inn",
    signOut: "Logg ut",
    switchToLogin: "Har du allerede en konto? Logg inn",
    switchToSignup: "Ny på Bordet? Opprett konto",
    forgotPassword: "Glemt passordet?",
    resetEmailSent: "Instruksjoner for å tilbakestille passordet er sendt til e-posten din.",
    verificationSent: "Sjekk e-posten for å bekrefte kontoen, og logg deretter inn.",
    authError: "Vi kunne ikke logge deg inn. Kontroller opplysningene og prøv igjen.",
    cloudSyncError: "Endringen kunne ikke lagres på kontoen din. Prøv igjen om litt.",
    photoSchemaRequired: "For å synkronisere et lisensiert restaurantbilde må du først kjøre bilde-krediteringsmigrasjonen fra README-filen i Supabase.",
    groupCloudNote: "Denne listen deles med medlemmene i gruppen.",
    groupAverage: "Gruppens snitt",
    inviteReady: "Invitasjon klar for {email}. Send den for å invitere personen til gruppen.",
    sendGroupInvitation: "Lag invitasjon",
    copyInvitation: "Kopier invitasjonslenke",
    inviteCopied: "Invitasjonslenken er kopiert",
    sendInvitationEmail: "Åpne e-post",
    invitationEmailSubject: "Bli med i middagsgruppen vår på Bordet",
    invitationEmailBody: (groupName: string, link: string) => `Bli med i ${groupName} på Bordet: ${link}`,
    invitationExpired: "Invitasjonen er ugyldig eller har utløpt.",
    invitationAccepted: "Du er med i gruppen. Logg inn for å se restaurantlisten.",
    invitationSignIn: "Logg inn med e-postadressen invitasjonen ble sendt til.",
    openBordet: "Åpne Bordet",
    downloadMyData: "Last ned opplysningene mine",
    deleteAccount: "Slett konto",
    deleteAccountConfirm: "Slette kontoen og personopplysningene dine? Gruppene du eier og restaurantlistene deres blir også slettet.",
    deleteAccountFailed: "Kontoen kunne ikke slettes. Kontakt kundestøtte.",
    privacyPolicy: "Personvern og data",
    language: "Språk",
    english: "English",
    norwegian: "Norsk",
    welcomeTitle: "Velkommen til Bordet",
    welcomeIntro: "En god middag starter med en god liste. Hva skal vi kalle deg?",
    welcomeLandingTitle: "Velkommen til Bordet",
    welcomeLead: "Neste gode matopplevelse starter her.",
    welcomeBack: (name: string) => `Hyggelig å se deg igjen, ${name}.`,
    welcomeImageAlt: "Restaurantterrasse ved sjøen med utsikt over Amalfikysten",
    enterBordet: "Gå til Bordet",
    yourName: "Navnet ditt",
    namePlaceholder: "Skriv inn navnet ditt",
    profileStored: "Gjestemodus lagrer opplysningene dine bare i denne nettleseren.",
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
    nearbyPlaceholder: "Restaurant eller kjøkken i nærheten…",
    searchNearMe: "I nærheten",
    nearbyActive: "I nærheten · 5 km",
    nearbyHint: "Posisjonen avrundes før søket. Bordet lagrer den ikke i profilen eller restaurantlisten din.",
    locationDenied: "Posisjonen er utilgjengelig. Tillat posisjonstilgang og prøv igjen.",
    locationUnsupported: "Posisjonssøk støttes ikke i denne nettleseren.",
    locating: "Finner posisjonen din…",
    searchingNearby: "Finner restauranter i nærheten…",
    distanceAway: (distance: string) => `${distance} unna`,
    directions: "Veibeskrivelse",
    listPlaceholder: "Søk i stedene dine…",
    addToYourList: "Legg til på listen din",
    savedBrowserNotShared: "Lagres i denne nettleseren. Deles ikke med en gruppe ennå.",
    close: "Lukk",
    restaurantName: "Restaurantnavn",
    cuisineStyle: "Kjøkken eller stil",
    neighborhood: "Område",
    whyGo: "Kommentar eller notat",
    commentPlaceholder: "Skriv et notat om restauranten…",
    websitePlaceholder: "https://eksempel.no",
    foundInDirectory: "Funnet i OpenStreetMap",
    websiteLookupHint: "La feltet stå tomt, så prøver Bordet å finne nettsiden fra navn og område.",
    findingWebsite: "Leter etter nettsiden…",
    websiteLookupNotFound: "Restauranten er lagt til. Fant ingen nettside; du kan redigere stedet og legge den til senere.",
    restaurantAlreadySaved: (name: string) => `${name} finnes allerede på denne listen. Åpne oppføringen som ligger der for å redigere den.`,
    editRestaurant: "Rediger restaurant",
    saveChanges: "Lagre endringer",
    savePlace: "Lagre sted",
    cuisineMissing: "Kjøkken ikke lagt til",
    restaurantType: "Restaurant",
    neighborhoodMissing: "Område ikke lagt til",
    addedToList: "Lagt til på listen din",
    markVisited: "Marker som besøkt",
    yourRating: "Din vurdering",
    ratingScale: ["Svært dårlig", "Dårlig", "Middels", "Bra", "Veldig bra", "Utmerket"],
    rateScore: (name: string, score: number, label: string) => `Vurder ${name}: ${score} av 6, ${label}`,
    memberRatings: (count: number) => `${count} ${count === 1 ? "medlemsvurdering" : "medlemsvurderinger"}`,
    groupRating: "Gruppens vurdering",
    ratingsCount: (count: number) => `${count} ${count === 1 ? "vurdering" : "vurderinger"}`,
    rate: "Vurder",
    notRated: "Ikke vurdert ennå",
    undo: "Angre",
    moveBack: "Flytt tilbake til «Vil prøve»",
    remove: "Fjern sted",
    noPlaces: "Ingen steder funnet",
    tryAnotherSearch: "Prøv et annet søk eller endre filteret.",
    searching: "Søker i den globale restaurantoversikten…",
    searchFailed: "Restaurantsøket er midlertidig utilgjengelig.",
    goToDashboard: "Gå til hovedoversikten",
    enterSearch: "Skriv inn et restaurantnavn eller kjøkken og by for å søke globalt.",
    noWorldResults: "Ingen restauranter funnet. Prøv et navn eller kjøkken og by, som «sushi i Tokyo». ",
    addressMissing: "Adresse ikke oppgitt",
    photoUnavailable: "Ingen bilder med gjenbruksinformasjon oppført",
    photoBy: "Foto av",
    photoSource: "Kilde",
    website: "Restaurantens nettside",
    websiteNotListed: "Nettside ikke oppført",
    saveToList: "Lagre på listen min",
    savedToList: "Lagret på listen min",
    openStreetMap: "OpenStreetMap",
    mapAttribution: "Stedsdata ©",
    mapIncomplete: "Søkeresultatene kan være ufullstendige.",
    localOnly: "Lagret i denne nettleseren · Deles ikke mellom enheter eller med en gruppe.",
    myRestaurants: "Mine restauranter",
    yourGroups: "Gruppene dine",
    createGroup: "Opprett gruppe",
    noGroups: "Gruppenes restaurantlister vises her.",
    groupPageTitle: (name: string) => name,
    groupPageDescription: "En felles liste for neste gode middag.",
    sharedList: "Felles restaurantliste",
    createGroupTitle: "Start en gruppeliste",
    createGroupIntro: "Gi middagsgruppen et navn. Du kan legge til venner etterpå.",
    groupName: "Gruppenavn",
    groupNamePlaceholder: "f.eks. Fredagsgjengen",
    addFriend: "Legg til en venn",
    addFriends: "Legg til venner",
    friendName: "Navn på venn",
    friendEmail: "E-postadresse",
    inviteToGroup: "Legg til i gruppen",
    members: "Medlemmer",
    noMembers: "Ingen andre medlemmer ennå",
    memberPending: "Lagt til i forhåndsvisningen",
    groupPreviewNote: "Forhåndsvisning: grupper, medlemsprofiler og restaurantlister lagres bare i denne nettleseren. Kontoer må settes opp for å invitere venner og dele live.",
    profile: "Profil",
    navList: "Liste",
    navGroups: "Grupper",
    navSearch: "Søk",
    navProfile: "Profil",
    navAdd: "Legg til",
    openGroup: "Åpne gruppe",
    saveProfile: "Lagre profil",
    owner: "Eier",
    member: "Medlem",
    addedPlaces: "Steder i gruppen",
    profilePreview: "Profilforhåndsvisning",
    cancel: "Avbryt",
    create: "Opprett gruppe",
    currentGroup: "Aktiv gruppe",
    removeMember: "Fjern medlem",
    saveToGroup: "Legg til på gruppelisten",
    savedToGroup: "På gruppelisten",
    friendAlreadyAdded: "Denne e-postadressen er allerede i gruppen.",
    groupEmptyTitle: "Gruppelisten er klar",
    groupEmptyDescription: "Søk etter en restaurant eller legg til et sted for å planlegge sammen.",
  },
} as const;

export default function Home() {
  const [language, setLanguage] = useState<Language>("en");
  const [displayName, setDisplayName] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [profileReady, setProfileReady] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>("list");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [groups, setGroups] = useState<DiningGroup[]>([]);
  const [groupsReady, setGroupsReady] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [cloudClient, setCloudClient] = useState<SupabaseClient | null>(null);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudSpaceReady, setCloudSpaceReady] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [authMessage, setAuthMessage] = useState("");
  const [groupDraft, setGroupDraft] = useState("");
  const [friendNameDraft, setFriendNameDraft] = useState("");
  const [friendEmailDraft, setFriendEmailDraft] = useState("");
  const [friendError, setFriendError] = useState("");
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showAccountDialog, setShowAccountDialog] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<GroupMember | null>(null);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const previousCloudUserId = useRef<string | null>(null);
  const [filter, setFilter] = useState<Filter>("Everything");
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"list" | "world">("list");
  const [worldResults, setWorldResults] = useState<WorldwideRestaurant[]>([]);
  const [searchingWorld, setSearchingWorld] = useState(false);
  const [worldError, setWorldError] = useState("");
  const [worldSearchAttempt, setWorldSearchAttempt] = useState(0);
  const [searchCenter, setSearchCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [note, setNote] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [worldEntryDrafts, setWorldEntryDrafts] = useState<Record<string, WorldEntryDraft>>({});
  const [lookingUpWebsite, setLookingUpWebsite] = useState(false);
  const [websiteLookupMessage, setWebsiteLookupMessage] = useState("");
  const [restaurantFormError, setRestaurantFormError] = useState("");
  const [editingRestaurantId, setEditingRestaurantId] = useState<string | null>(null);
  const websiteLookupController = useRef<AbortController | null>(null);
  const t = messages[language];
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? null;
  const activeRestaurants = activeGroup?.restaurants ?? restaurants;
  const activeDialog = selectedProfile
    ? "profile-dialog"
    : showAddFriend && activeGroup
      ? "invite-dialog"
      : showCreateGroup
        ? "group-dialog"
        : showAccountDialog
          ? "account-dialog"
          : null;

  useEffect(() => {
    if (!activeDialog) return;
    const dialog = document.querySelector<HTMLElement>(`[data-accessible-dialog="${activeDialog}"]`);
    if (!dialog) return;
    const dialogElement = dialog;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusableElements = () => Array.from(dialogElement.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ));
    const initialFocus = dialogElement.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
      ?? focusableElements()[0]
      ?? dialogElement;
    initialFocus.focus();

    function handleDialogKeys(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (activeDialog === "profile-dialog") setSelectedProfile(null);
        else if (activeDialog === "invite-dialog") setShowAddFriend(false);
        else if (activeDialog === "group-dialog") setShowCreateGroup(false);
        else setShowAccountDialog(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        dialogElement.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeys);
    return () => {
      document.removeEventListener("keydown", handleDialogKeys);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [activeDialog]);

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
    if (!isSupabaseConfigured()) {
      setCloudReady(true);
      setCloudSpaceReady(true);
      return;
    }

    let client: SupabaseClient;
    try {
      client = createClient();
      setCloudClient(client);
    } catch {
      setCloudError(t.cloudNotConfigured);
      setCloudReady(true);
      return;
    }

    const applyUser = (user: User | null) => {
      if (!user) {
        if (previousCloudUserId.current) restoreGuestPreview();
        previousCloudUserId.current = null;
        setCloudUser(null);
        setCloudSpaceReady(true);
        return;
      }
      const nextUser = toCloudUser(user);
      previousCloudUserId.current = user.id;
      setCloudSpaceReady(false);
      setCloudUser(nextUser);
      setAuthEmail(nextUser.email);
      setDisplayName((current) => current || nextUser.fullName);
      setNameDraft((current) => current || nextUser.fullName);
    };

    void client.auth.getUser().then(({ data, error }) => {
      if (error) setCloudError(t.cloudSyncError);
      applyUser(data.user);
      setCloudReady(true);
    }).catch(() => {
      setCloudError(t.cloudSyncError);
      setCloudReady(true);
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [t.cloudNotConfigured, t.cloudSyncError]);

  useEffect(() => {
    if (!cloudUser || !cloudClient) return;
    let cancelled = false;
    setCloudError("");
    void loadCloudSpace(cloudClient, cloudUser.id).then(({ restaurants: remoteRestaurants, groups: remoteGroups, preferredLanguage, fullName }) => {
      if (cancelled) return;
      const requestedGroupId = new URLSearchParams(window.location.search).get("group");
      setRestaurants(remoteRestaurants);
      setGroups(remoteGroups);
      if (fullName) {
        setDisplayName(fullName);
        setNameDraft(fullName);
      }
      setLanguage(preferredLanguage);
      setActiveGroupId((current) => requestedGroupId && remoteGroups.some((group) => group.id === requestedGroupId)
        ? requestedGroupId
        : current && remoteGroups.some((group) => group.id === current) ? current : null);
      if (requestedGroupId && remoteGroups.some((group) => group.id === requestedGroupId)) setHasEntered(true);
      setGroupsReady(true);
      setStorageReady(true);
      setCloudError("");
      setCloudSpaceReady(true);
    }).catch(() => {
      if (!cancelled) setCloudError(t.cloudSyncError);
    });
    return () => { cancelled = true; };
  }, [cloudClient, cloudUser, t.cloudSyncError]);

  useEffect(() => {
    if (!cloudClient || !cloudUser) return;
    const refresh = () => {
      void loadCloudSpace(cloudClient, cloudUser.id).then((space) => {
        setRestaurants(space.restaurants);
        setGroups(space.groups);
      }).catch(() => setCloudError(t.cloudSyncError));
    };
    const channel = cloudClient.channel(`bordet-space:${cloudUser.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "dining_groups" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "group_members" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "restaurants" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "restaurant_ratings" }, refresh)
      .subscribe();
    return () => { void cloudClient.removeChannel(channel); };
  }, [cloudClient, cloudUser, t.cloudSyncError]);

  useEffect(() => {
    if (!cloudUser || !cloudClient) return;
    const token = window.localStorage.getItem(PENDING_INVITATION_KEY);
    if (!token) return;
    window.localStorage.removeItem(PENDING_INVITATION_KEY);

    void (async () => {
      const { data, error } = await cloudClient.rpc("accept_group_invitation", { invitation_token: token });
      if (error || typeof data !== "string") {
        setAuthMessage(t.invitationExpired);
        return;
      }
      try {
        const space = await loadCloudSpace(cloudClient, cloudUser.id);
        setRestaurants(space.restaurants);
        setGroups(space.groups);
        setActiveGroupId(data);
        setSearchMode("list");
        setSearchCenter(null);
        setMobileTab("list");
        setHasEntered(true);
        setAuthMessage(t.invitationAccepted);
      } catch {
        setCloudError(t.cloudSyncError);
      }
    })().catch(() => setAuthMessage(t.invitationExpired));
  }, [cloudClient, cloudUser, t.cloudSyncError, t.invitationAccepted, t.invitationExpired]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!profileReady || cloudUser) return;
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ name: displayName, language }));
    } catch {
      // The selected language and name remain available for the current session.
    }
  }, [cloudUser, displayName, language, profileReady]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.every(isRestaurant)) setRestaurants(parsed);
        else if (Array.isArray(parsed) && parsed.every(isLegacyRestaurant)) setRestaurants(parsed.map(normalizeLegacyRestaurant));
      } else {
        const legacySaved = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacySaved) {
          const legacyParsed: unknown = JSON.parse(legacySaved);
          if (Array.isArray(legacyParsed) && legacyParsed.every(isLegacyRestaurant)) {
            setRestaurants(legacyParsed.map(normalizeLegacyRatingScale));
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
    if (!storageReady || cloudUser) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(restaurants));
    } catch {
      // Changes remain available for this session if storage is blocked or full.
    }
  }, [cloudUser, restaurants, storageReady]);

  useEffect(() => {
    try {
      const savedGroups = window.localStorage.getItem(GROUPS_STORAGE_KEY);
      if (savedGroups) {
        const parsed: unknown = JSON.parse(savedGroups);
        if (Array.isArray(parsed) && parsed.every(isDiningGroup)) setGroups(parsed);
      }
    } catch {
      // Keep group preview usable if browser storage is unavailable.
    } finally {
      setGroupsReady(true);
    }
  }, []);

  useEffect(() => {
    if (!groupsReady || cloudUser) return;
    try {
      window.localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(groups));
    } catch {
      // Group changes remain available for this session if storage is blocked or full.
    }
  }, [cloudUser, groups, groupsReady]);

  useEffect(() => {
    if (searchMode !== "world" || (query.trim().length < 2 && !searchCenter)) {
      setWorldResults([]);
      setWorldError("");
      setSearchingWorld(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearchingWorld(true);
      setWorldError("");
      setWorldResults([]);
      try {
        const params = new URLSearchParams({ q: query.trim(), lang: language });
        if (searchCenter) {
          params.set("nearby", "true");
          params.set("lat", String(searchCenter.latitude));
          params.set("lon", String(searchCenter.longitude));
        }
        const response = await fetch(`/api/restaurants/search?${params.toString()}`, { signal: controller.signal });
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
  }, [language, query, searchCenter, searchMode, t.searchFailed, worldSearchAttempt]);

  const visibleRestaurants = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return activeRestaurants.filter((restaurant) => {
      const matchesFilter = filter === "Everything" || restaurant.status === filter;
      const matchesQuery =
        !normalizedQuery ||
        `${restaurant.name} ${restaurant.cuisine} ${restaurant.neighborhood}`
          .toLowerCase()
          .includes(normalizedQuery);
      return matchesFilter && matchesQuery;
    });
  }, [activeRestaurants, filter, query]);

  function restoreGuestPreview() {
    setDisplayName("");
    setNameDraft("");
    setLanguage("en");
    try {
      const savedProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const profile: unknown = JSON.parse(savedProfile);
        if (profile && typeof profile === "object") {
          const guestName = "name" in profile && typeof profile.name === "string" ? profile.name : "";
          const guestLanguage = "language" in profile && profile.language === "nb" ? "nb" : "en";
          setDisplayName(guestName);
          setNameDraft(guestName);
          setLanguage(guestLanguage);
        }
      }
      const savedRestaurants = window.localStorage.getItem(STORAGE_KEY);
      const savedGroups = window.localStorage.getItem(GROUPS_STORAGE_KEY);
      if (savedRestaurants) {
        const parsed: unknown = JSON.parse(savedRestaurants);
        if (Array.isArray(parsed) && parsed.every(isRestaurant)) setRestaurants(parsed);
        else if (Array.isArray(parsed) && parsed.every(isLegacyRestaurant)) setRestaurants(parsed.map(normalizeLegacyRestaurant));
      } else {
        setRestaurants([]);
      }
      if (savedGroups) {
        const parsed: unknown = JSON.parse(savedGroups);
        if (Array.isArray(parsed) && parsed.every(isDiningGroup)) setGroups(parsed);
        else if (Array.isArray(parsed) && parsed.every(isLegacyDiningGroup)) setGroups(parsed.map(normalizeLegacyGroup));
      } else {
        setGroups([]);
      }
    } catch {
      setRestaurants([]);
      setGroups([]);
    }
    setActiveGroupId(null);
    setCloudError("");
  }

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage("");
    setCloudError("");
    if (!cloudClient) {
      setAuthMessage(t.cloudNotConfigured);
      return;
    }

    setCloudBusy(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await cloudClient.auth.signUp({
          email: authEmail.trim().toLowerCase(),
          password: authPassword,
          options: {
            data: { full_name: displayName || nameDraft.trim(), preferred_language: language },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (!data.session) setAuthMessage(t.verificationSent);
        else setAuthMessage(t.cloudSync);
      } else {
        const { error } = await cloudClient.auth.signInWithPassword({
          email: authEmail.trim().toLowerCase(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthMessage(t.cloudSync);
      }
      setAuthPassword("");
    } catch {
      setAuthMessage(t.authError);
    } finally {
      setCloudBusy(false);
    }
  }

  async function sendPasswordReset() {
    if (!cloudClient || !authEmail.trim()) {
      setAuthMessage(t.authError);
      return;
    }
    setCloudBusy(true);
    try {
      const { error } = await cloudClient.auth.resetPasswordForEmail(authEmail.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset-password?lang=${language}`,
      });
      if (error) throw error;
      setAuthMessage(t.resetEmailSent);
    } catch {
      setAuthMessage(t.authError);
    } finally {
      setCloudBusy(false);
    }
  }

  async function signOut() {
    if (!cloudClient) return;
    setCloudBusy(true);
    try {
      const { error } = await cloudClient.auth.signOut();
      if (error) throw error;
    } catch {
      setCloudError(t.authError);
      setCloudBusy(false);
      return;
    }
    restoreGuestPreview();
    setCloudUser(null);
    setAuthMessage("");
    setCloudBusy(false);
  }

  function exportMyData() {
    const data = {
      exportedAt: new Date().toISOString(),
      profile: { name: displayName, email: cloudUser?.email ?? "", language },
      restaurants,
      groups,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "bordet-account-data.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function deleteAccount() {
    if (!cloudClient || !cloudUser || !window.confirm(t.deleteAccountConfirm)) return;
    setCloudBusy(true);
    try {
      const { error } = await cloudClient.rpc("delete_my_account");
      if (error) throw error;
    } catch {
      setCloudError(t.deleteAccountFailed);
      setCloudBusy(false);
      return;
    }
    try {
      await cloudClient.auth.signOut();
    } catch {
      // The account is already deleted; clear the local session either way.
    }
    restoreGuestPreview();
    setCloudUser(null);
    setAuthMessage("");
    setCloudBusy(false);
  }

  function changeLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
    if (cloudClient && cloudUser) {
      void (async () => {
        try {
          const { error } = await cloudClient.from("profiles").update({ preferred_language: nextLanguage }).eq("id", cloudUser.id);
          if (error) setCloudError(t.cloudSyncError);
        } catch {
          setCloudError(t.cloudSyncError);
        }
      })();
    }
  }

  function goToDashboard() {
    websiteLookupController.current?.abort();
    websiteLookupController.current = null;
    setActiveGroupId(null);
    setSearchMode("list");
    setSearchCenter(null);
    setWorldError("");
    setQuery("");
    setFilter("Everything");
    setShowForm(false);
    setName("");
    setCuisine("");
    setNeighborhood("");
    setNote("");
    setWebsiteUrl("");
    setEditingRestaurantId(null);
    setLookingUpWebsite(false);
    setWebsiteLookupMessage("");
    setRestaurantFormError("");
    setMobileTab("list");
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function resetRestaurantForm() {
    setEditingRestaurantId(null);
    setName("");
    setCuisine("");
    setNeighborhood("");
    setNote("");
    setWebsiteUrl("");
  }

  function openAddRestaurantForm() {
    websiteLookupController.current?.abort();
    websiteLookupController.current = null;
    setLookingUpWebsite(false);
    resetRestaurantForm();
    setWebsiteLookupMessage("");
    setRestaurantFormError("");
    setShowForm(true);
  }

  function closeRestaurantForm() {
    websiteLookupController.current?.abort();
    websiteLookupController.current = null;
    resetRestaurantForm();
    setLookingUpWebsite(false);
    setRestaurantFormError("");
    setShowForm(false);
  }

  function startEditingRestaurant(restaurant: Restaurant) {
    websiteLookupController.current?.abort();
    websiteLookupController.current = null;
    setLookingUpWebsite(false);
    setEditingRestaurantId(restaurant.id);
    setName(restaurant.name);
    setCuisine(restaurant.cuisine);
    setNeighborhood(restaurant.neighborhood);
    setNote(restaurant.note);
    setWebsiteUrl(restaurant.websiteUrl ?? "");
    setWebsiteLookupMessage("");
    setRestaurantFormError("");
    setShowForm(true);
    window.setTimeout(() => document.getElementById("restaurant-entry-form")?.scrollIntoView({ behavior: "auto", block: "start" }), 0);
  }

  function saveRestaurantEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingRestaurantId || !name.trim()) return;
    const id = editingRestaurantId;
    const duplicate = activeRestaurants.find((restaurant) => restaurant.id !== id && isSameRestaurant(restaurant, {
      name: name.trim(),
      neighborhood: neighborhood.trim(),
    }));
    if (duplicate) {
      setRestaurantFormError(t.restaurantAlreadySaved(duplicate.name));
      return;
    }
    setRestaurantFormError("");
    updateRestaurant(id, (current) => ({
      ...current,
      name: name.trim(),
      cuisine: cuisine.trim() || t.cuisineMissing,
      neighborhood: neighborhood.trim() || t.neighborhoodMissing,
      note: note.trim(),
      websiteUrl: normalizeWebsiteInput(websiteUrl),
    }));
    closeRestaurantForm();
  }

  function updateActiveRestaurants(update: (current: Restaurant[]) => Restaurant[]) {
    const previous = activeGroup?.restaurants ?? restaurants;
    const next = update(previous);
    if (activeGroupId) {
      setGroups((current) => current.map((group) => group.id === activeGroupId
        ? { ...group, restaurants: next }
        : group));
    } else {
      setRestaurants(next);
    }

    if (cloudClient && cloudUser) {
      void persistRestaurantChanges(cloudClient, cloudUser.id, activeGroupId, previous, next)
        .then(() => setCloudError(""))
        .catch((error: unknown) => setCloudError(isPhotoSchemaError(error) ? t.photoSchemaRequired : t.cloudSyncError));
    }
  }

  async function addRestaurant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    if (editingRestaurantId) {
      saveRestaurantEdit(event);
      return;
    }

    const duplicate = activeRestaurants.find((restaurant) => isSameRestaurant(restaurant, {
      name: trimmedName,
      neighborhood: neighborhood.trim(),
    }));
    if (duplicate) {
      setRestaurantFormError(t.restaurantAlreadySaved(duplicate.name));
      return;
    }
    setRestaurantFormError("");

    let resolvedWebsiteUrl = normalizeWebsiteInput(websiteUrl);
    const attemptedWebsiteLookup = !resolvedWebsiteUrl;
    setWebsiteLookupMessage("");
    if (attemptedWebsiteLookup) {
      const controller = new AbortController();
      websiteLookupController.current = controller;
      setLookingUpWebsite(true);
      try {
        resolvedWebsiteUrl = await lookupRestaurantWebsite(trimmedName, neighborhood.trim(), language, controller.signal);
      } finally {
        if (websiteLookupController.current === controller) websiteLookupController.current = null;
        setLookingUpWebsite(false);
      }
      if (controller.signal.aborted) return;
    }

    updateActiveRestaurants((current) => [
      {
        id: createLocalId(),
        name: trimmedName,
        cuisine: cuisine.trim() || t.cuisineMissing,
        neighborhood: neighborhood.trim() || t.neighborhoodMissing,
        note: note.trim() || t.addedToList,
        websiteUrl: resolvedWebsiteUrl,
        status: "Want to try",
        color: "from-amber-100 via-orange-50 to-stone-50",
        symbol: "✨",
      },
      ...current,
    ]);
    if (attemptedWebsiteLookup && !resolvedWebsiteUrl) setWebsiteLookupMessage(t.websiteLookupNotFound);
    resetRestaurantForm();
    setFilter("Everything");
    setQuery("");
    setShowForm(false);
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = nameDraft.trim().slice(0, 40);
    if (cleanName) {
      setDisplayName(cleanName);
      if (cloudClient && cloudUser) {
        void (async () => {
          try {
            const { error } = await cloudClient.from("profiles").update({ full_name: cleanName, preferred_language: language }).eq("id", cloudUser.id);
            if (error) setCloudError(t.cloudSyncError);
          } catch {
            setCloudError(t.cloudSyncError);
          }
        })();
      }
      setGroups((current) => current.map((group) => ({
        ...group,
        members: group.members.map((member) => member.id === "owner" ? { ...member, name: cleanName } : member),
      })));
      setHasEntered(true);
    }
  }

  function updateRestaurant(id: Restaurant["id"], update: (restaurant: Restaurant) => Restaurant) {
    updateActiveRestaurants((current) => current.map((restaurant) => restaurant.id === id ? update(restaurant) : restaurant));
  }

  function setWorldEntryDraft(result: WorldwideRestaurant, field: keyof WorldEntryDraft, value: string) {
    setWorldEntryDrafts((current) => {
      const previous = current[result.id] ?? { note: "", websiteUrl: result.websiteUrl ?? "" };
      return { ...current, [result.id]: { ...previous, [field]: value } };
    });
  }

  function saveWorldRestaurant(result: WorldwideRestaurant, draft: WorldEntryDraft) {
    updateActiveRestaurants((current) => {
      const identity = {
        name: result.name,
        address: result.address,
        neighborhood: [result.neighborhood, result.country].filter(Boolean).join(", "),
        externalPlaceId: result.id,
      };
      if (current.some((restaurant) => isSameRestaurant(restaurant, identity))) return current;
      return [{
        id: createLocalId(),
        name: result.name,
        cuisine: result.cuisine || "Restaurant",
        neighborhood: [result.neighborhood, result.country].filter(Boolean).join(", "),
        note: draft.note.trim() || t.foundInDirectory,
        status: "Want to try",
        color: "from-amber-100 via-orange-50 to-stone-50",
        symbol: "🍽️",
        externalPlaceId: result.id,
        address: result.address,
        websiteUrl: normalizeWebsiteInput(draft.websiteUrl),
        imageUrl: result.imageUrl,
        imageAttribution: result.imageAttribution,
        imageLicense: result.imageLicense,
        imageLicenseUrl: result.imageLicenseUrl,
        imageSourceUrl: result.imageSourceUrl,
        mapUrl: result.openStreetMapUrl,
        openStreetMapUrl: result.openStreetMapUrl,
        latitude: result.latitude,
        longitude: result.longitude,
      }, ...current];
    });
    setWorldEntryDrafts((current) => {
      const next = { ...current };
      delete next[result.id];
      return next;
    });
  }

  function searchNearby() {
    if (searchCenter) {
      setSearchCenter(null);
      setWorldError("");
      return;
    }
    if (!navigator.geolocation) {
      setWorldError(t.locationUnsupported);
      return;
    }
    setLocating(true);
    setWorldError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // Round to about 100 m before sending the location to the search provider.
        setSearchCenter({
          latitude: Math.round(coords.latitude * 1000) / 1000,
          longitude: Math.round(coords.longitude * 1000) / 1000,
        });
        setLocating(false);
      },
      () => {
        setWorldError(t.locationDenied);
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = groupDraft.trim();
    if (!cleanName || !displayName) return;

    if (cloudClient && cloudUser) {
      void (async () => {
        try {
          const { data, error } = await cloudClient.from("dining_groups").insert({ name: cleanName.slice(0, 60), created_by: cloudUser.id })
            .select("id, name")
            .single();
          if (error || !data) {
            setCloudError(t.cloudSyncError);
            return;
          }
          const group: DiningGroup = {
            id: data.id as string,
            name: data.name as string,
            members: [{ id: cloudUser.id, name: displayName, email: cloudUser.email, role: "owner" }],
            restaurants: [],
          };
          setGroups((current) => [group, ...current]);
          setActiveGroupId(group.id);
          setGroupDraft("");
          setShowCreateGroup(false);
          setSearchMode("list");
          setSearchCenter(null);
          setFilter("Everything");
          setCloudError("");
        } catch {
          setCloudError(t.cloudSyncError);
        }
      })();
      return;
    }

    const newGroup: DiningGroup = {
      id: createLocalId(),
      name: cleanName.slice(0, 60),
      members: [{ id: "owner", name: displayName, email: "", role: "owner" }],
      restaurants: [],
    };
    setGroups((current) => [newGroup, ...current]);
    setActiveGroupId(newGroup.id);
    setGroupDraft("");
    setShowCreateGroup(false);
    setSearchMode("list");
    setSearchCenter(null);
    setFilter("Everything");
  }

  function addFriend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeGroup) return;
    const cleanName = friendNameDraft.trim();
    const cleanEmail = friendEmailDraft.trim().toLowerCase();
    if (!cleanEmail || ((!cloudClient || !cloudUser) && !cleanName)) return;
    if (activeGroup.members.some((member) => member.email.toLowerCase() === cleanEmail)) {
      setFriendError(t.friendAlreadyAdded);
      return;
    }

    if (cloudClient && cloudUser) {
      let token: string;
      try {
        token = createSecureUuid();
      } catch {
        setFriendError(t.cloudSyncError);
        return;
      }
      void (async () => {
        try {
          const { data, error } = await cloudClient.from("group_invitations").insert({
            group_id: activeGroup.id,
            invited_email: cleanEmail,
            invitation_token: token,
            invited_by: cloudUser.id,
          }).select("invitation_token").single();
          if (error || !data) {
            setFriendError(t.cloudSyncError);
            return;
          }
          const url = new URL("/invite", window.location.origin);
          url.searchParams.set("token", String(data.invitation_token));
          url.searchParams.set("lang", language);
          setInviteLink(url.toString());
          setInviteEmail(cleanEmail);
          setFriendError("");
        } catch {
          setFriendError(t.cloudSyncError);
        }
      })();
      return;
    }

    setGroups((current) => current.map((group) => group.id === activeGroup.id
      ? { ...group, members: [...group.members, { id: createLocalId(), name: cleanName.slice(0, 60), email: cleanEmail, role: "member" }] }
      : group));
    setFriendNameDraft("");
    setFriendEmailDraft("");
    setFriendError("");
    setShowAddFriend(false);
  }

  function removeFriend(memberId: string) {
    if (!activeGroup) return;
    if (cloudClient && cloudUser) {
      void (async () => {
        try {
          const { error } = await cloudClient.from("group_members").delete().eq("group_id", activeGroup.id).eq("user_id", memberId);
          if (error) {
            setCloudError(t.cloudSyncError);
            return;
          }
          setGroups((current) => current.map((group) => group.id === activeGroup.id
            ? { ...group, members: group.members.filter((member) => member.id !== memberId) }
            : group));
          setSelectedProfile(null);
        } catch {
          setCloudError(t.cloudSyncError);
        }
      })();
      return;
    }
    setGroups((current) => current.map((group) => group.id === activeGroup.id
      ? { ...group, members: group.members.filter((member) => member.id !== memberId) }
      : group));
    setSelectedProfile(null);
  }

  const ratedRestaurants = activeRestaurants.filter((restaurant) => restaurant.status === "Been there" && (restaurant.ratingAverage !== undefined || restaurant.rating !== undefined));
  const ratedCount = ratedRestaurants.reduce((sum, restaurant) => sum + (activeGroup ? restaurant.ratingCount ?? Number(restaurant.rating !== undefined) : Number(restaurant.rating !== undefined)), 0);
  const averageRating = ratedCount
    ? (ratedRestaurants.reduce((sum, restaurant) => {
      const count = activeGroup ? restaurant.ratingCount ?? Number(restaurant.rating !== undefined) : Number(restaurant.rating !== undefined);
      const score = activeGroup ? restaurant.ratingAverage ?? restaurant.rating ?? 0 : restaurant.rating ?? 0;
      return sum + score * count;
    }, 0) / ratedCount).toFixed(1)
    : "—";
  const filterLabels: Record<Filter, string> = {
    Everything: t.everything,
    "Want to try": t.wantToTry,
    "Been there": t.beenThere,
  };
  const mobileNavigation = [
    { id: "list" as const, label: t.navList, Icon: Utensils },
    { id: "search" as const, label: t.navSearch, Icon: Search },
    { id: "add" as const, label: t.navAdd, Icon: Plus },
    { id: "groups" as const, label: t.navGroups, Icon: UsersRound },
    { id: "profile" as const, label: t.navProfile, Icon: CircleUserRound },
  ];

  function navigateMobile(tab: MobileTab) {
    setMobileTab(tab);
    if (tab !== "search") setSearchCenter(null);
    if (tab === "search") {
      setSearchMode("world");
      setQuery("");
    } else if (tab === "list") {
      setSearchMode("list");
      setSearchCenter(null);
      setQuery("");
    }
  }

  const accountPanel = <section aria-label={t.account} className="rounded-xl border border-[#e6e0dc] bg-white p-5">
    <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#92626b]">{t.account}</p>
    {cloudUser ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><p className="truncate text-sm font-semibold">{cloudUser.email}</p><p className="mt-1 text-xs text-[#6e655f]">{t.cloudSync}</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={exportMyData} disabled={cloudBusy} className="h-9 rounded-lg border border-[#e4dfdb] px-3 text-xs font-semibold text-[#70424a] disabled:opacity-60">{t.downloadMyData}</button><button type="button" onClick={signOut} disabled={cloudBusy} className="h-9 rounded-lg border border-[#e4dfdb] px-3 text-xs font-semibold text-[#70424a] disabled:opacity-60">{t.signOut}</button><button type="button" onClick={() => void deleteAccount()} disabled={cloudBusy} className="h-9 rounded-lg border border-[#ead6d3] px-3 text-xs font-semibold text-[#963f47] disabled:opacity-60">{t.deleteAccount}</button></div>
    </div> : !cloudReady ? <p role="status" className="mt-3 text-sm text-[#6e655f]">{t.appLoading}</p> : isSupabaseConfigured() ? <form onSubmit={submitAccount} className="mt-4 space-y-3">
      <label className="block text-xs font-medium text-[#554943]">{t.email}<input type="email" required autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#e4dfdb] px-3 text-sm outline-none focus:border-[#92626b] focus:ring-2 focus:ring-[#92626b]/15" /></label>
      <label className="block text-xs font-medium text-[#554943]">{t.password}<input type="password" required minLength={8} autoComplete={authMode === "signup" ? "new-password" : "current-password"} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#e4dfdb] px-3 text-sm outline-none focus:border-[#92626b] focus:ring-2 focus:ring-[#92626b]/15" /></label>
      <button type="submit" disabled={cloudBusy} className="inline-flex h-10 items-center justify-center rounded-lg bg-[#7a3c47] px-4 text-sm font-semibold text-white disabled:opacity-60">{cloudBusy ? t.appLoading : authMode === "signup" ? t.createAccount : t.signIn}</button>
      <button type="button" onClick={() => { setAuthMode(authMode === "signup" ? "signin" : "signup"); setAuthMessage(""); }} className="ml-3 min-h-10 text-left text-xs font-medium text-[#70424a] underline underline-offset-4">{authMode === "signup" ? t.switchToLogin : t.switchToSignup}</button>
      {authMode === "signin" && <button type="button" onClick={() => void sendPasswordReset()} disabled={cloudBusy} className="block min-h-10 text-left text-xs font-medium text-[#70424a] underline underline-offset-4">{t.forgotPassword}</button>}
    </form> : <div className="mt-3"><p className="text-sm font-medium text-[#43383a]">{t.cloudNotConfigured}</p><p className="mt-2 text-xs leading-5 text-[#6e655f]">{t.cloudSetup}</p></div>}
    {authMessage && <p role="status" className="mt-3 rounded-lg bg-[#f5f1ee] p-3 text-xs leading-5 text-[#70424a]">{authMessage}</p>}
    {cloudError && <p role="alert" className="mt-3 rounded-lg bg-[#fcf2f1] p-3 text-xs leading-5 text-[#9a443d]">{cloudError}</p>}
    <Link href={language === "nb" ? "/privacy?lang=nb" : "/privacy"} className="mt-4 inline-block text-xs font-medium text-[#70424a] underline underline-offset-4">{t.privacyPolicy}</Link>
  </section>;

  if (!profileReady || !cloudReady || (cloudUser && !cloudSpaceReady)) {
    return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f7f5f2] px-5 text-center text-sm text-[#6e655f]">
      <p role={cloudError ? "alert" : "status"}>{cloudError || t.appLoading}</p>
      {cloudUser && !cloudSpaceReady && <div className="flex gap-2"><button type="button" onClick={() => setCloudUser((current) => current ? { ...current } : current)} className="h-10 rounded-lg border border-[#e4dfdb] bg-white px-4 text-xs font-semibold text-[#70424a]">{t.retry}</button><button type="button" onClick={() => void signOut()} className="h-10 rounded-lg bg-[#7a3c47] px-4 text-xs font-semibold text-white">{t.signOut}</button></div>}
    </main>;
  }

  if (!hasEntered) {
    return (
      <main className="app-safe-top min-h-screen bg-[#f7f5f2] px-4 py-4 text-[#2d2927] sm:px-8 sm:py-6">
        <a href="#main-content" className="skip-link">{t.skipToContent}</a>
        <header className="mx-auto flex h-12 max-w-[1440px] items-center justify-between">
          <a href="#home" className="flex items-center gap-2.5 text-xl font-semibold tracking-tight"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#7a3c47] text-white"><Utensils size={18} /></span> bordet<span className="-ml-2 text-[#7a3c47]">.</span></a>
          <LanguagePicker language={language} onChange={changeLanguage} />
        </header>
        <section id="main-content" className="relative mx-auto mt-4 min-h-[calc(100svh-96px)] max-w-[1440px] overflow-hidden rounded-2xl bg-[#d6ccca] sm:mt-5 sm:min-h-[calc(100svh-112px)] sm:rounded-3xl">
          <Image src="/bordet-welcome.webp" alt={t.welcomeImageAlt} fill priority sizes="100vw" className="object-cover object-center" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#2b2022]/40 via-transparent to-[#2b2022]/5" />
          <div className="absolute inset-x-3 bottom-3 sm:inset-x-8 sm:bottom-8 lg:left-12 lg:right-auto lg:bottom-12">
            <div className="w-full max-w-[540px] rounded-xl border border-white/70 bg-white/95 p-5 shadow-[0_24px_70px_-40px_rgba(43,32,34,.55)] backdrop-blur-md sm:rounded-2xl sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#92626b]">{t.welcomeLead}</p>
              <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-[-.04em] sm:text-[46px]">{t.welcomeLandingTitle}</h1>
              <p className="mt-3 max-w-md text-sm leading-6 text-[#6e655f]">{displayName ? t.welcomeBack(displayName) : t.heroSubtitle}</p>
              {!displayName ? (
                <form onSubmit={saveProfile} className="mt-6">
                  <label htmlFor="profile-name" className="block text-sm font-medium">{t.yourName}</label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input id="profile-name" autoFocus required pattern=".*\S.*" maxLength={40} autoComplete="given-name" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} placeholder={t.namePlaceholder} className="h-12 min-w-0 flex-1 rounded-lg border border-[#e4dfdb] bg-white px-3 text-sm outline-none transition focus:border-[#92626b] focus:ring-4 focus:ring-[#92626b]/10" />
                    <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#7a3c47] px-5 text-sm font-semibold text-white transition hover:bg-[#612d36] focus:outline-none focus:ring-4 focus:ring-[#7a3c47]/20">{t.continue}<ArrowRight size={16} /></button>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-[#6e655f]">{t.profileStored}</p>
                </form>
              ) : <button type="button" onClick={() => setHasEntered(true)} className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#7a3c47] px-5 text-sm font-semibold text-white transition hover:bg-[#612d36] focus:outline-none focus:ring-4 focus:ring-[#7a3c47]/20">{t.enterBordet}<ArrowRight size={16} /></button>}
              <Link href={language === "nb" ? "/privacy?lang=nb" : "/privacy"} className="mt-4 inline-block text-xs text-[#70424a] underline underline-offset-4">{t.privacyPolicy}</Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f5f2] text-[#2d2927]">
      <a href="#main-content" className="skip-link">{t.skipToContent}</a>
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-[264px] shrink-0 flex-col border-r border-[#e6e0dc] bg-white px-5 py-6 lg:flex">
          <button type="button" aria-label={t.goToDashboard} title={t.goToDashboard} onClick={goToDashboard} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 text-xl font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a3c47]"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#7a3c47] text-white"><Utensils size={18} /></span> bordet<span className="-ml-2 text-[#7a3c47]">.</span></button>
          <div className="mt-10">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-[#6e655f]">{t.menu}</p>
            <button type="button" onClick={() => { setActiveGroupId(null); setSearchMode("list"); setSearchCenter(null); setQuery(""); }} className={`mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${!activeGroup ? "bg-[#f3e9e9] text-[#7a3c47]" : "text-[#5d5450] hover:bg-[#f8f6f3]"}`}><Utensils size={17} />{t.myRestaurants}<span className="ml-auto text-xs text-[#6e655f]">{restaurants.length}</span></button>
          </div>
          <div className="mt-8">
            <div className="flex items-center justify-between px-3"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#6e655f]">{t.yourGroups}</p><button type="button" onClick={() => setShowCreateGroup(true)} aria-label={t.createGroup} title={t.createGroup} className="rounded-md p-1 text-[#6e655f] hover:bg-[#f3e9e9] hover:text-[#7a3c47]"><Plus size={16} /></button></div>
            <div className="mt-2 space-y-1">
              {groups.map((group) => <button key={group.id} type="button" onClick={() => { setActiveGroupId(group.id); setSearchMode("list"); setSearchCenter(null); setQuery(""); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${activeGroupId === group.id ? "bg-[#f3e9e9] font-medium text-[#7a3c47]" : "text-[#5d5450] hover:bg-[#f8f6f3]"}`}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#e9e2dd] bg-white text-[11px] font-semibold text-[#92626b]">{getInitials(group.name)}</span><span className="min-w-0 flex-1 truncate">{group.name}</span><span className="text-xs text-[#6e655f]">{group.restaurants.length}</span></button>)}
              {groups.length === 0 && <p className="px-3 py-2 text-xs leading-5 text-[#6e655f]">{t.noGroups}</p>}
            </div>
            <button type="button" onClick={() => setShowCreateGroup(true)} className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#92626b] hover:bg-[#f8f6f3]"><Plus size={15} />{t.createGroup}</button>
          </div>
          <div className="mt-auto border-t border-[#f1ece9] pt-4">
            <button type="button" onClick={() => setSelectedProfile({ id: "owner", name: displayName, email: "", role: "owner" })} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-[#f8f6f3]"><Avatar name={displayName} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{displayName}</span><span className="block text-xs text-[#6e655f]">{t.profile}</span></span><ChevronDown size={15} className="text-[#6e655f]" /></button>
            <p className="px-2 pt-3 text-[11px] leading-5 text-[#6e655f]">{cloudUser ? t.cloudSync : t.localOnly}</p>
          </div>
        </aside>

        <section id="home" className="app-safe-top app-safe-bottom min-w-0 flex-1 px-5 sm:px-8 lg:px-12">
          <header id="main-content" className="sticky top-[env(safe-area-inset-top)] z-30 -mx-5 flex items-center justify-between border-b border-[#e8e2de] bg-[#f7f5f2]/90 px-5 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8 sm:py-4 lg:relative lg:top-auto lg:mx-0 lg:border-[#e6e0dc] lg:bg-transparent lg:px-0 lg:py-5 lg:backdrop-blur-none">
            <button type="button" aria-label={t.goToDashboard} title={t.goToDashboard} onClick={goToDashboard} className="flex cursor-pointer items-center gap-2 rounded-lg text-lg font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a3c47] lg:hidden"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#7a3c47] text-white"><Utensils size={16} /></span> bordet<span className="-ml-2 text-[#7a3c47]">.</span></button>
            <p className="hidden text-xs text-[#6e655f] lg:block">{t.yourSpace} <span className="px-1.5">/</span> <span className="font-medium text-[#4b3f40]">{activeGroup?.name ?? t.myRestaurants}</span></p>
            <div className="flex items-center gap-3"><LanguagePicker language={language} onChange={changeLanguage} /><button type="button" onClick={() => setShowAccountDialog(true)} className="hidden h-9 max-w-52 items-center gap-2 truncate rounded-lg border border-[#e4dfdb] bg-white px-3 text-xs font-medium text-[#70424a] lg:inline-flex"><CircleUserRound size={15} />{cloudUser?.email || t.account}</button><button type="button" onClick={() => setSelectedProfile({ id: "owner", name: displayName, email: cloudUser?.email ?? "", role: "owner" })} aria-label={t.profile} className="rounded-full ring-2 ring-transparent transition hover:ring-[#f0e4e5]"><Avatar name={displayName} /></button></div>
          </header>
          {cloudError && <p role="alert" className="mx-auto mt-3 max-w-[1120px] rounded-lg bg-[#fcf2f1] p-3 text-xs leading-5 text-[#9a443d]">{cloudError}</p>}
          {websiteLookupMessage && <p role="status" className="mx-auto mt-3 max-w-[1120px] rounded-lg bg-[#f5f1ee] p-3 text-xs leading-5 text-[#70424a]">{websiteLookupMessage}</p>}

          <div className={`mx-auto max-w-[1120px] ${mobileTab === "groups" || mobileTab === "profile" ? "hidden lg:block" : ""}`}>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-b border-[#e6e0dc] pb-5 sm:mt-10 sm:gap-4 sm:pb-6">
              <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#92626b] sm:text-xs">{searchMode === "world" ? t.findWorldwide : activeGroup ? t.currentGroup : t.myRestaurants}</p><h1 className="mt-1.5 text-[28px] font-semibold leading-tight tracking-[-.04em] sm:mt-2 sm:text-[36px]">{searchMode === "world" ? t.findWorldwide : activeGroup ? t.groupPageTitle(activeGroup.name) : t.greeting(displayName)}</h1><p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-[#6e655f] sm:mt-2 sm:text-sm sm:leading-6">{searchMode === "world" ? t.worldSearchHint : activeGroup ? t.groupPageDescription : t.heroSubtitle}</p></div>
              <div className="hidden flex-wrap gap-2 sm:flex">{activeGroup && <button type="button" onClick={() => { setFriendError(""); setShowAddFriend(true); }} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#ddd3d1] bg-white px-3.5 text-sm font-medium text-[#75474e] hover:bg-[#fcf9f8]"><Plus size={16} />{t.addFriend}</button>}<button type="button" onClick={openAddRestaurantForm} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7a3c47] px-3.5 text-sm font-semibold text-white transition hover:bg-[#612d36]"><Plus size={16} />{t.addRestaurant}</button></div>
            </div>

            {activeGroup && searchMode === "list" && <>
              <div className="mt-4 rounded-2xl border border-[#e8dddd] bg-[#fcf9f8] p-4 shadow-[0_5px_20px_-18px_rgba(43,32,34,.35)] sm:mt-5 sm:rounded-lg sm:shadow-none sm:flex sm:items-center sm:justify-between sm:gap-5"><div><p className="text-sm font-medium text-[#46383a]">{t.members} · {activeGroup.members.length}</p><p className="mt-1 text-xs leading-5 text-[#6e655f]">{cloudUser ? t.groupCloudNote : t.groupPreviewNote}</p></div><div className="mt-3 flex items-center gap-2 sm:mt-0">{activeGroup.members.slice(0, 5).map((member) => <button key={member.id} type="button" onClick={() => setSelectedProfile(member)} title={member.name} aria-label={`${t.profile}: ${member.name}`} className="rounded-full ring-2 ring-white"><Avatar name={member.name} small /></button>)}<button type="button" onClick={() => { setFriendError(""); setInviteLink(""); setInviteCopied(false); setShowAddFriend(true); }} className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-[#c3aeb0] bg-white text-[#92626b] hover:bg-[#f3e9e9]" aria-label={t.addFriend}><Plus size={15} /></button></div></div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#e6e0dc] bg-white p-4"><p className="text-[11px] font-semibold uppercase tracking-[.1em] text-[#6e655f]">{t.members}</p><div className="mt-3 flex flex-wrap gap-2">{activeGroup.members.map((member) => <button key={member.id} type="button" onClick={() => setSelectedProfile(member)} className="flex items-center gap-2 rounded-full border border-[#ebe5e2] bg-[#fbf8f6] py-1 pl-1 pr-3 text-xs font-medium text-[#554943] hover:bg-[#f6eeed]"><Avatar name={member.name} small />{member.name}{member.role === "owner" && <Crown size={12} aria-hidden="true" className="text-[#a0803a]" />}</button>)}</div></div>
                <div className="rounded-lg border border-[#e6e0dc] bg-white p-4"><p className="text-[11px] font-semibold uppercase tracking-[.1em] text-[#6e655f]">{t.sharedList}</p><p className="mt-2 text-2xl font-semibold tracking-tight">{activeGroup.restaurants.length}<span className="ml-2 text-sm font-normal text-[#6e655f]">{t.places}</span></p></div>
              </div>
            </>}

            {searchMode === "list" && <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-3">
              <StatCard label={t.onList} value={activeRestaurants.length} suffix={t.places} />
              <StatCard label={activeGroup ? t.members : t.stillToExplore} value={activeGroup ? activeGroup.members.length : activeRestaurants.filter((item) => item.status === "Want to try").length} suffix={activeGroup ? t.members.toLowerCase() : t.savedForLater} />
              <div id="up-next" className="rounded-2xl border border-[#e6e0dc] bg-white p-3 shadow-[0_5px_20px_-18px_rgba(43,32,34,.35)] sm:rounded-lg sm:p-4 sm:shadow-none"><p className="truncate text-[10px] font-medium text-[#6e655f] sm:text-xs">{activeGroup ? t.groupAverage : t.yourAverage}</p><p className="mt-1 flex items-center gap-1 text-lg font-semibold tracking-tight sm:mt-2 sm:gap-1.5 sm:text-2xl"><Star className="h-3.5 w-3.5 shrink-0 fill-[#bf9850] text-[#bf9850] sm:h-[18px] sm:w-[18px]" />{averageRating}<span className="ml-0.5 hidden text-xs font-normal text-[#6e655f] sm:inline">{t.fromRatings.replace("{count}", String(ratedCount))}</span></p></div>
            </div>}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e0dc] pb-4 sm:mt-8">
              <div className="flex w-full items-center gap-1 rounded-xl bg-[#ece7e4] p-1 sm:w-auto sm:rounded-lg" role="group" aria-label={t.searchScope}>
                <button type="button" aria-pressed={searchMode === "list"} onClick={() => { setSearchMode("list"); setSearchCenter(null); setMobileTab("list"); setQuery(""); }} className={`min-h-10 flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none ${searchMode === "list" ? "bg-white text-[#312a28] shadow-sm" : "text-[#6e655f] hover:text-[#312a28]"}`}>{activeGroup ? t.sharedList : t.myList}</button>
                <button type="button" aria-pressed={searchMode === "world"} onClick={() => { setSearchMode("world"); setMobileTab("search"); setQuery(""); }} className={`min-h-10 flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none ${searchMode === "world" ? "bg-white text-[#312a28] shadow-sm" : "text-[#6e655f] hover:text-[#312a28]"}`}>{t.findWorldwide}</button>
              </div>
              <div className="flex w-full min-w-0 gap-2 sm:w-auto">
                <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#e4dfdb] bg-white px-3 shadow-[0_5px_20px_-18px_rgba(43,32,34,.35)] sm:h-10 sm:w-72 sm:flex-none sm:rounded-lg sm:shadow-none"><Search size={17} className="shrink-0 text-[#92626b]" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={searchMode === "world" ? t.searchWorldLabel : t.searchListLabel} placeholder={searchMode === "world" ? (searchCenter ? t.nearbyPlaceholder : t.worldPlaceholder) : t.listPlaceholder} className="w-full bg-transparent text-sm outline-none placeholder:text-[#706763]" /></label>
                {searchMode === "world" && <button type="button" onClick={searchNearby} disabled={locating} aria-pressed={Boolean(searchCenter)} title={searchCenter ? t.nearbyActive : t.searchNearMe} className={`inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition sm:h-10 sm:rounded-lg ${searchCenter ? "border-[#7a3c47] bg-[#f3e9e9] text-[#70424a]" : "border-[#e4dfdb] bg-white text-[#554943] hover:bg-[#f8f6f3]"}`}><MapPin size={15} /> <span className="hidden sm:inline">{locating ? t.locating : searchCenter ? t.nearbyActive : t.searchNearMe}</span><span className="sm:hidden">{locating ? "…" : searchCenter ? "5 km" : t.searchNearMe}</span></button>}
              </div>
            </div>

            <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              {searchMode === "list" ? <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#efebe8] p-1" role="group" aria-label={t.filterRestaurants}>{filters.map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`shrink-0 rounded-md px-3 py-2 text-xs font-medium transition ${filter === item ? "bg-white text-[#312a28] shadow-sm" : "text-[#6e655f] hover:text-[#312a28]"}`}>{filterLabels[item]}</button>)}</div> : <div className="text-xs leading-5 text-[#6e655f]"><p>{t.worldSearchHint}</p><p className="mt-1">{t.nearbyHint}</p></div>}
              {searchMode === "list" && <p className="text-xs text-[#6e655f]">{visibleRestaurants.length} {t.places}</p>}
            </div>

            {showForm && <form id="restaurant-entry-form" onSubmit={addRestaurant} className="mt-4 scroll-mt-24 rounded-lg border border-[#e4dfdb] bg-white p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between"><div><p className="text-sm font-semibold">{editingRestaurantId ? t.editRestaurant : activeGroup ? t.saveToGroup : t.addToYourList}</p><p className="mt-1 text-xs text-[#6e655f]">{activeGroup && cloudUser ? t.groupCloudNote : activeGroup ? t.groupPreviewNote : t.savedBrowserNotShared}</p></div><button type="button" disabled={lookingUpWebsite} onClick={closeRestaurantForm} aria-label={t.close} className="rounded-md p-2 text-[#6e655f] hover:bg-[#f5f0ed] disabled:opacity-50"><X size={17} /></button></div>
              {restaurantFormError && <p role="alert" className="mb-3 rounded-lg bg-[#fcf2f1] px-3 py-2.5 text-xs leading-5 text-[#9a443d]">{restaurantFormError}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <input autoFocus required disabled={lookingUpWebsite} aria-label={t.restaurantName} value={name} onChange={(event) => { setName(event.target.value); setRestaurantFormError(""); }} placeholder={t.restaurantName} className="h-11 rounded-lg border border-[#e4dfdb] bg-white px-3 text-sm outline-none focus:border-[#92626b] disabled:opacity-60" />
                <input disabled={lookingUpWebsite} aria-label={t.cuisineStyle} value={cuisine} onChange={(event) => setCuisine(event.target.value)} placeholder={t.cuisineStyle} className="h-11 rounded-lg border border-[#e4dfdb] bg-white px-3 text-sm outline-none focus:border-[#92626b] disabled:opacity-60" />
                <input disabled={lookingUpWebsite} aria-label={t.neighborhood} value={neighborhood} onChange={(event) => { setNeighborhood(event.target.value); setRestaurantFormError(""); }} placeholder={t.neighborhood} className="h-11 rounded-lg border border-[#e4dfdb] bg-white px-3 text-sm outline-none focus:border-[#92626b] disabled:opacity-60" />
                <input type="url" inputMode="url" autoComplete="url" disabled={lookingUpWebsite} aria-label={t.website} value={websiteUrl} onBlur={() => setWebsiteUrl(normalizeWebsiteInput(websiteUrl) ?? websiteUrl)} onChange={(event) => setWebsiteUrl(event.target.value)} placeholder={t.websitePlaceholder} className="h-11 rounded-lg border border-[#e4dfdb] bg-white px-3 text-sm outline-none focus:border-[#92626b] disabled:opacity-60" />
                {!editingRestaurantId && <p role={lookingUpWebsite ? "status" : undefined} className="text-xs leading-5 text-[#6e655f] sm:col-span-2">{lookingUpWebsite ? t.findingWebsite : t.websiteLookupHint}</p>}
                <textarea disabled={lookingUpWebsite} aria-label={t.whyGo} rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t.commentPlaceholder} className="min-h-11 resize-y rounded-lg border border-[#e4dfdb] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#92626b] disabled:opacity-60 sm:col-span-2" />
                <button type="submit" disabled={lookingUpWebsite} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#7a3c47] px-4 text-sm font-semibold text-white hover:bg-[#612d36] disabled:cursor-wait disabled:opacity-70 sm:col-span-2"><Check size={16} />{lookingUpWebsite ? t.findingWebsite : editingRestaurantId ? t.saveChanges : t.savePlace}</button>
              </div>
            </form>}

            <div id="restaurants" className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
              {searchMode === "list" && visibleRestaurants.map((restaurant) => <article key={restaurant.id} className="rounded-2xl border border-[#e8e2de] bg-white p-4 shadow-[0_8px_28px_-24px_rgba(43,32,34,.3)] transition hover:border-[#ded2d1] hover:shadow-[0_12px_32px_-22px_rgba(43,32,34,.4)] sm:rounded-xl sm:shadow-none sm:hover:shadow-[0_8px_24px_-20px_rgba(43,32,34,.35)]">
                <div className="-mx-4 -mt-4 mb-4 overflow-hidden rounded-t-lg"><RestaurantPhoto imageUrl={restaurant.imageUrl} name={restaurant.name} cuisine={restaurant.cuisine === t.cuisineMissing ? t.restaurantType : restaurant.cuisine} missingLabel={t.photoUnavailable} creditLabel={t.photoBy} sourceLabel={t.photoSource} imageAttribution={restaurant.imageAttribution} imageLicense={restaurant.imageLicense} imageLicenseUrl={restaurant.imageLicenseUrl} imageSourceUrl={restaurant.imageSourceUrl} /></div>
                <div className="flex items-center justify-between gap-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${restaurant.status === "Been there" ? "bg-[#edf0f3] text-[#5b6577]" : "bg-[#f4eee5] text-[#725827]"}`}>{restaurant.status === "Been there" ? t.beenThere : t.wantToTry}</span>{restaurant.rating && <span className="flex items-center gap-1 text-xs font-semibold text-[#4c4440]"><Star size={13} className="fill-[#bf9850] text-[#bf9850]" />{restaurant.rating}/6 · {t.ratingScale[restaurant.rating - 1]}</span>}</div>
                <h2 className="mt-4 truncate text-[17px] font-semibold tracking-[-.02em]">{restaurant.name}</h2><p className="mt-1 text-xs text-[#6e655f]">{restaurant.cuisine}</p>
                {activeGroup && restaurant.ratingAverage !== undefined && (restaurant.ratingCount ?? 0) > 0 && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#faf6ed] px-2.5 py-1 text-[11px] text-[#645437]"><Star size={12} className="fill-[#bf9850] text-[#bf9850]" /><span>{t.groupRating}</span><strong className="font-semibold">{restaurant.ratingAverage.toFixed(1)}/6</strong><span className="text-[#847758]">· {t.ratingsCount(restaurant.ratingCount ?? 0)}</span></p>}
                {activeGroup && restaurant.ratingDetails && restaurant.ratingDetails.length > 0 && <details className="mt-2 rounded-lg border border-[#eee6df] bg-[#fdfbf9] px-3 py-2 text-xs"><summary className="cursor-pointer font-medium text-[#70424a]">{t.memberRatings(restaurant.ratingDetails.length)}</summary><ul className="mt-2 space-y-1.5 border-t border-[#eee6df] pt-2">{restaurant.ratingDetails.map((detail, index) => <li key={`${detail.name}-${detail.score}-${index}`} className="flex items-center justify-between gap-3 text-[#5c514c]"><span className="truncate">{detail.name || t.member}</span><span className="shrink-0 font-medium">{detail.score}/6 · {t.ratingScale[detail.score - 1]}</span></li>)}</ul></details>}
                <p className="mt-4 flex items-start gap-1.5 text-xs text-[#6e655f]"><MapPin size={13} className="mt-0.5 shrink-0 text-[#92626b]" />{restaurant.address && safeExternalHref(restaurant.mapUrl ?? restaurant.openStreetMapUrl) ? <a href={safeExternalHref(restaurant.mapUrl ?? restaurant.openStreetMapUrl)} target="_blank" rel="noreferrer noopener" className="underline decoration-[#d1c8c4] underline-offset-4">{restaurant.address}</a> : restaurant.address || restaurant.neighborhood}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">{getDirectionsUrl(restaurant) && <a href={getDirectionsUrl(restaurant)} target="_blank" rel="noreferrer noopener" className="text-xs font-medium text-[#70424a] underline decoration-[#d1c8c4] underline-offset-4">{t.directions}</a>}{safeExternalHref(restaurant.mapUrl ?? restaurant.openStreetMapUrl) && <a href={safeExternalHref(restaurant.mapUrl ?? restaurant.openStreetMapUrl)} target="_blank" rel="noreferrer noopener" className="text-xs text-[#6e655f] underline decoration-[#d1c8c4] underline-offset-4">{t.openStreetMap}</a>}{safeExternalHref(restaurant.websiteUrl) && <a href={safeExternalHref(restaurant.websiteUrl)} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#70424a] underline decoration-[#d1c8c1] underline-offset-4"><ExternalLink size={13} />{t.website}</a>}</div>
                <p className="mt-3 min-h-8 border-t border-[#f1ece9] pt-3 text-xs leading-5 text-[#6e655f]">{restaurant.note}</p>
                <div className="mt-3 border-t border-[#f1ece9] pt-3">
                  {restaurant.status === "Been there" ? <div><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-[#554943]">{t.yourRating}</p><span className="text-right text-[11px] text-[#6e655f]">{restaurant.rating ? `${restaurant.rating}/6 · ${t.ratingScale[restaurant.rating - 1]}` : t.notRated}</span></div><div className="mt-2 grid grid-cols-6 gap-1.5" role="group" aria-label={`${t.rate} ${restaurant.name}`}>
                    {[1, 2, 3, 4, 5, 6].map((score) => <button key={score} type="button" title={t.ratingScale[score - 1]} aria-label={t.rateScore(restaurant.name, score, t.ratingScale[score - 1])} aria-pressed={restaurant.rating === score} onClick={() => updateRestaurant(restaurant.id, (current) => ({ ...current, rating: score }))} className={`min-h-10 rounded-lg border text-sm font-semibold transition ${restaurant.rating === score ? "border-[#7a3c47] bg-[#7a3c47] text-white shadow-sm" : "border-[#e8e2de] bg-[#fbf9f7] text-[#554943] hover:border-[#c8aeb1] hover:bg-[#f6efee]"}`}>{score}</button>)}
                  </div></div> : <button type="button" onClick={() => updateRestaurant(restaurant.id, (current) => ({ ...current, status: "Been there" }))} className="min-h-10 rounded-lg bg-[#f3e9e9] px-3 py-2 text-xs font-semibold text-[#70424a] hover:bg-[#ede1e2]">{t.markVisited}</button>}
                  <div className="mt-2 flex items-center justify-end gap-1">
                    {restaurant.status === "Been there" && <button type="button" aria-label={`${t.moveBack}: ${restaurant.name}`} title={t.moveBack} onClick={() => updateRestaurant(restaurant.id, (current) => ({ ...current, status: "Want to try", rating: undefined }))} className="min-h-9 rounded-md px-2 py-2 text-[11px] text-[#6e655f] hover:bg-[#f5f0ed]">{t.undo}</button>}
                    <button type="button" aria-label={`${t.editRestaurant}: ${restaurant.name}`} title={t.editRestaurant} onClick={() => startEditingRestaurant(restaurant)} className="min-h-9 rounded-md p-2 text-[#6e655f] hover:bg-[#f5f0ed] hover:text-[#70424a]"><Pencil size={14} /></button>
                    <button type="button" aria-label={`${t.remove} ${restaurant.name}`} title={t.remove} onClick={() => updateActiveRestaurants((current) => current.filter((item) => item.id !== restaurant.id))} className="min-h-9 rounded-md p-2 text-[#6e655f] hover:bg-[#f7eded] hover:text-[#963f47]"><X size={14} /></button>
                  </div>
                </div>
              </article>)}
            </div>
            {searchMode === "list" && visibleRestaurants.length === 0 && <div className="mt-4 rounded-lg border border-dashed border-[#d6ccca] bg-white px-5 py-14 text-center"><Search className="mx-auto text-[#6e655f]" size={22} /><p className="mt-3 text-sm font-semibold">{activeGroup ? t.groupEmptyTitle : t.noPlaces}</p><p className="mt-1 text-xs text-[#6e655f]">{activeGroup ? t.groupEmptyDescription : t.tryAnotherSearch}</p><div className="mt-4 flex flex-wrap justify-center gap-2"><button type="button" onClick={openAddRestaurantForm} className="min-h-10 rounded-lg bg-[#7a3c47] px-3.5 py-2 text-xs font-semibold text-white">{t.addRestaurant}</button><button type="button" onClick={() => { setSearchMode("world"); setSearchCenter(null); setQuery(""); setMobileTab("search"); }} className="min-h-10 rounded-lg border border-[#e4dfdb] bg-white px-3.5 py-2 text-xs font-semibold text-[#70424a] hover:bg-[#f8f6f3]">{t.findWorldwide}</button></div></div>}
            {searchMode === "world" && searchingWorld && <p role="status" className="mt-4 rounded-lg border border-[#e6e0dc] bg-white py-12 text-center text-sm text-[#6e655f]">{searchCenter ? t.searchingNearby : t.searching}</p>}
            {searchMode === "world" && worldError && <div role="alert" className="mt-4 flex flex-col items-center gap-3 rounded-lg border border-[#ecd4d0] bg-white px-5 py-10 text-center sm:py-12"><p className="text-sm text-[#9a443d]">{worldError}</p><button type="button" onClick={() => { setWorldResults([]); setWorldError(""); setSearchingWorld(true); setWorldSearchAttempt((attempt) => attempt + 1); }} className="min-h-10 rounded-lg border border-[#e2d5d1] bg-[#fbf8f6] px-4 py-2 text-xs font-semibold text-[#70424a] transition hover:bg-[#f5eeeb]">{t.retry}</button></div>}
            {searchMode === "world" && query.trim().length < 2 && !searchCenter && !worldError && <p className="mt-4 rounded-lg border border-dashed border-[#d6ccca] bg-white py-12 text-center text-sm text-[#6e655f]">{t.enterSearch}</p>}
            {searchMode === "world" && (query.trim().length >= 2 || searchCenter) && !searchingWorld && !worldError && worldResults.length === 0 && <p className="mt-4 rounded-lg border border-dashed border-[#d6ccca] bg-white py-12 text-center text-sm text-[#6e655f]">{t.noWorldResults}</p>}
            {searchMode === "world" && worldResults.map((result) => {
              const saved = activeRestaurants.some((restaurant) => isSameRestaurant(restaurant, {
                name: result.name,
                address: result.address,
                neighborhood: [result.neighborhood, result.country].filter(Boolean).join(", "),
                externalPlaceId: result.id,
              }));
              const entryDraft = worldEntryDrafts[result.id] ?? { note: "", websiteUrl: result.websiteUrl ?? "" };
              const address = [result.address || result.neighborhood, result.country].filter(Boolean).join(", ");
              const mapUrl = safeExternalHref(result.openStreetMapUrl);
              const websiteUrl = safeExternalHref(entryDraft.websiteUrl);
              return <article key={result.id} className="mt-4 overflow-hidden rounded-lg border border-[#e6e0dc] bg-white">
                <RestaurantPhoto imageUrl={result.imageUrl} name={result.name} cuisine={result.cuisine || t.restaurantType} missingLabel={t.photoUnavailable} creditLabel={t.photoBy} sourceLabel={t.photoSource} imageAttribution={result.imageAttribution} imageLicense={result.imageLicense} imageLicenseUrl={result.imageLicenseUrl} imageSourceUrl={result.imageSourceUrl} />
                <div className="p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#6e655f]">OpenStreetMap</p>{result.distanceMeters !== undefined && <span className="rounded-full bg-[#f5f0ed] px-2.5 py-1 text-[10px] font-semibold text-[#70424a]">{t.distanceAway(formatDistance(result.distanceMeters))}</span>}</div><h2 className="mt-2 truncate text-[17px] font-semibold">{result.name}</h2><p className="mt-1 text-xs text-[#6e655f]">{result.cuisine}</p>
                  <p className="mt-4 flex items-start gap-1.5 text-xs text-[#6e655f]"><MapPin size={13} className="mt-0.5 shrink-0 text-[#92626b]" />{address && mapUrl ? <a href={mapUrl} target="_blank" rel="noreferrer noopener" className="underline decoration-[#d1c8c4] underline-offset-4">{address}</a> : address || t.addressMissing}</p>
                  {!saved && <div className="mt-4 grid gap-3 border-t border-[#f1ece9] pt-3 sm:grid-cols-2">
                    <label className="block text-[11px] font-medium text-[#554943]">{t.website}<input type="url" inputMode="url" autoComplete="url" aria-label={`${t.website}: ${result.name}`} value={entryDraft.websiteUrl} onBlur={() => setWorldEntryDraft(result, "websiteUrl", normalizeWebsiteInput(entryDraft.websiteUrl) ?? entryDraft.websiteUrl)} onChange={(event) => setWorldEntryDraft(result, "websiteUrl", event.target.value)} placeholder={t.websitePlaceholder} className="mt-1.5 h-10 w-full rounded-lg border border-[#e4dfdb] bg-white px-3 text-xs outline-none focus:border-[#92626b]" /></label>
                    <label className="block text-[11px] font-medium text-[#554943]">{t.whyGo}<textarea aria-label={`${t.whyGo}: ${result.name}`} rows={2} maxLength={500} value={entryDraft.note} onChange={(event) => setWorldEntryDraft(result, "note", event.target.value)} placeholder={t.commentPlaceholder} className="mt-1.5 min-h-10 w-full resize-y rounded-lg border border-[#e4dfdb] bg-white px-3 py-2 text-xs outline-none focus:border-[#92626b]" /></label>
                  </div>}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#f1ece9] pt-3">
                    <button type="button" disabled={saved} onClick={() => saveWorldRestaurant(result, entryDraft)} className="rounded-md bg-[#f3e9e9] px-3 py-2 text-xs font-semibold text-[#70424a] disabled:cursor-default disabled:opacity-60">{saved ? (activeGroup ? t.savedToGroup : t.savedToList) : (activeGroup ? t.saveToGroup : t.saveToList)}</button>
                    <div className="flex flex-wrap items-center gap-3">
                      {getDirectionsUrl(result) && <a href={getDirectionsUrl(result)} target="_blank" rel="noreferrer noopener" className="text-xs font-medium text-[#70424a] underline decoration-[#d1c8c4] underline-offset-4">{t.directions}</a>}
                      {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer noopener" className="text-xs text-[#6e655f] underline decoration-[#d1c8c4] underline-offset-4">{t.openStreetMap}</a>}
                      {websiteUrl ? <a href={websiteUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#70424a] underline decoration-[#d1c8c1] underline-offset-4"><ExternalLink size={13} />{t.website}</a> : <span className="text-xs text-[#6e655f]">{t.websiteNotListed}</span>}
                    </div>
                  </div>
                </div>
              </article>;
            })}
            {searchMode === "world" && <p className="mt-4 text-center text-[11px] text-[#6e655f]">{t.mapAttribution} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline underline-offset-2">OpenStreetMap contributors</a> · {t.mapIncomplete}</p>}
            {searchMode === "list" && !activeGroup && <p className="mt-4 text-center text-[11px] text-[#6e655f]">{t.localOnly}</p>}
          </div>

          <div className={mobileTab === "groups" ? "lg:hidden" : "hidden lg:hidden"}>
            <div className="mx-auto max-w-[720px] pt-7">
              <div className="flex items-end justify-between gap-4 border-b border-[#e6e0dc] pb-5"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#92626b]">{t.yourSpace}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.035em]">{t.navGroups}</h1><p className="mt-2 text-sm leading-6 text-[#6e655f]">{t.groupPageDescription}</p></div><button type="button" onClick={() => setShowCreateGroup(true)} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#7a3c47] px-3.5 text-sm font-semibold text-white"><Plus size={16} />{t.createGroup}</button></div>
              {groups.length > 0 ? <div className="mt-4 space-y-3">{groups.map((group) => <button key={group.id} type="button" onClick={() => { setActiveGroupId(group.id); setSearchMode("list"); setSearchCenter(null); setQuery(""); setMobileTab("list"); }} className={`flex w-full items-center gap-3 rounded-xl border bg-white p-4 text-left transition ${activeGroupId === group.id ? "border-[#d8bfc2] ring-2 ring-[#f3e9e9]" : "border-[#e6e0dc] hover:border-[#d8bfc2]"}`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f3e9e9] text-sm font-semibold text-[#7a3c47]">{getInitials(group.name)}</span><span className="min-w-0 flex-1"><span className="block truncate font-semibold text-[#312a28]">{group.name}</span><span className="mt-1 block text-xs text-[#6e655f]">{group.members.length} {t.members.toLowerCase()} · {group.restaurants.length} {t.places}</span></span><span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[#92626b]">{t.openGroup}<ArrowRight size={15} /></span></button>)}</div> : <div className="mt-5 rounded-xl border border-dashed border-[#d6ccca] bg-white px-5 py-12 text-center"><UsersRound className="mx-auto text-[#92626b]" size={24} /><p className="mt-3 font-semibold">{t.noGroups}</p><p className="mt-1 text-sm text-[#6e655f]">{t.createGroupIntro}</p><button type="button" onClick={() => setShowCreateGroup(true)} className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#7a3c47] px-4 text-sm font-semibold text-white"><Plus size={16} />{t.createGroup}</button></div>}
            </div>
          </div>

          <div className={mobileTab === "profile" ? "lg:hidden" : "hidden lg:hidden"}>
            <div className="mx-auto max-w-[720px] pt-7">
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#92626b]">{t.yourSpace}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.035em]">{t.navProfile}</h1>
              <div className="mt-5 flex items-center gap-4 rounded-xl border border-[#e6e0dc] bg-white p-5"><Avatar name={displayName} /><div><p className="font-semibold">{displayName}</p><p className="mt-1 text-xs text-[#6e655f]">{cloudUser ? t.cloudSync : t.profileStored}</p></div></div>
              <form onSubmit={saveProfile} className="mt-4 rounded-xl border border-[#e6e0dc] bg-white p-5"><label htmlFor="mobile-profile-name" className="block text-sm font-medium">{t.yourName}</label><input id="mobile-profile-name" required pattern=".*\S.*" maxLength={40} autoComplete="given-name" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfdb] px-3 text-sm outline-none focus:border-[#92626b]" /><button type="submit" className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#7a3c47] px-4 text-sm font-semibold text-white"><Check size={15} />{t.saveProfile}</button></form>
              <div className="mt-4">{accountPanel}</div>
              <div className="mt-4 grid grid-cols-2 gap-3"><StatCard label={t.onList} value={restaurants.length} suffix={t.places} /><StatCard label={t.yourGroups} value={groups.length} suffix={t.yourGroups.toLowerCase()} /></div>
              {!cloudUser && <p className="mt-4 rounded-lg bg-[#f3e9e9] p-4 text-xs leading-5 text-[#70424a]">{t.localOnly}</p>}
            </div>
          </div>
        </section>
      </div>

      <nav aria-label={t.menu} className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e8e2de] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-24px_rgba(43,32,34,.3)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid min-h-[68px] max-w-[520px] grid-cols-5 items-center px-1 pt-1.5">{mobileNavigation.map(({ id, label, Icon }) => id === "add" ? <button key={id} type="button" aria-label={t.addRestaurant} onClick={() => { setSearchMode("list"); setQuery(""); setMobileTab("list"); openAddRestaurantForm(); }} className="flex min-h-14 flex-col items-center justify-center gap-1 text-[9px] font-semibold text-[#6f4148]"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#7a3c47] text-white shadow-[0_6px_14px_-6px_rgba(73,34,42,.65)]"><Icon size={19} strokeWidth={2.3} /></span><span>{label}</span></button> : <button key={id} type="button" aria-current={mobileTab === id ? "page" : undefined} onClick={() => navigateMobile(id)} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[9px] font-medium transition-colors duration-150 ${mobileTab === id ? "bg-[#f5eeee] text-[#7a3c47]" : "text-[#706763] hover:text-[#43383a]"}`}><Icon size={19} strokeWidth={mobileTab === id ? 2.2 : 1.8} /><span>{label}</span></button>)}</div>
      </nav>

      {showAccountDialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2022]/35 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="account-dialog-title" data-accessible-dialog="account-dialog" tabIndex={-1} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-[#e6e0dc] bg-white p-5 shadow-xl">
          <div className="mb-4 flex items-center justify-between"><h2 id="account-dialog-title" className="text-lg font-semibold">{t.account}</h2><button type="button" onClick={() => setShowAccountDialog(false)} aria-label={t.close} className="rounded-md p-2 text-[#6e655f] hover:bg-[#f5f0ed]"><X size={17} /></button></div>
          {accountPanel}
        </div>
      </div>}

      {showCreateGroup && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2022]/35 p-4"><form role="dialog" aria-modal="true" aria-labelledby="create-group-title" data-accessible-dialog="group-dialog" tabIndex={-1} onSubmit={createGroup} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-[#e6e0dc] bg-white p-6 shadow-xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#92626b]">{t.yourGroups}</p><h2 id="create-group-title" className="mt-2 text-xl font-semibold">{t.createGroupTitle}</h2><p className="mt-2 text-sm leading-6 text-[#6e655f]">{t.createGroupIntro}</p></div><button type="button" onClick={() => setShowCreateGroup(false)} aria-label={t.close} className="rounded-md p-2 text-[#6e655f] hover:bg-[#f5f0ed]"><X size={17} /></button></div><label htmlFor="group-name" className="mt-6 block text-sm font-medium">{t.groupName}</label><input id="group-name" autoFocus required maxLength={60} value={groupDraft} onChange={(event) => setGroupDraft(event.target.value)} placeholder={t.groupNamePlaceholder} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfdb] px-3 text-sm outline-none focus:border-[#92626b]" /><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setShowCreateGroup(false)} className="rounded-lg border border-[#e4dfdb] px-4 py-2.5 text-sm font-medium text-[#5f5652]">{t.cancel}</button><button type="submit" className="rounded-lg bg-[#7a3c47] px-4 py-2.5 text-sm font-semibold text-white">{t.create}</button></div></form></div>}

      {showAddFriend && activeGroup && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2022]/35 p-4">
        <form role="dialog" aria-modal="true" aria-labelledby="add-friend-title" data-accessible-dialog="invite-dialog" tabIndex={-1} onSubmit={addFriend} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-[#e6e0dc] bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#92626b]">{activeGroup.name}</p><h2 id="add-friend-title" className="mt-2 text-xl font-semibold">{t.addFriend}</h2><p className="mt-2 text-sm leading-6 text-[#6e655f]">{cloudUser ? t.groupCloudNote : t.groupPreviewNote}</p></div><button type="button" onClick={() => setShowAddFriend(false)} aria-label={t.close} className="rounded-md p-2 text-[#6e655f] hover:bg-[#f5f0ed]"><X size={17} /></button></div>
          {inviteLink ? <div className="mt-5 rounded-lg bg-[#f5f1ee] p-4">
            <p className="text-sm font-medium text-[#43383a]">{t.inviteReady.replace("{email}", inviteEmail)}</p>
            <input aria-label={t.copyInvitation} readOnly value={inviteLink} className="mt-3 h-10 w-full rounded-lg border border-[#e4dfdb] bg-white px-3 text-xs" />
            <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { void (async () => { try { await navigator.clipboard.writeText(inviteLink); setInviteCopied(true); } catch { setFriendError(t.cloudSyncError); } })(); }} className="h-10 rounded-lg border border-[#d8c8c6] bg-white px-3 text-xs font-semibold text-[#70424a]">{inviteCopied ? t.inviteCopied : t.copyInvitation}</button><a href={`mailto:${encodeURIComponent(inviteEmail)}?subject=${encodeURIComponent(t.invitationEmailSubject)}&body=${encodeURIComponent(t.invitationEmailBody(activeGroup.name, inviteLink))}`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7a3c47] px-3 text-xs font-semibold text-white"><Mail size={14} />{t.sendInvitationEmail}</a></div>
          </div> : <>
            {!cloudUser && <><label htmlFor="friend-name" className="mt-5 block text-sm font-medium">{t.friendName}</label><input id="friend-name" autoFocus required maxLength={60} value={friendNameDraft} onChange={(event) => setFriendNameDraft(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfdb] px-3 text-sm outline-none focus:border-[#92626b]" /></>}
            <label htmlFor="friend-email" className="mt-4 block text-sm font-medium">{t.friendEmail}</label><div className="mt-2 flex h-11 items-center gap-2 rounded-lg border border-[#e4dfdb] px-3 focus-within:border-[#92626b]"><Mail size={15} className="text-[#6e655f]" /><input id="friend-email" type="email" required value={friendEmailDraft} onChange={(event) => setFriendEmailDraft(event.target.value)} className="w-full text-sm outline-none" /></div>
            {friendError && <p role="alert" className="mt-2 text-xs text-[#9a443d]">{friendError}</p>}
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setShowAddFriend(false)} className="rounded-lg border border-[#e4dfdb] px-4 py-2.5 text-sm font-medium text-[#5f5652]">{t.cancel}</button><button type="submit" className="rounded-lg bg-[#7a3c47] px-4 py-2.5 text-sm font-semibold text-white">{cloudUser ? t.sendGroupInvitation : t.inviteToGroup}</button></div>
          </>}
        </form>
      </div>}

      {selectedProfile && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2022]/35 p-4"><div role="dialog" aria-modal="true" aria-labelledby="member-profile-title" data-accessible-dialog="profile-dialog" tabIndex={-1} className="w-full max-w-sm rounded-xl border border-[#e6e0dc] bg-white p-6 shadow-xl"><div className="flex items-start justify-between"><div className="flex items-center gap-3"><Avatar name={selectedProfile.name} /><div><h2 id="member-profile-title" className="font-semibold">{selectedProfile.name}</h2><p className="mt-0.5 text-xs text-[#6e655f]">{selectedProfile.email || t.profile}</p></div></div><button type="button" onClick={() => setSelectedProfile(null)} aria-label={t.close} className="rounded-md p-2 text-[#6e655f] hover:bg-[#f5f0ed]"><X size={17} /></button></div><div className="mt-5 rounded-lg bg-[#f5f1ee] p-4"><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#6e655f]">{t.profilePreview}</p><p className="mt-2 text-sm font-medium text-[#43383a]">{selectedProfile.role === "owner" ? t.owner : t.member}</p>{activeGroup && <p className="mt-1 text-xs text-[#6e655f]">{activeGroup.name} · {activeGroup.restaurants.length} {t.addedPlaces.toLowerCase()}</p>}{selectedProfile.email && <p className="mt-3 break-all text-xs text-[#6e655f]">{selectedProfile.email}</p>}</div><p className="mt-4 text-xs leading-5 text-[#6e655f]">{cloudUser ? t.groupCloudNote : t.memberPending}</p>{selectedProfile.role === "member" && activeGroup && (!cloudUser || activeGroup.members.some((member) => member.id === cloudUser.id && member.role === "owner")) && <button type="button" onClick={() => removeFriend(selectedProfile.id)} className="mt-4 rounded-md border border-[#ead6d3] px-3 py-2 text-xs font-medium text-[#964850] hover:bg-[#fcf5f4]">{t.removeMember}</button>}</div></div>}
    </main>
  );
}

function createLocalId() {
  try {
    return createSecureUuid();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function createSecureUuid() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  if (!cryptoApi?.getRandomValues) throw new Error("Secure random values are not available");
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function toCloudUser(user: User): CloudUser {
  const fullName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
  return { id: user.id, email: user.email ?? "", fullName };
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-[#f1e4e6] font-semibold text-[#7a3c47] ${small ? "h-7 w-7 text-[9px]" : "h-9 w-9 text-xs"}`}>{getInitials(name)}</span>;
}

function StatCard({ label, value, suffix }: { label: string; value: number; suffix: string }) {
  return <div className="min-w-0 rounded-2xl border border-[#e6e0dc] bg-white p-3 shadow-[0_5px_20px_-18px_rgba(43,32,34,.35)] sm:rounded-lg sm:p-4 sm:shadow-none"><p className="truncate text-[10px] font-medium text-[#6e655f] sm:text-xs">{label}</p><p className="mt-1 text-lg font-semibold tracking-tight sm:mt-2 sm:text-2xl">{value}<span className="ml-2 hidden text-xs font-normal text-[#6e655f] sm:inline">{suffix}</span></p></div>;
}

function safeExternalHref(value: string | undefined, allowHttp = true) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (allowHttp ? !["http:", "https:"].includes(url.protocol) : url.protocol !== "https:") return undefined;
    if (url.username || url.password || hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal")) return undefined;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":")) return undefined;
    if (!hostname.includes(".")) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function normalizeWebsiteInput(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return safeExternalHref(withProtocol);
}

async function lookupRestaurantWebsite(name: string, locality: string, language: Language, signal: AbortSignal) {
  const requestController = new AbortController();
  const forwardAbort = () => requestController.abort();
  signal.addEventListener("abort", forwardAbort, { once: true });
  const timeoutId = window.setTimeout(() => requestController.abort(), 6500);
  try {
    const query = [name, locality].filter(Boolean).join(" ").slice(0, 100);
    const params = new URLSearchParams({ q: query, lang: language });
    const response = await fetch(`/api/restaurants/search?${params.toString()}`, { signal: requestController.signal });
    if (!response.ok) return undefined;

    const data = await response.json() as { results?: WorldwideRestaurant[] };
    const normalizedName = normalizeRestaurantName(name);
    const exactMatches = (data.results ?? []).filter((restaurant) => normalizeRestaurantName(restaurant.name) === normalizedName);
    const candidates = exactMatches.flatMap((restaurant) => {
      const website = normalizeWebsiteInput(restaurant.websiteUrl ?? "");
      return website ? [{ restaurant, website }] : [];
    });
    if (candidates.length === 0) return undefined;

    const normalizedLocality = normalizeRestaurantName(locality);
    if (normalizedLocality) {
      const localMatches = candidates.filter(({ restaurant }) =>
        normalizeRestaurantName(`${restaurant.neighborhood} ${restaurant.address}`).includes(normalizedLocality),
      );
      if (localMatches.length === 1) return localMatches[0].website;
      if (localMatches.length > 1) {
        const localWebsites = new Set(localMatches.map((candidate) => candidate.website));
        return localWebsites.size === 1 ? [...localWebsites][0] : undefined;
      }
    }

    const websites = new Set(candidates.map((candidate) => candidate.website));
    return websites.size === 1 ? [...websites][0] : undefined;
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timeoutId);
    signal.removeEventListener("abort", forwardAbort);
  }
}

function normalizeRestaurantName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function isSameRestaurant(
  existing: Pick<Restaurant, "name" | "externalPlaceId" | "address" | "neighborhood">,
  candidate: { name: string; externalPlaceId?: string; address?: string; neighborhood?: string },
) {
  if (candidate.externalPlaceId && existing.externalPlaceId === candidate.externalPlaceId) return true;
  if (normalizeRestaurantName(existing.name) !== normalizeRestaurantName(candidate.name)) return false;

  const existingLocation = normalizeRestaurantName([existing.address, existing.neighborhood].filter(Boolean).join(" "));
  const candidateLocation = normalizeRestaurantName([candidate.address, candidate.neighborhood].filter(Boolean).join(" "));
  if (!existingLocation || !candidateLocation) return false;
  const shorterLocation = existingLocation.length <= candidateLocation.length ? existingLocation : candidateLocation;
  const longerLocation = existingLocation.length > candidateLocation.length ? existingLocation : candidateLocation;
  return shorterLocation.length >= 4 && longerLocation.includes(shorterLocation);
}

function getDirectionsUrl(place: {
  latitude?: number;
  longitude?: number;
  name?: string;
  address?: string;
  neighborhood?: string;
  country?: string;
}) {
  const hasCoordinates = place.latitude !== undefined && place.longitude !== undefined &&
    Number.isFinite(place.latitude) && Number.isFinite(place.longitude) &&
    place.latitude >= -90 && place.latitude <= 90 && place.longitude >= -180 && place.longitude <= 180;
  const destination = hasCoordinates
    ? `${place.latitude},${place.longitude}`
    : [place.name, place.address, place.neighborhood, place.country].filter(Boolean).join(", ");
  if (!destination) return undefined;

  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", destination);
  return url.toString();
}

function formatDistance(distanceMeters: number) {
  return distanceMeters < 1000 ? `${Math.round(distanceMeters)} m` : `${(distanceMeters / 1000).toFixed(1)} km`;
}

function isPhotoSchemaError(error: unknown) {
  if (!error || typeof error !== "object" || !("message" in error) || typeof error.message !== "string") return false;
  return /image_(?:attribution|license(?:_url)?|source_url)/i.test(error.message);
}

function RestaurantPhoto({
  imageUrl,
  name,
  cuisine,
  missingLabel,
  creditLabel,
  sourceLabel,
  imageAttribution,
  imageLicense,
  imageLicenseUrl,
  imageSourceUrl,
}: {
  imageUrl?: string;
  name: string;
  cuisine: string;
  missingLabel: string;
  creditLabel: string;
  sourceLabel: string;
  imageAttribution?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSourceUrl?: string;
}) {
  const [failed, setFailed] = useState(false);
  const safeImageUrl = safeExternalHref(imageUrl, false);
  const safeSourceUrl = safeExternalHref(imageSourceUrl, false);
  const safeLicenseUrl = safeExternalHref(imageLicenseUrl, false);

  if (safeImageUrl && imageLicense && safeSourceUrl && !failed) {
    return <figure>
      <div className="relative h-40 w-full overflow-hidden bg-[#f3e9e9]">
        <Image src={safeImageUrl} alt={name} fill sizes="(max-width: 640px) 100vw, (max-width: 1200px) 50vw, 33vw" unoptimized onError={() => setFailed(true)} className="object-cover" />
      </div>
      <figcaption className="bg-[#fbf9f7] px-3 py-2 text-[10px] leading-4 text-[#6e655f]">
        {creditLabel} {imageAttribution || "Wikimedia Commons"}
        {" · "}{safeLicenseUrl ? <a href={safeLicenseUrl} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">{imageLicense}</a> : imageLicense}
        {" · "}<a href={safeSourceUrl} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">{sourceLabel}</a>
      </figcaption>
    </figure>;
  }

  return <div role="img" aria-label={`${name}, ${cuisine}. ${missingLabel}`} className="relative flex h-40 w-full items-center overflow-hidden bg-gradient-to-br from-[#f8f2f0] via-[#f2e8e5] to-[#eadedb] px-5 text-[#70424a] sm:px-6">
    <div aria-hidden="true" className="absolute -right-6 -top-12 h-40 w-40 rounded-full border border-[#cdb7b3]/70" />
    <div aria-hidden="true" className="absolute -right-1 -top-7 h-32 w-32 rounded-full border border-[#cdb7b3]/50" />
    <div className="relative z-10 min-w-0 flex-1">
      <p className="truncate text-[10px] font-semibold uppercase tracking-[.16em] text-[#92626b]">{cuisine}</p>
      <p className="mt-2 max-w-[70%] truncate text-base font-semibold tracking-[-.02em] text-[#433638]">{name}</p>
    </div>
    <div aria-hidden="true" className="relative mr-2 flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full border border-[#cdb7b3] bg-white/70 shadow-[0_8px_22px_-16px_rgba(43,32,34,.55)]">
      <span className="absolute inset-[7px] rounded-full border border-[#e3d6d2]" />
      <Utensils size={27} strokeWidth={1.5} className="relative text-[#7a3c47]" />
    </div>
  </div>;
}

function isRestaurant(value: unknown): value is Restaurant {
  if (!value || typeof value !== "object") return false;
  const restaurant = value as Partial<Restaurant>;
  return typeof restaurant.id === "string" &&
    typeof restaurant.name === "string" &&
    typeof restaurant.cuisine === "string" &&
    typeof restaurant.neighborhood === "string" &&
    typeof restaurant.note === "string" &&
    (restaurant.status === "Want to try" || restaurant.status === "Been there") &&
    (restaurant.rating === undefined || (typeof restaurant.rating === "number" && restaurant.rating >= 1 && restaurant.rating <= 6)) &&
    typeof restaurant.color === "string" &&
    typeof restaurant.symbol === "string" &&
    (restaurant.address === undefined || typeof restaurant.address === "string") &&
    (restaurant.websiteUrl === undefined || typeof restaurant.websiteUrl === "string") &&
    (restaurant.imageUrl === undefined || typeof restaurant.imageUrl === "string") &&
    (restaurant.imageAttribution === undefined || typeof restaurant.imageAttribution === "string") &&
    (restaurant.imageLicense === undefined || typeof restaurant.imageLicense === "string") &&
    (restaurant.imageLicenseUrl === undefined || typeof restaurant.imageLicenseUrl === "string") &&
    (restaurant.imageSourceUrl === undefined || typeof restaurant.imageSourceUrl === "string") &&
    (restaurant.mapUrl === undefined || typeof restaurant.mapUrl === "string") &&
    (restaurant.externalPlaceId === undefined || typeof restaurant.externalPlaceId === "string") &&
    (restaurant.openStreetMapUrl === undefined || typeof restaurant.openStreetMapUrl === "string") &&
    (restaurant.latitude === undefined || (typeof restaurant.latitude === "number" && Number.isFinite(restaurant.latitude))) &&
    (restaurant.longitude === undefined || (typeof restaurant.longitude === "number" && Number.isFinite(restaurant.longitude)));
}

function isDiningGroup(value: unknown): value is DiningGroup {
  if (!value || typeof value !== "object") return false;
  const group = value as Partial<DiningGroup>;
  return typeof group.id === "string" && typeof group.name === "string" &&
    Array.isArray(group.members) && group.members.every((member) => member && typeof member.id === "string" && typeof member.name === "string" && typeof member.email === "string" && (member.role === "owner" || member.role === "member")) &&
    Array.isArray(group.restaurants) && group.restaurants.every(isRestaurant);
}

function isLegacyRestaurant(value: unknown): value is LegacyRestaurant {
  if (!value || typeof value !== "object") return false;
  const restaurant = value as Partial<LegacyRestaurant>;
  return (typeof restaurant.id === "number" || typeof restaurant.id === "string") &&
    typeof restaurant.name === "string" &&
    typeof restaurant.cuisine === "string" &&
    typeof restaurant.neighborhood === "string" &&
    typeof restaurant.note === "string" &&
    (restaurant.status === "Want to try" || restaurant.status === "Been there") &&
    (restaurant.rating === undefined || (typeof restaurant.rating === "number" && restaurant.rating >= 1 && restaurant.rating <= 10)) &&
    typeof restaurant.color === "string" &&
    typeof restaurant.symbol === "string" &&
    (restaurant.imageUrl === undefined || typeof restaurant.imageUrl === "string") &&
    (restaurant.imageAttribution === undefined || typeof restaurant.imageAttribution === "string") &&
    (restaurant.imageLicense === undefined || typeof restaurant.imageLicense === "string") &&
    (restaurant.imageLicenseUrl === undefined || typeof restaurant.imageLicenseUrl === "string") &&
    (restaurant.imageSourceUrl === undefined || typeof restaurant.imageSourceUrl === "string");
}

function isLegacyDiningGroup(value: unknown): value is Omit<DiningGroup, "restaurants"> & { restaurants: LegacyRestaurant[] } {
  if (!value || typeof value !== "object") return false;
  const group = value as Partial<DiningGroup>;
  return typeof group.id === "string" && typeof group.name === "string" &&
    Array.isArray(group.members) && group.members.every((member) => member && typeof member.id === "string" && typeof member.name === "string" && typeof member.email === "string" && (member.role === "owner" || member.role === "member")) &&
    Array.isArray(group.restaurants) && group.restaurants.every(isLegacyRestaurant);
}

function normalizeLegacyRestaurant(restaurant: LegacyRestaurant): Restaurant {
  return { ...restaurant, id: String(restaurant.id), rating: restaurant.rating === undefined ? undefined : Math.min(6, restaurant.rating) };
}

function normalizeLegacyRatingScale(restaurant: LegacyRestaurant): Restaurant {
  return { ...restaurant, id: String(restaurant.id), rating: restaurant.rating === undefined ? undefined : Math.max(1, Math.min(6, Math.round(restaurant.rating * 0.6))) };
}

function normalizeLegacyGroup(group: Omit<DiningGroup, "restaurants"> & { restaurants: LegacyRestaurant[] }): DiningGroup {
  return { ...group, restaurants: group.restaurants.map(normalizeLegacyRestaurant) };
}

function LanguagePicker({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  const t = messages[language];
  return (
    <label className="inline-flex items-center rounded-lg border border-[#e4ddd7] bg-[#fffdf8] px-2.5">
      <span className="sr-only">{t.language}</span>
      <select aria-label={t.language} value={language} onChange={(event) => onChange(event.target.value as Language)} className="h-9 cursor-pointer bg-transparent text-xs font-medium text-[#55524b] outline-none">
        <option value="en">{t.english}</option>
        <option value="nb">{t.norwegian}</option>
      </select>
    </label>
  );
}
