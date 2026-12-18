import { registerSW } from 'virtual:pwa-register';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaUpdateState {
  updateAvailable: boolean;
  offlineReady: boolean;
  swRegistered: boolean;
  registrationError: string | null;
}

type Listener = (state: PwaUpdateState) => void;
type PromptListener = (prompt: BeforeInstallPromptEvent | null) => void;

const listeners = new Set<Listener>();
const promptListeners = new Set<PromptListener>();
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let state: PwaUpdateState = {
  updateAvailable: false,
  offlineReady: false,
  swRegistered: false,
  registrationError: null,
};

let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;
let reloading = false;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn(deferredInstallPrompt));
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    promptListeners.forEach((fn) => fn(null));
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt;
}

export function clearDeferredInstallPrompt() {
  deferredInstallPrompt = null;
  promptListeners.forEach((fn) => fn(null));
}

export function subscribeDeferredInstallPrompt(listener: PromptListener): () => void {
  promptListeners.add(listener);
  listener(deferredInstallPrompt);
  return () => promptListeners.delete(listener);
}

function notify(partial: Partial<PwaUpdateState>) {
  state = { ...state, ...partial };
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      // ignore subscriber error
    }
  });
}

export function getPwaUpdateState(): PwaUpdateState {
  return state;
}

export function subscribePwaUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}

export function initPwaServiceWorker() {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  try {
    let activeReg: ServiceWorkerRegistration | undefined;

    // Reload once cleanly if a newly installed SW claims control after an update trigger
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.updateAvailable && !reloading) {
        reloading = true;
        window.location.reload();
      }
    });

    updateSwFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        notify({ updateAvailable: true });
        // Automatically apply update so old installed APK/PWA upgrades smoothly
        if (updateSwFn && !reloading) {
          updateSwFn(true).catch(() => {});
        }
      },
      onOfflineReady() {
        notify({ offlineReady: true, swRegistered: true, registrationError: null });
      },
      onRegisteredSW(_swUrl, registration) {
        activeReg = registration;
        notify({ swRegistered: true, registrationError: null });
        if (!registration) return;

        // Check immediately + whenever app resumes in foreground (critical for installed APKs)
        registration.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            activeReg?.update().catch(() => {});
          }
        });
        window.setInterval(() => {
          activeReg?.update().catch(() => {});
        }, 15 * 60 * 1000);
      },
      onRegisterError(error) {
        notify({
          swRegistered: false,
          registrationError: error instanceof Error ? error.message : String(error),
        });
      },
    });
  } catch (err) {
    notify({
      swRegistered: false,
      registrationError: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Forces a full update for old installed APKs / PWAs:
 * checks SW updates, clears stale Workbox/runtime caches, and reloads fresh from server.
 */
export async function forceUpdateInstalledApp(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          } catch {
            // continue cleanup
          }
        })
      );
    }

    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }

    if (updateSwFn) {
      reloading = true;
      await updateSwFn(true).catch(() => {});
    }
  } finally {
    const url = new URL(window.location.href);
    url.searchParams.set('_appv', String(Date.now()));
    window.location.replace(url.toString());
  }
}

/**
 * Repairs Service Worker + verifies manifest availability when published install fails.
 */
export async function diagnoseAndRepairPwa(): Promise<{
  manifestOk: boolean;
  swCount: number;
  error?: string;
}> {
  let manifestOk = false;
  let swCount = 0;
  try {
    const res = await fetch(`/manifest.webmanifest?t=${Date.now()}`, { cache: 'no-store' });
    manifestOk = res.ok;
  } catch {
    manifestOk = false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        await r.update().catch(() => {});
      }
      swCount = (await navigator.serviceWorker.getRegistrations()).length;
      if (swCount === 0) {
        initialized = false;
        initPwaServiceWorker();
        await new Promise((r) => setTimeout(r, 400));
        swCount = (await navigator.serviceWorker.getRegistrations()).length;
      }
    }
    return { manifestOk, swCount };
  } catch (err) {
    return {
      manifestOk,
      swCount,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
