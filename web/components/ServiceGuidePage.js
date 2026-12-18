import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CATEGORIES, SERVICE_GUIDES } from '../lib/content';
import { getServices, inr, slugify } from '../lib/catalog';
import { breadcrumbSchema, serviceSchema } from '../lib/schema';
import JsonLd from './JsonLd';
import BookCta from './BookCta';
import Faq from './Faq';

/** Only services the studio actually sells, with a written guide, get a page. */
export async function guideParams(category) {
  const services = await getServices();
  return services
    .filter((s) => s.category === category && s.kind === 'service' && SERVICE_GUIDES[slugify(s.name)]?.category === category)
    .map((s) => ({ slug: slugify(s.name) }));
}

async function find(category, slug) {
  const guide = SERVICE_GUIDES[slug];
  if (!guide || guide.category !== category) return null;
  const service = (await getServices()).find((s) => s.category === category && slugify(s.name) === slug);
  return service ? { guide, service } : null;
}

export async function guideMetadata(category, slug) {
  const f = await find(category, slug);
  if (!f) return {};
  const c = CATEGORIES[category];
  const title = `${f.service.name} in HSR Layout, Bengaluru${f.service.price > 0 ? `: ${inr(f.service.price)}` : ''} | Ink Atelier`;
  return { title, description: f.guide.answer, alternates: { canonical: `${c.path}/${slug}` }, openGraph: { title, description: f.guide.answer } };
}

export default async function ServiceGuidePage({ category, slug }) {
  const f = await find(category, slug);
  if (!f) notFound();
  const { guide, service } = f;
  const c = CATEGORIES[category];
  const faqs = [
    [`How much does a ${service.name.toLowerCase()} cost at Ink Atelier?`, `${service.price > 0 ? `${inr(service.price)} including GST` : 'It depends on the design, size and placement; your artist quotes before you start'}, paid at the studio by UPI, card or cash.${category === 'piercing' ? ' Decorative or gold jewellery is extra.' : ''}`],
    [`How long does a ${service.name.toLowerCase()} take to heal?`, `Usually ${guide.healing}, though it varies from person to person. Follow the aftercare guide.`],
    ...c.faqs.filter(([q]) => /under 18|hurt|painful|gun/i.test(q)).slice(0, 2),
  ];
  return (
    <>
      <div className="wrap crumbs"><Link href="/">Home</Link> / <Link href={c.path}>{c.short}</Link> / {service.name}</div>
      <section className="wrap" style={{ padding: '40px 0 24px' }}>
        <p className="eyebrow">HSR Layout · Bengaluru</p>
        <h1>{service.name} in Bengaluru</h1>
        <p className="answer" style={{ fontSize: '1.12rem', color: 'var(--ink-2)', maxWidth: '62ch' }}>{guide.answer}</p>
        <table className="prices" style={{ maxWidth: 520, margin: '24px 0' }}>
          <tbody>
            <tr><th scope="row">Price</th><td className="num">{service.price > 0 ? inr(service.price) : 'On consultation'}</td></tr>
            {service.durationMinutes && <tr><th scope="row">Appointment</th><td className="num">about {service.durationMinutes} min</td></tr>}
            <tr><th scope="row">Healing</th><td className="num">{guide.healing}</td></tr>
          </tbody>
        </table>
        <ul className="ticks">{guide.points.map((p) => <li key={p}>{p}</li>)}</ul>
        <BookCta message={`Hi Ink Atelier, I would like to book a ${service.name.toLowerCase()}.`} />
      </section>
      <div className="wrap"><Faq items={faqs} /></div>
      <section className="section wrap">
        <p>See all <Link href={c.path}>{c.short.toLowerCase()} services and prices</Link>, or read the <Link href={`/aftercare/${category}`}>aftercare guide</Link>.</p>
      </section>
      <JsonLd data={serviceSchema(service, guide.answer)} />
      <JsonLd data={breadcrumbSchema([['Home', '/'], [c.short, c.path], [service.name, `${c.path}/${slug}`]])} />
    </>
  );
}
