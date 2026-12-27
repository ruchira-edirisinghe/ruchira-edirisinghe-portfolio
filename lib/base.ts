// The folder the site is served from: '' at the root of a domain, or e.g.
// '/my-repo' on GitHub Pages. Set NEXT_PUBLIC_BASE_PATH at build time.
// <Link> and the router add it themselves; plain <a> links, location and
// fetch() to a page need it added by hand. Files (/Images, /audio, ...) are
// handled after the build by scripts/base-path.mjs.
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
