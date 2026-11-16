import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * @summary Adjusts the Content-Security-Policy meta tag in index.html per run mode.
 * Syntax: a Vite plugin is an object with hooks; `transformIndexHtml` receives index.html as a
 *   string and returns the edited string; `ctx.server` exists only under `npm run dev`;
 *   `loadEnv(mode, cwd, 'VITE_')` reads VITE_* values from .env files and the shell.
 * Logic: the policy written in index.html is the production one. 1) Under the dev server only,
 *   allow inline scripts and styles and WebSockets, which Vite's hot reload needs; a build never
 *   gets these. 2) In a build, if VITE_API_BASE_URL points at an HTTPS origin that the policy
 *   does not list yet, add that origin to connect-src so a new API host is not silently blocked.
 * Connection: index.html holds the policy and explains each directive; scripts/deploy-pages.mjs
 *   sets VITE_API_BASE_URL for the Pages build; tests/security.spec.ts checks the built tag.
 */
function nestqCsp(mode: string): Plugin {
  return {
    name: 'nestq-csp',
    transformIndexHtml(html, ctx) {
      if (ctx.server)
        return html
          .replace("script-src 'self';", "script-src 'self' 'unsafe-inline';")
          .replace("style-src 'self';", "style-src 'self' 'unsafe-inline';")
          .replace("connect-src 'self'", "connect-src 'self' ws: wss:")
      const api = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_BASE_URL
      if (!api?.startsWith('https://')) return html
      const origin = new URL(api).origin
      return html.includes(origin) ? html : html.replace("connect-src 'self'", "connect-src 'self' " + origin)
    },
  }
}

// https://vite.dev/config/
/**
 * Syntax: `build.assetsInlineLimit` may be a function `(filePath) => boolean | undefined`;
 *   returning false keeps the file as a separate asset, undefined keeps Vite's default (inline
 *   files under 4 kB as data: URLs).
 * Logic: the footprint and amenity GeoJSON files are fetched at run time. Vite inlined the
 *   smallest one (Mission Hill amenities, under 4 kB) as a `data:` URL, and `fetch("data:…")` is
 *   refused by connect-src in the CSP, so that layer silently went missing. GeoJSON is therefore
 *   never inlined; small images and fonts keep the default.
 * Connection: src/components/CityMap.tsx loads these with import.meta.glob(…, { query: "?url" }).
 */
export default defineConfig(({ mode }) => ({
  plugins: [react(), nestqCsp(mode)],
  build: { assetsInlineLimit: (filePath) => (filePath.endsWith('.geojson') ? false : undefined) },
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:8787' } },
}))
