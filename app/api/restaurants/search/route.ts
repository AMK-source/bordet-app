import { NextRequest, NextResponse } from "next/server";

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    city?: string;
    country?: string;
    cuisine?: string;
    district?: string;
    housenumber?: string;
    image?: string;
    name?: string;
    osm_id?: number | string;
    osm_type?: string;
    osm_value?: string;
    postcode?: string;
    state?: string;
    street?: string;
    website?: string;
    wikidata?: string;
  };
};

type Candidate = {
  id: string;
  name: string;
  cuisine: string;
  address: string;
  neighborhood: string;
  country: string;
  openStreetMapUrl: string;
  websiteUrl?: string;
  imageUrl?: string;
  latitude: number;
  longitude: number;
  distanceMeters?: number;
  elementType: "node" | "way" | "relation";
  elementId: string;
  photonImage?: string;
  photonWebsite?: string;
  photonWikidata?: string;
  addressParts: {
    houseNumber?: string;
    street?: string;
    postcode?: string;
    city?: string;
  };
};

type OsmElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

type RestaurantResult = {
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

type CommonsMetadata = {
  thumbUrl: string;
  sourceUrl: string;
  attribution: string;
  license: string;
  licenseUrl?: string;
};

type CommonsPage = {
  title?: string;
  imageinfo?: Array<{
    thumburl?: string;
    descriptionurl?: string;
    extmetadata?: Record<string, { value?: string }>;
  }>;
};

type WikidataSearchResult = {
  id?: string;
  label?: string;
  description?: string;
};

const RESTAURANT_TAGS = new Set(["restaurant"]);
const SEARCH_CONTACT_INPUT = process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL?.trim() || "aron_knott@outlook.com";
const SEARCH_CONTACT = SEARCH_CONTACT_INPUT && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(SEARCH_CONTACT_INPUT)
  ? SEARCH_CONTACT_INPUT
  : undefined;
const PHOTON_USER_AGENT = SEARCH_CONTACT
  ? `Bordet/0.1 (restaurant search; contact: ${SEARCH_CONTACT})`
  : "Bordet/0.1 (restaurant search; https://github.com/AMK-source/bordet-app)";
const NEARBY_RADIUS_METERS = 5000;
const NEARBY_LIMIT = 100;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = params.get("q")?.trim() ?? "";
  const nearby = params.get("nearby") === "true";

  if (query.length > 100) {
    return NextResponse.json({ error: "Search text is too long." }, { status: 400 });
  }

  if (params.get("websiteLookup") === "true") {
    const area = params.get("area")?.trim() ?? "";
    if (query.length < 2 || area.length > 100) {
      return NextResponse.json({ error: "A restaurant name is required for website lookup." }, { status: 400 });
    }
    const websiteUrl = await findOfficialWebsite(query, area, params.get("lang") === "nb" ? "nb" : "en");
    return NextResponse.json({ websiteUrl }, {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  }

  if (nearby) {
    const rawLatitude = params.get("lat");
    const rawLongitude = params.get("lon");
    const latitude = Number(rawLatitude);
    const longitude = Number(rawLongitude);
    if (!rawLatitude?.trim() || !rawLongitude?.trim() || !isValidCoordinates(latitude, longitude)) {
      return NextResponse.json({ error: "A valid location is required for nearby search." }, { status: 400 });
    }
    return searchNearby(query, roundCoordinate(latitude), roundCoordinate(longitude), params.get("lang") === "nb" ? "nb" : "en");
  }

  if (query.length < 2) {
    return NextResponse.json({ error: "Enter at least 2 characters to search." }, { status: 400 });
  }

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "20");
  url.searchParams.set("lang", params.get("lang") === "nb" ? "nb" : "en");
  url.searchParams.set("osm_tag", "amenity:restaurant");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(3500),
      next: { revalidate: 900 },
    });
    if (!response.ok) {
      logUpstreamStatus("Photon", response.status);
      return searchError();
    }

    const data = await response.json() as { features?: PhotonFeature[] };
    const candidates = (data.features ?? [])
      .map(photonFeatureToCandidate)
      .filter((candidate): candidate is Candidate => candidate !== undefined);

    const osmTags = await fetchOsmTags(candidates);
    const imageTitles = [...new Set(candidates.flatMap((candidate) => {
      const tags = osmTags.get(`${candidate.elementType}/${candidate.elementId}`) ?? {};
      const title = getCommonsFileTitle(tags.wikimedia_commons)
        ?? getCommonsFileTitle(tags.image)
        ?? getCommonsFileTitle(candidate.photonImage);
      return title ? [title] : [];
    }))].slice(0, 50);
    const wikidataIds = candidates.flatMap((candidate) => {
      const tags = osmTags.get(`${candidate.elementType}/${candidate.elementId}`) ?? {};
      const hasTaggedWebsite = [tags.website, tags["contact:website"], tags.url, tags["contact:url"], candidate.photonWebsite]
        .some((value) => normalizeExternalUrl(value, true));
      const id = tags.wikidata ?? candidate.photonWikidata;
      return !hasTaggedWebsite && id ? [id] : [];
    });
    const [commonsPhotos, wikidataWebsites] = await Promise.all([
      fetchCommonsPhotos(imageTitles),
      fetchWikidataWebsites(wikidataIds),
    ]);
    const results = candidates.map((candidate): RestaurantResult => {
      const tags = osmTags.get(`${candidate.elementType}/${candidate.elementId}`) ?? {};
      const houseNumber = tags["addr:housenumber"] ?? candidate.addressParts.houseNumber;
      const street = tags["addr:street"] ?? candidate.addressParts.street;
      const postcode = tags["addr:postcode"] ?? candidate.addressParts.postcode;
      const city = tags["addr:city"] ?? candidate.addressParts.city;
      const streetAddress = [houseNumber, street].filter(Boolean).join(" ");
      const address = [streetAddress, postcode, city].filter(Boolean).join(", ") || candidate.address;
      const wikidataId = tags.wikidata ?? candidate.photonWikidata;
      const websiteUrl = [tags.website, tags["contact:website"], tags.url, tags["contact:url"], candidate.photonWebsite, wikidataId ? wikidataWebsites.get(wikidataId) : undefined]
        .map((value) => normalizeExternalUrl(value, true))
        .find((value) => value !== undefined);
      const imageTitle = getCommonsFileTitle(tags.wikimedia_commons)
        ?? getCommonsFileTitle(tags.image)
        ?? getCommonsFileTitle(candidate.photonImage);
      const photo = imageTitle ? commonsPhotos.get(imageTitle) : undefined;

      return {
        id: candidate.id,
        name: candidate.name,
        cuisine: formatCuisine(tags.cuisine) || candidate.cuisine,
        address,
        neighborhood: candidate.neighborhood || tags["addr:suburb"] || city || "",
        country: candidate.country || tags["addr:country"] || "",
        openStreetMapUrl: candidate.openStreetMapUrl,
        websiteUrl,
        imageUrl: photo?.thumbUrl,
        imageAttribution: photo?.attribution,
        imageLicense: photo?.license,
        imageLicenseUrl: photo?.licenseUrl,
        imageSourceUrl: photo?.sourceUrl,
        latitude: candidate.latitude,
        longitude: candidate.longitude,
      };
    });

    return NextResponse.json({ results }, {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
    });
  } catch (error) {
    logUpstreamFailure("restaurant search route", error);
    return searchError();
  }
}

