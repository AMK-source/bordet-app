import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Bordet — Wine & Dine",
    short_name: "Bordet",
    description: "Save restaurant ideas and plan your next dinner together.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f5f2",
    theme_color: "#7a3c47",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
