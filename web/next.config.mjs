/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: { formats: ['image/avif', 'image/webp'] },
  async redirects() {
    // Old site paths that may be bookmarked or indexed.
    return [{ source: '/forms', destination: '/book', permanent: true }];
  },
};
export default nextConfig;
