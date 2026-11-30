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
  latitude: number;
  longitude: number;
  distanceMeters?: number;
};

const RESTAURANT_TAGS = new Set(["restaurant"]);
const PHOTON_USER_AGENT = "Bordet/0.1 (global restaurant discovery)";
const NEARBY_RADIUS_METERS = 5000;
const NEARBY_LIMIT = 100;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = params.get("q")?.trim() ?? "";
  const nearby = params.get("nearby") === "true";

  if (query.length > 100) {
    return NextResponse.json({ error: "Search text is too long." }, { status: 400 });
  }

  if (nearby) {
    const rawLatitude = params.get("lat");
    const rawLongitude = params.get("lon");
    const latitude = Number(rawLatitude);
    const longitude = Number(rawLongitude);
    if (!rawLatitude?.trim() || !rawLongitude?.trim() || !isValidCoordinates(latitude, longitude)) {
      return NextResponse.json({ error: "A valid location is required for nearby search." }, { status: 400 });
    }
    return searchNearby(query, latitude, longitude);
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
      signal: AbortSignal.timeout(5500),
      next: { revalidate: 900 },
    });
    if (!response.ok) return searchError();

    const data = await response.json() as { features?: PhotonFeature[] };
    const candidates = (data.features ?? []).flatMap((feature): Candidate[] => {
      const properties = feature.properties;
      const coordinates = feature.geometry?.coordinates;
      const osmId = properties?.osm_id;
      const osmType = properties?.osm_type?.toUpperCase();
      if (!properties?.name || osmId === undefined || !osmType || !coordinates || !RESTAURANT_TAGS.has(properties.osm_value ?? "")) return [];

      const latitude = Number(coordinates[1]);
      const longitude = Number(coordinates[0]);
      if (!isValidCoordinates(latitude, longitude)) return [];

      const elementType = ({ N: "node", W: "way", R: "relation" } as const)[osmType as "N" | "W" | "R"];
      if (!elementType) return [];

      const elementId = String(osmId);
      const addressStreet = [properties.housenumber, properties.street].filter(Boolean).join(" ");
      const city = properties.city ?? properties.district ?? properties.state ?? "";
      return [{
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
        latitude,
        longitude,
        addressParts: {
          houseNumber: properties.housenumber,
          street: properties.street,
          postcode: properties.postcode,
          city,
        },
      }];
    });

    const osmTags = await fetchOsmTags(candidates);
    const results = candidates.map((candidate): RestaurantResult => {
      const tags = osmTags.get(`${candidate.elementType}/${candidate.elementId}`) ?? {};
      const houseNumber = tags["addr:housenumber"] ?? candidate.addressParts.houseNumber;
      const street = tags["addr:street"] ?? candidate.addressParts.street;
      const postcode = tags["addr:postcode"] ?? candidate.addressParts.postcode;
      const city = tags["addr:city"] ?? candidate.addressParts.city;
      const streetAddress = [houseNumber, street].filter(Boolean).join(" ");
      const address = [streetAddress, postcode, city].filter(Boolean).join(", ") || candidate.address;
      const websiteUrl = [tags.website, tags["contact:website"], tags.url, tags["contact:url"], candidate.photonWebsite]
        .map((value) => normalizeExternalUrl(value, true))
        .find((value) => value !== undefined);

      return {
        id: candidate.id,
        name: candidate.name,
        cuisine: formatCuisine(tags.cuisine) || candidate.cuisine,
        address,
        neighborhood: candidate.neighborhood || tags["addr:suburb"] || city || "",
        country: candidate.country || tags["addr:country"] || "",
        openStreetMapUrl: candidate.openStreetMapUrl,
        websiteUrl,
        imageUrl: getImageUrl(tags.image ?? candidate.photonImage, tags.wikimedia_commons),
        latitude: candidate.latitude,
        longitude: candidate.longitude,
      };
    });

    return NextResponse.json({ results }, {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
    });
  } catch {
    return searchError();
  }
}

async function searchNearby(query: string, latitude: number, longitude: number) {
  const overpassQuery = `[out:json][timeout:7];(nwr(around:${NEARBY_RADIUS_METERS},${latitude},${longitude})["amenity"="restaurant"]["name"];);out center tags ${NEARBY_LIMIT};`;
  const url = new URL("https://overpass-api.de/api/interpreter");
  url.searchParams.set("data", overpassQuery);

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return searchError();

    const data = await response.json() as { elements?: OsmElement[] };
    const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    const results = (data.elements ?? []).flatMap((element): RestaurantResult[] => {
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
        websiteUrl: [tags.website, tags["contact:website"], tags.url, tags["contact:url"]]
          .map((value) => normalizeExternalUrl(value, true))
          .find((value) => value !== undefined),
        imageUrl: getImageUrl(tags.image, tags.wikimedia_commons),
        latitude: restaurantLatitude,
        longitude: restaurantLongitude,
        distanceMeters: calculateDistanceMeters(latitude, longitude, restaurantLatitude, restaurantLongitude),
      }];
    }).sort((left, right) => (left.distanceMeters ?? 0) - (right.distanceMeters ?? 0));

    return NextResponse.json({ results, radiusMeters: NEARBY_RADIUS_METERS }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return searchError();
  }
}

async function fetchOsmTags(candidates: Candidate[]) {
  const tagsByElement = new Map<string, Record<string, string>>();
  if (candidates.length === 0) return tagsByElement;

  const elementQueries = candidates
    .filter((candidate) => /^\d+$/.test(candidate.elementId))
    .map((candidate) => `${candidate.elementType}(id:${candidate.elementId});`);
  if (elementQueries.length === 0) return tagsByElement;

  const query = `[out:json][timeout:4];(${elementQueries.join("")});out tags;`;
  const url = new URL("https://overpass-api.de/api/interpreter");
  url.searchParams.set("data", query);

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 900 },
    });
    if (!response.ok) return tagsByElement;

    const data = await response.json() as { elements?: OsmElement[] };
    for (const element of data.elements ?? []) {
      if (!element.type || element.id === undefined || !element.tags) continue;
      tagsByElement.set(`${element.type}/${element.id}`, element.tags);
    }
  } catch {
    // Return Photon results without extra metadata if the tag lookup is unavailable.
  }
  return tagsByElement;
}

function formatCuisine(value?: string) {
  return value?.split(";").map((item) => item.replace(/_/g, " ").trim()).filter(Boolean).join(" · ") ?? "";
}

function normalizeSearchText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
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

function getImageUrl(imageTag?: string, commonsTag?: string) {
  const direct = imageTag?.trim();
  if (direct) {
    const commonsFile = getCommonsFileUrl(direct);
    if (commonsFile) return commonsFile;
    const normalized = normalizeExternalUrl(direct, false);
    if (normalized) return normalized;
  }
  return commonsTag ? getCommonsFileUrl(commonsTag) : undefined;
}

function getCommonsFileUrl(value: string) {
  let fileName = value.trim();
  const filePage = fileName.match(/(?:^|\/)(?:File:)(.+)$/i);
  if (filePage) fileName = filePage[1].split(/[?#]/)[0];
  if (!/^File:/i.test(fileName)) return undefined;
  fileName = fileName.replace(/^File:/i, "").trim();
  if (!fileName || /^Category:/i.test(fileName)) return undefined;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}?width=900`;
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
