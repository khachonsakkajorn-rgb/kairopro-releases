import React, { useEffect, useState } from 'react';
import { Clock, Flame, Globe } from 'lucide-react';
import { getForexGlobalClockSummary } from '../utils/forexZones';

export const ForexMarketZonesBar: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  const summary = getForexGlobalClockSummary(now);

  return (
    <section
      className={`rounded-3xl bg-white border border-[#EAEEF4] shadow-[0_2px_14px_rgba(17,17,17,0.025)] ${
        compact ? 'p-3.5 sm:p-4 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#111111] text-[#5DF591] flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-black text-[#111111]">
                โซนเวลาตลาดฟอเร็กซ์โลก (4 Sessions)
              </h3>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full ${
                  !summary.isMarketOpen
                    ? 'bg-[#F1F4F9] text-[#64748B]'
                    : summary.isOverlap
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#E8FBF0] text-[#009939]'
                }`}
              >
                {summary.isOverlap ? (
                  <Flame className="w-3 h-3 text-[#F59E0B]" />
                ) : (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      summary.isMarketOpen ? 'bg-[#00C853] animate-pulse' : 'bg-[#94A3B8]'
                    }`}
                  />
                )}
                {summary.activeZonesLabelThai}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-[#64748B] truncate mt-0.5">
              {summary.detailThai}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#64748B] tabular-nums">
          <Clock className="w-3.5 h-3.5 text-[#00B843]" />
          <span>เวลาไทย (ICT)</span>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {summary.zones.map((z) => (
          <div
            key={z.id}
            className={`rounded-2xl px-3 py-2.5 border transition min-w-0 ${
              z.isOpen
                ? 'bg-[#EEFCF3] border-[#00C853]/60'
                : 'bg-[#FAFBFD] border-[#EAEEF4] opacity-80'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    z.isOpen ? 'bg-[#00C853] animate-pulse' : 'bg-[#94A3B8]'
                  }`}
                />
                <span className="text-xs font-black text-[#111111] truncate">{z.nameThai}</span>
              </div>
              <span className="text-[10px] font-black text-[#64748B] tabular-nums shrink-0">
                {z.localTimeStr}
              </span>
            </div>
            <div className="text-[11px] font-bold text-[#009939] mt-1 tabular-nums truncate">
              ไทย {z.bkkHoursStr}
            </div>
            <div className="text-[10px] font-semibold text-[#64748B] truncate mt-0.5">
              {z.isOpen ? 'เปิดเทรด' : 'พักโซน'} • {z.pairsHint}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
