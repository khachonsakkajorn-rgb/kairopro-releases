export interface ForexSessionZone {
  id: 'SYDNEY' | 'TOKYO' | 'LONDON' | 'NEW_YORK';
  nameThai: string;
  cityEn: string;
  timeZone: string;
  openLocalHour: number;
  closeLocalHour: number;
  isOpen: boolean;
  localTimeStr: string;
  bkkHoursStr: string;
  bkkStartMin: number;
  bkkEndMin: number;
  pairsHint: string;
}

export interface ForexGlobalClockSummary {
  isMarketOpen: boolean;
  bkkNowMin: number;
  bkkTimeStr: string;
  activeZonesLabelThai: string;
  detailThai: string;
  isOverlap: boolean;
  zones: ForexSessionZone[];
}

function getZoneClockInfo(timeZone: string, now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return {
    weekday,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

/**
 * Computes exact Bangkok (UTC+7) open-close window for any timezone's local trading hours,
 * automatically adapting to US/UK/Australia Daylight Saving Time year-round.
 */
function computeBkkWindow(
  timeZone: string,
  openHour: number,
  closeHour: number,
  now: Date
): { str: string; startMin: number; endMin: number } {
  const bkkInfo = getZoneClockInfo('Asia/Bangkok', now);
  const zoneInfo = getZoneClockInfo(timeZone, now);
  let diffMin = bkkInfo.minutesOfDay - zoneInfo.minutesOfDay;
  if (diffMin > 12 * 60) diffMin -= 24 * 60;
  if (diffMin < -12 * 60) diffMin += 24 * 60;

  const normMin = (m: number) => ((m % (24 * 60)) + 24 * 60) % (24 * 60);
  const fmtMin = (totalMin: number) => {
    const m = normMin(totalMin);
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const startMin = normMin(openHour * 60 + diffMin);
  const endMin = normMin(closeHour * 60 + diffMin);
  return { str: `${fmtMin(startMin)}–${fmtMin(endMin)} น.`, startMin, endMin };
}

/**
 * True Global Forex 24/5 schedule:
 * Opens Sunday 17:00 America/New_York -> Closes Friday 17:00 America/New_York
 * (in Bangkok ICT: Monday ~04:00/05:00 through Saturday ~04:00/05:00).
 */
export function isForexMarketOpenNow(now = new Date()): boolean {
  const ny = getZoneClockInfo('America/New_York', now);
  if (ny.weekday === 'Sat') return false;
  if (ny.weekday === 'Fri' && ny.minutesOfDay >= 17 * 60) return false;
  if (ny.weekday === 'Sun' && ny.minutesOfDay < 17 * 60) return false;
  return true;
}

export function getForexGlobalClockSummary(now = new Date()): ForexGlobalClockSummary {
  const isMarketOpen = isForexMarketOpenNow(now);

  const specs: Array<{
    id: ForexSessionZone['id'];
    nameThai: string;
    cityEn: string;
    timeZone: string;
    openLocalHour: number;
    closeLocalHour: number;
    pairsHint: string;
  }> = [
    {
      id: 'SYDNEY',
      nameThai: 'ซิดนีย์',
      cityEn: 'Sydney',
      timeZone: 'Australia/Sydney',
      openLocalHour: 8,
      closeLocalHour: 17,
      pairsHint: 'AUD • NZD',
    },
    {
      id: 'TOKYO',
      nameThai: 'โตเกียว',
      cityEn: 'Tokyo',
      timeZone: 'Asia/Tokyo',
      openLocalHour: 9,
      closeLocalHour: 18,
      pairsHint: 'JPY • THB • SGD',
    },
    {
      id: 'LONDON',
      nameThai: 'ลอนดอน',
      cityEn: 'London',
      timeZone: 'Europe/London',
      openLocalHour: 8,
      closeLocalHour: 17,
      pairsHint: 'EUR • GBP • CHF',
    },
    {
      id: 'NEW_YORK',
      nameThai: 'นิวยอร์ก',
      cityEn: 'New York',
      timeZone: 'America/New_York',
      openLocalHour: 8,
      closeLocalHour: 17,
      pairsHint: 'USD • CAD • XAU',
    },
  ];

  const bkkNow = getZoneClockInfo('Asia/Bangkok', now);

  const zones: ForexSessionZone[] = specs.map((sp) => {
    const zInfo = getZoneClockInfo(sp.timeZone, now);
    const isWeekdayInZone = zInfo.weekday !== 'Sat' && zInfo.weekday !== 'Sun';
    const isOpen =
      isMarketOpen &&
      isWeekdayInZone &&
      zInfo.minutesOfDay >= sp.openLocalHour * 60 &&
      zInfo.minutesOfDay < sp.closeLocalHour * 60;
    const win = computeBkkWindow(sp.timeZone, sp.openLocalHour, sp.closeLocalHour, now);

    return {
      ...sp,
      isOpen,
      localTimeStr: zInfo.timeStr,
      bkkHoursStr: win.str,
      bkkStartMin: win.startMin,
      bkkEndMin: win.endMin,
    };
  });

  if (!isMarketOpen) {
    return {
      isMarketOpen: false,
      bkkNowMin: bkkNow.minutesOfDay,
      bkkTimeStr: bkkNow.timeStr,
      activeZonesLabelThai: 'ตลาดปิดสุดสัปดาห์',
      detailThai: 'เปิดตลาดวันจันทร์ ~04:00–05:00 น. ตามเวลาไทย',
      isOverlap: false,
      zones,
    };
  }

  const openZones = zones.filter((z) => z.isOpen);
  const hasLondon = openZones.some((z) => z.id === 'LONDON');
  const hasNY = openZones.some((z) => z.id === 'NEW_YORK');
  const isOverlap = hasLondon && hasNY;

  let activeZonesLabelThai = 'เปิดเทรดสด 24 ชม.';
  if (isOverlap) {
    activeZonesLabelThai = 'โซนลอนดอน + นิวยอร์ก (วิ่งแรงสุด)';
  } else if (openZones.length > 0) {
    activeZonesLabelThai = `โซน${openZones.map((z) => z.nameThai).join(' + ')} เปิดอยู่`;
  }

  const ny = getZoneClockInfo('America/New_York', now);
  const detailThai = isOverlap
    ? 'Overlap 19:00–00:00 น. สภาพคล่องสูงสุด'
    : `เวลาตลาดโลก • NY ${ny.timeStr} • เปิด 24 ชม. จันทร์–ศุกร์`;

  return {
    isMarketOpen: true,
    bkkNowMin: bkkNow.minutesOfDay,
    bkkTimeStr: bkkNow.timeStr,
    activeZonesLabelThai,
    detailThai,
    isOverlap,
    zones,
  };
}
