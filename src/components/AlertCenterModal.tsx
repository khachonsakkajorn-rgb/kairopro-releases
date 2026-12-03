import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  X,
  Trash2,
  CheckCircle2,
  Volume2,
  VolumeX,
  Plus,
} from 'lucide-react';
import {
  AlertConditionType,
  AlertNotificationItem,
  AlertRule,
  FXCurrencyCode,
  FXTimingAnalysis,
  UniverseAssetItem,
} from '../types';
import {
  formatAssetPrice,
  formatAssetSymbol,
  formatThaiDateTime,
  getAssetPriceDecimals,
} from '../utils/format';

interface AlertCenterDrawerProps {
  alerts: AlertRule[];
  notifications: AlertNotificationItem[];
  autoAlertWatchlistEntry: boolean;
  soundEnabled: boolean;
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
  onDeleteAlert: (id: string) => void;
  onToggleAlert: (id: string) => void;
  onToggleAutoWatchlist: () => void;
  onToggleSound: () => void;
  onSendTestAlert?: () => void;
  onNavigateTarget: (targetType: 'ASSET' | 'FX', targetId: string) => void;
}

export const AlertCenterDrawer: React.FC<AlertCenterDrawerProps> = ({
  alerts,
  notifications,
  autoAlertWatchlistEntry,
  soundEnabled,
  onClose,
  onMarkAllRead,
  onClearNotifications,
  onDeleteAlert,
  onToggleAlert,
  onToggleAutoWatchlist,
  onToggleSound,
  onSendTestAlert,
  onNavigateTarget,
}) => {
  const [tab, setTab] = useState<'INBOX' | 'RULES'>('INBOX');
  const [browserPerm, setBrowserPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const requestBrowserPush = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
  };

  const describeCondition = (rule: AlertRule) => {
    const ruleAsset = {
      category: rule.category,
      currency: rule.currency,
      quoteCurrency: rule.quoteCurrency,
      priceDecimals: rule.priceDecimals,
      symbol: rule.symbolLabel.replace('/', ''),
    };
    if (rule.condition === 'PRICE_LTE') {
      return `ราคาลงมาแตะ ≤ ${formatAssetPrice(rule.thresholdValue ?? 0, ruleAsset)}`;
    }
    if (rule.condition === 'PRICE_GTE') {
      return `ราคาขึ้นไปแตะ ≥ ${formatAssetPrice(rule.thresholdValue ?? 0, ruleAsset)}`;
    }
    if (rule.condition === 'SIGNAL_ENTRY') {
      return 'เมื่อสัญญาณเปลี่ยนเป็น "เข้าซื้อได้"';
    }
    if (rule.condition === 'SIGNAL_EXIT') {
      return 'เมื่อสัญญาณเปลี่ยนเป็น "แบ่งขาย/ระวัง"';
    }
    return `เมื่อเรทแลกเงินลงมา ≤ ฿${(rule.thresholdValue ?? 0).toFixed(2)}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white border border-[#EAEEF4] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#EAEEF4] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#5DF591] flex items-center justify-center text-[#111111]">
              <BellRing className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-[#111111]">ศูนย์แจ้งเตือนอัจฉริยะ</h3>
              <p className="text-xs text-[#6B7280]">
                ตรวจจับราคาหุ้น ทองคำ และค่าเงินแบบเรียลไทม์ทุก 12 วินาที
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onToggleSound}
              className="p-2 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] text-[#111111] cursor-pointer"
              title="เปิด/ปิดเสียงเตือน"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#00B843]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#9AA1AB]" />
              )}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] text-[#4D5053] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Settings Strip */}
        <div className="px-5 py-3 bg-[#F6F8FB] border-b border-[#EAEEF4] flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer font-bold text-[#111111]">
            <input
              type="checkbox"
              checked={autoAlertWatchlistEntry}
              onChange={onToggleAutoWatchlist}
              className="accent-[#00C853] w-4 h-4 rounded cursor-pointer"
            />
            <span>เตือนอัตโนมัติเมื่อ ★ รายการโปรด เข้าโซนซื้อ</span>
          </label>

          <div className="flex items-center gap-1.5 flex-wrap">
            {onSendTestAlert && (
              <button
                type="button"
                onClick={onSendTestAlert}
                className="px-2.5 py-1 rounded-full bg-white hover:bg-[#EAEFF5] border border-[#DCE3EC] text-[11px] font-extrabold text-[#111111] transition cursor-pointer"
              >
                ทดสอบแจ้งเตือน & เสียง
              </button>
            )}
            {browserPerm === 'default' && (
              <button
                type="button"
                onClick={requestBrowserPush}
                className="px-3 py-1 rounded-full bg-[#111111] text-white font-bold text-[11px] cursor-pointer"
              >
                เปิดแจ้งเตือนบนคอม/มือถือ
              </button>
            )}
            {browserPerm === 'granted' && (
              <span className="text-[11px] font-bold text-[#009939]">
                ● เปิดแจ้งเตือนแล้ว
              </span>
            )}
            {browserPerm === 'denied' && (
              <span className="text-[11px] font-bold text-[#E11D48]">
                ถูกบล็อกแจ้งเตือนในเบราว์เซอร์
              </span>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1 bg-[#F6F8FB] p-1 rounded-full border border-[#EAEEF4]">
            <button
              onClick={() => {
                setTab('INBOX');
                onMarkAllRead();
              }}
              className={`py-2 rounded-full text-xs font-extrabold cursor-pointer transition ${
                tab === 'INBOX'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#6B7280] hover:text-[#111111]'
              }`}
            >
              แจ้งเตือนล่าสุด ({notifications.length})
            </button>
            <button
              onClick={() => setTab('RULES')}
              className={`py-2 rounded-full text-xs font-extrabold cursor-pointer transition ${
                tab === 'RULES'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#6B7280] hover:text-[#111111]'
              }`}
            >
              รายการที่ตั้งเตือนไว้ ({alerts.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-2.5">
          {tab === 'INBOX' ? (
            notifications.length === 0 ? (
              <div className="py-12 text-center text-xs sm:text-sm text-[#7A8087]">
                <Bell className="w-8 h-8 mx-auto mb-2 text-[#C4CAD4]" />
                <p className="font-bold text-[#4D5053]">ยังไม่มีรายการแจ้งเตือนใหม่</p>
                <p className="mt-1">
                  กดรูปกระดิ่งในหน้าหุ้นหรือหน้าแลกเงินเพื่อตั้งเตือนราคาเป้าหมายได้เลย
                </p>
              </div>
            ) : (
              <>
                <div className="flex justify-end">
                  <button
                    onClick={onClearNotifications}
                    className="text-xs font-bold text-[#6B7280] hover:text-[#E11D48] cursor-pointer"
                  >
                    ล้างประวัติทั้งหมด
                  </button>
                </div>
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      onNavigateTarget(n.targetType, n.targetId);
                      onClose();
                    }}
                    className={`rounded-2xl p-3.5 border transition cursor-pointer ${
                      !n.read
                        ? 'bg-[#EEFCF3] border-[#BBF7D0]'
                        : 'bg-[#F6F8FB] border-[#EAEEF4] hover:border-[#CFD8E3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-xs sm:text-sm text-[#111111]">
                        {n.title}
                      </span>
                      <span className="text-[11px] text-[#7A8087] shrink-0">
                        {formatThaiDateTime(n.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-[#4D5053] mt-1">{n.message}</p>
                  </div>
                ))}
              </>
            )
          ) : alerts.length === 0 ? (
            <div className="py-12 text-center text-xs sm:text-sm text-[#7A8087]">
              <p className="font-bold text-[#4D5053]">ยังไม่ได้ตั้งกฎแจ้งเตือนรายตัว</p>
              <p className="mt-1">
                เข้าไปที่หน้าหุ้นหรือค่าเงินที่สนใจ แล้วกดปุ่ม "ตั้งเตือนราคา" ได้เลยครับ
              </p>
            </div>
          ) : (
            alerts.map((rule) => (
              <div
                key={rule.id}
                className="rounded-2xl p-3.5 bg-[#F6F8FB] border border-[#EAEEF4] flex items-center justify-between gap-3"
              >
                <div
                  onClick={() => {
                    onNavigateTarget(rule.targetType, rule.targetId);
                    onClose();
                  }}
                  className="min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-[#111111]">
                      {rule.symbolLabel}
                    </span>
                    {rule.triggered ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#E8FBF0] text-[#009939]">
                        เตือนแล้ว ✓
                      </span>
                    ) : rule.enabled ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#5DF591] text-[#111111]">
                        กำลังเฝ้าดูสด
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#7A8087]">
                        ปิดชั่วคราว
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#4D5053] mt-0.5 font-medium">
                    {describeCondition(rule)}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onToggleAlert(rule.id)}
                    className="px-2.5 py-1 rounded-full bg-white border border-[#E2E7EE] text-[11px] font-bold text-[#111111] cursor-pointer"
                  >
                    {rule.triggered ? 'เริ่มเฝ้าใหม่' : rule.enabled ? 'พัก' : 'เปิด'}
                  </button>
                  <button
                    onClick={() => onDeleteAlert(rule.id)}
                    className="p-1.5 rounded-full hover:bg-[#FFF0F2] text-[#9AA1AB] hover:text-[#E11D48] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface CreateAssetAlertModalProps {
  asset: UniverseAssetItem;
  onClose: () => void;
  onCreate: (condition: AlertConditionType, thresholdValue?: number) => void;
}

export const CreateAssetAlertModal: React.FC<CreateAssetAlertModalProps> = ({
  asset,
  onClose,
  onCreate,
}) => {
  const [condition, setCondition] = useState<AlertConditionType>('PRICE_LTE');
  const [priceVal, setPriceVal] = useState<string>(
    String(asset.signal.idealEntryHigh || asset.price)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (condition === 'SIGNAL_ENTRY' || condition === 'SIGNAL_EXIT') {
      onCreate(condition);
      onClose();
      return;
    }
    const num = parseFloat(priceVal);
    if (!num || num <= 0) return;
    const dec = getAssetPriceDecimals(asset);
    onCreate(condition, Number(num.toFixed(dec)));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#EAEEF4] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-[#111111]">
              ตั้งแจ้งเตือนสด • {formatAssetSymbol(asset.symbol, asset.category)}
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              ราคาปัจจุบัน {formatAssetPrice(asset.price, asset)} ({asset.sessionLabelThai})
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] text-[#4D5053] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              {
                id: 'PRICE_LTE' as AlertConditionType,
                label: 'ราคาย่อลงมาแตะ ≤',
                preset: asset.signal.idealEntryHigh,
              },
              {
                id: 'PRICE_GTE' as AlertConditionType,
                label: 'ราคาพุ่งแตะเป้า ≥',
                preset: asset.signal.takeProfit1,
              },
              {
                id: 'SIGNAL_ENTRY' as AlertConditionType,
                label: 'เมื่อสัญญาณ = เข้าซื้อได้',
              },
              {
                id: 'SIGNAL_EXIT' as AlertConditionType,
                label: 'เมื่อสัญญาณ = แบ่งขาย',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCondition(opt.id);
                  if (opt.preset) setPriceVal(String(opt.preset));
                }}
                className={`p-3 rounded-2xl border text-left font-bold transition cursor-pointer ${
                  condition === opt.id
                    ? 'bg-[#EEFCF3] border-[#00C853] text-[#111111]'
                    : 'bg-[#F6F8FB] border-[#EAEEF4] text-[#4D5053]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(condition === 'PRICE_LTE' || condition === 'PRICE_GTE') && (
            <div className="rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] p-4">
              <div className="flex justify-between text-xs text-[#6B7280] font-medium">
                <span>
                  ระบุราคาเป้าหมาย ({asset.category === 'FOREX' ? asset.quoteCurrency || asset.currency : asset.currency})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPriceVal(String(asset.signal.idealEntryLow))}
                    className="text-[#009939] font-bold cursor-pointer"
                  >
                    ใช้แนวรับ ({asset.signal.idealEntryLow})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriceVal(String(asset.signal.takeProfit1))}
                    className="text-[#0284C7] font-bold cursor-pointer"
                  >
                    ใช้เป้าขาย ({asset.signal.takeProfit1})
                  </button>
                </div>
              </div>
              <input
                type="number"
                step="any"
                min="0"
                value={priceVal}
                onChange={(e) => setPriceVal(e.target.value)}
                className="mt-2 w-full bg-transparent text-3xl font-black text-[#111111] focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-full bg-[#5DF591] hover:bg-[#4BE880] text-[#111111] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>บันทึกการแจ้งเตือน</span>
          </button>
        </form>
      </div>
    </div>
  );
};

interface CreateFXAlertModalProps {
  fx: FXTimingAnalysis;
  onClose: () => void;
  onCreate: (code: FXCurrencyCode, targetRate: number) => void;
}

export const CreateFXAlertModal: React.FC<CreateFXAlertModalProps> = ({
  fx,
  onClose,
  onCreate,
}) => {
  const defaultRate = fx.tranches[1]?.targetRate ?? fx.currentRate;
  const [rateInput, setRateInput] = useState<string>(
    defaultRate.toFixed(fx.meta.decimals)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(rateInput);
    if (!val || val <= 0) return;
    onCreate(fx.meta.code, Number(val.toFixed(fx.meta.decimals)));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#EAEEF4] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-[#111111]">
              {fx.meta.flag} เตือนเมื่อเรท{fx.meta.currencyThai}ถูกลง
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              เรทสดตอนนี้ ฿{fx.currentRate.toFixed(fx.meta.decimals)} ต่อ {fx.meta.unitLabel}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-[#F6F8FB] hover:bg-[#EAEFF5] text-[#4D5053] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-2xl bg-[#F6F8FB] border border-[#E2E7EE] p-4">
            <div className="text-xs text-[#6B7280] font-medium">
              แจ้งเตือนฉันทันทีเมื่อเรทลงมาต่ำกว่าหรือเท่ากับ (บาท)
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-[#111111]">฿</span>
              <input
                type="number"
                step="any"
                min="0"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full bg-transparent text-3xl font-black text-[#111111] focus:outline-none"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {fx.tranches.map((t) => (
                <button
                  key={t.step}
                  type="button"
                  onClick={() => setRateInput(t.targetRate.toFixed(fx.meta.decimals))}
                  className="px-3 py-1 rounded-full bg-white border border-[#E2E7EE] text-xs font-bold text-[#111111] hover:border-[#00C853] cursor-pointer"
                >
                  ไม้ที่ {t.step}: ฿{t.targetRate.toFixed(fx.meta.decimals)}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-full bg-[#5DF591] hover:bg-[#4BE880] text-[#111111] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>ตั้งแจ้งเตือนเรทแลกเงิน</span>
          </button>
        </form>
      </div>
    </div>
  );
};
