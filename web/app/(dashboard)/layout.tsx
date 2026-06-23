import { Nav } from '@/components/nav';

// Layout das rotas protegidas (grupo (dashboard); não afeta a URL). O gate de sessão fica no
// middleware — aqui só a moldura visual.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
