import type { Metadata } from 'next';
import '../content/theme.css';
import './globals.css';
import { contentSpec } from '../lib/content';

// noindex no preview (ADR-0012): go-live indexável é passo manual (a skill de publish controla a flag).
export const metadata: Metadata = {
  title: 'Landing page',
  robots: contentSpec.settings.noindex ? { index: false, follow: false } : undefined,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={contentSpec.settings.locale}>
      <body>{children}</body>
    </html>
  );
}
