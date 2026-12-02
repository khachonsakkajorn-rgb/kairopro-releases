import { AssetCategory } from '../types';

export function formatCurrency(
  value: number,
  currency: 'THB' | 'USD' = 'THB',
  minimumFractionDigits = 2,
  maximumFractionDigits = 2
): string {
  const symbol = currency === 'THB' ? '฿' : '$';
  const absVal = Math.abs(value);
  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits,
    maximumFractionDigits,
  });
  return value < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function getAssetPriceDecimals(asset: {
  category?: AssetCategory;
  symbol?: string;
  price?: number;
  priceDecimals?: number;
}): number {
  if (typeof asset.priceDecimals === 'number' && asset.priceDecimals >= 0) {
    return asset.priceDecimals;
  }
  if (asset.category === 'FOREX') {
    const sym = (asset.symbol || '').toUpperCase();
    if (sym.endsWith('JPY')) return 3;
    const p = Math.abs(asset.price ?? 0);
    if (p >= 20) return 3;
    return 5;
  }
  if (asset.category === 'CRYPTO') {
    const p = Math.abs(asset.price ?? 0);
    if (p >= 100) return 2;
    if (p >= 1) return 3;
    if (p >= 0.01) return 4;
    return 6;
  }
  const absP = Math.abs(asset.price ?? 0);
  if (absP > 0 && absP < 1) return 4;
  if (asset.category === 'GOLD' && absP > 0 && absP < 15) return 3;
  return 2;
}

export function formatAssetPrice(
  value: number,
  asset: {
    category?: AssetCategory;
    currency?: 'THB' | 'USD';
    quoteCurrency?: string | null;
    symbol?: string;
    price?: number;
    priceDecimals?: number;
  }
): string {
  if (asset.category === 'FOREX') {
    const dec = getAssetPriceDecimals({ ...asset, price: asset.price ?? value });
    const absVal = Math.abs(value);
    const formatted = absVal.toLocaleString('en-US', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
    const isTHBQuote =
      asset.quoteCurrency === 'THB' ||
      (asset.symbol || '').toUpperCase().endsWith('THB');
    const prefix = isTHBQuote ? '฿' : '';
    return value < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
  }
  if (asset.category === 'CRYPTO') {
    const dec = getAssetPriceDecimals({ ...asset, price: asset.price ?? value });
    return formatCurrency(value, asset.currency || 'USD', dec, dec);
  }
  return formatCurrency(value, asset.currency || 'USD');
}

export function formatAssetSymbol(symbol: string, category?: AssetCategory): string {
  if (category === 'FOREX' && /^[A-Z]{6}$/.test(symbol)) {
    return `${symbol.slice(0, 3)}/${symbol.slice(3)}`;
  }
  if (category === 'CRYPTO' && /USD$/i.test(symbol) && symbol.length > 3) {
    return `${symbol.slice(0, -3)}/USD`;
  }
  return symbol;
}

export function getForexPipSize(symbol: string, price?: number): number {
  const s = symbol.toUpperCase();
  const absP = Math.abs(price ?? 0);
  if (absP >= 500) return 1;
  if (s.endsWith('JPY')) return 0.01;
  if (s.endsWith('THB') && absP > 0 && absP < 5) return 0.0001;
  if (absP >= 20) return 0.01;
  return 0.0001;
}

export function formatShares(shares: number): string {
  if (Number.isInteger(shares)) return shares.toLocaleString('en-US');
  return shares.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export function formatPercent(pct: number): string {
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatThaiDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
