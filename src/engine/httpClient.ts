import { Capacitor, CapacitorHttp } from '@capacitor/core';

/**
 * True when the app is running as a standalone native app (iOS / Android)
 * or bundled production app without a Vite dev proxy server.
 */
export function isStandaloneMode(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  return Boolean((import.meta as any).env?.PROD);
}

/**
 * Direct TradingView SVG logo URL (works directly in <img> on iOS, Android & Web
 * with zero local proxy server needed).
 */
export function getAssetLogoUrl(logoid: string, variant: 'big' | 'std' = 'big'): string {
  const safeId = logoid.replace(/[^a-zA-Z0-9/_-]/g, '');
  if (!safeId) return '';
  if (!isStandaloneMode() && variant === 'big') {
    return `/api/logo?id=${encodeURIComponent(safeId)}`;
  }
  return `https://s3-symbol-logo.tradingview.com/${safeId}${variant === 'big' ? '--big.svg' : '.svg'}`;
}

const DEFAULT_BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  Accept: 'application/json, text/plain, */*',
};

export interface NativeHttpResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
}

export async function httpGetJson<T = any>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 8000
): Promise<NativeHttpResult<T>> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url,
        headers: { ...DEFAULT_BROWSER_HEADERS, ...headers },
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        responseType: 'json',
      });
      const ok = res.status >= 200 && res.status < 300;
      let parsed: any = res.data;
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = null;
        }
      }
      return { ok, status: res.status, data: ok ? (parsed as T) : null };
    }

    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers,
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export async function httpPostJson<T = any>(
  url: string,
  body: any,
  headers: Record<string, string> = {},
  timeoutMs = 10000
): Promise<NativeHttpResult<T>> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.post({
        url,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...headers,
        },
        data: body,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        responseType: 'json',
      });
      const ok = res.status >= 200 && res.status < 300;
      let parsed: any = res.data;
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = null;
        }
      }
      return { ok, status: res.status, data: ok ? (parsed as T) : null };
    }

    const res = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export async function httpGetText(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 6000
): Promise<NativeHttpResult<string>> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url,
        headers: { ...DEFAULT_BROWSER_HEADERS, ...headers },
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        responseType: 'text',
      });
      const ok = res.status >= 200 && res.status < 300;
      const txt = typeof res.data === 'string' ? res.data : String(res.data ?? '');
      return { ok, status: res.status, data: ok ? txt : null };
    }

    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers,
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    const txt = await res.text();
    return { ok: true, status: res.status, data: txt };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}
