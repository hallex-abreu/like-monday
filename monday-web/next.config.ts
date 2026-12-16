import type { NextConfig } from "next";

// Backend Go local. O front faz proxy para cá, então o navegador só fala com a
// própria origem do Next — sem CORS.
// Usa 127.0.0.1 (e não "localhost") de propósito: em Node 18+ "localhost"
// resolve para ::1 (IPv6) primeiro e, se o backend só escuta em IPv4, a
// conexão falha com ECONNREFUSED ::1:8080 antes de tentar 127.0.0.1.
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:8080";

const nextConfig: NextConfig = {
  // Build standalone: gera .next/standalone com server.js + runtime mínimo,
  // usado na imagem Docker de produção (só artefato compilado, sem fonte).
  output: "standalone",

  async rewrites() {
    return [
      // API do backend Go.
      {
        source: "/api/v1/:path*",
        destination: `${BACKEND_ORIGIN}/api/v1/:path*`,
      },
      // Arquivos servidos pelo backend (fallback local em disco).
      {
        source: "/uploads/:path*",
        destination: `${BACKEND_ORIGIN}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
