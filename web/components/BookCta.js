import Link from 'next/link';
import { whatsappLink } from '../lib/site';

export default function BookCta({ text = 'Book an appointment', message }) {
  const wa = whatsappLink(message);
  return (
    <div className="cta-row">
      <Link className="btn primary" href="/book">{text}</Link>
      {wa && <a className="btn" href={wa} rel="nofollow">WhatsApp us</a>}
    </div>
  );
}
