import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
  : null;

const nextConfig: NextConfig = {
  // Solo en desarrollo: el indicador de Next (ahora una pastilla con "Insights") tapa la
  // barra del panel en el celular e intercepta los toques en los tests. Los errores se
  // siguen mostrando en su ventana.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // El reporte de Tango se sube por una Server Action (spec 008). Vercel admite hasta 4,5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  images: {
    // En entornos con proxy de red (como el de Claude Code en la nube) el optimizador de
    // imágenes no puede descargar las fotos: ahí se sirven tal cual. En Vercel, optimizadas.
    unoptimized: process.env.IMAGENES_SIN_OPTIMIZAR === "1",
    // Fotos de productos servidas desde Supabase Storage (y las sugeridas por la IA, con
    // dirección firmada, solo en el panel: spec 007).
    remotePatterns: supabase
      ? [
          { protocol: "https", hostname: supabase.hostname, pathname: "/storage/v1/object/public/**" },
          { protocol: "https", hostname: supabase.hostname, pathname: "/storage/v1/object/sign/**" },
        ]
      : [],
  },
};

export default nextConfig;
