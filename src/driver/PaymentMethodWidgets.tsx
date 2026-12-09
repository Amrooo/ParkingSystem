import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import type { DriverReceipt } from '../types/parkingHub';

/** Crisp brand-styled vector icon badge for each Customer payment method */
export function PaymentMethodIcon({
  method,
  className = 'w-9 h-6',
}: {
  method: DriverReceipt['paymentMethod'] | string;
  className?: string;
}) {
  const lower = method.toLowerCase();

  if (lower.includes('apple')) {
    return (
      <svg viewBox="0 0 44 28" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="28" rx="6" fill="#0F172A" />
        <path
          d="M15.7 10.6c.5-.6.9-1.5.8-2.4-.8 0-1.7.5-2.2 1.2-.5.5-.9 1.4-.8 2.3.9.1 1.7-.4 2.2-1.1zm.8 1.3c-1.2-.1-2.3.7-2.9.7-.6 0-1.5-.7-2.5-.6-1.3 0-2.5.7-3.1 1.9-1.3 2.3-.3 5.7.9 7.6.6.9 1.4 1.9 2.4 1.9.9 0 1.3-.6 2.4-.6s1.4.6 2.4.6c1 0 1.7-.9 2.3-1.8.7-1 1-2 1-2.1 0 0-2-.8-2-3 0-1.9 1.5-2.8 1.6-2.8-.9-1.3-2.2-1.7-2.5-1.8z"
          fill="#FFFFFF"
        />
        <text x="23" y="18.5" fill="#FFFFFF" fontSize="9" fontWeight="700" fontFamily="system-ui, sans-serif">
          Pay
        </text>
      </svg>
    );
  }

  if (lower.includes('google')) {
    return (
      <svg viewBox="0 0 44 28" fill="none" className={className} aria-hidden="true">
        <rect x="0.5" y="0.5" width="43" height="27" rx="5.5" fill="#FFFFFF" stroke="#CBD5E1" />
        <path
          d="M17.4 14.2c0-.4 0-.8-.1-1.1h-4.7v2.1h2.7c-.1.6-.5 1.2-1.1 1.5v1.3h1.7c1-.9 1.5-2.3 1.5-3.8z"
          fill="#4285F4"
        />
        <path
          d="M12.6 19.1c1.3 0 2.5-.4 3.3-1.2l-1.7-1.3c-.4.3-1 .5-1.6.5-1.3 0-2.3-.8-2.7-2H8.2v1.3c.8 1.6 2.5 2.7 4.4 2.7z"
          fill="#34A853"
        />
        <path
          d="M9.9 15.1c-.2-.6-.2-1.3 0-1.9v-1.3H8.2c-.7 1.4-.7 3.1 0 4.5l1.7-1.3z"
          fill="#FBBC05"
        />
        <path
          d="M12.6 11.2c.7 0 1.4.2 1.9.7l1.4-1.4C15 9.6 13.9 9.2 12.6 9.2c-1.9 0-3.6 1.1-4.4 2.7l1.7 1.3c.4-1.2 1.4-2 2.7-2z"
          fill="#EA4335"
        />
        <text x="21" y="18.2" fill="#334155" fontSize="9.2" fontWeight="700" fontFamily="system-ui, sans-serif">
          Pay
        </text>
      </svg>
    );
  }

  if (lower.includes('wallet')) {
    return (
      <svg viewBox="0 0 44 28" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="pm-wal" x1="0" y1="0" x2="44" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
        </defs>
        <rect width="44" height="28" rx="6" fill="url(#pm-wal)" />
        <rect x="8" y="8" width="22" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.22" />
        <rect x="26" y="12" width="10" height="6" rx="2" fill="#FFFFFF" fillOpacity="0.92" />
        <circle cx="29.5" cy="15" r="1.4" fill="#047857" />
      </svg>
    );
  }

  if (lower.includes('sms')) {
    return (
      <svg viewBox="0 0 44 28" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="pm-sms" x1="0" y1="0" x2="44" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0054A6" />
          </linearGradient>
        </defs>
        <rect width="44" height="28" rx="6" fill="url(#pm-sms)" />
        <path
          d="M11 8.5C11 7.7 11.7 7 12.5 7h19c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5H19l-4.5 3v-3h-2c-.8 0-1.5-.7-1.5-1.5v-9z"
          fill="#FFFFFF"
          fillOpacity="0.92"
        />
        <text x="15.5" y="15.5" fill="#0054A6" fontSize="6.8" fontWeight="800" fontFamily="ui-monospace, monospace">
          SMS
        </text>
      </svg>
    );
  }

  // Visa / UAE Bank Card default
  return (
    <svg viewBox="0 0 44 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pm-visa" x1="0" y1="0" x2="44" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#0F2942" />
        </linearGradient>
      </defs>
      <rect width="44" height="28" rx="6" fill="url(#pm-visa)" />
      <rect x="6" y="10" width="8" height="6" rx="1.5" fill="#FDE047" />
      <text x="18" y="18" fill="#FFFFFF" fontSize="8.5" fontWeight="800" fontStyle="italic" fontFamily="system-ui, sans-serif">
        VISA
      </text>
    </svg>
  );
}

export interface SimulatedGatewayState {
  stage: 'connecting' | 'authorizing' | 'approved';
  amountAed: number;
  method: string;
  label: string;
  authCode: string;
}

export function SimulatedPaymentGatewayOverlay({
  gateway,
  isAr,
}: {
  gateway: SimulatedGatewayState | null;
  isAr: boolean;
}) {
  return (
    <AnimatePresence>
      {gateway && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[140] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.92, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-center space-y-4"
          >
            <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {isAr ? 'بوابة الدفع الإماراتية الآمنة (محاكاة)' : 'UAE Secure Payment Gateway (Simulated)'}
              </span>
            </div>

            <div className="flex justify-center">
              {gateway.stage === 'approved' ? (
                <motion.div
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center"
                >
                  <CheckCircle2 className="w-10 h-10 text-emerald-600" />
                </motion.div>
              ) : (
                <div className="relative w-16 h-16 rounded-full bg-sky-50 dark:bg-sky-950/40 flex items-center justify-center">
                  <span className="absolute inset-0 rounded-full border-3 border-sky-500/30 border-t-[#0054A6] animate-spin" />
                  <ShieldCheck className="w-7 h-7 text-[#0054A6] dark:text-sky-400" />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                AED {gateway.amountAed.toFixed(2)}
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
                <PaymentMethodIcon method={gateway.method} className="w-7 h-5" />
                <span>{gateway.method}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                {gateway.stage === 'connecting'
                  ? isAr
                    ? 'جارٍ الاتصال ببوابة الدفع الآمنة...'
                    : 'Connecting to secure payment gateway...'
                  : gateway.stage === 'authorizing'
                    ? isAr
                      ? `جارٍ تفويض العملية (${gateway.label})...`
                      : `Authorizing transaction (${gateway.label})...`
                    : isAr
                      ? 'تمت الموافقة على الدفع بنجاح ✓'
                      : 'Payment Authorized & Approved ✓'}
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    gateway.stage === 'approved' ? 'bg-emerald-500 w-full' : gateway.stage === 'authorizing' ? 'bg-[#0054A6] w-2/3' : 'bg-sky-400 w-1/3'
                  }`}
                />
              </div>
              {gateway.stage === 'approved' && (
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                  AUTH: {gateway.authCode}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
