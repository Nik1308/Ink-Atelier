import { NEARBY } from '../../lib/content';
import { SITE, fullAddress } from '../../lib/site';
import BookCta from '../../components/BookCta';

export const metadata = {
  title: 'Visit Ink Atelier | Tattoo & Piercing Studio near Koramangala, BTM & Bellandur',
  description: `Ink Atelier is in HSR Layout, Bengaluru, a short drive from Koramangala, BTM Layout, Bellandur and Sarjapur Road. ${SITE.hours.label}.`,
  alternates: { canonical: '/visit' },
};

export default function Visit() {
  return (
    <section className="wrap" style={{ padding: '40px 0', maxWidth: 820 }}>
      <h1>Visit the studio</h1>
      <p style={{ fontSize: '1.12rem', color: 'var(--ink-2)' }}>
        Ink Atelier is at {fullAddress()}. We are open every day from 12 pm to 9 pm.
      </p>
      <p><a className="btn" href={SITE.mapsUrl}>Directions on Google Maps</a></p>
      <h2 style={{ marginTop: 40 }}>Coming from nearby</h2>
      <p className="muted">Typical travel times by car or auto outside rush hour.</p>
      <table className="prices">
        <thead><tr><th scope="col">From</th><th scope="col" className="num">Travel time</th></tr></thead>
        <tbody>{NEARBY.map(([area, time]) => <tr key={area}><td>{area}</td><td className="num">{time}</td></tr>)}</tbody>
      </table>
      <h2 style={{ marginTop: 40 }}>Before you come</h2>
      <ul className="ticks">
        <li>Book ahead to be sure an artist is free; walk-ins are seen when possible.</li>
        <li>Fill the consent form from the link we send, or on the studio tablet.</li>
        <li>Eat beforehand and bring a photo ID. Under 18? Bring a parent or guardian.</li>
        <li>Pay at the studio by UPI, card or cash.</li>
      </ul>
      <BookCta />
    </section>
  );
}
