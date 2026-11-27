import { NextRequest, NextResponse } from "next/server";

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    city?: string;
    country?: string;
    cuisine?: string;
    district?: string;
    name?: string;
    osm_id?: number | string;
    osm_key?: string;
    osm_type?: string;
    osm_value?: string;
    postcode?: string;
    state?: string;
    street?: string;
    housenumber?: string;
  };
};

const RESTAURANT_TAGS = new Set(["restaurant"]);

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query || query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: "Enter at least 2 characters to search." }, { status: 400 });
  }

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "15");
  url.searchParams.set("lang", "en");
  url.searchParams.set("osm_tag", "amenity:restaurant");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Bordet/0.1 (global restaurant discovery)" },
      next: { revalidate: 900 },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "The worldwide restaurant directory is temporarily unavailable." }, { status: 502 });
    }

    const data = await response.json() as { features?: PhotonFeature[] };
    const results = (data.features ?? []).flatMap((feature) => {
      const properties = feature.properties;
      const coordinates = feature.geometry?.coordinates;
      const osmId = properties?.osm_id;
      const osmType = properties?.osm_type;
      if (!properties?.name || !osmId || !osmType || !coordinates || !RESTAURANT_TAGS.has(properties.osm_value ?? "")) return [];

      const type = ({ N: "node", W: "way", R: "relation" } as Record<string, string>)[osmType.toUpperCase()] ?? osmType.toLowerCase();
      const address = [
        [properties.housenumber, properties.street].filter(Boolean).join(" "),
        properties.postcode,
      ].filter(Boolean).join(", ");
      return [{
        id: `osm-${osmType}-${osmId}`,
        name: properties.name,
        cuisine: properties.cuisine?.split(";").map((item) => item.replace(/_/g, " ")).join(" · ") ?? "Restaurant",
        neighborhood: [address, properties.city ?? properties.district ?? properties.state].filter(Boolean).join(", "),
        country: properties.country ?? "",
        openStreetMapUrl: `https://www.openstreetmap.org/${type}/${osmId}`,
        coordinates,
      }];
    });

    return NextResponse.json({ results }, {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
    });
  } catch {
    return NextResponse.json({ error: "The worldwide restaurant directory is temporarily unavailable." }, { status: 502 });
  }
}
