import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Accessibility, LogOut } from 'lucide-react';
import { AccessibilityPanel } from '@/components/accessibility';
import { LegalLink } from '@/components/legal-links';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ThemeMenu } from '@/components/theme';
import { firstName, initials } from '@/lib/helpers';

export function ProfileMenu({ name, roleLabel, email, onExit, children }: {
  name: string;
  roleLabel: string;
  email?: string;
  onExit: () => void;
  children?: ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openAfterMenu = useRef(false);
  const [accessibilityOpen, setAccessibilityOpen] = useState(false);

  function handleMenuClose(event: Event) {
    if (!openAfterMenu.current) return;
    // Deixa o menu liberar o foco antes de abrir o diálogo.
    event.preventDefault();
    openAfterMenu.current = false;
    setAccessibilityOpen(true);
  }

  function restoreProfileFocus(event: Event) {
    event.preventDefault();
    trigger.current?.focus();
  }

  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button ref={trigger} type="button" className="profile-trigger" aria-label="Conta e preferências">
          <span><strong>{firstName(name)}</strong><small>{roleLabel}</small></span>
          <span className="initials">{initials(name)}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={handleMenuClose}
        className={email ? 'min-w-[min(15rem,calc(100vw_-_16px))]' : 'min-w-[min(14rem,calc(100vw_-_16px))]'}>
        <DropdownMenuLabel className="[overflow-wrap:anywhere]">
          <strong className="block">{name}</strong>
          <span className="block font-normal text-muted-foreground">{email ?? roleLabel}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {children && <>{children}<DropdownMenuSeparator /></>}
        <ThemeMenu />
        <DropdownMenuSeparator />
        <DropdownMenuItem aria-haspopup="dialog" onSelect={() => { openAfterMenu.current = true; }}>
          <Accessibility aria-hidden="true" />Acessibilidade
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><LegalLink document="termos-de-uso" newTab /></DropdownMenuItem>
        <DropdownMenuItem asChild><LegalLink document="politica-de-privacidade" newTab /></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onExit}><LogOut />Sair</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <AccessibilityPanel open={accessibilityOpen} onOpenChange={setAccessibilityOpen} onCloseAutoFocus={restoreProfileFocus} />
  </>;
}
