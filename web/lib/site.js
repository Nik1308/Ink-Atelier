/**
 * Studio facts for the website. Name, address and phone must match the Google Business Profile
 * exactly, word for word, everywhere they appear (local search depends on it).
 * Fill the TODOs before going live (see GO_LIVE_CHECKLIST.md in the backend repo).
 */
export const SITE = {
  url: process.env.NEXT_PUBLIC_SITE_URL || 'https://inkatelier.in',
  name: 'Ink Atelier',
  tagline: 'Tattoo, piercing and permanent makeup studio in HSR Layout, Bengaluru',
  address: {
    street: '764/A, 22nd Cross Road, Parangipalya Main Road, 2nd Sector, HSR Layout',
    locality: 'Bengaluru',
    region: 'Karnataka',
    postalCode: '560102',
    country: 'IN',
  },
  // TODO: the studio's public phone / WhatsApp number, e.g. '+91 98xxxxxxxx'. Leave null to hide.
  phone: process.env.NEXT_PUBLIC_STUDIO_PHONE || null,
  // TODO: exact pin from Google Maps (right-click the studio > copy coordinates). Leave null until known.
  geo: null,
  // TODO: Google Business Profile link ("Share" > copy link).
  mapsUrl: process.env.NEXT_PUBLIC_MAPS_URL || 'https://www.google.com/maps/search/?api=1&query=Ink+Atelier+HSR+Layout+Bengaluru',
  instagram: 'https://www.instagram.com/_ink_atelier_/',
  hours: { opens: '12:00', closes: '21:00', days: 'Monday to Sunday', label: 'Open every day, 12 pm to 9 pm' },
  payment: 'UPI, card or cash at the studio',
  apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001',
};

export const fullAddress = () => {
  const a = SITE.address;
  return `${a.street}, ${a.locality}, ${a.region} ${a.postalCode}`;
};

export const whatsappLink = (text = 'Hi Ink Atelier, I would like to book an appointment.') =>
  SITE.phone ? `https://wa.me/${SITE.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}` : null;
