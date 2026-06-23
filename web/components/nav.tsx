import Link from 'next/link';
import { LogoutButton } from './logout-button';

const LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/analyses', label: 'Análises' },
  { href: '/funnel', label: 'Funil' },
  { href: '/landing-pages', label: 'Landing pages' },
];

export function Nav() {
  return (
    <header className="border-b border-neutral-800 bg-neutral-900/60">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-6">
          <span className="font-semibold tracking-tight">Acme · Tráfego IA</span>
          <ul className="flex gap-4 text-sm text-neutral-300">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link className="hover:text-white" href={l.href}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <LogoutButton />
      </nav>
    </header>
  );
}
