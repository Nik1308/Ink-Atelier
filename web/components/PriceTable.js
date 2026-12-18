import Link from 'next/link';
import { inr, slugify } from '../lib/catalog';
import { SERVICE_GUIDES, CATEGORIES } from '../lib/content';

export default function PriceTable({ services, linkGuides = true }) {
  if (!services.length) return <p className="muted">Prices on request. Message us and we will tell you straight away.</p>;
  return (
    <table className="prices">
      <thead><tr><th scope="col">Service</th><th scope="col" className="num">Price</th></tr></thead>
      <tbody>
        {services.map((s) => {
          const slug = slugify(s.name);
          const guide = linkGuides && SERVICE_GUIDES[slug];
          const custom = /per piece|custom/i.test(s.name);
          return (
            <tr key={s.id}>
              <td>
                {guide ? <Link href={`${CATEGORIES[guide.category].path}/${slug}`}>{s.name}</Link> : s.name}
                {s.durationMinutes ? <span className="muted small"> · about {s.durationMinutes} min</span> : null}
              </td>
              <td className="num">{!(s.price > 0) ? 'Price on consultation' : custom ? `from ${inr(s.price)}` : inr(s.price)}</td>
            </tr>
          );
        })}
      </tbody>
      <caption className="muted small">Prices include GST. Paid at the studio by UPI, card or cash.</caption>
    </table>
  );
}
