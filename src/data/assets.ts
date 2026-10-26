// Syntax: Vite supplies BASE_URL for the current build.
// Logic: public files follow the site's folder rather than the domain root.
// Connection: the same images work locally and under a GitHub Pages repo path.
export const publicAsset = (path: string) =>
  import.meta.env.BASE_URL + path.replace(/^\/+/, "");
