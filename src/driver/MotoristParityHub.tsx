import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Heart,
  MessageSquare,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';

export type ParityHubTab = 'autopay' | 'payments' | 'schedule' | 'channels' | 'fines' | 'account';

interface MotoristParityHubProps {
  open: boolean;
  onClose: () => void;
  initialTab?: ParityHubTab;
  lang: 'en' | 'ar' | string;
  zones: Array<{ id: string; name: string; code?: string; tariffPeakAed?: number; tariffOffPeakAed?: number }>;
  defaultPlate?: string;
  walletBalanceAed?: number;
  onWalletChanged?: () => void;
}

export const MotoristParityHub: React.FC<MotoristParityHubProps> = ({
  open,
  onClose,
  initialTab = 'autopay',
  lang,
  zones,
  defaultPlate = 'DXB H 77201',
  walletBalanceAed = 0,
  onWalletChanged,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<ParityHubTab>(initialTab);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Data state
  const [sessions, setSessions] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payLater, setPayLater] = useState<any[]>([]);
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState(25);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [familyMembers, setFamilyMembers] = useState<any[]>([]);
  const [discountPolicy, setDiscountPolicy] = useState<any>(null);

  // Form states
  const [apPlate, setApPlate] = useState(defaultPlate);
  const [apZone, setApZone] = useState(zones[0]?.id || 'PZ_A1');
  const [apMethod, setApMethod] = useState<'wallet' | 'apple_pay' | 'google_pay' | 'card'>('wallet');
  const [disputeTargetId, setDisputeTargetId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  const [plAmount, setPlAmount] = useState(8);

  const [schZone, setSchZone] = useState(zones[0]?.id || 'PZ_A1');
  const [schDate, setSchDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60_000);
    return d.toISOString().slice(0, 16);
  });
  const [schDuration, setSchDuration] = useState(120);
  const [schAutoRenew, setSchAutoRenew] = useState(true);
  const [schSpaceType, setSchSpaceType] = useState('Standard');
  const [tariffQuote, setTariffQuote] = useState<any>(null);

  const [smsInput, setSmsInput] = useState(`${defaultPlate} ${zones[0]?.id || 'PZ_A1'} 2`);
  const [smsReply, setSmsReply] = useState<string | null>(null);
  const [waInput, setWaInput] = useState('STATUS');
  const [waReply, setWaReply] = useState<string | null>(null);
  const [qrBay, setQrBay] = useState('PU_1');
  const [qrQuote, setQrQuote] = useState<any>(null);

  const [famName, setFamName] = useState('');
  const [famPhone, setFamPhone] = useState('');
  const [famRelation, setFamRelation] = useState<'family' | 'staff'>('family');
  const [famLimit, setFamLimit] = useState(250);

  const [touristPhone, setTouristPhone] = useState('+44 7700 900123');
  const [touristEmail, setTouristEmail] = useState('');
  const [identityResult, setIdentityResult] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (defaultPlate) setApPlate(defaultPlate);
  }, [defaultPlate]);

  const loadAll = async () => {
    try {
      const [apRes, invRes, schRes, favRes, famRes, polRes] = await Promise.all([
        fetch('/api/driver/autopay/sessions').then((r) => r.json()),
        fetch('/api/driver/payments/invoices').then((r) => r.json()),
        fetch('/api/driver/schedules').then((r) => r.json()),
        fetch('/api/driver/favourites').then((r) => r.json()),
        fetch('/api/driver/family').then((r) => r.json()),
        fetch('/api/driver/fines/discount-policy').then((r) => r.json()),
      ]);
      if (apRes.ok) setSessions(apRes.sessions || []);
      if (invRes.ok) {
        setInvoices(invRes.invoices || []);
        setPayLater(invRes.payLater || []);
        setLowBalanceThreshold(invRes.lowBalanceThresholdAed ?? 25);
      }
      if (schRes.ok) setSchedules(schRes.schedules || []);
      if (favRes.ok) setFavourites(favRes.favourites || []);
      if (famRes.ok) setFamilyMembers(famRes.members || []);
      if (polRes.ok) setDiscountPolicy(polRes.policy || null);
    } catch {
      // Ignore transient network errors
    }
  };

  useEffect(() => {
    if (open) loadAll();
  }, [open]);

  // Live tariff quote for schedule
  useEffect(() => {
    if (!open || tab !== 'schedule') return;
    const q = new URLSearchParams({
      zoneId: schZone,
      spaceType: schSpaceType,
      startsAt: new Date(schDate).toISOString(),
      durationMinutes: String(schDuration),
    });
    fetch(`/api/driver/tariffs/quote?${q}`)
      .then((r) => r.json())
      .then((d) => d.ok && setTariffQuote(d.quote))
      .catch(() => {});
  }, [open, tab, schZone, schSpaceType, schDate, schDuration]);

  if (!open) return null;

  const tabs: Array<{ id: ParityHubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'autopay', label: isAr ? 'الدفع التلقائي' : 'AutoPay', icon: Zap },
    { id: 'payments', label: isAr ? 'الفواتير' : 'Payments', icon: Receipt },
    { id: 'schedule', label: isAr ? 'جدولة' : 'Schedule', icon: Calendar },
    { id: 'channels', label: isAr ? 'قنوات الدفع' : 'Channels', icon: MessageSquare },
    { id: 'fines', label: isAr ? 'الخصومات' : 'Discounts', icon: ShieldCheck },
    { id: 'account', label: isAr ? 'الهوية والعائلة' : 'Identity', icon: Users },
  ];

  const handleAutoPayEntry = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/driver/autopay/entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plate: apPlate, zoneId: apZone, paymentMethod: apMethod }),
      });
      const d = await r.json();
      if (d.ok) {
        notify(isAr ? 'تم بدء جلسة الدفع التلقائي الحر!' : 'Free-Flow AutoPay session started!');
        loadAll();
      } else notify(d.error || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoPayExit = async (sessionId: string, simulateFailure = false) => {
    setBusy(true);
    try {
      const r = await fetch('/api/driver/autopay/exit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, durationMinutes: 90, simulateFailure }),
      });
      const d = await r.json();
      if (d.ok) {
        notify(
          simulateFailure
            ? isAr ? 'فشل الدفع — مهلة 48 ساعة للتسوية' : 'Payment failed — 48h grace period active'
            : isAr ? 'تم الخروج والخصم وإصدار فاتورة ضريبية!' : 'Exited, auto-charged & VAT invoice issued!'
        );
        loadAll();
        onWalletChanged?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRetryAutoPay = async (sessionId: string, method: string) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/driver/autopay/${sessionId}/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod: method }),
      });
      const d = await r.json();
      if (d.ok) {
        notify(isAr ? 'تمت التسوية بنجاح!' : 'AutoPay settled successfully!');
        loadAll();
        onWalletChanged?.();
      } else notify(d.error || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDispute = async (sessionId: string) => {
    if (!disputeReason.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/driver/autopay/${sessionId}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: disputeReason }),
      });
      const d = await r.json();
      if (d.ok) {
        setDisputeTargetId(null);
        setDisputeReason('');
        notify(isAr ? 'تم إرسال الاعتراض للمراجعة' : 'Dispute submitted for review');
        loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch('/api/driver/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: apPlate,
          zoneId: schZone,
          spaceType: schSpaceType,
          startsAt: new Date(schDate).toISOString(),
          durationMinutes: schDuration,
          autoRenew: schAutoRenew,
          reminderChannels: ['push', 'sms', 'whatsapp'],
        }),
      });
      const d = await r.json();
      if (d.ok) {
        notify(isAr ? 'تمت جدولة الموقف بنجاح!' : 'Parking scheduled successfully!');
        loadAll();
      } else notify(d.error || 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 40, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[90dvh] rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0F172A] shadow-2xl flex flex-col overflow-hidden mx-2 sm:mx-0 mb-0"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] px-5 py-4 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold truncate">
                  {isAr ? 'خدمات ساعد الذكية للسائقين' : 'SAAED Smart Motorist Hub'}
                </h2>
                <div className="text-[11px] text-sky-100 truncate">
                  {isAr
                    ? `رصيد المحفظة: ${walletBalanceAed.toFixed(2)} درهم`
                    : `Wallet Balance: AED ${walletBalanceAed.toFixed(2)}`}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Toast */}
          {toast && (
            <div className="mx-4 mt-3 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2 shrink-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {/* Tab Bar */}
          <div className="flex items-center gap-1.5 px-4 pt-3 pb-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800 shrink-0">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0F2942] text-white dark:bg-sky-500 shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* ============== 1. FREE-FLOW AUTOPAY ============== */}
            {tab === 'autopay' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 space-y-3">
                  <div className="text-xs font-extrabold text-[#0F2942] dark:text-sky-200 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-[#0054A6]" />
                    <span>{isAr ? 'الدفع التلقائي الحر (ANPR)' : 'Free-Flow AutoPay Entry (ANPR)'}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={apPlate}
                      onChange={(e) => setApPlate(e.target.value)}
                      placeholder="DXB H 77201"
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold"
                    />
                    <select
                      value={apZone}
                      onChange={(e) => setApZone(e.target.value)}
                      className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.code || z.id} — {z.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={apMethod}
                      onChange={(e) => setApMethod(e.target.value as any)}
                      className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="wallet">{isAr ? 'المحفظة' : 'Wallet'}</option>
                      <option value="apple_pay">Apple Pay</option>
                      <option value="google_pay">Google Pay</option>
                      <option value="card">{isAr ? 'بطاقة بنكية' : 'Bank Card'}</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAutoPayEntry}
                    className="w-full h-9 rounded-xl bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isAr ? 'محاكاة دخول المركبة بالكاميرا (بدء جلسة)' : 'Simulate ANPR Entry (Start AutoPay Session)'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-black text-slate-900 dark:text-white">
                            {s.plate} · {s.zoneId}
                          </div>
                          <div className="text-[11px] text-slate-500">{s.zoneName}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            s.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : s.status === 'exited_paid'
                                ? 'bg-sky-100 text-sky-700'
                                : s.status === 'payment_failed_grace'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {s.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                        <span>{new Date(s.entryAt).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}</span>
                        <span className="font-mono font-bold">
                          {s.totalAed > 0 ? `AED ${s.totalAed.toFixed(2)}` : isAr ? 'قيد الحساب' : 'Metering'}
                        </span>
                      </div>

                      {s.status === 'active' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleAutoPayExit(s.id, false)}
                            className="flex-1 h-8 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {isAr ? 'خروج ودفع تلقائي' : 'Exit & Auto-Charge'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAutoPayExit(s.id, true)}
                            className="h-8 px-3 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                          >
                            {isAr ? 'محاكاة فشل دفع' : 'Simulate Fail'}
                          </button>
                        </div>
                      )}

                      {s.status === 'payment_failed_grace' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleRetryAutoPay(s.id, 'apple_pay')}
                            className="h-8 px-3 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {isAr ? 'إعادة الدفع عبر Apple Pay' : 'Retry Apple Pay'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRetryAutoPay(s.id, 'wallet')}
                            className="h-8 px-3 rounded-lg bg-[#0054A6] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {isAr ? 'إعادة الدفع بالمحفظة' : 'Retry Wallet'}
                          </button>
                        </div>
                      )}

                      {s.status !== 'active' && s.status !== 'disputed' && (
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                          {s.invoiceId ? (
                            <a
                              href={`/api/driver/payments/invoices/${s.invoiceId}/html`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0054A6] hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>{isAr ? 'فاتورة ضريبية (VAT)' : 'VAT Invoice / PDF'}</span>
                            </a>
                          ) : <span />}
                          <button
                            type="button"
                            onClick={() => setDisputeTargetId(s.id)}
                            className="text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
                          >
                            {isAr ? 'اعتراض مع الصور' : 'Dispute Session'}
                          </button>
                        </div>
                      )}

                      {disputeTargetId === s.id && (
                        <div className="pt-2 space-y-2">
                          <input
                            value={disputeReason}
                            onChange={(e) => setDisputeReason(e.target.value)}
                            placeholder={isAr ? 'سبب الاعتراض (مثال: خرجت المركبة مبكراً)' : 'Reason (e.g. wrong exit time)'}
                            className="w-full h-8 px-3 rounded-lg border border-amber-300 text-xs"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSubmitDispute(s.id)}
                              className="h-8 px-3 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isAr ? 'إرسال الاعتراض' : 'Submit Dispute'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDisputeTargetId(null)}
                              className="h-8 px-3 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                            >
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ============== 2. PAYMENTS & 5% VAT INVOICES ============== */}
            {tab === 'payments' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { name: 'Apple Pay', icon: Smartphone },
                    { name: 'Google Pay', icon: CreditCard },
                    { name: isAr ? 'بطاقة ائتمان' : 'Card / Visa', icon: CreditCard },
                    { name: isAr ? 'المحفظة' : 'Wallet', icon: Wallet },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <div
                        key={m.name}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center gap-2 text-xs font-bold"
                      >
                        <Icon className="w-4 h-4 text-[#0054A6]" />
                        <span>{m.name}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Pay-Later 48h */}
                <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 space-y-2.5">
                  <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                    {isAr ? 'الدفع الآجل خلال 48 ساعة (Pay-Later)' : 'Pay-Later (48-Hour Settlement)'}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={2}
                      value={plAmount}
                      onChange={(e) => setPlAmount(Number(e.target.value))}
                      className="w-24 h-9 px-3 rounded-xl border border-amber-300 bg-white dark:bg-slate-900 text-xs font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/driver/payments/pay-later', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ plate: apPlate, zoneId: apZone, amountAed: plAmount }),
                        });
                        const d = await r.json();
                        if (d.ok) {
                          notify(isAr ? 'تم تسجيل دفع آجل لمدة 48 ساعة' : '48h Pay-Later record created');
                          loadAll();
                        }
                      }}
                      className="flex-1 h-9 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'تأجيل الدفع (48 ساعة)' : 'Defer Payment (48h)'}
                    </button>
                  </div>
                  {payLater.map((pl) => (
                    <div key={pl.id} className="flex items-center justify-between text-xs bg-white/80 dark:bg-slate-900 rounded-xl px-3 py-2">
                      <div>
                        <span className="font-mono font-bold">{pl.plate}</span> · AED {pl.totalAed.toFixed(2)} ({pl.status})
                      </div>
                      {pl.status === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/driver/payments/pay-later/${pl.id}/settle`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ paymentMethod: 'apple_pay' }),
                            });
                            notify(isAr ? 'تم السداد بنجاح!' : 'Pay-Later settled!');
                            loadAll();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          {isAr ? 'سدد الآن' : 'Settle Now'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Low-Balance Threshold */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-bold">{isAr ? 'تنبيه انخفاض الرصيد (درهم):' : 'Low-Balance Alert Threshold (AED):'}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={5}
                      value={lowBalanceThreshold}
                      onChange={(e) => setLowBalanceThreshold(Number(e.target.value))}
                      className="w-20 h-8 px-2 rounded-lg border border-slate-300 font-mono text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/driver/payments/low-balance-threshold', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ thresholdAed: lowBalanceThreshold }),
                        });
                        notify(isAr ? 'تم حفظ الحد' : 'Alert threshold saved');
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0F2942] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isAr ? 'حفظ' : 'Save'}
                    </button>
                  </div>
                </div>

                {/* VAT Invoices */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    {isAr ? 'الفواتير الضريبية (ضريبة القيمة المضافة 5%)' : 'UAE VAT Tax Invoices (5%)'}
                  </div>
                  {invoices.map((inv) => (
                    <div key={inv.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-[#0F2942] dark:text-white truncate">{inv.invoiceNumber}</div>
                        <div className="text-[11px] text-slate-500 truncate">{isAr ? inv.descriptionAr : inv.description}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-black">AED {inv.totalAed.toFixed(2)}</span>
                        <a
                          href={`/api/driver/payments/invoices/${inv.id}/html`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-sky-50 text-[#0054A6] hover:bg-sky-100"
                          title="Print / Save PDF"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        {inv.status === 'paid' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch('/api/driver/payments/refund', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ invoiceId: inv.id }),
                              });
                              const d = await r.json();
                              if (d.ok) {
                                notify(isAr ? 'تم استرداد المبلغ للمحفظة!' : 'Refunded to wallet!');
                                loadAll();
                                onWalletChanged?.();
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[10px] font-bold cursor-pointer"
                          >
                            {isAr ? 'استرداد' : 'Refund'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ============== 3. SCHEDULE (30 DAYS), FAVOURITES & .ICS ============== */}
            {tab === 'schedule' && (
              <div className="space-y-4">
                <form onSubmit={handleCreateSchedule} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="text-xs font-extrabold">{isAr ? 'جدولة موقف حتى 30 يوماً قادماً' : 'Schedule Parking (Up to 30 Days Ahead)'}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select value={schZone} onChange={(e) => setSchZone(e.target.value)} className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white dark:bg-slate-800 text-xs font-bold">
                      {zones.map((z) => <option key={z.id} value={z.id}>{z.code || z.id} — {z.name}</option>)}
                    </select>
                    <input type="datetime-local" value={schDate} onChange={(e) => setSchDate(e.target.value)} className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white dark:bg-slate-800 text-xs font-bold" />
                    <select value={schSpaceType} onChange={(e) => setSchSpaceType(e.target.value)} className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white dark:bg-slate-800 text-xs font-bold">
                      <option value="Standard">Standard</option>
                      <option value="Premium">Premium (1.5x)</option>
                      <option value="EV">EV Charging</option>
                      <option value="POD">POD (Free)</option>
                    </select>
                    <select value={schDuration} onChange={(e) => setSchDuration(Number(e.target.value))} className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white dark:bg-slate-800 text-xs font-bold">
                      <option value={60}>1 hour</option>
                      <option value={120}>2 hours</option>
                      <option value={240}>4 hours</option>
                      <option value={480}>8 hours (Daily Cap)</option>
                    </select>
                  </div>

                  {tariffQuote && (
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-sky-200/80 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {tariffQuote.isFree
                          ? isAr ? tariffQuote.freeReasonAr : tariffQuote.freeReason
                          : `${tariffQuote.isPeak ? 'Peak' : 'Off-Peak'} · AED ${tariffQuote.ratePerHourAed}/h${tariffQuote.dailyCapApplied ? ' (Daily Cap)' : ''}`}
                      </span>
                      <span className="font-mono font-black text-[#0054A6]">AED {tariffQuote.totalAed.toFixed(2)}</span>
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" checked={schAutoRenew} onChange={(e) => setSchAutoRenew(e.target.checked)} />
                    <span>{isAr ? 'تجديد تلقائي وتذكيرات عبر Push / SMS / WhatsApp' : 'Auto-renew & reminders via Push / SMS / WhatsApp'}</span>
                  </label>

                  <button type="submit" disabled={busy} className="w-full h-9 rounded-xl bg-[#0054A6] text-white text-xs font-bold cursor-pointer">
                    {isAr ? 'تأكيد الجدولة' : 'Schedule Parking'}
                  </button>
                </form>

                {/* Favourites */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold">{isAr ? 'المناطق المفضلة' : 'Favourite Zones'}</div>
                  <div className="flex flex-wrap gap-2">
                    {zones.map((z) => {
                      const fav = favourites.includes(z.id);
                      return (
                        <button
                          key={z.id}
                          type="button"
                          onClick={async () => {
                            const r = await fetch('/api/driver/favourites/toggle', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ zoneId: z.id }),
                            });
                            const d = await r.json();
                            if (d.ok) setFavourites(d.favourites);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                            fav ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-rose-500 text-rose-500' : ''}`} />
                          <span>{z.code || z.id}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scheduled list */}
                <div className="space-y-2">
                  {schedules.map((sc) => (
                    <div key={sc.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-mono font-bold">{sc.plate} · {sc.zoneId}</div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(sc.startsAt).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })} · AED {sc.estimatedTotalAed.toFixed(2)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`/api/driver/schedules/${sc.id}/ics`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-[#0054A6] font-bold text-[10px]"
                        >
                          <Download className="w-3 h-3" />
                          <span>.ICS</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/driver/schedules/${sc.id}`, { method: 'DELETE' });
                            loadAll();
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ============== 4. CHANNELS (SMS, WHATSAPP, QR PAY) ============== */}
            {tab === 'channels' && (
              <div className="space-y-3.5">
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-extrabold flex items-center gap-1.5"><MessageSquare className="w-4 h-4 text-emerald-600" /><span>{isAr ? 'بوت واتساب للدفع والتمديد' : 'WhatsApp Payment Bot'}</span></div>
                  <div className="flex gap-2">
                    <input value={waInput} onChange={(e) => setWaInput(e.target.value)} className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold" placeholder="PAY / EXTEND / STATUS / FINES" />
                    <button type="button" onClick={async () => {
                      const r = await fetch('/api/driver/channels/whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: waInput }) });
                      const d = await r.json();
                      setWaReply(d.reply);
                    }} className="px-4 h-9 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">{isAr ? 'إرسال' : 'Send'}</button>
                  </div>
                  {waReply && <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-900 text-xs font-medium">{waReply}</div>}
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-extrabold flex items-center gap-1.5"><Smartphone className="w-4 h-4 text-[#0054A6]" /><span>{isAr ? 'الدفع عبر الرسائل النصية (SMS)' : 'SMS Parking Payment'}</span></div>
                  <div className="flex gap-2">
                    <input value={smsInput} onChange={(e) => setSmsInput(e.target.value)} className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold" />
                    <button type="button" onClick={async () => {
                      const r = await fetch('/api/driver/channels/sms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: smsInput }) });
                      const d = await r.json();
                      setSmsReply(isAr ? d.replyAr || d.reply : d.reply);
                      loadAll();
                    }} className="px-4 h-9 rounded-xl bg-[#0054A6] text-white text-xs font-bold cursor-pointer">{isAr ? 'تنفيذ' : 'Send SMS'}</button>
                  </div>
                  {smsReply && <div className="p-2.5 rounded-xl bg-sky-50 text-sky-900 text-xs whitespace-pre-line">{smsReply}</div>}
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-extrabold flex items-center gap-1.5"><QrCode className="w-4 h-4 text-indigo-600" /><span>{isAr ? 'رمز QR للموقف واللوحة الإرشادية' : 'QR Pay at Bay / Signage'}</span></div>
                  <div className="flex gap-2">
                    <input value={qrBay} onChange={(e) => setQrBay(e.target.value)} className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold" />
                    <button type="button" onClick={async () => {
                      const r = await fetch(`/api/driver/channels/qr-quote?zoneId=${encodeURIComponent(apZone)}&bayCode=${encodeURIComponent(qrBay)}&hours=2`);
                      const d = await r.json();
                      setQrQuote(d);
                    }} className="px-4 h-9 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">{isAr ? 'حساب السعر' : 'Get QR Quote'}</button>
                  </div>
                  {qrQuote && (
                    <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-900 text-xs space-y-1">
                      <div className="font-bold">{qrQuote.zoneName} · Bay {qrQuote.bayCode} — AED {qrQuote.quote?.totalAed?.toFixed(2)} (2h incl. VAT)</div>
                      <div className="font-mono text-[10px] break-all">{qrQuote.deepLink}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============== 5. FINES EARLY-PAYMENT DISCOUNTS ============== */}
            {tab === 'fines' && (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                  <div className="text-sm font-black text-emerald-800 dark:text-emerald-200">
                    {isAr ? 'سياسة خصم السداد المبكر للمخالفات' : 'Configurable Early-Payment Fine Discount'}
                  </div>
                  {discountPolicy ? (
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 text-center">
                        <div className="text-2xl font-black text-emerald-600">{discountPolicy.earlyDiscountPct}%</div>
                        <div className="text-[11px] font-bold text-slate-600">
                          {isAr ? `خلال ${discountPolicy.earlyWindowDays} يوماً` : `Within ${discountPolicy.earlyWindowDays} days`}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 text-center">
                        <div className="text-2xl font-black text-sky-600">{discountPolicy.lateDiscountPct}%</div>
                        <div className="text-[11px] font-bold text-slate-600">
                          {isAr ? `حتى ${discountPolicy.lateWindowDays} يوماً` : `Up to ${discountPolicy.lateWindowDays} days`}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">Loading policy...</div>
                  )}
                </div>
              </div>
            )}

            {/* ============== 6. IDENTITY (UAE PASS, TOURIST, FAMILY/STAFF) ============== */}
            {tab === 'account' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/driver/auth/uaepass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                      const d = await r.json();
                      setIdentityResult(`${d.provider} — ${d.profile?.emiratesIdMasked}`);
                    }}
                    className="p-3.5 rounded-2xl bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white text-left space-y-1 cursor-pointer"
                  >
                    <div className="text-xs font-extrabold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /><span>{isAr ? 'تسجيل الدخول بالهوية الرقمية' : 'Sign in with UAE PASS'}</span></div>
                    <div className="text-[10px] text-sky-200">{isAr ? 'محول موثق (SOP3 Mock)' : 'Verified SOP3 Adapter (Mock)'}</div>
                  </button>

                  <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-extrabold flex items-center gap-1.5"><Globe className="w-4 h-4 text-teal-600" /><span>{isAr ? 'دخول الزوار / السياح' : 'Tourist Quick Access'}</span></div>
                    <div className="flex gap-1.5">
                      <input value={touristPhone} onChange={(e) => setTouristPhone(e.target.value)} className="flex-1 h-8 px-2 rounded-lg border text-[11px]" placeholder="+44..." />
                      <button type="button" onClick={async () => {
                        const r = await fetch('/api/driver/auth/tourist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: touristPhone, email: touristEmail }) });
                        const d = await r.json();
                        setIdentityResult(d.ok ? `Tourist session active: ${d.profile?.id}` : d.error);
                      }} className="px-3 h-8 rounded-lg bg-teal-600 text-white text-[10px] font-bold cursor-pointer">{isAr ? 'دخول' : 'Go'}</button>
                    </div>
                  </div>
                </div>

                {identityResult && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">{identityResult}</div>
                )}

                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-xs font-extrabold flex items-center gap-1.5"><Users className="w-4 h-4 text-[#0054A6]" /><span>{isAr ? 'الحسابات المشتركة (العائلة والموظفين)' : 'Family & Staff Shared Accounts'}</span></div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input value={famName} onChange={(e) => setFamName(e.target.value)} placeholder={isAr ? 'الاسم' : 'Full name'} className="h-8 px-2.5 rounded-lg border text-xs" />
                    <input value={famPhone} onChange={(e) => setFamPhone(e.target.value)} placeholder="+97150..." className="h-8 px-2.5 rounded-lg border text-xs" />
                    <button type="button" onClick={async () => {
                      const r = await fetch('/api/driver/family/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: famName, phone: famPhone, relation: famRelation, monthlyLimitAed: famLimit, allowedPlates: [apPlate] }) });
                      const d = await r.json();
                      if (d.ok) { setFamName(''); setFamPhone(''); notify(isAr ? 'تمت الدعوة!' : 'Member invited!'); loadAll(); }
                    }} className="h-8 rounded-lg bg-[#0F2942] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                      <UserPlus className="w-3.5 h-3.5" /><span>{isAr ? 'إضافة' : 'Invite'}</span>
                    </button>
                  </div>
                  {familyMembers.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                      <div>
                        <span className="font-bold">{m.name}</span> <span className="text-slate-500">({m.relation}) · AED {m.monthlyLimitAed}/mo</span>
                      </div>
                      <button type="button" onClick={async () => { await fetch(`/api/driver/family/${m.id}`, { method: 'DELETE' }); loadAll(); }} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
