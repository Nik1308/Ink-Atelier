import { SITE } from './site';
import snapshot from './prices-snapshot.json';

/**
 * Live services and prices from the studio system (the same ones used for billing), refreshed hourly.
 * Falls back to the saved snapshot so the site still builds if the backend is down.
 */
export async function getServices() {
  try {
    const res = await fetch(`${SITE.apiUrl}/public/site`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    return data.services;
  } catch {
    return snapshot.services;
  }
}

export const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function slugify(name) {
  return name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export async function servicesIn(category) {
  return (await getServices()).filter((s) => s.category === category);
}

/** Lowest price in a category, for "from ₹..." lines. */
export async function fromPrice(category, kind = 'service') {
  // Services without a set price (quoted per design) aren't a starting price.
  const list = (await getServices()).filter((s) => s.category === category && s.kind === kind && s.price > 0);
  return list.length ? Math.min(...list.map((s) => s.price)) : null;
}
