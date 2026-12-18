/**
 * Website copy. Every page opens with a one-sentence answer (what AI assistants and Google quote),
 * then the detail. Keep claims factual and general; prices always come from the studio system.
 * Review with the artists before launch: timings and policies here should match how the studio works.
 */

export const CATEGORIES = {
  tattoo: {
    path: '/tattoos',
    title: 'Tattoos in HSR Layout, Bengaluru',
    short: 'Tattoos',
    metaTitle: 'Custom Tattoo Studio in HSR Layout, Bengaluru | Ink Atelier',
    metaDescription:
      'Custom black and grey, realism, fine line and spiritual tattoos in HSR Layout, Bengaluru. Free design consultation, sterile single-use needles, clear pricing. Book on WhatsApp.',
    answer:
      'Ink Atelier is a custom tattoo studio in HSR Layout, Bengaluru, known for black and grey realism, spiritual and portrait work. Small tattoos have fixed, listed prices; larger custom pieces are quoted by the artist after a free consultation.',
    images: [
      { src: '/images/custom-tattoo-1.jpg', alt: 'Black and grey forearm tattoo of Lord Shiva with a Shivling, by Ink Atelier', w: 1200, h: 1600 },
      { src: '/images/custom-tattoo-2.jpg', alt: 'Black and grey realism lion tattoo on the forearm', w: 1198, h: 1600 },
      { src: '/images/custom-tattoo-3.jpg', alt: 'Black and grey forearm tattoo of an angel with a halo', w: 1199, h: 1600 },
      { src: '/images/dog-tattoo.jpg', alt: 'Black and grey realism portrait tattoo of a dog', w: 1200, h: 1600 },
    ],
    sections: [
      {
        h: 'How a custom tattoo works here',
        steps: [
          'Message us on WhatsApp or the chat with your idea, reference images, placement and rough size.',
          'Free consultation (in person or online): the artist sketches the design with you and gives a price.',
          'You approve the final design before any work starts. Changes at this stage are part of the process.',
          'Tattoo day: fresh single-use needles and ink caps, opened in front of you. Larger pieces are split into sessions.',
          'Aftercare instructions on WhatsApp, and a check-in to see how it is healing.',
        ],
      },
      {
        h: 'What decides the price',
        text: 'Size, level of detail, placement (ribs, hands and neck take longer) and the number of sessions. Small, simple tattoos have a fixed price; everything else is quoted per piece before you commit. Bills are paid at the studio by UPI, card or cash, with a GST invoice.',
      },
      {
        h: 'Styles we do most',
        list: ['Black and grey realism and portraits', 'Spiritual and mythological pieces', 'Animal and wildlife tattoos', 'Fine line and minimal tattoos', 'Lettering and names', 'Cover-ups (assessed in person)'],
      },
    ],
    faqs: [
      ['How much does a tattoo cost in Bengaluru at Ink Atelier?', 'Small tattoos start from the price shown on this page. Custom pieces are priced by size, detail and placement, and the artist gives you a quote after the consultation, before any work starts.'],
      ['Does getting a tattoo hurt?', 'Most people describe it as a scratching or stinging feeling that is very manageable. Bony areas such as ribs, feet and the spine tend to be more sensitive than the forearm or upper arm.'],
      ['How long does a tattoo take to heal?', 'The surface usually heals in about two to four weeks; the deeper skin keeps settling for a few months. Follow the aftercare guide and avoid swimming and direct sun while it heals.'],
      ['Can I get a tattoo if I am under 18?', 'Clients under 18 must come with a parent or guardian, who signs the consent form. Some placements and designs may not be suitable; the artist will advise.'],
      ['Do you do cover-ups?', 'Yes, many old tattoos can be covered or reworked. The artist needs to see it in person or in clear photos to say what is possible.'],
    ],
  },
  piercing: {
    path: '/piercing',
    title: 'Piercing in HSR Layout, Bengaluru',
    short: 'Piercing',
    metaTitle: 'Ear, Nose & Body Piercing in HSR Layout, Bengaluru | Ink Atelier',
    metaDescription:
      'Needle piercing (no guns) for lobe, helix, conch, nostril, septum and more in HSR Layout, Bengaluru. Implant-grade titanium jewellery, clear prices, aftercare included.',
    answer:
      'Ink Atelier does needle piercings in HSR Layout, Bengaluru, using sterile single-use needles and implant-grade titanium jewellery. Each piercing has a fixed, listed price, and jewellery upgrades are priced separately.',
    images: [
      { src: '/images/piercing-1.jpg', alt: 'Curated ear with helix, flat, tragus, conch and lobe piercings in gold jewellery', w: 1600, h: 1600 },
      { src: '/images/piercing-2.jpg', alt: 'Septum piercing with a gold clicker', w: 1600, h: 1600 },
      { src: '/images/piercing-3.jpg', alt: 'Ear curation with flat, helix and lobe piercings', w: 1200, h: 1600 },
    ],
    sections: [
      {
        h: 'Why a needle, not a gun',
        text: 'A hollow piercing needle makes a clean channel and causes less damage than a piercing gun, which pushes a blunt stud through. That means less swelling and a better chance of smooth healing, especially in cartilage.',
      },
      {
        h: 'Your visit',
        steps: [
          'Fill the consent form (we send a link when you book, or fill it at the studio).',
          'Choose jewellery with the piercer and agree the placement; we mark it and check it in the mirror with you.',
          'The piercing itself takes a few seconds. Everything is single-use or sterilised.',
          'You leave with aftercare instructions on WhatsApp. For most cartilage piercings, we remind you when it is time to change to a shorter post.',
        ],
      },
    ],
    faqs: [
      ['How much does an ear piercing cost in Bengaluru at Ink Atelier?', 'Each piercing has a fixed price shown on this page, including basic implant-grade titanium jewellery unless stated. Gold or decorative jewellery is extra.'],
      ['Do you use a piercing gun?', 'No. Every piercing is done with a sterile, single-use hollow needle.'],
      ['Which piercing hurts the least?', 'Earlobes are usually the least painful. Cartilage (helix, conch, tragus) and septum piercings are a sharper pinch but over in seconds.'],
      ['How long do piercings take to heal?', 'Lobes usually take about 6 to 8 weeks, nostrils 4 to 6 months and cartilage such as helix or conch 6 to 12 months. Healing varies from person to person.'],
      ['Can I get pierced if I am under 18?', 'Yes, with a parent or guardian present who signs the consent form.'],
      ['What is downsizing?', 'Piercings start with a longer post to allow for swelling. After a few weeks, a shorter post is fitted so the jewellery sits snugly and does not get caught. We remind you when it is due.'],
    ],
  },
  pmu: {
    path: '/permanent-makeup',
    title: 'Permanent makeup in HSR Layout, Bengaluru',
    short: 'Permanent makeup',
    metaTitle: 'Microblading, Powder Brows & Lip Blush in HSR Layout, Bengaluru | Ink Atelier',
    metaDescription:
      'Microblading, powder brows and lip blush in HSR Layout, Bengaluru. Shape mapping and colour matching at every appointment, touch-up session, clear pricing.',
    answer:
      'Ink Atelier offers semi-permanent makeup in HSR Layout, Bengaluru: microblading, powder brows and lip blush. Each treatment includes shape mapping and colour matching, and a touch-up is recommended 6 to 8 weeks later.',
    images: [],
    sections: [
      {
        h: 'What to expect',
        steps: [
          'Consultation: we look at your skin, natural shape and the look you want, and go through the consent form.',
          'Mapping: the shape is drawn on and adjusted with you until it is right. Nothing is done until you are happy.',
          'Treatment: numbing cream is used for comfort. Brows usually take about 2 to 3 hours, lips a little longer.',
          'Healing: colour looks darker for the first week, then softens. Follow the aftercare guide.',
          'Touch-up at 6 to 8 weeks to perfect the shape and colour. We remind you on WhatsApp.',
        ],
      },
      {
        h: 'Which brow treatment suits you',
        text: 'Microblading draws fine hair-like strokes and suits normal to dry skin and a natural look. Powder (ombré) brows give a soft, filled-in makeup look and usually last longer, especially on oily skin. We will recommend one at the consultation.',
      },
    ],
    faqs: [
      ['How long does microblading last?', 'Usually about 12 to 18 months, depending on skin type, sun exposure and skincare. A yearly colour refresh keeps it looking fresh.'],
      ['How long do powder brows and lip blush last?', 'Usually one to three years, with a colour refresh when it starts to fade.'],
      ['Is permanent makeup painful?', 'Numbing cream is used, so most people feel only mild discomfort or scratching.'],
      ['Is a touch-up needed?', 'Yes, a touch-up around 6 to 8 weeks after the first session is part of getting an even, lasting result.'],
      ['Who should not get permanent makeup?', 'It is not recommended during pregnancy or breastfeeding, on irritated or broken skin, or soon after some skin treatments. If you have a medical condition or take blood thinners, please ask us before booking so we can check with you.'],
    ],
  },
};