async function searchNearby(query: string, latitude: number, longitude: number, language: "en" | "nb") {
  const overpassQuery = `[out:json][timeout:5];(nwr(around:${NEARBY_RADIUS_METERS},${latitude},${longitude})["amenity"="restaurant"]["name"];);out center tags ${NEARBY_LIMIT};`;
  const url = new URL("https://overpass-api.de/api/interpreter");
  url.searchParams.set("data", overpassQuery);

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(3500),
      next: { revalidate: 120 },
    });
    if (!response.ok) {
      logUpstreamStatus("OpenStreetMap nearby search", response.status);
      return searchNearbyWithPhoton(query, latitude, longitude, language);
    }

    const data = await response.json() as { elements?: OsmElement[] };
    const elements = data.elements ?? [];
    const imageTitles = [...new Set(elements.flatMap((element) => {
      const title = getCommonsFileTitle(element.tags?.wikimedia_commons) ?? getCommonsFileTitle(element.tags?.image);
      return title ? [title] : [];
    }))].slice(0, 50);
    const wikidataIds = elements.flatMap((element) => {
      const tags = element.tags;
      if (!tags?.wikidata || [tags.website, tags["contact:website"], tags.url, tags["contact:url"]]
        .some((value) => normalizeExternalUrl(value, true))) return [];
      return [tags.wikidata];
    });
    const [commonsPhotos, wikidataWebsites] = await Promise.all([
      fetchCommonsPhotos(imageTitles),
      fetchWikidataWebsites(wikidataIds),
    ]);
    const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    const results = elements.flatMap((element): RestaurantResult[] => {
      const tags = element.tags;
      if (!tags?.name || !element.type || element.id === undefined) return [];
      const restaurantLatitude = Number(element.lat ?? element.center?.lat);
      const restaurantLongitude = Number(element.lon ?? element.center?.lon);
      if (!isValidCoordinates(restaurantLatitude, restaurantLongitude)) return [];

      const cuisine = formatCuisine(tags.cuisine) || "Restaurant";
      const houseNumber = tags["addr:housenumber"];
      const street = tags["addr:street"];
      const address = [
        [houseNumber, street].filter(Boolean).join(" "),
        tags["addr:postcode"],
        tags["addr:city"] ?? tags["addr:place"],
      ].filter(Boolean).join(", ");
      const searchable = normalizeSearchText([tags.name, cuisine, address, tags["addr:suburb"], tags["addr:city"]].filter(Boolean).join(" "));
      if (terms.some((term) => !searchable.includes(term))) return [];
      const imageTitle = getCommonsFileTitle(tags.wikimedia_commons) ?? getCommonsFileTitle(tags.image);
      const photo = imageTitle ? commonsPhotos.get(imageTitle) : undefined;

      const elementType = element.type;
      if (elementType !== "node" && elementType !== "way" && elementType !== "relation") return [];
      return [{
        id: `osm-${elementType[0].toUpperCase()}-${element.id}`,
        name: tags.name,
        cuisine,
        address,
        neighborhood: tags["addr:suburb"] ?? tags["addr:district"] ?? tags["addr:city"] ?? "",
        country: tags["addr:country"] ?? "",
        openStreetMapUrl: `https://www.openstreetmap.org/${elementType}/${element.id}`,
        websiteUrl: [tags.website, tags["contact:website"], tags.url, tags["contact:url"], tags.wikidata ? wikidataWebsites.get(tags.wikidata) : undefined]
          .map((value) => normalizeExternalUrl(value, true))
          .find((value) => value !== undefined),
        imageUrl: photo?.thumbUrl,
        imageAttribution: photo?.attribution,
        imageLicense: photo?.license,
        imageLicenseUrl: photo?.licenseUrl,
        imageSourceUrl: photo?.sourceUrl,
        latitude: restaurantLatitude,
        longitude: restaurantLongitude,
        distanceMeters: calculateDistanceMeters(latitude, longitude, restaurantLatitude, restaurantLongitude),
      }];
    }).sort((left, right) => (left.distanceMeters ?? 0) - (right.distanceMeters ?? 0));

    return NextResponse.json({ results, radiusMeters: NEARBY_RADIUS_METERS }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    logUpstreamFailure("OpenStreetMap nearby search", error);
    return searchNearbyWithPhoton(query, latitude, longitude, language);
  }
}

