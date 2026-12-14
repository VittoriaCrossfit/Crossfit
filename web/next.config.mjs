// Opcional, para probar en la red local (p. ej. desde un celular por Wi-Fi):
// construye con API_PROXY_TARGET=http://127.0.0.1:5080 y NEXT_PUBLIC_API_URL=/ para que el
// navegador llame a /api/... en este mismo sitio y Next lo reenvíe a la API. En producción no se usa.
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  // El lint se ejecuta aparte (npm run lint); el build sí valida tipos de TypeScript.
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
  poweredByHeader: false,
  async rewrites() {
    return apiProxyTarget ? [{ source: '/api/:path*', destination: `${apiProxyTarget}/api/:path*` }] : [];
  },
};

export default nextConfig;
