import JsonLd from './JsonLd';
import { faqSchema } from '../lib/schema';

/** Questions and answers, visible on the page and marked up for search. */
export default function Faq({ items, title = 'Questions people ask' }) {
  if (!items?.length) return null;
  return (
    <section className="section" aria-labelledby="faq">
      <h2 id="faq">{title}</h2>
      <div className="faq">
        {items.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
      <JsonLd data={faqSchema(items)} />
    </section>
  );
}
