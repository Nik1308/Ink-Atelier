import Link from 'next/link';
import { AFTERCARE } from '../../lib/content';

export const metadata = {
  title: 'Tattoo, Piercing & PMU Aftercare | Ink Atelier, Bengaluru',
  description: 'How to look after a new tattoo, piercing or permanent makeup: cleaning, what to avoid, healing times and when to see a doctor.',
  alternates: { canonical: '/aftercare' },
};

export default function Aftercare() {
  return (
    <section className="wrap" style={{ padding: '40px 0' }}>
      <h1>Aftercare</h1>
      <p className="muted">Simple steps for healing well. You also get these on WhatsApp after your visit.</p>
      <div className="cards" style={{ marginTop: 24 }}>
        {Object.entries(AFTERCARE).map(([k, a]) => (
          <Link key={k} href={`/aftercare/${k}`} className="card"><div className="body"><h3>{a.title}</h3><p className="muted">{a.answer}</p></div></Link>
        ))}
      </div>
    </section>
  );
}