/**
 * Guides for individual services. A page is only published when the studio sells a service with a
 * matching name (by slug), so there are no pages for things the studio does not offer.
 */
export const SERVICE_GUIDES = {
  'lobe-piercing': {
    category: 'piercing',
    answer: 'A lobe piercing at Ink Atelier is done with a sterile needle in a few seconds and usually heals in 6 to 8 weeks.',
    points: ['Least painful piercing for most people', 'Good first piercing, including for teens with a parent or guardian', 'Can be stacked (second and third lobe) for a curated look'],
    healing: '6 to 8 weeks',
  },
  'helix-piercing': {
    category: 'piercing',
    answer: 'A helix piercing goes through the upper outer ear cartilage; at Ink Atelier it is done with a sterile needle and usually heals in 6 to 12 months.',
    points: ['Sharper pinch than a lobe, over in seconds', 'Avoid sleeping on it while it heals', 'A shorter post is fitted after a few weeks (downsizing)'],
    healing: '6 to 12 months',
  },
  'conch-piercing': {
    category: 'piercing',
    answer: 'A conch piercing goes through the cup of cartilage in the middle of the ear; it usually heals in 6 to 12 months.',
    points: ['Inner conch suits a stud; outer conch can take a ring once healed', 'Keep earphones off it while healing', 'Downsizing after a few weeks'],
    healing: '6 to 12 months',
  },
  'nostril-piercing': {
    category: 'piercing',
    answer: 'A nostril (nose) piercing at Ink Atelier is done with a sterile needle and a titanium stud, and usually heals in 4 to 6 months.',
    points: ['Placement is marked and checked with you in the mirror first', 'Start with a stud; change to a ring once fully healed', 'Avoid touching or twisting the jewellery'],
    healing: '4 to 6 months',
  },
  'septum-piercing': {
    category: 'piercing',
    answer: 'A septum piercing goes through the soft tissue just below the cartilage between the nostrils; it usually heals in 2 to 3 months.',
    points: ['Can be flipped up out of sight once healed', 'A quick, sharp pinch and watery eyes are normal', 'Saline spray twice a day while healing'],
    healing: '2 to 3 months',
  },
  microblading: {
    category: 'pmu',
    answer: 'Microblading draws fine, hair-like strokes into the skin to shape and fill eyebrows; it usually lasts 12 to 18 months, with a touch-up at 6 to 8 weeks.',
    points: ['Natural, feathery look', 'Best for normal to dry skin', 'Shape and colour agreed with you before starting'],
    healing: 'About 2 weeks on the surface; colour settles by 4 to 6 weeks',
  },
  'powder-brows': {
    category: 'pmu',
    answer: 'Powder brows (ombré brows) give a soft, filled-in makeup look using fine dots of pigment; they usually last one to three years.',
    points: ['Suits oily and combination skin well', 'Soft gradient from light to defined', 'Touch-up at 6 to 8 weeks'],
    healing: 'About 1 to 2 weeks on the surface',
  },
  'lip-blush': {
    category: 'pmu',
    answer: 'Lip blush adds soft, natural-looking colour and definition to the lips; it usually lasts one to three years, with a touch-up at 6 to 8 weeks.',
    points: ['Colour chosen with you to suit your skin tone', 'Lips look brighter for the first few days, then soften', 'Tell us if you get cold sores; you may need medicine from your doctor beforehand'],
    healing: 'About 1 week on the surface; final colour at 4 to 6 weeks',
  },
};

