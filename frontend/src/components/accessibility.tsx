import { useSyncExternalStore } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const storageKey = 'teamup-accessibility';
const minTextSize = 90;
const maxTextSize = 150;
const textSizeStep = 10;
const defaults = { textSize: 100, highContrast: false };
type Preferences = typeof defaults;

function validTextSize(value: unknown): value is number {
  return typeof value === 'number' && value >= minTextSize && value <= maxTextSize
    && (value - minTextSize) % textSizeStep === 0;
}

function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    return {
      textSize: validTextSize(saved?.textSize) ? saved.textSize : defaults.textSize,
      highContrast: saved?.highContrast === true,
    };
  } catch {
    return defaults;
  }
}

let preferences = readPreferences();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function applyPreferences() {
  const root = document.documentElement;
  root.style.setProperty('--text-scale', String(preferences.textSize / 100));
  root.toggleAttribute('data-large-text', preferences.textSize > defaults.textSize);
  root.toggleAttribute('data-high-contrast', preferences.highContrast);
}

function updatePreferences(next: Preferences) {
  preferences = next;
  applyPreferences();
  try {
    if (next.textSize === defaults.textSize && next.highContrast === defaults.highContrast) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, JSON.stringify(next));
    }
  } catch { /* A preferência continua aplicada nesta página. */ }
  listeners.forEach((listener) => listener());
}

applyPreferences();

export function AccessibilityPanel({ open, onOpenChange, onCloseAutoFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { textSize, highContrast } = useSyncExternalStore(subscribe, () => preferences);

  function changeTextSize(step: number) {
    const nextSize = textSize + step;
    if (validTextSize(nextSize)) updatePreferences({ textSize: nextSize, highContrast });
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="accessibility-panel" onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader>
        <DialogTitle>Acessibilidade</DialogTitle>
        <DialogDescription>As preferências são salvas neste navegador.</DialogDescription>
      </DialogHeader>
      <fieldset>
        <legend>Tamanho do texto</legend>
        <div className="accessibility-size">
          <Button type="button" size="icon" variant="outline" aria-label="Reduzir texto"
            aria-disabled={textSize === minTextSize} onClick={() => changeTextSize(-textSizeStep)}>
            <Minus aria-hidden="true" />
          </Button>
          <output aria-live="polite" aria-atomic="true">{textSize}%</output>
          <Button type="button" size="icon" variant="outline" aria-label="Aumentar texto"
            aria-disabled={textSize === maxTextSize} onClick={() => changeTextSize(textSizeStep)}>
            <Plus aria-hidden="true" />
          </Button>
        </div>
      </fieldset>
      <label className="accessibility-contrast">
        <Checkbox checked={highContrast} onCheckedChange={(checked) => updatePreferences({ textSize, highContrast: checked === true })} />
        Alto contraste
      </label>
      <Button type="button" variant="outline" onClick={() => updatePreferences(defaults)}>
        Restaurar padrões
      </Button>
    </DialogContent>
  </Dialog>;
}
