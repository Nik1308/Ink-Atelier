import Image from 'next/image';
import Link from 'next/link';
import { CATEGORIES } from '../lib/content';
import { servicesIn } from '../lib/catalog';
import { breadcrumbSchema } from '../lib/schema';
import PriceTable from './PriceTable';
import Faq from './Faq';
import BookCta from './BookCta';
import JsonLd from './JsonLd';

export function categoryMetadata(key) {
  const c = CATEGORIES[key];
  return { title: c.metaTitle, description: c.metaDescription, alternates: { canonical: c.path }, openGraph: { title: c.metaTitle, description: c.metaDescription, images: c.images[0] ? [c.images[0].src] : undefined } };
}

/** A service area page: direct answer, prices from the studio system, how it works, photos, FAQs. */
export default async function CategoryPage({ category, extraPrices = [] }) {
  const c = CATEGORIES[category];
  const services = await servicesIn(category);
  const extras = (await Promise.all(extraPrices.map(servicesIn))).flat();
  return (
    <>
      <div className="wrap crumbs"><Link href="/">Home</Link> / {c.short}</div>
      <section className="wrap hero">
        <div>
          <p className="eyebrow">HSR Layout · Bengaluru</p>
          <h1>{c.title}</h1>
          <p className="answer">{c.answer}</p>
          <BookCta message={`Hi Ink Atelier, I would like to book: ${c.short.toLowerCase()}.`} />
        </div>
        {c.images[0] && (
          <div className="hero-img"><Image src={c.images[0].src} alt={c.images[0].alt} width={c.images[0].w} height={c.images[0].h} priority sizes="(min-width: 900px) 45vw, 100vw" /></div>
        )}
      </section>

      <section className="section wrap" aria-labelledby="prices">
        <h2 id="prices">{c.short} prices</h2>
        <PriceTable services={services.filter((s) => s.kind === 'service')} />
        {extras.length > 0 && (
          <>
            <h3 style={{ marginTop: 32 }}>Jewellery and aftercare</h3>
            <PriceTable services={extras} linkGuides={false} />
          </>
        )}
      </section>

      {c.sections.map((s) => (
        <section key={s.h} className="section wrap">
          <h2>{s.h}</h2>
          {s.text && <p style={{ maxWidth: '70ch', color: 'var(--ink-2)' }}>{s.text}</p>}
          {s.steps && <ol className="steps">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>}
          {s.list && <ul className="ticks">{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
        </section>
      ))}

      {c.images.length > 1 && (
        <section className="section wrap" aria-labelledby="work">
          <h2 id="work">Recent work</h2>
          <div className="gallery">
            {c.images.map((img) => <Image key={img.src} src={img.src} alt={img.alt} width={img.w} height={img.h} sizes="(min-width: 900px) 25vw, 50vw" />)}
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>More on <a href="https://www.instagram.com/_ink_atelier_/">Instagram</a>.</p>
        </section>
      )}

      <div className="wrap"><Faq items={c.faqs} /></div>
      <section className="section wrap">
        <h2>Ready when you are</h2>
        <p className="muted">Open every day, 12 pm to 9 pm. <Link href={`/aftercare/${category}`}>Read the aftercare guide</Link>.</p>
        <BookCta />
      </section>
      <JsonLd data={breadcrumbSchema([['Home', '/'], [c.short, c.path]])} />
    </>
  );
}