async function searchNearbyWithPhoton(query: string, latitude: number, longitude: number, language: "en" | "nb") {
  let locality = "";
  const reverseUrl = new URL("https://photon.komoot.io/reverse/");
  reverseUrl.searchParams.set("lat", String(latitude));
  reverseUrl.searchParams.set("lon", String(longitude));
  reverseUrl.searchParams.set("lang", language);

  try {
    const reverseResponse = await fetch(reverseUrl, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(2200),
    });
    if (reverseResponse.ok) {
      const reverseData = await reverseResponse.json() as { features?: PhotonFeature[] };
      const properties = reverseData.features?.[0]?.properties;
      locality = properties?.city ?? properties?.district ?? properties?.state ?? "";
    } else {
      logUpstreamStatus("Photon nearby location lookup", reverseResponse.status);
    }
  } catch (error) {
    logUpstreamFailure("Photon nearby location lookup", error);
  }

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", [query || "restaurant", locality].filter(Boolean).join(" "));
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("location_bias_scale", "1");
  url.searchParams.set("limit", "100");
  url.searchParams.set("lang", language);
  url.searchParams.set("osm_tag", "amenity:restaurant");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(1800),
    });
    if (!response.ok) {
      logUpstreamStatus("Photon nearby fallback", response.status);
      return searchError();
    }

    const data = await response.json() as { features?: PhotonFeature[] };
    const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    const candidates = (data.features ?? [])
      .map(photonFeatureToCandidate)
      .filter((candidate): candidate is Candidate => candidate !== undefined)
      .map((candidate) => ({
        ...candidate,
        distanceMeters: calculateDistanceMeters(latitude, longitude, candidate.latitude, candidate.longitude),
      }))
      .filter((candidate) => candidate.distanceMeters <= NEARBY_RADIUS_METERS)
      .filter((candidate) => {
        const searchable = normalizeSearchText([
          candidate.name,
          candidate.cuisine,
          candidate.address,
          candidate.neighborhood,
          candidate.country,
        ].filter(Boolean).join(" "));
        return terms.every((term) => searchable.includes(term));
      })
      .sort((left, right) => (left.distanceMeters ?? 0) - (right.distanceMeters ?? 0));

    const imageTitles = [...new Set(candidates.flatMap((candidate) => {
      const title = getCommonsFileTitle(candidate.photonImage);
      return title ? [title] : [];
    }))].slice(0, 50);
    const wikidataIds = candidates.flatMap((candidate) => {
      const hasTaggedWebsite = [candidate.photonWebsite].some((value) => normalizeExternalUrl(value, true));
      return !hasTaggedWebsite && candidate.photonWikidata ? [candidate.photonWikidata] : [];
    });
    const [commonsPhotos, wikidataWebsites] = await Promise.all([
      fetchCommonsPhotos(imageTitles),
      fetchWikidataWebsites(wikidataIds),
    ]);
    const results: RestaurantResult[] = candidates.map((candidate) => {
      const imageTitle = getCommonsFileTitle(candidate.photonImage);
      const photo = imageTitle ? commonsPhotos.get(imageTitle) : undefined;
      return {
        id: candidate.id,
        name: candidate.name,
        cuisine: candidate.cuisine,
        address: candidate.address,
        neighborhood: candidate.neighborhood,
        country: candidate.country,
        openStreetMapUrl: candidate.openStreetMapUrl,
        websiteUrl: normalizeExternalUrl(candidate.photonWebsite, true)
          ?? (candidate.photonWikidata ? wikidataWebsites.get(candidate.photonWikidata) : undefined),
        imageUrl: photo?.thumbUrl,
        imageAttribution: photo?.attribution,
        imageLicense: photo?.license,
        imageLicenseUrl: photo?.licenseUrl,
        imageSourceUrl: photo?.sourceUrl,
        latitude: candidate.latitude,
        longitude: candidate.longitude,
        distanceMeters: candidate.distanceMeters,
      };
    });

    console.warn("[Bordet search] Nearby search used Photon fallback");
    return NextResponse.json({ results, radiusMeters: NEARBY_RADIUS_METERS, fallback: "photon" }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    logUpstreamFailure("Photon nearby fallback", error);
    return searchError();
  }
}

