import { useEffect, useState } from 'react';
import {
  BeforeInstallPromptEvent,
  clearDeferredInstallPrompt,
  diagnoseAndRepairPwa,
  forceUpdateInstalledApp,
  getDeferredInstallPrompt,
  getPwaUpdateState,
  subscribeDeferredInstallPrompt,
  subscribePwaUpdate,
} from '../utils/pwa';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredInstallPrompt()
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [isSecureContext, setIsSecureContext] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [pwaState, setPwaState] = useState(() => getPwaUpdateState());

  useEffect(() => {
    const checkStandalone = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.startsWith('android-app://');

    setIsInstalled(checkStandalone());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));
    setIsSecureContext(window.isSecureContext !== false);

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    const unsubPrompt = subscribeDeferredInstallPrompt((p) => {
      setDeferredPrompt(p);
    });
    const unsubState = subscribePwaUpdate((s) => {
      setPwaState(s);
    });

    const mql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => setIsInstalled(checkStandalone());
    mql.addEventListener?.('change', handleDisplayChange);

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      unsubPrompt();
      unsubState();
      mql.removeEventListener?.('change', handleDisplayChange);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvt = deferredPrompt || getDeferredInstallPrompt();
    if (!promptEvt) {
      return false;
    }
    try {
      await promptEvt.prompt();
      const { outcome } = await promptEvt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        clearDeferredInstallPrompt();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const updateApp = async () => {
    setIsUpdating(true);
    try {
      await forceUpdateInstalledApp();
    } finally {
      setIsUpdating(false);
    }
  };

  const repairPwa = async () => {
    return await diagnoseAndRepairPwa();
  };

  const appVersion = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'live';

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    isSecureContext,
    updateAvailable: pwaState.updateAvailable,
    swRegistered: pwaState.swRegistered,
    registrationError: pwaState.registrationError,
    isUpdating,
    appVersion,
    install,
    updateApp,
    repairPwa,
  };
}
