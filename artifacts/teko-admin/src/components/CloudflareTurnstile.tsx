import { useEffect, useRef, useState } from 'react';

type TurnstileOptions = {
  sitekey: string;
  action: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
  theme?: 'light' | 'dark' | 'auto';
  appearance?: 'always' | 'execute' | 'interaction-only';
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string;
      remove: (widgetId: string) => void;
    };
  }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<void> | undefined;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-teko-turnstile]');
    const script = existing ?? document.createElement('script');
    const onLoad = () => {
      if (window.turnstile) resolve();
      else reject(new Error('Cloudflare Turnstile did not initialize.'));
    };
    const onError = () => reject(new Error('Cloudflare Turnstile could not be loaded.'));

    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    if (!existing) {
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.dataset.tekoTurnstile = 'true';
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    if (!window.turnstile) {
      document.querySelector('script[data-teko-turnstile]')?.remove();
    }
    scriptPromise = undefined;
    throw error;
  });

  return scriptPromise;
}

export default function CloudflareTurnstile({
  siteKey,
  action,
  onToken,
}: {
  siteKey: string;
  action: 'admin_login' | 'admin_wallet_adjustment';
  onToken: (token: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const [error, setError] = useState('');

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    let widgetId: string | undefined;
    setError('');
    onTokenRef.current('');

    void loadTurnstile()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          appearance: 'always',
          theme: 'light',
          callback: (token) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(''),
          'error-callback': () => {
            onTokenRef.current('');
            setError('La vérification Cloudflare a échoué. Réessayez.');
          },
        });
      })
      .catch(() => {
        if (!cancelled) setError('Impossible de charger la vérification Cloudflare.');
      });

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
      onTokenRef.current('');
    };
  }, [action, siteKey]);

  return <div className="turnstile-wrap">
    <div ref={containerRef} aria-label="Vérification de sécurité Cloudflare" />
    {error && <div className="form-error" role="alert">{error}</div>}
    <small>Vérification anti-robot fournie par Cloudflare.</small>
  </div>;
}
