import { SITE } from './site';

/** Off unless the studio switches them on: the website never offers chat or online booking by mistake. */
const OFF = { chatButton: false, onlineBooking: false, phone: null, logo: null };

/** Settings → Chat assistant: the chat button and online booking, refreshed every minute. */
export async function getFeatures() {
  try {
    const res = await fetch(`${SITE.apiUrl}/public/features`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    return { ...OFF, ...(await res.json()) };
  } catch {
    return OFF;
  }
}
