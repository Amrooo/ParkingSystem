import type { DriverBootstrapPayload, DriverReceipt, DriverVehicle } from '../types/parkingHub';

// Optional hosted API origin when packaged in Capacitor for iOS / Android; empty uses same-origin on Web PWA.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function driverApiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(driverApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchDriverState(driverId?: string): Promise<DriverBootstrapPayload> {
  const q = driverId ? `?driverId=${encodeURIComponent(driverId)}` : '';
  return requestJson<DriverBootstrapPayload>(`/api/driver/state${q}`);
}

export function updateDriverAuth(payload: {
  mode?: 'uae_pass' | 'mobile_otp' | 'preferences' | 'switch_driver';
  driverId?: string;
  phone?: string;
  fullName?: string;
  smsAlertsEnabled?: boolean;
  autoRenewEnabled?: boolean;
}): Promise<{ ok: boolean; driver: DriverBootstrapPayload }> {
  return requestJson('/api/driver/auth', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function sendCustomerSmsOtp(payload: {
  phone: string;
  driverId?: string;
}): Promise<{
  ok: boolean;
  normalizedPhone: string;
  maskedPhone: string;
  expiresInSec: number;
  smsCode: string;
}> {
  return requestJson('/api/driver/auth/send-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyCustomerSmsOtp(payload: {
  phone: string;
  otp: string;
  driverId?: string;
}): Promise<{ ok: boolean; driver: DriverBootstrapPayload }> {
  return requestJson('/api/driver/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function bookParkingSession(payload: {
  driverId?: string;
  plate: string;
  zoneId: string;
  spaceId?: string;
  durationMinutes: number;
  tariffMode: 'peak' | 'off_peak';
  bookingMode?: 'now' | 'advance';
  scheduledStartAt?: string;
  paymentMethod: DriverReceipt['paymentMethod'];
  cardNumber?: string;
  otpCode?: string;
}): Promise<{ ok: boolean; receipt: DriverReceipt; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/book', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function extendParkingSession(payload: {
  driverId?: string;
  plate: string;
  addMinutes: number;
  paymentMethod: DriverReceipt['paymentMethod'];
}): Promise<{ ok: boolean; receipt: DriverReceipt; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/extend', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function stopParkingSession(payload: {
  driverId?: string;
  plate: string;
}): Promise<{ ok: boolean; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/stop', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function payCitationFine(payload: {
  driverId?: string;
  caseId: string;
  paymentMethod: DriverReceipt['paymentMethod'];
  cardNumber?: string;
  otpCode?: string;
  idempotencyKey?: string;
}): Promise<{ ok: boolean; receipt: DriverReceipt; idempotentReplay?: boolean; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/pay-fine', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function upsertDriverVehicle(payload: {
  driverId?: string;
  emirate: DriverVehicle['emirate'];
  plateCode: string;
  plateNumber: string;
  model: string;
  vehicleType?: string;
  color: string;
  category: DriverVehicle['category'];
  isDefault?: boolean;
}): Promise<{ ok: boolean; vehicle: DriverVehicle; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/vehicles/upsert', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteDriverVehicle(
  plate: string,
  driverId?: string
): Promise<{ ok: boolean; driverState: DriverBootstrapPayload }> {
  const q = driverId ? `?driverId=${encodeURIComponent(driverId)}` : '';
  return requestJson(`/api/driver/vehicles/${encodeURIComponent(plate)}${q}`, {
    method: 'DELETE',
  });
}

export function topUpDriverWallet(payload: {
  driverId?: string;
  amountAed: number;
  paymentMethod: DriverReceipt['paymentMethod'];
}): Promise<{ ok: boolean; receipt: DriverReceipt; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/wallet/topup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function disputeCitationFine(payload: {
  driverId?: string;
  caseId: string;
  reason: string;
  attachments?: Array<{ name: string; dataUrl: string }>;
}): Promise<{ ok: boolean; appealRef?: string; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/dispute-fine', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function purchaseDriverPermit(payload: {
  driverId?: string;
  plate: string;
  permitType: 'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit';
  applicantResidency?: 'citizen' | 'resident';
  zoneId: string;
  days?: number;
  paymentMethod: DriverReceipt['paymentMethod'];
  attachments?: Array<{ name: string; dataUrl: string }>;
}): Promise<{
  ok: boolean;
  permit: { id?: string; referenceId?: string; status: string };
  receipt: DriverReceipt;
  driverState: DriverBootstrapPayload;
}> {
  return requestJson('/api/driver/permits/purchase', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resubmitDriverPermit(payload: {
  driverId?: string;
  permitId: string;
  note?: string;
  attachments?: Array<{ name: string; dataUrl: string }>;
}): Promise<{ ok: boolean; permit: { id?: string; referenceId?: string; status: string }; driverState: DriverBootstrapPayload }> {
  return requestJson(`/api/driver/permits/${encodeURIComponent(payload.permitId)}/resubmit`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleDriverPermitAutoRenew(payload: {
  driverId?: string;
  plate: string;
  permitType?: string;
  autoRenew: boolean;
}): Promise<{ ok: boolean; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/permits/auto-renew', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateWalletAutoTopUp(payload: {
  driverId?: string;
  enabled: boolean;
  thresholdAed: number;
  amountAed: number;
}): Promise<{ ok: boolean; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/wallet/auto-topup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function reportIllegalParking(payload: {
  driverId?: string;
  zoneId: string;
  plate: string;
  reason: string;
  notes?: string;
  photoDataUrl?: string;
}): Promise<{ ok: boolean; incident: { id: string }; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/report-illegal-parking', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function applyTollExemption(payload: {
  driverId?: string;
  plate: string;
  category: 'POD' | 'EV' | 'Senior Citizen' | 'Resident';
}): Promise<{ ok: boolean; driverState: DriverBootstrapPayload }> {
  return requestJson('/api/driver/toll-exemptions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitSupportTicket(payload: {
  driverId?: string;
  topic: string;
  message: string;
  plate?: string;
}): Promise<{ ok: boolean; ticketId: string }> {
  return requestJson('/api/driver/support-ticket', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