function photonFeatureToCandidate(feature: PhotonFeature): Candidate | undefined {
  const properties = feature.properties;
  const coordinates = feature.geometry?.coordinates;
  const osmId = properties?.osm_id;
  const osmType = properties?.osm_type?.toUpperCase();
  if (!properties?.name || osmId === undefined || !osmType || !coordinates || !RESTAURANT_TAGS.has(properties.osm_value ?? "")) return undefined;

  const latitude = Number(coordinates[1]);
  const longitude = Number(coordinates[0]);
  if (!isValidCoordinates(latitude, longitude)) return undefined;

  const elementType = ({ N: "node", W: "way", R: "relation" } as const)[osmType as "N" | "W" | "R"];
  if (!elementType) return undefined;

  const elementId = String(osmId);
  const addressStreet = [properties.housenumber, properties.street].filter(Boolean).join(" ");
  const city = properties.city ?? properties.district ?? properties.state ?? "";
  return {
    id: `osm-${osmType}-${elementId}`,
    name: properties.name,
    cuisine: formatCuisine(properties.cuisine) || "Restaurant",
    address: [addressStreet, properties.postcode, city].filter(Boolean).join(", "),
    neighborhood: [properties.district, properties.city ?? properties.state].filter(Boolean).join(", "),
    country: properties.country ?? "",
    openStreetMapUrl: `https://www.openstreetmap.org/${elementType}/${elementId}`,
    elementType,
    elementId,
    photonImage: properties.image,
    photonWebsite: properties.website,
    photonWikidata: properties.wikidata,
    latitude,
    longitude,
    addressParts: {
      houseNumber: properties.housenumber,
      street: properties.street,
      postcode: properties.postcode,
      city,
    },
  };
}

