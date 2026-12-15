# Alex's Blog

A static Astro + Tailwind personal blog for technical notes, projects, and long-form writing.

## Tech Stack

- **Framework**: Astro 7 (static output)
- **Styling**: Tailwind CSS 4 + Typography plugin
- **Content**: Astro Content Collections (Markdown + MDX)
- **Code Highlighting**: Shiki (github-light / github-dark)
- **Deployment**: Cloudflare Pages

## Features

- Static-first blog with Astro Content Collections
- Dark mode with view-transition circle animation
- Article TOC: desktop sticky sidebar + mobile drawer
- CN/EN language pairing support
- RSS feeds (all / 中文 / English)
- GitHub-style alert blocks ([!NOTE], [!TIP], etc.)
- Responsive design with mobile drawer navigation
- Code block copy button and expand/collapse

## Sea station

The home page at `/` lists three recent posts and offers Pagefind search. Its menu opens the original home page at `/classic/`, the terminal at `/classic/#terminal` and Pidan’s photo cards at `/classic/#pidan`. Both pages use the same 7.7 interaction and Pidan feeding counter. The station reads dialogue from the existing Pidan configuration.

After a build, preview both desktop and phone layouts. Open a post, search, feed Pidan, then check the counter in the classic view. The train cycles every 36 seconds. Pause, resume and scenic mode are in the lower controls. Reduced motion starts the scene paused. Live wallpaper rotation requires the production wallpaper API.

With Chrome installed and the built preview running, use `node --test scripts/station.test.mjs` to check that the first click works while artwork is loading. Set `STATION_URL` if the preview uses a different address from `http://localhost:4321/`.

## Development

```bash
npm install
npm run dev
```

Build and preview:

```bash
npm run build
npm run preview
```

## Writing

Place `.md` / `.mdx` files under `src/content/blog/`.

Recommended frontmatter:

```yaml
---
title: "Your Title"
description: "Short summary"
pubDate: 2026-07-03
tags: ["tag-a", "tag-b"]
---
```

## Deployment (Cloudflare Pages)

1. Connect your GitHub repo in Cloudflare Dashboard → Pages
2. Build command: `npm run build`
3. Output directory: `dist/`
4. Environment variable: `CF_PAGES=1`
5. Bind your custom domain

The private GitHub-integrated CMS is served from `/admin/`. Its Cloudflare
Worker setup and deployment commands are documented in
[`workers/cms-api/README.md`](./workers/cms-api/README.md).

## License

MIT — see [LICENSE](./LICENSE)
# Auto-deploy test
