let activeModalLockCount = 0;

/**
 * Ref-counted helper that marks `#cinema-stage-world` inert and aria-hidden
 * whenever any portaled dialog opens, restoring access cleanly when all close.
 */
export function acquireStageInert(): () => void {
  if (typeof document === 'undefined') return () => {};
  const stage = document.getElementById('cinema-stage-world') as
    | (HTMLElement & { inert: boolean })
    | null;
  activeModalLockCount++;
  if (stage) {
    stage.inert = true;
    stage.setAttribute('aria-hidden', 'true');
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeModalLockCount = Math.max(0, activeModalLockCount - 1);
    const el = document.getElementById('cinema-stage-world') as
      | (HTMLElement & { inert: boolean })
      | null;
    if (el && activeModalLockCount === 0) {
      el.inert = false;
      el.removeAttribute('aria-hidden');
    }
  };
}
