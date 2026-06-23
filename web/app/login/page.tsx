import { LoginForm } from '@/components/login-form';

export const metadata = { title: 'Entrar · Acme' };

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