async function fetchOsmTags(candidates: Candidate[]) {
  const tagsByElement = new Map<string, Record<string, string>>();
  if (candidates.length === 0) return tagsByElement;

  const elementQueries = candidates
    .filter((candidate) => /^\d+$/.test(candidate.elementId))
    .map((candidate) => `${candidate.elementType}(id:${candidate.elementId});`);
  if (elementQueries.length === 0) return tagsByElement;

  const query = `[out:json][timeout:3];(${elementQueries.join("")});out tags;`;
  const url = new URL("https://overpass-api.de/api/interpreter");
  url.searchParams.set("data", query);

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(1500),
      next: { revalidate: 900 },
    });
    if (!response.ok) {
      logUpstreamStatus("OpenStreetMap restaurant details", response.status);
      return tagsByElement;
    }

    const data = await response.json() as { elements?: OsmElement[] };
    for (const element of data.elements ?? []) {
      if (!element.type || element.id === undefined || !element.tags) continue;
      tagsByElement.set(`${element.type}/${element.id}`, element.tags);
    }
  } catch (error) {
    logUpstreamFailure("OpenStreetMap restaurant details", error);
    // Return Photon results without extra metadata if the tag lookup is unavailable.
  }
  return tagsByElement;
}

async function findOfficialWebsite(name: string, area: string, language: "en" | "nb") {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", [name, area].filter(Boolean).join(" "));
  url.searchParams.set("limit", "20");
  url.searchParams.set("lang", language);
  url.searchParams.set("osm_tag", "amenity:restaurant");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 86400 },
    });
    if (response.ok) {
      const data = await response.json() as { features?: PhotonFeature[] };
      const normalizedName = normalizeSearchText(name);
      const candidates = (data.features ?? [])
        .map(photonFeatureToCandidate)
        .filter((candidate): candidate is Candidate => candidate !== undefined)
        .filter((candidate) => normalizeSearchText(candidate.name) === normalizedName);
      const tagsByElement = await fetchOsmTags(candidates);
      const byCandidate = candidates.map((candidate) => {
        const tags = tagsByElement.get(`${candidate.elementType}/${candidate.elementId}`) ?? {};
        const directWebsite = [tags.website, tags["contact:website"], tags.url, tags["contact:url"], candidate.photonWebsite]
          .map((value) => normalizeExternalUrl(value, true))
          .find((value) => value !== undefined);
        return { candidate, tags, directWebsite };
      });
      const directWebsite = chooseUniqueRestaurantWebsite(
        byCandidate.flatMap(({ candidate, directWebsite }) => directWebsite ? [{ location: candidate, website: directWebsite }] : []),
        area,
        candidates.length,
      );
      if (directWebsite) return directWebsite;

      const wikidataIds = byCandidate.flatMap(({ tags, candidate }) => {
        const id = tags.wikidata ?? candidate.photonWikidata;
        return id ? [id] : [];
      });
      const wikidataWebsites = await fetchWikidataWebsites(wikidataIds);
      const wikidataWebsite = chooseUniqueRestaurantWebsite(
        byCandidate.flatMap(({ candidate, tags }) => {
          const id = tags.wikidata ?? candidate.photonWikidata;
          const website = id ? wikidataWebsites.get(id) : undefined;
          return website ? [{ location: candidate, website }] : [];
        }),
        area,
        candidates.length,
      );
      if (wikidataWebsite) return wikidataWebsite;
    } else {
      logUpstreamStatus("Photon restaurant website lookup", response.status);
    }
  } catch (error) {
    logUpstreamFailure("Photon restaurant website lookup", error);
  }

  return findWikidataWebsite(name, area, language);
}

