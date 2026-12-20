import { SITE, whatsappLink } from '../../lib/site';
import { getFeatures } from '../../lib/features';
import ChatWidget from '../../components/ChatWidget';

export const revalidate = 60;

export const metadata = {
  title: 'Book a Tattoo, Piercing or PMU Appointment | Ink Atelier, Bengaluru',
  description: 'Book at Ink Atelier, HSR Layout: call or WhatsApp the studio to book a tattoo, piercing or permanent makeup appointment. Pay at the studio.',
  alternates: { canonical: '/book' },
};

export default async function Book() {
  const f = await getFeatures();
  const wa = whatsappLink();
  const phone = SITE.phone || f.phone;
  // Booking by chat only while the studio offers it (Settings → Chat assistant); otherwise call or WhatsApp.
  if (!(f.onlineBooking && f.chatButton)) {
    return (
      <section className="wrap" style={{ padding: '40px 0', maxWidth: 760 }}>
        <h1>Book an appointment</h1>
        <p style={{ fontSize: '1.12rem', color: 'var(--ink-2)' }}>
          Call or WhatsApp the studio and we&apos;ll find a time that suits you. You&apos;ll get the confirmation, consent form and reminders on WhatsApp.
        </p>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: 12, margin: '24px 0' }}>
          {phone && <a className="btn primary" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>}
          {wa && <a className="btn" href={wa}>Message us on WhatsApp</a>}
        </p>
        <ul className="ticks">
          <li>Piercings and permanent makeup: tell us what you&apos;d like and when.</li>
          <li>Custom tattoos: share your idea and reference images, and an artist will quote.</li>
          <li>No payment online. Pay at the studio by UPI, card or cash.</li>
        </ul>
        <p className="muted small">{SITE.hours.label}.</p>
      </section>
    );
  }
  return (
    <section className="wrap two" style={{ padding: '40px 0' }}>
      <div>
        <h1>Book an appointment</h1>
        <p style={{ fontSize: '1.12rem', color: 'var(--ink-2)' }}>
          Tell the assistant what you would like and when. It shows free times, books the slot, and sends the confirmation,
          consent form and reminders to your WhatsApp.
        </p>
        <ul className="ticks">
          <li>Piercings and permanent makeup can be booked straight away.</li>
          <li>Custom tattoos: share your idea and reference images, and an artist will reply with a quote.</li>
          <li>No payment online. Pay at the studio by UPI, card or cash.</li>
        </ul>
        {wa && <p>Prefer WhatsApp? <a href={wa}>Message us</a>.</p>}
        <p className="muted small">{SITE.hours.label}.</p>
      </div>
      <ChatWidget inline />
    </section>
  );
}
