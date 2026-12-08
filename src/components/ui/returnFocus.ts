/**
 * Where focus goes back to when a dialog closes: the control that opened it.
 *
 * Safari (Mac, iPhone, iPad) doesn't focus a button or link when it's clicked or tapped, so
 * `document.activeElement` at open time is the page body, or whatever had focus before (in a
 * nested dialog, the outer dialog's close button). The control the click landed on is the opener
 * in every browser, so remember it.
 */
const ACTIVATABLE = 'button, a[href], summary, [role="button"], [role="switch"], [role="tab"]';
const RECENT_MS = 1000;

let lastActivated: { element: HTMLElement; at: number } | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      const target =
        event.target instanceof Element ? event.target.closest<HTMLElement>(ACTIVATABLE) : null;
      if (target) lastActivated = { element: target, at: performance.now() };
    },
    true,
  );
}

/** The element to focus when a dialog opening now closes again. */
export function openerForDialog(): HTMLElement | null {
  if (
    lastActivated &&
    performance.now() - lastActivated.at < RECENT_MS &&
    lastActivated.element.isConnected
  ) {
    return lastActivated.element;
  }
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}
