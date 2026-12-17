import type { MetadataRoute } from "next";

/** App na tela inicial (Android/Chrome). No iPhone o ícone vem de app/apple-icon.png. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ombrelar",
    short_name: "Ombrelar",
    description: "Ombrelar · soluções em sombreamento",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#112750",
    lang: "pt-BR",
    icons: [
      { src: "/marca/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/marca/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/marca/app-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
