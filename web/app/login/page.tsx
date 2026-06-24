import { LoginForm } from '@/components/login-form';

export const metadata = { title: 'Entrar · Acme' };

// Renderização dinâmica por request: o middleware injeta uma CSP por nonce a cada response, e o
// Next só consegue propagar esse nonce para os scripts inline de bootstrap/hidratação quando a
// página é renderizada no request (não no build). Prerender estático → scripts sem nonce → CSP
// bloqueia a hidratação → tela em branco/preta após o flash do HTML.
export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="flex flex-col items-center gap-8">
        <div className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Acme · Tráfego IA</h1>
          <p className="mt-1 text-sm text-neutral-400">Acesso restrito ao operador.</p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
