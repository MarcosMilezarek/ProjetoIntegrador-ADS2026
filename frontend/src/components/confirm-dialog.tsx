import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Ban } from 'lucide-react';
import { FormError } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { messageOf } from '@/lib/helpers';

export type ConfirmAction = {
  title: string;
  text: string;
  confirm: string;
  busyLabel: string;
  destructive?: boolean;
  /** A validação de campos pode voltar à edição retornando false. */
  onConfirm: () => Promise<void | false>;
};

export function ConfirmDialog({ action, children, onClose, onCancel = onClose, cancelLabel = 'Cancelar', saving = false }: {
  action?: ConfirmAction;
  children?: ReactNode;
  onClose: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
  saving?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const confirming = action !== undefined;

  useLayoutEffect(() => {
    if (!confirming) return;
    cancelButton.current?.closest('[role="dialog"]')?.scrollTo(0, 0);
    cancelButton.current?.focus({ preventScroll: true });
  }, [confirming]);

  function cancel() {
    if (inFlight.current || saving) return;
    setError(null);
    onCancel();
  }

  async function confirm() {
    if (!action || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (await action.onConfirm() !== false) onClose();
    } catch (problem) {
      setError(messageOf(problem, 'Não foi possível concluir a ação. Tente novamente.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open) cancel(); }}>
    <DialogContent className={confirming ? 'job-dialog confirm-dialog action-confirmation' : 'job-dialog job-editor'}
      showCloseButton={!confirming && !saving}
      onOpenAutoFocus={(event) => {
        const active = document.activeElement;
        const menuTriggerId = active?.closest('[role="menu"]')?.getAttribute('aria-labelledby');
        opener.current = menuTriggerId ? document.getElementById(menuTriggerId) : active instanceof HTMLElement ? active : null;
        if (cancelButton.current) {
          event.preventDefault();
          cancelButton.current.focus({ preventScroll: true });
        }
      }}
      onCloseAutoFocus={(event) => {
        const target = opener.current;
        if (target?.isConnected && target !== document.body && !target.matches(':disabled')) {
          target.focus({ preventScroll: true });
        } else {
          const heading = document.querySelector<HTMLElement>('main h1, .hr-page h1');
          if (!heading) return;
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
        event.preventDefault();
      }}
      onEscapeKeyDown={(event) => { if (inFlight.current || saving) event.preventDefault(); }}
      onInteractOutside={(event) => { if (confirming || saving) event.preventDefault(); }}>
      {action ? <>
        <DialogHeader>
          <DialogTitle>{action.title}</DialogTitle>
          <DialogDescription>{action.text}</DialogDescription>
        </DialogHeader>
        {error && <FormError title="Não foi possível concluir" text={error} />}
        <p className="sr-only" role="status">{busy ? action.busyLabel : ''}</p>
        <DialogFooter>
          <Button ref={cancelButton} type="button" variant="outline" disabled={busy} onClick={cancel}>{cancelLabel}</Button>
          <Button type="button" variant={action.destructive ? 'destructive' : 'default'} aria-disabled={busy} onClick={() => void confirm()}>
            {action.destructive && <Ban aria-hidden="true" />}{busy ? action.busyLabel : action.confirm}
          </Button>
        </DialogFooter>
      </> : children}
    </DialogContent>
  </Dialog>;
}