function chooseUniqueRestaurantWebsite(
  candidates: Array<{ location: Pick<Candidate, "address" | "neighborhood">; website: string }>,
  area: string,
  matchCount: number,
) {
  const localMatches = area
    ? candidates.filter(({ location }) => locationMatchesArea(location, area))
    : [];
  const selected = localMatches.length ? localMatches : matchCount === 1 ? candidates : [];
  const websites = [...new Set(selected.map((candidate) => candidate.website))];
  return websites.length === 1 ? websites[0] : undefined;
}

function locationMatchesArea(location: { address?: string; neighborhood?: string }, area: string) {
  const normalizedArea = normalizeSearchText(area);
  const normalizedLocation = normalizeSearchText([location.neighborhood, location.address].filter(Boolean).join(" "));
  if (!normalizedArea || !normalizedLocation) return false;
  if (normalizedLocation.includes(normalizedArea)) return true;
  return normalizedArea.split(/\s+/).some((part) => part.length >= 3 && normalizedLocation.includes(part));
}

async function findWikidataWebsite(name: string, area: string, language: "en" | "nb") {
  const url = new URL("https://www.wikidata.org/w/api.php");
  url.searchParams.set("action", "wbsearchentities");
  url.searchParams.set("format", "json");
  url.searchParams.set("language", language);
  url.searchParams.set("search", [name, area].filter(Boolean).join(" "));
  url.searchParams.set("limit", "10");
  url.searchParams.set("type", "item");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(1500),
      next: { revalidate: 86400 },
    });
    if (!response.ok) {
      logUpstreamStatus("Wikidata restaurant website search", response.status);
      return undefined;
    }

    const data = await response.json() as { search?: WikidataSearchResult[] };
    const normalizedName = normalizeSearchText(name);
    const exactResults = (data.search ?? []).filter((result) => result.id && normalizeSearchText(result.label ?? "") === normalizedName);
    if (exactResults.length === 0) return undefined;

    const websites = await fetchWikidataWebsites(exactResults.flatMap((result) => result.id ? [result.id] : []));
    const candidates = exactResults.flatMap((result) => {
      const website = result.id ? websites.get(result.id) : undefined;
      return website ? [{ location: { address: result.description ?? "", neighborhood: "" }, website }] : [];
    });
    const localMatches = area
      ? candidates.filter(({ location }) => locationMatchesArea(location, area))
      : [];
    const selected = localMatches.length ? localMatches : exactResults.length === 1 ? candidates : [];
    const uniqueWebsites = [...new Set(selected.map((candidate) => candidate.website))];
    return uniqueWebsites.length === 1 ? uniqueWebsites[0] : undefined;
  } catch (error) {
    logUpstreamFailure("Wikidata restaurant website search", error);
    return undefined;
  }
}

