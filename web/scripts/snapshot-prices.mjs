// Saves the current services and prices from the backend, used if the backend can't be reached at build time.
// Usage: NEXT_PUBLIC_API_URL=https://api.example.com npm run snapshot
import { writeFileSync } from 'node:fs';
const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const res = await fetch(`${api}/public/site`);
if (!res.ok) throw new Error(`${api}/public/site -> ${res.status}`);
const data = await res.json();
writeFileSync(new URL('../lib/prices-snapshot.json', import.meta.url), JSON.stringify({ services: data.services, savedAt: new Date().toISOString() }, null, 2) + '\n');
console.log(`Saved ${data.services.length} services from ${api}`);
