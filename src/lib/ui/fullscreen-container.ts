import { useSyncExternalStore } from 'react';

function subscribe(changed: () => void) {
  document.addEventListener('fullscreenchange', changed);
  return () => document.removeEventListener('fullscreenchange', changed);
}
const snapshot = () => document.fullscreenElement;
const serverSnapshot = () => null;

/** Keep portaled controls within the browser's current fullscreen surface. */
export function useFullscreenContainer() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
