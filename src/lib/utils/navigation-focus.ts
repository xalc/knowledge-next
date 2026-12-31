// Route transitions remember the destination pathname so the new page can move
// keyboard focus to its heading after the (possibly streamed) content mounts.
let pendingPathname: string | null = null;
let pendingTrigger: Element | null = null;
let pendingAt = 0;
let lastClick: { element: Element | null; at: number } | null = null;

const PENDING_FRESHNESS_MS = 15000;

// Remember which link started a navigation (mouse click or keyboard Enter on a link).
export function noteNavigationClick(element: Element | null) {
  lastClick = { element, at: Date.now() };
}

export function markNavigationTarget(pathname: string) {
  // Render may run more than once for one committed pathname (StrictMode);
  // keep the first trigger instead of clearing it on a repeat call.
  if (pendingPathname === pathname) return;
  const now = Date.now();
  pendingPathname = pathname;
  pendingTrigger =
    lastClick && lastClick.element && now - lastClick.at < PENDING_FRESHNESS_MS
      ? lastClick.element
      : null;
  pendingAt = now;
  lastClick = null;
}

// Focus may only be claimed while it is still where navigation left it:
// body, document root, main landmark fallback, or the link that started this
// navigation (e.g. a header nav link that remains mounted). If the user moved
// focus elsewhere (for example into the header) while content was loading,
// late focus must be cancelled.
export function canClaimNavigationFocus() {
  const active = document.activeElement;
  if (
    !active ||
    active === document.body ||
    active === document.documentElement ||
    active.id === "main" ||
    active.tagName === "MAIN"
  ) {
    return true;
  }
  return (
    !!pendingTrigger && Date.now() - pendingAt < PENDING_FRESHNESS_MS && active === pendingTrigger
  );
}

export function shouldFocusAfterNavigation(pathname: string) {
  const isPending = pendingPathname !== null && pendingPathname === pathname;
  const canFocus = isPending && !window.location.hash && canClaimNavigationFocus();
  pendingPathname = null;
  pendingTrigger = null;
  pendingAt = 0;
  return canFocus;
}
