import { useEffect } from "react";
import type { ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  ClientOnly,
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { HelmetProvider } from "react-helmet-async";
import appCss from "../styles.css?url";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { ThemeProvider } from "@/components/ThemeProvider";
import { installJsPdfGrayscale } from "@/utils/jsPdfGrayscalePatch";
import { installPrintInterceptor } from "@/lib/printInterceptor";
import { installPdfPrintStamp } from "@/utils/pdfPrintStamp";
import SamplingOrderAlert from "@/components/quality/SamplingOrderAlert";
import RouteMetadata from "@/components/RouteMetadata";
import { Toaster } from "@/components/ui/toaster";
import PrintIntentDialog from "@/components/print/PrintIntentDialog";
import { Toaster as Sonner } from "@/components/ui/sonner";
import OfflineIndicator from "@/components/offline/OfflineIndicator";
import { startQueueAutoSync } from "@/lib/offline/queue";
import MarqueeBanner from "@/components/announcements/MarqueeBanner";
import EbolaPrecautionPopup from "@/components/health/EbolaPrecautionPopup";
import { TooltipProvider } from "@/components/ui/tooltip";
import GlobalHighlightBridge from "@/components/GlobalHighlightBridge";
import { PriceProvider } from "@/contexts/PriceContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { LeaveEnforcementProvider } from "@/contexts/LeaveEnforcementContext";
import { CallProvider } from "@/contexts/CallContext";
import { GroupCallProvider } from "@/contexts/GroupCallContext";
import GroupCallDialog from "@/components/calls/GroupCallDialog";
import IncomingGroupCallToast from "@/components/calls/IncomingGroupCallToast";
import MissedGroupCallsBanner from "@/components/calls/MissedGroupCallsBanner";
import ScheduledMeetingPrompt from "@/components/calls/ScheduledMeetingPrompt";
import NotFound from "@/pages/NotFound";
import V2WalletDock from "@/components/v2/V2WalletDock";
import GrnPairingListener from "@/components/finance/GrnPairingListener";
import { DailyReportReminder } from "@/components/reports/DailyReportReminder";
import { MonthlyReportReminder } from "@/components/reports/MonthlyReportReminder";
import { GlobalActivityTracker } from "@/components/GlobalActivityTracker";
import { ITReadOnlyEnforcer } from "@/components/ITReadOnlyEnforcer";
import { TraineeEnforcer } from "@/components/trainee/TraineeEnforcer";
import { TraineeMasker } from "@/components/trainee/TraineeMasker";
import { TraineeTour } from "@/components/trainee/TraineeTour";
import { NonTraineeOnly } from "@/components/trainee/NonTraineeOnly";
import { ITReadOnlyBanner } from "@/components/ITReadOnlyBanner";
import { OvertimeNotification } from "@/components/OvertimeNotification";
import MaintenanceGuard from "@/components/MaintenanceGuard";
import LocationPermissionGate from "@/components/LocationPermissionGate";
import BankDetailsPrompt from "@/components/BankDetailsPrompt";
import OnboardingGate from "@/components/OnboardingGate";
import BirthdayNotification from "@/components/BirthdayNotification";
import BirthdaySplash from "@/components/BirthdaySplash";
import SeasonalCelebration from "@/components/SeasonalCelebration";
import ContractRenewalGate from "@/components/ContractRenewalGate";
import MeetingRewardsTeaserPopup from "@/components/MeetingRewardsTeaserPopup";
import OffSeasonDirectivePopup from "@/components/OffSeasonDirectivePopup";
import ChristmasGiftCardPopup from "@/components/ChristmasGiftCardPopup";
import SeasonalAdvisoryModal from "@/components/SeasonalAdvisoryModal";
import { useInactivityTimer } from "@/hooks/useInactivityTimer";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import GlobalErrorCaptureInitializer from "@/components/GlobalErrorCaptureInitializer";
import AdminWithdrawalPinPrompt from "@/components/AdminWithdrawalPinPrompt";

// ported from main.tsx
// Browser-only setup that must run before the first screen renders: grey-scale PDFs,
// the print verification stamp, and the "print now or queue it?" prompt.
if (typeof window !== "undefined") {
  installJsPdfGrayscale();
  installPdfPrintStamp();
  installPrintInterceptor();
}

// QR-code / public employee links must always resolve on the canonical public domain.
// Runs as an inline head script so old QR codes pointing at preview hosts are bounced
// before the app loads.
const CANONICAL_EMPLOYEE_REDIRECT = `(function(){try{var h=window.location.hostname;var p=window.location.pathname;if(p.indexOf('/employee/')!==0)return;var CANON='greatpearlcoffeesystem.site';if(h===CANON||h==='www.'+CANON)return;window.location.replace('https://'+CANON+p+window.location.search+window.location.hash);}catch(e){}})();`;

const SITE_TITLE = "Great Agro Coffee — Ugandan Coffee";
const SITE_DESCRIPTION =
  "Great Agro Coffee sources, processes and exports Ugandan Arabica and Robusta coffee from Kasese, with quality analysis and coffee traceability.";
const OG_IMAGE = "https://great-pearl-traceability-system.lovable.app/og-image.jpg";

function OfflineSyncBoot() {
  useEffect(() => startQueueAutoSync(), []);
  return null;
}

const InactivityTimerInitializer = () => {
  useInactivityTimer();
  useKeyboardShortcuts();
  return null;
};

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: SITE_TITLE },
      { name: "description", content: SITE_DESCRIPTION },
      { name: "author", content: "YEDA Coffee Company Limited" },
      { name: "google-site-verification", content: "iZZ9q6T0p_hCVaQ5_Ar0fqeU4r2UXsW6yQ2UeWgTqeI" },
      { property: "og:title", content: SITE_TITLE },
      { property: "og:description", content: SITE_DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://great-pearl-traceability-system.lovable.app/" },
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: SITE_TITLE },
      { name: "twitter:description", content: SITE_DESCRIPTION },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "theme-color", content: "#15803d" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Great Agro" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icon-192.png" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png" },
      { rel: "icon", type: "image/png", sizes: "512x512", href: "/icon-512.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Fira+Sans:wght@300;400;500;600;700&display=swap",
      },
    ],
    scripts: [{ children: CANONICAL_EMPLOYEE_REDIRECT }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// The whole workspace renders in the browser only, exactly as it did before the move to
// TanStack Start: sign-in state, location checks and offline queues all need the browser.
function RootComponent() {
  return (
    <ClientOnly fallback={null}>
      <AppProviders />
    </ClientOnly>
  );
}

function AppProviders() {
  const { queryClient } = Route.useRouteContext();

  return (
    <ThemeProvider defaultTheme="light" storageKey="vite-ui-theme">
    <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LeaveEnforcementProvider>
        <GlobalErrorCaptureInitializer />
        <PriceProvider>
          <TooltipProvider>
          <GroupCallProvider>
          <CallProvider>
            <Toaster />
            <SamplingOrderAlert />
            <Sonner />
            <PrintIntentDialog />
            <GroupCallDialog />
            <IncomingGroupCallToast />
            <MissedGroupCallsBanner />
            <ScheduledMeetingPrompt />
              <RouteMetadata />
              <InactivityTimerInitializer />
              <OfflineSyncBoot />
              <OfflineIndicator />
              <MaintenanceGuard>
              <LocationPermissionGate>
              <GlobalActivityTracker />
              <SeasonalCelebration />
              <ITReadOnlyEnforcer />
              {/* Trainee (intern) accounts: view-only guard, figure masking, guided tour */}
              <TraineeEnforcer />
              <TraineeMasker />
              <TraineeTour />
              {/* Global notifications and reminders (hidden for trainees) */}
              <NonTraineeOnly>
                <OvertimeNotification />
                <DailyReportReminder />
                <MonthlyReportReminder />
                {/* Profile completion paused: staff update details in their settings */}
                {/* New staff: first sign-in details, then guided lessons after approval */}
                <OnboardingGate />
                <BankDetailsPrompt />
                <BirthdaySplash />
                <BirthdayNotification />
                <ContractRenewalGate />
                <MeetingRewardsTeaserPopup />
                <OffSeasonDirectivePopup />
                <ChristmasGiftCardPopup />
                <SeasonalAdvisoryModal />
              </NonTraineeOnly>
              <MarqueeBanner />
              <div className="px-4 pt-2"><ITReadOnlyBanner /></div>
              <GlobalHighlightBridge />
              <NonTraineeOnly>
                <V2WalletDock />
                <GrnPairingListener />
              </NonTraineeOnly>
              <Outlet />
              <AdminWithdrawalPinPrompt />
              <EbolaPrecautionPopup />
              </LocationPermissionGate>
              </MaintenanceGuard>
          </CallProvider>
          </GroupCallProvider>
          </TooltipProvider>
        </PriceProvider>
        </LeaveEnforcementProvider>
      </AuthProvider>
    </QueryClientProvider>
    </HelmetProvider>
    </ThemeProvider>
  );
}

function RootErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our side. You can try again or go back to the home page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
          <a href="/" className="rounded-md border border-border px-4 py-2 text-sm font-medium">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}
