import {
  PortfolioHolding,
  PortfolioSummary,
  PortfolioTrade,
  UniverseAssetItem,
} from '../types';

interface PositionAccumulator {
  assetId: string;
  symbol: string;
  name: string;
  category: PortfolioTrade['category'];
  currency: 'USD' | 'THB';
  shares: number;
  costBasisNative: number; // total remaining cost basis in native currency
  realizedPnlNative: number;
  totalFeesNative: number;
  buyCount: number;
  sellCount: number;
  lastTradeDate: string;
  lastTradePrice: number;
}

/**
 * Computes brokerage-grade weighted average cost, realized P&L,
 * real-time unrealized P&L, daily P&L, and allocation weights
 * from a chronological list of buy/sell slip trades.
 */
export function computePortfolioSummary(
  trades: PortfolioTrade[],
  liveAssetMap: Record<string, UniverseAssetItem>,
  usdThbRate: number
): PortfolioSummary {
  const safeFx = usdThbRate > 0 ? usdThbRate : 34.5;

  const sortedTrades = [...trades].sort((a, b) => {
    const dCmp = a.tradeDate.localeCompare(b.tradeDate);
    if (dCmp !== 0) return dCmp;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const accMap = new Map<string, PositionAccumulator>();

  for (const t of sortedTrades) {
    const key = t.assetId || t.symbol.toUpperCase();
    let pos = accMap.get(key);
    if (!pos) {
      pos = {
        assetId: t.assetId || t.symbol.toUpperCase(),
        symbol: t.symbol.toUpperCase(),
        name: t.assetName || t.symbol.toUpperCase(),
        category: t.category || (t.currency === 'THB' ? 'TH_STOCK' : 'US_STOCK'),
        currency: t.currency,
        shares: 0,
        costBasisNative: 0,
        realizedPnlNative: 0,
        totalFeesNative: 0,
        buyCount: 0,
        sellCount: 0,
        lastTradeDate: t.tradeDate,
        lastTradePrice: t.price,
      };
      accMap.set(key, pos);
    }

    const shares = Math.max(0, Number(t.shares) || 0);
    const price = Math.max(0, Number(t.price) || 0);
    const fee = Math.max(0, Number(t.fee) || 0);

    pos.totalFeesNative += fee;
    pos.lastTradeDate = t.tradeDate;
    if (price > 0) pos.lastTradePrice = price;

    if (t.side === 'BUY') {
      pos.shares += shares;
      pos.costBasisNative += shares * price + fee;
      pos.buyCount += 1;
    } else {
      pos.sellCount += 1;
      if (pos.shares > 0 && shares > 0) {
        const soldShares = Math.min(pos.shares, shares);
        const avgCostPerShare = pos.costBasisNative / pos.shares;
        const costRemoved = avgCostPerShare * soldShares;
        const proceeds = soldShares * price - fee;
        pos.realizedPnlNative += proceeds - costRemoved;
        pos.costBasisNative = Math.max(0, pos.costBasisNative - costRemoved);
        pos.shares = Math.max(0, pos.shares - soldShares);
      } else {
        // Sold without prior buy recorded
        pos.realizedPnlNative += shares * price - fee;
      }
    }
  }

  let totalValueTHB = 0;
  let totalCostTHB = 0;
  let totalRealizedPnlTHB = 0;
  let totalTodayPnlTHB = 0;
  let totalFeesTHB = 0;
  let estAnnualDividendTHB = 0;
  let usdValueTHB = 0;
  let thbValueTHB = 0;
  let closedRealizedPnlTHB = 0;

  const holdings: PortfolioHolding[] = [];

  for (const pos of accMap.values()) {
    const liveAsset =
      liveAssetMap[pos.assetId] || liveAssetMap[pos.symbol] || undefined;
    const fxMult = pos.currency === 'USD' ? safeFx : 1;

    const realizedTHB = pos.realizedPnlNative * fxMult;
    const feesTHB = pos.totalFeesNative * fxMult;
    totalRealizedPnlTHB += realizedTHB;
    totalFeesTHB += feesTHB;

    if (pos.shares <= 0.000001) {
      closedRealizedPnlTHB += realizedTHB;
      continue;
    }

    const livePrice = liveAsset?.price ?? pos.lastTradePrice;
    const changePercent = liveAsset?.changePercent ?? 0;
    const avgCost = pos.shares > 0 ? pos.costBasisNative / pos.shares : 0;
    const marketValueNative = pos.shares * livePrice;
    const marketValueTHB = marketValueNative * fxMult;
    const totalCostNative = pos.costBasisNative;
    const totalCostItemTHB = totalCostNative * fxMult;
    const unrealizedPnlNative = marketValueNative - totalCostNative;
    const unrealizedPnlTHB = unrealizedPnlNative * fxMult;
    const unrealizedPnlPct =
      totalCostNative > 0 ? (unrealizedPnlNative / totalCostNative) * 100 : 0;

    // Daily P&L: marketValue * (pct / (100 + pct))
    const prevValueTHB =
      100 + changePercent !== 0
        ? marketValueTHB / (1 + changePercent / 100)
        : marketValueTHB;
    const todayPnlTHB = marketValueTHB - prevValueTHB;

    const divYield = liveAsset?.divYield ?? null;
    const estAnnualDivTHB =
      divYield && divYield > 0 ? (marketValueTHB * divYield) / 100 : 0;

    totalValueTHB += marketValueTHB;
    totalCostTHB += totalCostItemTHB;
    totalTodayPnlTHB += todayPnlTHB;
    estAnnualDividendTHB += estAnnualDivTHB;

    if (pos.currency === 'USD') usdValueTHB += marketValueTHB;
    else thbValueTHB += marketValueTHB;

    holdings.push({
      assetId: liveAsset?.id || pos.assetId,
      symbol: liveAsset?.symbol || pos.symbol,
      name: liveAsset?.name || pos.name,
      category: liveAsset?.category || pos.category || 'US_STOCK',
      currency: pos.currency,
      shares: pos.shares,
      avgCost,
      totalCostNative,
      totalCostTHB: totalCostItemTHB,
      livePrice,
      changePercent,
      marketValueNative,
      marketValueTHB,
      unrealizedPnlNative,
      unrealizedPnlTHB,
      unrealizedPnlPct,
      todayPnlTHB,
      realizedPnlNative: pos.realizedPnlNative,
      realizedPnlTHB: realizedTHB,
      totalFeesNative: pos.totalFeesNative,
      weightPct: 0, // filled below
      divYield,
      estAnnualDivTHB,
      buyCount: pos.buyCount,
      sellCount: pos.sellCount,
      lastTradeDate: pos.lastTradeDate,
      liveAsset,
    });
  }

  for (const h of holdings) {
    h.weightPct = totalValueTHB > 0 ? (h.marketValueTHB / totalValueTHB) * 100 : 0;
  }

  holdings.sort((a, b) => b.marketValueTHB - a.marketValueTHB);

  const totalUnrealizedPnlTHB = totalValueTHB - totalCostTHB;
  const totalUnrealizedPnlPct =
    totalCostTHB > 0 ? (totalUnrealizedPnlTHB / totalCostTHB) * 100 : 0;
  const prevTotalValueTHB = totalValueTHB - totalTodayPnlTHB;
  const totalTodayPnlPct =
    prevTotalValueTHB > 0 ? (totalTodayPnlTHB / prevTotalValueTHB) * 100 : 0;

  return {
    totalValueTHB,
    totalCostTHB,
    totalUnrealizedPnlTHB,
    totalUnrealizedPnlPct,
    totalRealizedPnlTHB,
    totalTodayPnlTHB,
    totalTodayPnlPct,
    totalFeesTHB,
    estAnnualDividendTHB,
    usdExposurePct: totalValueTHB > 0 ? (usdValueTHB / totalValueTHB) * 100 : 0,
    thbExposurePct: totalValueTHB > 0 ? (thbValueTHB / totalValueTHB) * 100 : 0,
    holdings,
    closedRealizedPnlTHB,
  };
}
