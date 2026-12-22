// Dos modos para /api/*:
// - Firebase (sin API_PROXY_TARGET): la API vive aquí mismo, en src/app/api/[...path] (src/server).
// - API .NET (con API_PROXY_TARGET, p. ej. http://127.0.0.1:5080, y NEXT_PUBLIC_API_URL=/): Next reenvía
//   /api/* a esa API. Así corre el contenedor único del Dockerfile de la raíz (VPS o Render). Este reenvío
//   ("afterFiles") se aplica antes que las rutas dinámicas, así que gana sobre src/app/api/[...path].
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Para compilar o probar en otra carpeta sin tocar .next (p. ej. NEXT_DIST_DIR=.next-prueba).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  // El lint se ejecuta aparte (npm run lint); el build sí valida tipos de TypeScript.
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
  poweredByHeader: false,
  // El reenvío a la API corta a los 30 s por defecto: se amplía para subir fotos y archivos con internet lento.
  experimental: { proxyTimeout: 120_000 },
  async rewrites() {
    return apiProxyTarget ? [{ source: '/api/:path*', destination: `${apiProxyTarget}/api/:path*` }] : [];
  },
};

export default nextConfig;
