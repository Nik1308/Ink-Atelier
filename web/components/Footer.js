import Link from 'next/link';
import { SITE, fullAddress } from '../lib/site';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div>
          <p className="brand-text">INK ATELIER</p>
          <p>{SITE.tagline}.</p>
        </div>
        <address>
          <strong>{SITE.name}</strong><br />
          {fullAddress()}<br />
          {SITE.hours.label}<br />
          {SITE.phone && <><a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a><br /></>}
          <a href={SITE.mapsUrl}>Directions on Google Maps</a>
        </address>
        <ul className="footer-links">
          <li><Link href="/faq">Questions</Link></li>
          <li><Link href="/aftercare">Aftercare</Link></li>
          <li><Link href="/rewards">Loyalty points</Link></li>
          <li><Link href="/prices">Prices</Link></li>
          <li><a href={SITE.instagram}>Instagram</a></li>
        </ul>
      </div>
      <p className="wrap muted small">© {new Date().getFullYear()} {SITE.name}. Payment at the studio by {SITE.payment.replace(' at the studio', '')}.</p>
    </footer>
  );
}