export const AFTERCARE = {
  tattoo: {
    title: 'Tattoo aftercare',
    answer: 'Keep a new tattoo clean, lightly moisturised and out of the sun, water and tight clothing for about two to four weeks, and do not pick or scratch it.',
    pdf: '/aftercare/tattoo-aftercare.pdf',
    steps: [
      ['First day', 'Keep the wrap on for the time your artist tells you. Then wash gently with lukewarm water and mild unscented soap, and pat dry with a clean paper towel.'],
      ['Days 2 to 14', 'Wash two or three times a day and apply a very thin layer of the recommended balm. Some peeling and itching is normal; do not scratch or pick.'],
      ['Weeks 2 to 4', 'Keep moisturising. Avoid swimming pools, the sea, steam rooms and direct sun until it is fully healed.'],
      ['After healing', 'Use sunscreen on the tattoo to keep the colours and lines sharp.'],
    ],
    warn: 'See a doctor promptly if you notice spreading redness, increasing pain or swelling after the first few days, pus, or a fever, and let us know.',
  },
  piercing: {
    title: 'Piercing aftercare',
    answer: 'Clean a new piercing with sterile saline twice a day, keep your hands off it, and do not remove or change the jewellery until it has healed.',
    pdf: '/aftercare/piercing-aftercare.pdf',
    steps: [
      ['Twice a day', 'Spray sterile saline on the front and back, let it sit, and gently dry with clean gauze or a paper towel. No cotton buds or cotton wool.'],
      ['Hands off', 'Do not twist or turn the jewellery. Wash your hands before touching it.'],
      ['Sleep and phones', 'Avoid sleeping on a new ear piercing and keep phones and earphones clean.'],
      ['Downsizing', 'After a few weeks, come in for a shorter post so the jewellery does not catch. We remind you on WhatsApp.'],
    ],
    warn: 'A small bump or some clear crust is common. See a doctor if there is spreading redness, heat, yellow-green discharge or fever, and keep the jewellery in until you have been seen.',
  },
  pmu: {
    title: 'Permanent makeup aftercare',
    answer: 'Keep new brows or lips clean and dry, apply the recommended balm sparingly, and avoid makeup, sweating, sun and water on the area for about 7 to 10 days.',
    pdf: null,
    steps: [
      ['First days', 'Gently blot with clean tissue if there is fluid. Apply a thin layer of balm as shown.'],
      ['Days 1 to 10', 'No makeup, facials, steam, swimming or heavy exercise on the area. Do not pick at flakes.'],
      ['Lips', 'Drink with a straw for the first few days and avoid very spicy or salty food.'],
      ['Weeks 6 to 8', 'Come back for the touch-up to perfect the shape and colour.'],
    ],
    warn: 'Some swelling and darker colour at first is normal. If you notice signs of infection, see a doctor and let us know.',
  },
};

