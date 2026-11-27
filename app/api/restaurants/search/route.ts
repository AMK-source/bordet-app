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
  tags?: Record<string, string>;
};

const RESTAURANT_TAGS = new Set(["restaurant"]);
const PHOTON_USER_AGENT = "Bordet/0.1 (global restaurant discovery)";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query || query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: "Enter at least 2 characters to search." }, { status: 400 });
  }

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "15");
  url.searchParams.set("lang", request.nextUrl.searchParams.get("lang") === "nb" ? "nb" : "en");
  url.searchParams.set("osm_tag", "amenity:restaurant");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": PHOTON_USER_AGENT },
      signal: AbortSignal.timeout(5500),
      next: { revalidate: 900 },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "The worldwide restaurant directory is temporarily unavailable." }, { status: 502 });
    }

    const data = await response.json() as { features?: PhotonFeature[] };
    const candidates = (data.features ?? []).flatMap((feature): Candidate[] => {
      const properties = feature.properties;
      const coordinates = feature.geometry?.coordinates;
      const osmId = properties?.osm_id;
      const osmType = properties?.osm_type?.toUpperCase();
      if (!properties?.name || osmId === undefined || !osmType || !coordinates || !RESTAURANT_TAGS.has(properties.osm_value ?? "")) return [];

      const elementType = ({ N: "node", W: "way", R: "relation" } as const)[osmType as "N" | "W" | "R"];
      if (!elementType) return [];

      const elementId = String(osmId);
      const addressStreet = [properties.housenumber, properties.street].filter(Boolean).join(" ");
      const city = properties.city ?? properties.district ?? properties.state ?? "";
      return [{
        id: `osm-${osmType}-${elementId}`,
        name: properties.name,
        cuisine: properties.cuisine?.split(";").map((item) => item.replace(/_/g, " ")).join(" · ") ?? "Restaurant",
        address: [addressStreet, properties.postcode, city].filter(Boolean).join(", "),
        neighborhood: [properties.district, properties.city ?? properties.state].filter(Boolean).join(", "),
        country: properties.country ?? "",
        openStreetMapUrl: `https://www.openstreetmap.org/${elementType}/${elementId}`,
        elementType,
        elementId,
        photonImage: properties.image,
        photonWebsite: properties.website,
        addressParts: {
          houseNumber: properties.housenumber,
          street: properties.street,
          postcode: properties.postcode,
          city,
        },
      }];
    });

    const osmTags = await fetchOsmTags(candidates);
    const results = candidates.map((candidate) => {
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
      const imageUrl = getImageUrl(tags.image ?? candidate.photonImage, tags.wikimedia_commons);

      return {
        id: candidate.id,
        name: candidate.name,
        cuisine: tags.cuisine?.split(";").map((item) => item.replace(/_/g, " ")).join(" · ") ?? candidate.cuisine,
        address,
        neighborhood: candidate.neighborhood || city || "",
        country: candidate.country,
        openStreetMapUrl: candidate.openStreetMapUrl,
        websiteUrl,
        imageUrl,
      };
    });

    return NextResponse.json({ results }, {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
    });
  } catch {
    return NextResponse.json({ error: "The worldwide restaurant directory is temporarily unavailable." }, { status: 502 });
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
    // Return the Photon results without extra metadata if the tag lookup is unavailable.
  }
  return tagsByElement;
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
