import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { homeFor, isOperator } from "@/auth/home";
import { MobileShell, TabbedShell } from "@/components/MobileShell";
import SplashScreen from "@/components/SplashScreen";
import {
  AdminLoginPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from "@/ops/AdminAuthPages";
import OpsAuditPage from "@/ops/OpsAuditPage";
import OpsCounterPage from "@/ops/OpsCounterPage";
import OpsCustomersPage, { OpsCustomerDetailPage } from "@/ops/OpsCustomersPage";
import OpsDashboardPage from "@/ops/OpsDashboardPage";
import OpsLookupPage from "@/ops/OpsLookupPage";
import OpsPlansPage from "@/ops/OpsPlansPage";
import OpsReportsPage from "@/ops/OpsReportsPage";
import OpsSessionDetailPage from "@/ops/OpsSessionDetailPage";
import OpsSessionsPage from "@/ops/OpsSessionsPage";
import OpsSettingsPage from "@/ops/OpsSettingsPage";
import OpsShell from "@/ops/OpsShell";
import OpsStationDetailPage from "@/ops/OpsStationDetailPage";
import OpsStationFormPage from "@/ops/OpsStationFormPage";
import OpsStationsPage from "@/ops/OpsStationsPage";
import OpsWalletPage from "@/ops/OpsWalletPage";
import ActiveSessionPage from "@/pages/ActiveSessionPage";
import BookingConfirmedPage from "@/pages/BookingConfirmedPage";
import BookingsPage from "@/pages/BookingsPage";
import ConfirmBookingPage from "@/pages/ConfirmBookingPage";
import HomePage from "@/pages/HomePage";
import HubDetailPage from "@/pages/HubDetailPage";
import LoginPage from "@/pages/LoginPage";
import OnboardingPage from "@/pages/OnboardingPage";
import ProfilePage from "@/pages/ProfilePage";
import SessionEndedPage from "@/pages/SessionEndedPage";
import WalletPage from "@/pages/WalletPage";

// Split out: customers on mobile data never download the portal.
const SuperPortal = lazy(() => import("@/super/SuperPortal"));
const SuperLoginPage = lazy(() =>
  import("@/super/SuperAuth").then((m) => ({ default: m.SuperLoginPage })),
);

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  // Splash is this state, not a route — see components/SplashScreen.tsx.
  if (loading) return <SplashScreen />;
  if (!user) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

/**
 * Role gate for the admin console.
 *
 * Convenience only — every /ops endpoint enforces the same rule server-side,
 * and must, because hiding a route hides nothing from anyone with a token and
 * curl. This exists so a customer who follows a link sees their own app
 * instead of a wall of failed requests.
 */
function RequireOperator({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <SplashScreen />;
  if (!user) return <Navigate to="/ops/login" replace />;
  if (!isOperator(user)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** An unknown path goes wherever this user belongs, not always the app. */
function NotFound() {
  const { user, loading } = useAuth();
  if (loading) return <SplashScreen />;
  return <Navigate to={homeFor(user)} replace />;
}

export default function App() {
  return (
    <Routes>
      {/* Public. Phone column, no tab bar. */}
      <Route element={<MobileShell />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Route>

      {/* Admin sign-in — its own design, outside both shells. */}
      <Route path="/ops/login" element={<AdminLoginPage />} />
      <Route path="/ops/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/ops/reset-password" element={<ResetPasswordPage />} />

      {/* The four top-level destinations. */}
      <Route
        element={
          <RequireAuth>
            <TabbedShell />
          </RequireAuth>
        }
      >
        <Route path="/" element={<HomePage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      {/* Booking funnel. No tab bar: wandering off mid-checkout would leave a
          pending booking holding an outlet. */}
      <Route
        element={
          <RequireAuth>
            <MobileShell />
          </RequireAuth>
        }
      >
        <Route path="/hubs/:stationId" element={<HubDetailPage />} />
        <Route path="/book/confirm" element={<ConfirmBookingPage />} />
        <Route path="/bookings/:bookingId/confirmed" element={<BookingConfirmedPage />} />
        <Route path="/sessions/:sessionId" element={<ActiveSessionPage />} />
        <Route path="/sessions/:sessionId/ended" element={<SessionEndedPage />} />
      </Route>

      {/* Admin console. Its own shell: different navigation, different
          density, and actions that cut mains power to a socket. */}
      <Route
        path="/ops"
        element={
          <RequireOperator>
            <OpsShell />
          </RequireOperator>
        }
      >
        <Route index element={<OpsDashboardPage />} />
        <Route path="stations" element={<OpsStationsPage />} />
        <Route path="stations/new" element={<OpsStationFormPage />} />
        <Route path="stations/:stationId" element={<OpsStationDetailPage />} />
        <Route path="stations/:stationId/edit" element={<OpsStationFormPage />} />
        <Route path="sessions" element={<OpsSessionsPage />} />
        <Route path="sessions/:sessionId" element={<OpsSessionDetailPage />} />
        <Route path="wallet" element={<OpsWalletPage />} />
        <Route path="reports" element={<OpsReportsPage />} />
        <Route path="counter" element={<OpsCounterPage />} />
        <Route path="lookup" element={<OpsLookupPage />} />
        <Route path="customers" element={<OpsCustomersPage />} />
        <Route path="customers/:customerId" element={<OpsCustomerDetailPage />} />
        <Route path="team" element={<Navigate to="/super/team" replace />} />
        <Route path="plans" element={<OpsPlansPage />} />
        <Route path="audit" element={<OpsAuditPage />} />
        <Route path="settings" element={<OpsSettingsPage />} />
      </Route>

      {/* Super Admin portal. Guards itself: sign-in, MFA, then role. */}
      <Route
        path="/super/login"
        element={
          <Suspense fallback={<SplashScreen />}>
            <SuperLoginPage />
          </Suspense>
        }
      />
      <Route
        path="/super/*"
        element={
          <Suspense fallback={<SplashScreen />}>
            <SuperPortal />
          </Suspense>
        }
      />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