async function fetchWikidataWebsites(ids: string[]) {
  const websites = new Map<string, string>();
  const wikidataIds = [...new Set(ids.filter((id) => /^Q\d+$/.test(id)))].slice(0, 50);
  if (wikidataIds.length === 0) return websites;

  const url = new URL("https://www.wikidata.org/w/api.php");
  url.searchParams.set("action", "wbgetentities");
  url.searchParams.set("format", "json");
  url.searchParams.set("ids", wikidataIds.join("|"));
  url.searchParams.set("props", "claims");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(1500),
      next: { revalidate: 86400 },
    });
    if (!response.ok) {
      logUpstreamStatus("Wikidata restaurant websites", response.status);
      return websites;
    }

    const data = await response.json() as {
      entities?: Record<string, {
        claims?: Record<string, Array<{
          mainsnak?: { datavalue?: { value?: unknown } };
        }>>;
      }>;
    };
    for (const [id, entity] of Object.entries(data.entities ?? {})) {
      const website = entity.claims?.P856?.flatMap((claim) => {
        const value = claim.mainsnak?.datavalue?.value;
        return typeof value === "string" ? [normalizeExternalUrl(value, true)] : [];
      }).find((value): value is string => value !== undefined);
      if (website) websites.set(id, website);
    }
  } catch (error) {
    logUpstreamFailure("Wikidata restaurant websites", error);
  }

  return websites;
}

async function fetchCommonsPhotos(fileTitles: string[]) {
  const photos = new Map<string, CommonsMetadata>();
  if (fileTitles.length === 0) return photos;

  for (let offset = 0; offset < fileTitles.length; offset += 50) {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("format", "json");
    url.searchParams.set("formatversion", "2");
    url.searchParams.set("prop", "imageinfo");
    url.searchParams.set("iiprop", "url|extmetadata");
    url.searchParams.set("iiurlwidth", "900");
    url.searchParams.set("redirects", "1");
    url.searchParams.set("maxlag", "5");
    url.searchParams.set("titles", fileTitles.slice(offset, offset + 50).join("|"));

    try {
      const response = await fetch(url, {
        headers: { "User-Agent": PHOTON_USER_AGENT },
        signal: AbortSignal.timeout(1500),
        next: { revalidate: 86400 },
      });
      if (!response.ok) {
        logUpstreamStatus("Wikimedia Commons photo metadata", response.status);
        continue;
      }

      const data = await response.json() as { query?: { pages?: CommonsPage[] } };
      for (const page of data.query?.pages ?? []) {
        const fileTitle = page.title;
        const imageInfo = page.imageinfo?.[0];
        const metadata = imageInfo?.extmetadata;
        if (!fileTitle || !imageInfo?.thumburl || !imageInfo.descriptionurl || !metadata) continue;

        const thumbUrl = normalizeExternalUrl(imageInfo.thumburl, false);
        const sourceUrl = normalizeExternalUrl(imageInfo.descriptionurl, false);
        if (!thumbUrl || !sourceUrl || new URL(thumbUrl).hostname !== "upload.wikimedia.org" || new URL(sourceUrl).hostname !== "commons.wikimedia.org") continue;

        const license = cleanMetadataText(metadata.LicenseShortName?.value);
        const licenseUrl = normalizeExternalUrl(metadata.LicenseUrl?.value, false);
        if (!license) continue;

        const attribution = cleanMetadataText(metadata.Attribution?.value)
          || cleanMetadataText(metadata.Artist?.value)
          || cleanMetadataText(metadata.Credit?.value);
        const publicDomain = /public domain|cc0/i.test(license);
        if (!attribution && !publicDomain) continue;

        const normalizedTitle = getCommonsFileTitle(fileTitle);
        if (!normalizedTitle) continue;
        photos.set(normalizedTitle, {
          thumbUrl,
          sourceUrl,
          attribution: attribution || "Wikimedia Commons",
          license,
          licenseUrl,
        });
      }
    } catch (error) {
      logUpstreamFailure("Wikimedia Commons photo metadata", error);
      // Restaurant results remain usable without an image if Commons is unavailable.
    }
  }
  return photos;
}

