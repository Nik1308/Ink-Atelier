# Ink Atelier website

The public website (Next.js, statically generated). Separate from the admin app in the parent folder.

- `npm run dev` — local site on http://localhost:3100 (backend on :3001 for live prices and chat)
- `npm run build && npm start` — production build
- `npm run snapshot` — saves current prices from the backend to `lib/prices-snapshot.json` (used if the backend is down at build time)

Where things live:
- `lib/site.js` — name, address, hours, phone, map link. Must match the Google Business Profile exactly.
- `lib/content.js` — all page copy, FAQs, aftercare, service guides.
- Prices come live from the backend (`GET /public/site`), refreshed hourly.
- A service guide page (e.g. `/piercing/helix-piercing`) exists only when the studio sells that service and `SERVICE_GUIDES` has copy for it.

Environment variables: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_STUDIO_PHONE`, `NEXT_PUBLIC_MAPS_URL`.
On Vercel, create a separate project with Root Directory `web`.
