/**
 * Vibração no site.
 * - Android (Chrome): navigator.vibrate.
 * - iPhone (Safari 18 ou mais novo): o Safari não tem vibrate, mas alternar um interruptor
 *   (<input type="checkbox" switch>) dispara um toque do motor de vibração. Só funciona
 *   dentro de um toque da pessoa; fora disso o iPhone simplesmente ignora.
 * Em computador nada acontece.
 */

let label: HTMLLabelElement | null = null;

function iosTick() {
  if (!label) {
    label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.tabIndex = -1;
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.body.appendChild(label);
  }
  label.click();
}

export function webHaptic(kind: 'light' | 'success' | 'celebrate') {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return;
  try {
    const vibrate = (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate;
    if (typeof vibrate === 'function') {
      const pattern: number[] = kind === 'celebrate' ? [22, 50, 14, 40, 10, 40, 8] : kind === 'success' ? [14, 60, 22] : [8];
      vibrate.call(navigator, pattern);
      return;
    }
    iosTick();
    if (kind !== 'light') setTimeout(iosTick, 110);
  } catch {
    // Sem vibração neste aparelho: segue sem.
  }
}
