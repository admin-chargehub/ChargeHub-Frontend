/**
 * Thin fetch wrapper around the ChargeHub API.
 *
 * Request and response shapes come from `schema.d.ts`, which is generated from
 * the backend's OpenAPI document (`npm run gen:api`). Nothing here hand-declares
 * a field name — that is deliberate. The worst defect in the 2016 prototype was
 * a silent client/server contract mismatch (firmware sent `?type=`, PHP read
 * `msgType`), dead for nine years because nothing checked. Generating the client
 * types from the server's own schema makes that class of bug a compile error.
 */

import type { components } from "./schema";

export type UserOut = components["schemas"]["UserOut"];
export type TokenResponse = components["schemas"]["TokenResponse"];
export type StationOut = components["schemas"]["StationOut"];
export type StationDetailOut = components["schemas"]["StationDetailOut"];
export type OutletOut = components["schemas"]["OutletOut"];
export type AvailabilityQuery = components["schemas"]["AvailabilityQuery"];
export type AvailabilityResponse = components["schemas"]["AvailabilityResponse"];
export type OutletStatus = components["schemas"]["OutletStatus"];
export type PlanOut = components["schemas"]["PlanOut"];
export type BookingOut = components["schemas"]["BookingOut"];
export type BookingCreate = components["schemas"]["BookingCreate"];
export type BookingStatus = components["schemas"]["BookingStatus"];
export type SessionOut = components["schemas"]["SessionOut"];
export type SessionStatus = components["schemas"]["SessionStatus"];

// Operator console. Same generated source as everything above — the console
// gets no hand-written field names of its own.
export type DashboardOut = components["schemas"]["DashboardOut"];
export type OpsStationOut = components["schemas"]["OpsStationOut"];
export type OpsStationDetailOut = components["schemas"]["OpsStationDetailOut"];
export type OpsOutletOut = components["schemas"]["OpsOutletOut"];
export type OpsSessionOut = components["schemas"]["OpsSessionOut"];
export type OutletStatusIn = components["schemas"]["OutletStatusIn"];
export type ReportOut = components["schemas"]["ReportOut"];
export type AuditEventOut = components["schemas"]["AuditEventOut"];
export type TelemetryOut = components["schemas"]["TelemetryOut"];
export type PowerSource = components["schemas"]["PowerSource"];
export type WalkInIn = components["schemas"]["WalkInIn"];
export type WalkInOut = components["schemas"]["WalkInOut"];
export type LookupOut = components["schemas"]["LookupOut"];
export type PaymentMethod = components["schemas"]["PaymentMethod"];
export type WhoAmIOut = components["schemas"]["WhoAmIOut"];
export type AlertOut = components["schemas"]["AlertOut"];
export type StationCreateIn = components["schemas"]["StationCreateIn"];
export type StationUpdateIn = components["schemas"]["StationUpdateIn"];
export type OutletsAddIn = components["schemas"]["OutletsAddIn"];
export type OutletUpdateIn = components["schemas"]["OutletUpdateIn"];
export type PlanAdminOut = components["schemas"]["PlanAdminOut"];
export type PlanIn = components["schemas"]["PlanIn"];
export type PlanUpdateIn = components["schemas"]["PlanUpdateIn"];
export type WalletSummaryOut = components["schemas"]["WalletSummaryOut"];
export type WalletTxOut = components["schemas"]["WalletTxOut"];
export type WalletEntryOut = components["schemas"]["WalletEntryOut"];
export type PayoutIn = components["schemas"]["PayoutIn"];
export type DepositIn = components["schemas"]["DepositIn"];
export type AdjustmentIn = components["schemas"]["AdjustmentIn"];
export type PayoutDecisionIn = components["schemas"]["PayoutDecisionIn"];
export type CustomerOut = components["schemas"]["CustomerOut"];
export type CustomerDetailOut = components["schemas"]["CustomerDetailOut"];
export type UserRole = components["schemas"]["UserRole"];
export type ForgotPasswordResponse = components["schemas"]["ForgotPasswordResponse"];

const BASE = import.meta.env.VITE_API_URL ?? "";
const TOKEN_KEY = "chargehub.token";

/** Fallback when both storages are blocked, so a session still works for the tab's life. */
let memoryToken: string | null = null;

/**
 * The token lives in localStorage when "Remember me" was ticked and in
 * sessionStorage otherwise, so an unticked sign-in on a shared kiosk laptop
 * ends when the browser closes. Reads check both.
 */
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setToken(token: string | null, remember = true): void {
  memoryToken = token;
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (token !== null) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    /* private mode / blocked storage — session stays in memory only */
  }
}

/** Whether the current token was stored to outlive the browser session. */
export function tokenIsRemembered(): boolean {
  try {
    return localStorage.getItem(TOKEN_KEY) !== null;
  } catch {
    return false;
  }
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  }
  const out = q.toString();
  return out ? `?${out}` : "";
}