export const GENERAL_FAQS = [
  ['Where is Ink Atelier?', 'In HSR Layout, Bengaluru, on Parangipalya Main Road in 2nd Sector. The full address and a map link are on the Visit page.'],
  ['What are your opening hours?', 'We are open every day from 12 pm to 9 pm. Appointments are recommended; walk-ins are welcome when an artist is free.'],
  ['How do I book?', 'Use the chat on this website to see free times and book, or message us on WhatsApp. You get a confirmation and a reminder on WhatsApp.'],
  ['How do I pay?', 'At the studio, by UPI, card or cash. We do not take payments online. You get a GST invoice on WhatsApp.'],
  ['Is it hygienic?', 'Needles, ink caps and gloves are single-use, surfaces are disinfected between clients, and reusable tools are sterilised.'],
  ['Do I need to fill a consent form?', 'Yes, everyone does. We send a link when you book so you can fill it before you arrive, or you can fill it on the studio tablet.'],
  ['Do you have a loyalty programme?', 'Yes. You earn points on every bill and can use them on later visits.'],
];

/** Nearby areas, for the Visit page. Travel times are typical, not promises. */
export const NEARBY = [
  ['Koramangala', 'about 15 minutes'],
  ['BTM Layout', 'about 15 minutes'],
  ['Bellandur', 'about 20 minutes'],
  ['Agara and Sarjapur Road', 'about 15 to 20 minutes'],
  ['Bommanahalli and Kudlu Gate', 'about 15 minutes'],
  ['Electronic City', 'about 30 minutes'],
  ['Indiranagar', 'about 30 minutes'],
  ['Marathahalli', 'about 30 minutes'],
];
