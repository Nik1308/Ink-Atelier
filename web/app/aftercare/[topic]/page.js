import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AFTERCARE } from '../../../lib/content';
import JsonLd from '../../../components/JsonLd';
import { breadcrumbSchema } from '../../../lib/schema';
import { SITE } from '../../../lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(AFTERCARE).map((topic) => ({ topic }));

export async function generateMetadata({ params }) {
  const a = AFTERCARE[(await params).topic];
  if (!a) return {};
  return { title: `${a.title}: Step-by-Step Guide | Ink Atelier, Bengaluru`, description: a.answer, alternates: { canonical: `/aftercare/${(await params).topic}` } };
}

export default async function Topic({ params }) {
  const { topic } = await params;
  const a = AFTERCARE[topic];
  if (!a) notFound();
  const howTo = {
    '@context': 'https://schema.org', '@type': 'HowTo', name: a.title, description: a.answer,
    step: a.steps.map(([name, text]) => ({ '@type': 'HowToStep', name, text })),
  };
  return (
    <article className="wrap" style={{ padding: '40px 0', maxWidth: 760 }}>
      <div className="crumbs" style={{ paddingTop: 0, marginBottom: 16 }}><Link href="/">Home</Link> / <Link href="/aftercare">Aftercare</Link> / {a.title}</div>
      <h1>{a.title}</h1>
      <p style={{ fontSize: '1.12rem', color: 'var(--ink-2)' }}>{a.answer}</p>
      {a.steps.map(([h, t]) => (
        <section key={h} style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: '1.7rem' }}>{h}</h2>
          <p style={{ color: 'var(--ink-2)' }}>{t}</p>
        </section>
      ))}
      <p className="note" style={{ marginTop: 24 }}>{a.warn}</p>
      {a.pdf && <p><a href={a.pdf}>Download the printable guide (PDF)</a></p>}
      <p className="muted small">Questions while healing? Message us{SITE.phone ? ` on WhatsApp at ${SITE.phone}` : ' on WhatsApp'} with a photo.</p>
      <JsonLd data={howTo} />
      <JsonLd data={breadcrumbSchema([['Home', '/'], ['Aftercare', '/aftercare'], [a.title, `/aftercare/${topic}`]])} />
    </article>
  );
}
