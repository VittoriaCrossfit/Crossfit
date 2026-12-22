// Con API_PROXY_TARGET (p. ej. http://127.0.0.1:5080) y NEXT_PUBLIC_API_URL=/ el navegador llama a
// /api/... en este mismo sitio y Next lo reenvía a la API. Así corre el contenedor único (Dockerfile de la
// raíz, para VPS o Render) y también sirve para probar en la red local desde un celular.
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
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