export const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined) headers.set("Content-Type", "application/json");

  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${BASE}/api/v1${path}`, { ...init, headers });

  // A refused sign-in is also a 401, but it says why and expires nothing.
  if (res.status === 401 && path !== "/auth/login") {
    setToken(null);
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      // FastAPI returns `detail` as a string, or an array for 422s.
      if (typeof body?.detail === "string") detail = body.detail;
      else if (Array.isArray(body?.detail) && body.detail[0]?.msg) detail = body.detail[0].msg;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/**
 * Fetch an authenticated file and hand it to the browser as a download.
 * A plain <a href> cannot carry the bearer token.
 */
export async function download(path: string, fallbackName: string): Promise<void> {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}/api/v1${path}`, { headers });
  if (!res.ok) throw new ApiError(res.status, `Download failed (${res.status})`);
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  register: (body: components["schemas"]["RegisterRequest"]) =>
    request<TokenResponse>("/auth/register", { method: "POST", body: JSON.stringify(body) }),

  login: (body: components["schemas"]["LoginRequest"]) =>
    request<TokenResponse>("/auth/login", { method: "POST", body: JSON.stringify(body) }),

  me: () => request<UserOut>("/auth/me"),

  /** Headings and banners published from the portal's Screen Manager. */
  content: () => request<components["schemas"]["PublicContentOut"][]>("/content"),

  updateMe: (body: components["schemas"]["UpdateProfileRequest"]) =>
    request<UserOut>("/auth/me", { method: "PATCH", ...json(body) }),

  changePassword: (current_password: string, new_password: string) =>
    request<TokenResponse>("/auth/change-password", {
      method: "POST",
      ...json({ current_password, new_password }),
    }),

  forgotPassword: (email: string) =>
    request<ForgotPasswordResponse>("/auth/forgot-password", {
      method: "POST",
      ...json({ email }),
    }),

  resetPassword: (token: string, new_password: string) =>
    request<components["schemas"]["ResetPasswordResponse"]>("/auth/reset-password", {
      method: "POST",
      ...json({ token, new_password }),
    }),

  listStations: () => request<StationOut[]>("/stations"),

  getStation: (id: string) => request<StationDetailOut>(`/stations/${id}`),

  listPlans: () => request<PlanOut[]>("/plans"),

  /**
   * Hold an outlet. `idempotencyKey` travels as a header so a double-tap on a
   * flaky connection returns the same booking instead of creating a second one.
   */
  createBooking: (body: BookingCreate, idempotencyKey: string) =>
    request<BookingOut>("/bookings", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Idempotency-Key": idempotencyKey },
    }),

  listBookings: () => request<BookingOut[]>("/bookings"),

  getBooking: (id: string) => request<BookingOut>(`/bookings/${id}`),

  /** Returns the booking with its access code — the one response that carries it. */
  payBooking: (id: string) =>
    request<BookingOut>(`/bookings/${id}/pay`, { method: "POST" }),

  /**
   * Present an access code at a hub. This is the station's endpoint — the code
   * is the credential, so it takes no bearer token. Called from the app only
   * because there is no keypad yet.
   */
  redeemCode: (stationSlug: string, code: string) =>
    request<SessionOut>("/sessions/redeem", {
      method: "POST",
      body: JSON.stringify({ station_slug: stationSlug, code }),
    }),

  getSession: (id: string) => request<SessionOut>(`/sessions/${id}`),

  activeSession: () => request<SessionOut | null>("/sessions/active"),

  endSession: (id: string) =>
    request<SessionOut>(`/sessions/${id}/end`, { method: "POST" }),

  checkAvailability: (id: string, body: AvailabilityQuery) =>
    request<AvailabilityResponse>(`/stations/${id}/availability`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // ---------------------------------------------------------------- ops ---
  // Every one of these 403s for a customer token. The console guards its
  // routes too, but the server is what actually enforces it.

  opsDashboard: () => request<DashboardOut>("/ops/dashboard"),

  opsStations: () => request<OpsStationOut[]>("/ops/stations"),

  opsStation: (id: string) => request<OpsStationDetailOut>(`/ops/stations/${id}`),

  opsSetOutlet: (id: string, body: OutletStatusIn) =>
    request<OpsOutletOut>(`/ops/outlets/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  opsSessions: (
    params: {
      stationId?: string;
      activeOnly?: boolean;
      status?: "active" | "completed";
      q?: string;
      limit?: number;
    } = {},
  ) =>
    request<OpsSessionOut[]>(
      `/ops/sessions${qs({
        station_id: params.stationId,
        active_only: params.activeOnly || undefined,
        status: params.status,
        q: params.q,
        limit: params.limit,
      })}`,
    ),

  opsSession: (id: string) => request<OpsSessionOut>(`/ops/sessions/${id}`),

  opsEndSession: (id: string) =>
    request<OpsSessionOut>(`/ops/sessions/${id}/end`, { method: "POST" }),

  opsReports: (days: number, until?: string) =>
    request<ReportOut>(`/ops/reports${qs({ days, until })}`),

  opsExportReport: (days: number, until?: string) =>
    download(`/ops/reports/export.csv${qs({ days, until })}`, "chargehub-report.csv"),

  opsAudit: (action?: string) =>
    request<AuditEventOut[]>(`/ops/audit${qs({ action, limit: 100 })}`),

  /** Book and take payment for someone standing at the counter. */
  opsWalkIn: (body: WalkInIn) =>
    request<WalkInOut>("/ops/bookings", { method: "POST", body: JSON.stringify(body) }),

  opsExtendSession: (id: string, minutes: number, reason?: string) =>
    request<OpsSessionOut>(`/ops/sessions/${id}/extend`, {
      method: "POST",
      body: JSON.stringify({ minutes, reason: reason || null }),
    }),

  opsRefund: (bookingId: string, kobo: number, reason: string) =>
    request<{ booking_id: string; refund_kobo: number; amount_kobo: number }>(
      `/ops/bookings/${bookingId}/refund`,
      { method: "POST", body: JSON.stringify({ kobo, reason }) },
    ),

  opsSetStationActive: (id: string, isActive: boolean, reason?: string) =>
    request<OpsStationOut>(`/ops/stations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive, reason: reason || null }),
    }),

  /** Resolve a PIN someone is holding at the counter. null when unknown. */
  opsLookup: (code: string) =>
    request<LookupOut | null>(`/ops/lookup?code=${encodeURIComponent(code)}`),

  // -------------------------------------------------------------- admin ---

  opsWhoami: () => request<WhoAmIOut>("/ops/whoami"),

  opsAlerts: () => request<AlertOut[]>("/ops/alerts"),

  opsCreateStation: (body: StationCreateIn) =>
    request<OpsStationDetailOut>("/ops/stations", { method: "POST", ...json(body) }),

  opsUpdateStation: (id: string, body: StationUpdateIn) =>
    request<OpsStationDetailOut>(`/ops/stations/${id}`, { method: "PUT", ...json(body) }),

  opsAddOutlets: (stationId: string, body: OutletsAddIn) =>
    request<OpsStationDetailOut>(`/ops/stations/${stationId}/outlets`, {
      method: "POST",
      ...json(body),
    }),

  opsUpdateOutlet: (id: string, body: OutletUpdateIn) =>
    request<OpsOutletOut>(`/ops/outlets/${id}`, { method: "PUT", ...json(body) }),

  opsRemoveOutlet: (id: string) => request<void>(`/ops/outlets/${id}`, { method: "DELETE" }),

  opsPlans: () => request<PlanAdminOut[]>("/ops/plans"),

  opsCreatePlan: (body: PlanIn) =>
    request<PlanAdminOut>("/ops/plans", { method: "POST", ...json(body) }),

  opsUpdatePlan: (id: string, body: PlanUpdateIn) =>
    request<PlanAdminOut>(`/ops/plans/${id}`, { method: "PATCH", ...json(body) }),


  opsWallet: () => request<WalletSummaryOut>("/ops/wallet"),

  opsWalletTransactions: (kind?: string, limit = 50) =>
    request<WalletTxOut[]>(`/ops/wallet/transactions${qs({ kind, limit })}`),

  opsWalletEntry: (id: string) => request<WalletEntryOut>(`/ops/wallet/entries/${id}`),

  opsRequestPayout: (body: PayoutIn) =>
    request<WalletEntryOut>("/ops/wallet/payouts", { method: "POST", ...json(body) }),

  opsDecidePayout: (id: string, body: PayoutDecisionIn) =>
    request<WalletEntryOut>(`/ops/wallet/payouts/${id}/decision`, {
      method: "POST",
      ...json(body),
    }),

  opsRecordDeposit: (body: DepositIn) =>
    request<WalletEntryOut>("/ops/wallet/deposits", { method: "POST", ...json(body) }),

  opsRecordAdjustment: (body: AdjustmentIn) =>
    request<WalletEntryOut>("/ops/wallet/adjustments", { method: "POST", ...json(body) }),

  opsCustomers: (q?: string) =>
    request<CustomerOut[]>(`/ops/customers${qs({ q, limit: 100 })}`),

  opsCustomer: (id: string) => request<CustomerDetailOut>(`/ops/customers/${id}`),

  opsUpdateCustomer: (id: string, isActive: boolean, reason?: string) =>
    request<CustomerDetailOut>(`/ops/customers/${id}`, {
      method: "PATCH",
      ...json({ is_active: isActive, reason: reason || null }),
    }),
};
