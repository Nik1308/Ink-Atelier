import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="wrap" style={{ padding: '80px 0' }}>
      <h1>Page not found</h1>
      <p className="muted">It may have moved. Try <Link href="/prices">prices</Link>, <Link href="/book">booking</Link> or the <Link href="/">home page</Link>.</p>
    </section>
  );
}
