import { UserGuidePrefs } from '../types';

export const DEFAULT_USD_THB_RATE = 33.85;

export const INITIAL_PREFS: UserGuidePrefs = {
  watchlist: [
    'OANDA:XAUUSD',
    'OANDA:EURUSD',
    'FX_IDC:USDTHB',
    'NASDAQ:NVDA',
    'NASDAQ:MSFT',
    'NASDAQ:AAPL',
    'AMEX:VOO',
    'SET:ADVANC',
    'SET:PTT',
    'SET:BABA80',
  ],
  costNotes: {},
  alerts: [],
  notifications: [],
  autoAlertWatchlistEntry: true,
  soundEnabled: true,
};
