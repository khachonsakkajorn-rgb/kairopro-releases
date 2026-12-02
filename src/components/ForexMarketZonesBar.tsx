import React, { useEffect, useState } from 'react';
import { Clock, Flame, Globe } from 'lucide-react';
import { getForexGlobalClockSummary } from '../utils/forexZones';

const HOURS_AXIS = ['00:00', '06:00', '12:00', '18:00', '24:00'];

function buildTimelineSegments(startMin: number, endMin: number): Array<{ leftPct: number; widthPct: number }> {
  const total = 24 * 60;
  const adjEnd = endMin === 0 ? total : endMin;
  if (adjEnd > startMin) {
    return [
      {
        leftPct: (startMin / total) * 100,
        widthPct: ((adjEnd - startMin) / total) * 100,
      },
    ];
  }
  // True midnight wrap-around (e.g. New York 20:00–05:00 BKK)
  return [
    {
      leftPct: (startMin / total) * 100,
      widthPct: ((total - startMin) / total) * 100,
    },
    ...(adjEnd > 0
      ? [
          {
            leftPct: 0,
            widthPct: (adjEnd / total) * 100,
          },
        ]
      : []),
  ];
}

export const ForexMarketZonesBar: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);

  const summary = getForexGlobalClockSummary(now);
  const nowPct = Math.max(0, Math.min(100, (summary.bkkNowMin / (24 * 60)) * 100));

  return (
    <section
      className={`rounded-3xl bg-white border border-[#EAEEF4] shadow-[0_2px_14px_rgba(17,17,17,0.025)] ${
        compact ? 'p-4 sm:p-5 space-y-3.5' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      {/* Clean Top Status Header */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#111111] text-[#5DF591] flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-black text-[#111111]">
                โซนเวลาตลาดฟอเร็กซ์โลก
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 text-[10.5px] font-black px-2.5 py-0.5 rounded-full ${
                  !summary.isMarketOpen
                    ? 'bg-[#F1F4F9] text-[#64748B]'
                    : summary.isOverlap
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#E8FBF0] text-[#008531]'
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
            <p className="text-[11px] font-medium text-[#64748B] truncate mt-0.5">
              {summary.detailThai}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F6FA] border border-[#EAEEF4] text-[11px] font-extrabold text-[#475569] tabular-nums shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#00B843]" />
          <span>เวลาไทย {summary.bkkTimeStr} น.</span>
        </span>
      </div>

      {/* Airy 24-Hour Thai Clock Visual Timeline */}
      <div className="rounded-2xl bg-[#FAFBFD] border border-[#EAEEF4] px-3.5 py-3 sm:px-4 sm:py-3.5 space-y-2.5">
        {/* Session Rows */}
        <div className="relative space-y-2">
          {summary.zones.map((z) => {
            const segments = buildTimelineSegments(z.bkkStartMin, z.bkkEndMin);
            return (
              <div
                key={z.id}
                className="grid grid-cols-[126px_1fr] sm:grid-cols-[176px_1fr] items-center gap-2.5 sm:gap-3.5"
              >
                {/* Left Info: Name + Thai Hours */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        z.isOpen ? 'bg-[#00C853] animate-pulse' : 'bg-[#CBD5E1]'
                      }`}
                    />
                    <div className="min-w-0 leading-tight">
                      <div
                        className={`text-xs font-black truncate ${
                          z.isOpen ? 'text-[#111111]' : 'text-[#64748B]'
                        }`}
                      >
                        {z.nameThai}
                      </div>
                      <div className="text-[10px] font-semibold text-[#64748B] tabular-nums truncate">
                        {z.bkkHoursStr}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`hidden sm:inline-flex text-[9.5px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                      z.isOpen
                        ? 'bg-[#E8FBF0] text-[#008531]'
                        : 'bg-[#EEF2F7] text-[#64748B]'
                    }`}
                  >
                    {z.isOpen ? 'เปิดอยู่' : 'พัก'}
                  </span>
                </div>

                {/* Right Track: Visual 24-Hour Horizontal Bar */}
                <div className="relative h-6 rounded-full bg-[#EEF2F7] overflow-hidden">
                  {/* Subtle 6h dividers */}
                  {[25, 50, 75].map((pct) => (
                    <span
                      key={pct}
                      style={{ left: `${pct}%` }}
                      className="absolute top-0 bottom-0 w-px bg-[#E2E8F0] pointer-events-none"
                    />
                  ))}

                  {segments.map((seg, i) => (
                    <div
                      key={i}
                      style={{
                        left: `${seg.leftPct.toFixed(2)}%`,
                        width: `${seg.widthPct.toFixed(2)}%`,
                      }}
                      className={`absolute top-1 bottom-1 rounded-full flex items-center px-2 transition-all ${
                        z.isOpen
                          ? 'bg-[#5DF591] shadow-[0_1px_6px_rgba(0,200,83,0.28)]'
                          : 'bg-[#DFE6EE] dark:bg-[#323236]'
                      }`}
                    >
                      {seg.widthPct > 22 && (
                        <span
                          className={`text-[9.5px] font-extrabold truncate ${
                            z.isOpen ? 'text-[#111111]' : 'text-[#64748B]'
                          }`}
                        >
                          {z.pairsHint}
                        </span>
                      )}
                    </div>
                  ))}

                  {/* Live Current Thai Time Needle */}
                  <span
                    style={{ left: `${nowPct.toFixed(2)}%`, backgroundColor: 'var(--kairo-svg-text)' }}
                    className="absolute top-0 bottom-0 w-[2px] -translate-x-1/2 opacity-75 pointer-events-none"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Hour Axis Footer */}
        <div className="grid grid-cols-[126px_1fr] sm:grid-cols-[176px_1fr] items-center gap-2.5 sm:gap-3.5 pt-0.5">
          <span className="text-[10px] font-bold text-[#64748B]">เวลาไทย (24 ชม.)</span>
          <div className="flex items-center justify-between text-[10px] font-bold text-[#64748B] tabular-nums">
            {HOURS_AXIS.map((lbl) => (
              <span key={lbl}>{lbl}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
