import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { authService } from '@/types/auth-service';
import type { LoginResponse } from '@/types/auth';
import { Glow, Brand, BrandImage, CtaArrow, Field, PasswordInput, FormError } from '@/components/common';
import { LegalFooter, LegalLink } from '@/components/legal-links';
import { ThemeSwitch } from '@/components/theme';
import { messageOf } from '@/lib/helpers';

function AuthShell({ title, text, children, login = false }: { title: string; text: string; children: ReactNode; login?: boolean }) {
  return <div className="auth-page">
    <Glow />
    <header className="glass-nav auth-nav"><Brand /><ThemeSwitch /></header>
    <main className="auth">
      <section className="auth-copy">
        <h1 className="display">{title}</h1>
        <p className="lede">{text}</p>
        <ul className="facts">
          <li><span><Check /></span>Um currículo para todas as candidaturas</li>
          <li><span><Check /></span>Cada etapa do processo visível para você</li>
          <li><span><Check /></span>Decisão sempre de uma pessoa do RH</li>
        </ul>
      </section>
      <div className="auth-access">
        <section className="auth-stage">
          <div className="auth-brand" aria-hidden="true"><BrandImage kind="symbol" /></div>
          <div className={login ? 'glass-card auth-card auth-card-login' : 'glass-card auth-card'}>{children}</div>
        </section>
        {login && <section className="glass-card auth-contact" aria-labelledby="auth-contact-title">
          <h2 id="auth-contact-title" className="display">Trabalha com RH? Traga sua equipe para o TeamUp!</h2>
          <p className="muted">Entre em contato:</p>
          <dl className="auth-contact-details">
            <div><dt>E-mail</dt><dd>rh@teamup.com</dd></div>
            <div><dt>Telefone</dt><dd>(54) 90000-0000</dd></div>
          </dl>
        </section>}
      </div>
    </main>
    <LegalFooter newTab={!login} />
  </div>;
}

export function Login({ onAccess, onCreateAccount }: { onAccess: (account: LoginResponse) => void; onCreateAccount: () => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSubmitting(true);
    try {
      onAccess(await authService.login({ email, senha }));
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível entrar. Tente novamente.'); }
    finally { setSubmitting(false); }
  };
  return <AuthShell login title="Sua próxima vaga, do jeito que faz sentido acompanhar." text="Cadastre seu currículo uma vez, candidate-se em poucos cliques e acompanhe todas as etapas do processo.">
    <h2 className="display">Entrar</h2>
    <p className="card-lede">Use o e-mail e a senha do seu cadastro. Candidatos e RH entram pelo mesmo acesso.</p>
    <form className="auth-form" onSubmit={submit}>
      {error && <FormError title="Não foi possível entrar" text={error} />}
      <Field label="E-mail"><Input value={email} onChange={(event) => setEmail(event.target.value)} type="email" inputMode="email" autoComplete="email" required aria-invalid={Boolean(error) || undefined} /></Field>
      <Field label="Senha"><PasswordInput aria-invalid={Boolean(error) || undefined} value={senha} onChange={(event) => setSenha(event.target.value)} autoComplete="current-password" required /></Field>
      <Button type="submit" size="lg" className="w-full cta" disabled={submitting}>{submitting ? 'Entrando…' : <>Entrar<CtaArrow /></>}</Button>
    </form>
    <p className="auth-alt">Ainda não tem conta? <Button type="button" variant="link" onClick={onCreateAccount}>Criar cadastro de candidato</Button></p>
  </AuthShell>;
}

export function Signup({ onAccess, onBackToLogin }: { onAccess: (account: LoginResponse) => void; onBackToLogin: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || loginError) return;
    if (!form.name.trim() || !form.email.trim()) { setError('Preencha nome e e-mail para continuar.'); return; }
    if (form.password.length < 8) { setError('A senha deve ter pelo menos 8 caracteres.'); return; }
    if (form.password !== form.confirmPassword) { setError('As senhas informadas não coincidem.'); return; }
    if (!accepted) { setError('É necessário aceitar os Termos de Uso.'); return; }
    const credentials = { email: form.email.trim(), senha: form.password };
    setError(null); setSubmitting(true);
    try {
      await authService.cadastrar({ nome: form.name.trim(), ...credentials });
    } catch (err) {
      setError(messageOf(err, 'Não foi possível concluir o cadastro.'));
      setSubmitting(false);
      return;
    }

    setForm((current) => ({ ...current, password: '', confirmPassword: '' }));
    try {
      onAccess(await authService.login(credentials));
    } catch (err) {
      setLoginError(messageOf(err, 'Entre com seu e-mail e senha pela tela de login.'));
    } finally {
      setSubmitting(false);
    }
  };

  return <AuthShell title="Crie sua conta e encontre a vaga certa." text="Cadastro gratuito para candidatos: monte seu currículo e acompanhe todas as suas candidaturas em um só lugar.">
    {loginError
      ? <div className="auth-done">
          <div className="done-mark"><Check /></div>
          <h2 className="display">Conta criada</h2>
          <FormError title="Não foi possível entrar automaticamente" text={loginError} />
          <Button size="lg" className="w-full cta" onClick={onBackToLogin}>Ir para o login<CtaArrow /></Button>
        </div>
      : <>
          <h2 className="display">Criar cadastro</h2>
          <p className="card-lede">Leva menos de dois minutos. O currículo você completa depois, com calma.</p>
          <form className="auth-form" onSubmit={submit}>
            <Field label="Nome completo"><Input required autoComplete="name" value={form.name} onChange={(event) => update('name', event.target.value)} /></Field>
            <Field label="E-mail"><Input required type="email" inputMode="email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></Field>
            <div className="field-row">
              <Field label="Senha" hint="Mínimo de 8 caracteres"><PasswordInput required autoComplete="new-password" value={form.password} onChange={(event) => update('password', event.target.value)} /></Field>
              <Field label="Confirmar senha"><PasswordInput required autoComplete="new-password" value={form.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} /></Field>
            </div>
            <div className="check-label signup-terms">
              <Checkbox id="signup-terms" aria-required="true" checked={accepted} onCheckedChange={(value) => setAccepted(value === true)} />
              <div>
                <label htmlFor="signup-terms">Aceito os Termos de Uso do TeamUp.</label>
                <p className="signup-legal-links">Consulte os <LegalLink document="termos-de-uso" newTab /> e a <LegalLink document="politica-de-privacidade" newTab />.</p>
              </div>
            </div>
            {error && <FormError title="Não foi possível concluir o cadastro" text={error} />}
            <Button type="submit" size="lg" className="w-full cta" disabled={submitting}>{submitting ? 'Criando conta…' : <>Criar minha conta<CtaArrow /></>}</Button>
          </form>
          <p className="auth-alt">Já tem uma conta? <Button type="button" variant="link" onClick={onBackToLogin} disabled={submitting}>Entrar</Button></p>
        </>}
  </AuthShell>;
}
