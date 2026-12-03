import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';

export const PRODUCTION_TURNSTILE_SITE_KEY = '0x4AAAAAAGei-3KIuWC--WwE';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      size?: 'normal' | 'compact' | 'flexible';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetHandle {
  reset: () => void;
}

let scriptLoadPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]'
    );
    const finish = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('Turnstile API unavailable'));
    };

    if (existing) {
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener('error', () => reject(new Error('Turnstile load failed')), {
        once: true,
      });
      return;
    }

    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.defer = true;
    s.onload = finish;
    s.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Turnstile script failed to load'));
    };
    document.head.appendChild(s);
  });

  return scriptLoadPromise;
}

export function isTurnstileRequiredOnOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  if (import.meta.env.VITE_TURNSTILE_SITE_KEY) return true;
  return (
    host === 'scripten.pages.dev' ||
    host.endsWith('.scripten.pages.dev') ||
    host === 'scripten.agency' ||
    host === 'www.scripten.agency'
  );
}

interface TurnstileWidgetProps {
  onTokenChange: (token: string | null) => void;
}

export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget({ onTokenChange }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<string | null>(null);
    const onTokenChangeRef = useRef(onTokenChange);
    onTokenChangeRef.current = onTokenChange;
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

    const active = isTurnstileRequiredOnOrigin();
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || PRODUCTION_TURNSTILE_SITE_KEY;

    useImperativeHandle(ref, () => ({
      reset: () => {
        onTokenChangeRef.current(null);
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.reset(widgetIdRef.current);
          } catch {
            // Safe cleanup
          }
        }
      },
    }));

    useEffect(() => {
      if (!active) {
        onTokenChangeRef.current('local-dev-bypass');
        setStatus('ready');
        return;
      }

      let cancelled = false;
      onTokenChangeRef.current(null);

      void loadTurnstileScript()
        .then((ts) => {
          if (cancelled || !containerRef.current) return;
          containerRef.current.innerHTML = '';
          widgetIdRef.current = ts.render(containerRef.current, {
            sitekey: siteKey,
            theme: 'dark',
            size: 'flexible',
            callback: (tok) => {
              if (!cancelled) {
                setStatus('ready');
                onTokenChangeRef.current(tok);
              }
            },
            'expired-callback': () => {
              if (!cancelled) onTokenChangeRef.current(null);
            },
            'error-callback': () => {
              if (!cancelled) {
                setStatus('error');
                onTokenChangeRef.current(null);
              }
            },
          });
          setStatus('ready');
        })
        .catch(() => {
          if (!cancelled) {
            setStatus('error');
            onTokenChangeRef.current(null);
          }
        });

      return () => {
        cancelled = true;
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // Safe cleanup
          }
          widgetIdRef.current = null;
        }
      };
    }, [active, siteKey]);

    if (!active) return null;

    return (
      <div className="space-y-1">
        <div ref={containerRef} className="min-h-[65px] w-full" />
        {status === 'error' && (
          <p className="text-[11px] text-[#FF4D4D]">
            Security verification could not load — disable strict script blockers or refresh to submit.
          </p>
        )}
      </div>
    );
  }
);
