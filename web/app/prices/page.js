import Link from 'next/link';
import { CATEGORIES } from '../../lib/content';
import { servicesIn } from '../../lib/catalog';
import PriceTable from '../../components/PriceTable';
import BookCta from '../../components/BookCta';

export const revalidate = 3600;
export const metadata = {
  title: 'Tattoo, Piercing & PMU Prices in Bengaluru | Ink Atelier, HSR Layout',
  description: 'Current prices for tattoos, ear and nose piercings, jewellery, microblading, powder brows and lip blush at Ink Atelier, HSR Layout, Bengaluru. Prices include GST.',
  alternates: { canonical: '/prices' },
};

const GROUPS = [['tattoo', 'Tattoos'], ['piercing', 'Piercing'], ['jewelry', 'Jewellery'], ['pmu', 'Permanent makeup'], ['aftercare', 'Aftercare products']];

export default async function Prices() {
  const lists = await Promise.all(GROUPS.map(([k]) => servicesIn(k)));
  return (
    <section className="wrap" style={{ padding: '40px 0' }}>
      <h1>Prices</h1>
      <p className="answer" style={{ color: 'var(--ink-2)', maxWidth: '62ch' }}>
        These are Ink Atelier&apos;s current prices, taken straight from the studio&apos;s billing system, and they include GST.
        Custom tattoos are quoted by the artist after a consultation.
      </p>
      {GROUPS.map(([k, label], i) => lists[i].length > 0 && (
        <div key={k} className="section">
          <h2>{CATEGORIES[k] ? <Link href={CATEGORIES[k].path}>{label}</Link> : label}</h2>
          <PriceTable services={lists[i]} />
        </div>
      ))}
      <BookCta />
    </section>
  );
}
