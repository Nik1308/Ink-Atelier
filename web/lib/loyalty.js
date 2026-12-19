import { SITE } from './site';

/** The studio's defaults, used if the studio system can't be reached while the page is built. */
const FALLBACK = {
  enabled: true, earnPercent: 5, pointValue: 1,
  tiers: [{ name: 'Ink', minSpend: 0, multiplier: 1 }, { name: 'Gold', minSpend: 25000, multiplier: 1.25 }, { name: 'Black', minSpend: 75000, multiplier: 1.5 }],
  birthdayMultiplier: 2, firstVisitBonus: 200, newCategoryBonus: 300, referralBonus: 500, referralMinBill: 2000, referralYearlyCap: 10,
  redeemMinPoints: 200, redeemMaxPctOfBill: 20, pendingDays: 7, expiryMonths: 12,
};

/** The loyalty rules exactly as set in the studio system (Settings → Loyalty points), refreshed every 5 minutes. */
export async function getLoyalty() {
  try {
    const res = await fetch(`${SITE.apiUrl}/public/loyalty`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    return FALLBACK;
  }
}

/** Points for a spend (before GST), the same way billing works them out. */
export function pointsFor(spend, l, multiplier = 1) {
  return Math.floor((spend * l.earnPercent) / 100 / l.pointValue * multiplier + 1e-9);
}

/** 1.25 → "1.25", 2 → "2". */
export const times = (m) => String(Number(m.toFixed(2)));
export const pct = (n) => `${Number(Number(n).toFixed(2))}%`;
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
