import React from 'react';

const UPDATED = '19 December 2026';
const EMAIL = 'inkatelierblr@gmail.com';

function Section({ title, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="space-y-2 text-gray-700 leading-relaxed">{children}</div>
    </section>
  );
}

/** The studio's privacy policy (also the address Meta needs for the studio's business app). */
export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-white">
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
        <header className="space-y-2">
          <a href="/" className="text-sm text-gray-500 underline">Ink Atelier</a>
          <h1 className="text-3xl font-bold">Privacy policy</h1>
          <p className="text-gray-500">Last updated {UPDATED}</p>
          <p className="text-gray-700">
            Ink Atelier is a tattoo, piercing and permanent makeup studio at 764/A, 22nd Cross Road, Parangipalya Main Road, 2nd Sector, HSR Layout,
            Bengaluru, Karnataka. This page explains what personal information we collect, why, who we share it with and the choices you have. We
            follow India's Digital Personal Data Protection Act, 2023.
          </p>
        </header>

        <Section title="What we collect">
          <ul className="list-disc pl-6 space-y-1">
            <li><b>Contact details:</b> your name, phone number, email (if you give it) and date of birth.</li>
            <li><b>Consent forms:</b> the answers you give before a tattoo, piercing or permanent makeup, including health questions (allergies, medical conditions, medicines, pregnancy) and your signature, and for minors a parent or guardian's details and consent.</li>
            <li><b>Your visits:</b> appointments, services, artists, invoices, payments (we don't take card details; payments are by UPI, card machine or cash at the studio), loyalty points and photos of the work if you agree.</li>
            <li><b>Messages:</b> WhatsApp messages we send you and your replies, and chats with the assistant on our website.</li>
            <li><b>How you found us:</b> if you come from one of our Instagram or Facebook ads, the ad you tapped, so we know which ads work.</li>
          </ul>
        </Section>

        <Section title="Why we use it">
          <ul className="list-disc pl-6 space-y-1">
            <li>To book and do your service safely: your consent form and health answers tell the artist what is safe for you.</li>
            <li>To give you invoices and keep the records GST law requires.</li>
            <li>To send you booking confirmations, reminders, aftercare guides and your invoice on WhatsApp.</li>
            <li>With your agreement only: offers, birthday wishes and loyalty updates on WhatsApp. Reply STOP at any time to stop them.</li>
            <li>To run our loyalty programme and see which of our ads bring clients.</li>
          </ul>
          <p>We don't sell your information, and we don't use your health answers for anything except your care.</p>
        </Section>

        <Section title="Who we share it with">
          <p>Only these services that help us run the studio, and only what they need:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li><b>Meta (WhatsApp, Instagram, Facebook):</b> to send WhatsApp messages and to run and measure our ads. We don't upload client lists to Meta.</li>
            <li><b>Anthropic (Claude):</b> the AI that answers questions in the chat on our website and helps us review our own ads.</li>
            <li><b>Our hosting and storage providers:</b> the servers and file storage where our studio system and records are kept.</li>
            <li><b>Our accountant and Zoho Books</b> (older invoices): for accounts and GST filing.</li>
          </ul>
          <p>We may also share information if the law requires it.</p>
        </Section>

        <Section title="How long we keep it">
          <p>
            Invoices and payment records are kept for as long as GST and tax law require (at least six years). Consent forms are kept as long as
            needed for your safety and our legal obligations. Messages and other records are deleted when we no longer need them.
          </p>
        </Section>

        <Section title="Your rights">
          <p>You can ask us to:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>tell you what information we hold about you, and correct it;</li>
            <li>delete it (except what the law requires us to keep, such as invoices);</li>
            <li>stop WhatsApp offers (or reply STOP), or withdraw any other consent;</li>
            <li>nominate someone to act for you.</li>
          </ul>
          <p>If you are not satisfied with our reply, you can complain to the Data Protection Board of India.</p>
        </Section>

        <Section title="Deleting your information">
          <p>
            Email <a className="underline" href={`mailto:${EMAIL}`}>{EMAIL}</a> or message us on WhatsApp with your name and phone number and say what
            you want deleted. We will confirm and do it within 30 days, apart from records the law requires us to keep.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            Questions or complaints about your information: <a className="underline" href={`mailto:${EMAIL}`}>{EMAIL}</a>, or visit us at the studio.
            We may update this policy; the date at the top shows the latest version.
          </p>
        </Section>
      </div>
    </main>
  );
}
