import Image from 'next/image';
import Link from 'next/link';
import { CATEGORIES, GENERAL_FAQS } from '../lib/content';
import { fromPrice, inr } from '../lib/catalog';
import { SITE, fullAddress } from '../lib/site';
import BookCta from '../components/BookCta';
import Faq from '../components/Faq';

export const revalidate = 3600;

const CARDS = [
  ['tattoo', '/images/custom-tattoo-2.jpg', 'Black and grey realism lion tattoo on the forearm', 'Custom designs, realism, spiritual and fine line work.'],
  ['piercing', '/images/piercing-1.jpg', 'Curated ear with several piercings in gold jewellery', 'Needle piercing with titanium jewellery. No guns.'],
  ['pmu', '/images/consultation.jpg', 'Artist sketching a design on a tablet with a client', 'Microblading, powder brows and lip blush.'],
];

export default async function Home() {
  const from = Object.fromEntries(await Promise.all(['tattoo', 'piercing', 'pmu'].map(async (k) => [k, await fromPrice(k)])));
  return (
    <>
      <section className="wrap hero">
        <div>
          <p className="eyebrow">HSR Layout · Bengaluru · Open daily 12–9 pm</p>
          <h1>Tattoo, piercing and permanent makeup in HSR Layout</h1>
          <p className="answer">
            Ink Atelier is a tattoo, piercing and permanent makeup studio in HSR Layout, Bengaluru. Custom tattoos are designed with you,
            piercings are done with sterile needles, and every price is listed up front. Book in a minute on chat or WhatsApp.
          </p>
          <BookCta />
        </div>
        <div className="hero-img">
          <Image src="/images/custom-tattoo-1.jpg" alt="Black and grey forearm tattoo of Lord Shiva with a Shivling, by Ink Atelier" width={1200} height={1600} priority sizes="(min-width: 900px) 45vw, 100vw" />
        </div>
      </section>

      <section className="section wrap" aria-labelledby="services">
        <h2 id="services">What we do</h2>
        <div className="cards">
          {CARDS.map(([key, src, alt, text]) => (
            <Link key={key} href={CATEGORIES[key].path} className="card">
              <Image src={src} alt={alt} width={600} height={800} sizes="(min-width: 900px) 33vw, 100vw" style={{ aspectRatio: '4 / 3', objectFit: 'cover' }} />
              <div className="body">
                <h3>{CATEGORIES[key].short}</h3>
                <p className="muted" style={{ marginBottom: 6 }}>{text}</p>
                {from[key] && <p style={{ margin: 0 }}>From {inr(from[key])}</p>}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section wrap two">
        <div>
          <h2>Why people choose us</h2>
          <ul className="ticks">
            <li>Sterile, single-use needles, ink caps and gloves for every client</li>
            <li>Prices listed on the website; custom tattoos quoted before you commit</li>
            <li>Consent form, aftercare and reminders sent to you on WhatsApp</li>
            <li>GST invoice with every bill; pay by UPI, card or cash</li>
            <li>Loyalty points on every visit</li>
          </ul>
        </div>
        <div>
          <h2>Visit the studio</h2>
          <p>{fullAddress()}</p>
          <p>{SITE.hours.label}.</p>
          <p><a href={SITE.mapsUrl}>Open in Google Maps</a> · <Link href="/visit">Getting here</Link></p>
        </div>
      </section>

      <div className="wrap"><Faq items={GENERAL_FAQS} /></div>
    </>
  );
}
