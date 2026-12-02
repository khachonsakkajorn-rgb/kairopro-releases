import { isStandaloneMode } from './httpClient';
import { handleStandaloneApi } from './standaloneMarketEngine';

/**
 * Unified API client:
 * - On Native iOS / Android (Capacitor) and standalone production builds:
 *   executes 100% locally inside the app via standaloneMarketEngine + CapacitorHttp
 *   (zero Mac server, zero Python server, zero backend needed).
 * - During desktop `npm run dev`:
 *   routes to the local Vite middleware proxy to avoid desktop browser CORS.
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  if (isStandaloneMode()) {
    return handleStandaloneApi(input, init);
  }
  return fetch(input, init);
}
