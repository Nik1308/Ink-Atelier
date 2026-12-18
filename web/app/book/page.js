import { SITE, whatsappLink } from '../../lib/site';
import ChatWidget from '../../components/ChatWidget';

export const metadata = {
  title: 'Book a Tattoo, Piercing or PMU Appointment | Ink Atelier, Bengaluru',
  description: 'Book at Ink Atelier, HSR Layout: see free times and book in chat, or message us on WhatsApp. Confirmation and reminders on WhatsApp; pay at the studio.',
  alternates: { canonical: '/book' },
};

export default function Book() {
  const wa = whatsappLink();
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
