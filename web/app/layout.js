import { Bebas_Neue, Montserrat } from 'next/font/google';
import './globals.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import FloatingChat from '../components/FloatingChat';
import JsonLd from '../components/JsonLd';
import AdSource from '../components/AdSource';
import { SITE } from '../lib/site';
import { businessSchema } from '../lib/schema';
import { getServices } from '../lib/catalog';

const display = Bebas_Neue({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Montserrat({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: 'Ink Atelier | Tattoo, Piercing & Permanent Makeup in HSR Layout, Bengaluru', template: '%s' },
  description: 'Custom tattoos, needle piercing and permanent makeup in HSR Layout, Bengaluru. Clear prices, sterile single-use equipment, open every day 12 pm to 9 pm.',
  openGraph: { siteName: SITE.name, locale: 'en_IN', type: 'website', images: ['/images/custom-tattoo-1.jpg'] },
  icons: { icon: '/favicon.ico', apple: '/images/logo.jpg' },
  alternates: { canonical: '/' },
};

export const viewport = { themeColor: '#0b0b0c', colorScheme: 'dark' };

export default async function RootLayout({ children }) {
  const services = await getServices();
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable}`}>
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        <FloatingChat />
        <AdSource />
        <JsonLd data={businessSchema(services)} />
      </body>
    </html>
  );
}
