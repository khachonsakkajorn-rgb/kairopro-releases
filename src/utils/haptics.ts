/**
 * Triggers a gentle 8ms tactile pulse on supported mobile hardware
 * (safely no-ops on desktop browsers or restricted environments).
 */
export function triggerSoftHaptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  } catch {
    // ignore unsupported haptic
  }
}
