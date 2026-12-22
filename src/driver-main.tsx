import React from 'react';
import { createRoot } from 'react-dom/client';
import { installDefaultPlatformTimeZone } from './utils/timezone';
import { DriverApp } from './driver/DriverApp';
import './index.css';

installDefaultPlatformTimeZone();

// Route all relative /api/* requests to VITE_API_BASE_URL when packaged as a native iOS/Android Capacitor app
const MOBILE_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
if (typeof window !== 'undefined' && MOBILE_API_BASE) {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return nativeFetch(`${MOBILE_API_BASE}${input}`, init);
    }
    if (input instanceof Request && input.url.startsWith(`${window.location.origin}/api/`)) {
      const targetUrl = input.url.replace(window.location.origin, MOBILE_API_BASE);
      return nativeFetch(new Request(targetUrl, input), init);
    }
    return nativeFetch(input, init);
  }) as typeof window.fetch;
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    window.location.reload();
  });

  if (import.meta.env.DEV && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((r) => {
          // Keep our Customer Push Notification worker (/sw.js) active!
          if (!r.active?.scriptURL?.endsWith('/sw.js')) {
            void r.unregister();
          }
        });
      })
      .catch(() => {});
  }
}

class DriverErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F6F9FC] dark:bg-[#0B1120] flex items-center justify-center p-6 text-slate-900 dark:text-slate-100">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-lg space-y-4 text-center">
            <h1 className="text-base font-extrabold">ParkPay UAE Needs Refresh</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-5 rounded-xl bg-[#4A9F72] text-white text-xs font-bold cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('driver-root')!).render(
  <DriverErrorBoundary>
    <DriverApp />
  </DriverErrorBoundary>
);
