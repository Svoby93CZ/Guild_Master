/**
 * Instalovatelná aplikace: registrace service workeru, nabídka instalace a
 * oznámení o nové verzi. Service worker se registruje jen v produkčním
 * sestavení – při vývoji by cache jen překážela.
 */
import { useEffect, useReducer } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let installPrompt: BeforeInstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let updateRequested = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    emit();
  });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Znovu načíst jen po aktualizaci, o kterou hráč požádal – ne při první instalaci.
    if (updateRequested) window.location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      const markWaiting = (worker: ServiceWorker | null) => {
        if (worker && navigator.serviceWorker.controller) {
          waitingWorker = worker;
          emit();
        }
      };
      markWaiting(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') markWaiting(worker);
        });
      });
      // Nová verze se hledá i u aplikace, která zůstává dlouho otevřená.
      setInterval(() => registration.update().catch(() => undefined), 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
      });
    } catch (error) {
      console.warn('Service worker se nepodařilo zaregistrovat.', error);
    }
  });
}

/** Přepne na čekající novou verzi (stránka se pak sama načte znovu). */
export function applyUpdate() {
  if (!waitingWorker) return;
  updateRequested = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

/** Otevře systémovou nabídku instalace. Vrací, jestli hráč instalaci potvrdil. */
export async function promptInstall(): Promise<boolean> {
  if (!installPrompt) return false;
  const prompt = installPrompt;
  installPrompt = null;
  emit();
  await prompt.prompt();
  const choice = await prompt.userChoice;
  return choice.outcome === 'accepted';
}

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

export function usePwa() {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);
  return {
    canInstall: installPrompt !== null,
    updateReady: waitingWorker !== null,
    standalone: isStandalone(),
    ios: isIos(),
    applyUpdate,
    promptInstall
  };
}