function formatCuisine(value?: string) {
  return value?.split(";").map((item) => item.replace(/_/g, " ").trim()).filter(Boolean).join(" · ") ?? "";
}

function normalizeSearchText(value: string) {
  return value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function calculateDistanceMeters(fromLatitude: number, fromLongitude: number, toLatitude: number, toLongitude: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDifference = radians(toLatitude - fromLatitude);
  const longitudeDifference = radians(toLongitude - fromLongitude);
  const a = Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(radians(fromLatitude)) * Math.cos(radians(toLatitude)) * Math.sin(longitudeDifference / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidCoordinates(latitude: number, longitude: number) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

function searchError() {
  return NextResponse.json({ error: "The worldwide restaurant directory is temporarily unavailable." }, { status: 502 });
}

function logUpstreamStatus(provider: string, status: number) {
  console.warn(`[Bordet search] ${provider} returned HTTP ${status}`);
}

function logUpstreamFailure(provider: string, error: unknown) {
  const name = error instanceof Error ? error.name : "UnknownError";
  let code: string | undefined;
  if (error && typeof error === "object" && "cause" in error) {
    const cause = error.cause;
    if (cause && typeof cause === "object" && "code" in cause && typeof cause.code === "string") code = cause.code;
  }
  console.warn(`[Bordet search] ${provider} request failed`, { name, code });
}

function getCommonsFileTitle(value?: string) {
  const raw = value?.trim();
  if (!raw || raw.length > 300) return undefined;

  let title = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.hostname !== "commons.wikimedia.org") return undefined;
      const fileTitle = url.pathname.match(/^\/wiki\/(File:.+)$/i);
      if (!fileTitle) return undefined;
      title = decodeURIComponent(fileTitle[1]);
    } catch {
      return undefined;
    }
  }

  if (!/^File:/i.test(title) || /^Category:/i.test(title)) return undefined;
  const fileName = title.slice(title.indexOf(":") + 1).replace(/_/g, " ").trim();
  if (!fileName || /[\u0000-\u001f]/.test(fileName)) return undefined;
  return `File:${fileName}`;
}

function cleanMetadataText(value?: string) {
  return value
    ?.replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function roundCoordinate(value: number) {
  return Math.round(value * 1000) / 1000;
}

function normalizeExternalUrl(value: string | undefined, allowHttp: boolean) {
  if (!value?.trim()) return undefined;
  const raw = value.trim();
  const withProtocol = /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProtocol);
    if (allowHttp ? !["http:", "https:"].includes(url.protocol) : url.protocol !== "https:") return undefined;
    if (url.username || url.password || !isPublicHostname(url.hostname)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function isPublicHostname(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return false;
  return host.includes(".");
}
