import Link from 'next/link';
import Image from 'next/image';

const NAV = [
  ['/tattoos', 'Tattoos'],
  ['/piercing', 'Piercing'],
  ['/permanent-makeup', 'Permanent makeup'],
  ['/prices', 'Prices'],
  ['/aftercare', 'Aftercare'],
  ['/visit', 'Visit'],
];

export default function Header() {
  return (
    <header className="site-header">
      <div className="wrap header-row">
        <Link href="/" className="brand" aria-label="Ink Atelier home">
          <Image src="/images/logo.jpg" alt="" width={40} height={40} priority />
          <span>INK ATELIER</span>
        </Link>
        <nav aria-label="Main">
          <details className="menu">
            <summary aria-label="Menu">Menu</summary>
            <ul>{NAV.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
          </details>
          <ul className="nav-inline">{NAV.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
        </nav>
        <Link className="btn primary small" href="/book">Book</Link>
      </div>
    </header>
  );
}
