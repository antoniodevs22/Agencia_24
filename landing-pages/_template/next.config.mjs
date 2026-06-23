/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export (ADR-0012): a LP é HTML estático servido pelo Cloudflare Pages.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  // O template não tem ESLint próprio (é clonado e preenchido); não lintar no build.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
