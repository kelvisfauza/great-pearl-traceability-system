import SamplingOrderAlert from "@/components/quality/SamplingOrderAlert";
import React, { useEffect } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import RouteMetadata from '@/components/RouteMetadata';
import { Toaster } from "@/components/ui/toaster";
import PrintIntentDialog from "@/components/print/PrintIntentDialog";
import { Toaster as Sonner } from "@/components/ui/sonner";
import OfflineIndicator from "@/components/offline/OfflineIndicator";
import { startQueueAutoSync } from "@/lib/offline/queue";
import MarqueeBanner from "@/components/announcements/MarqueeBanner";
import EbolaPrecautionPopup from "@/components/health/EbolaPrecautionPopup";

function OfflineSyncBoot() {
  useEffect(() => startQueueAutoSync(), []);
  return null;
}
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import GlobalHighlightBridge from "@/components/GlobalHighlightBridge";
import { PriceProvider } from "@/contexts/PriceContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LeaveEnforcementProvider } from "@/contexts/LeaveEnforcementContext";
import { CallProvider } from "@/contexts/CallContext";
import { GroupCallProvider } from "@/contexts/GroupCallContext";
import GroupCallDialog from "@/components/calls/GroupCallDialog";
import IncomingGroupCallToast from "@/components/calls/IncomingGroupCallToast";
import MissedGroupCallsBanner from "@/components/calls/MissedGroupCallsBanner";
import ScheduledMeetingPrompt from "@/components/calls/ScheduledMeetingPrompt";
import { useGlobalErrorHandler } from "./hooks/useGlobalErrorHandler";
import ProtectedRoute from "./components/ProtectedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Landing from "./pages/Landing";
import Careers from "./pages/Careers";
import NotFound from "./pages/NotFound";
import EmployeeProfile from "./pages/EmployeeProfile";
import GRNScanPay from "./pages/GRNScanPay";
import MobileGrnScanner from "./pages/MobileGrnScanner";
import MobileApprovalConfirm from "./pages/MobileApprovalConfirm";
import MobileQualityFormScanner from "./pages/MobileQualityFormScanner";
import MobileDispatchFormScanner from "./pages/MobileDispatchFormScanner";
import Unsubscribe from "./pages/Unsubscribe";
import OAuthConsent from "./pages/OAuthConsent";
import Procurement from "./pages/Procurement";
import ProcurementReview from "./pages/ProcurementReview";
import QualityControl from "./pages/QualityControl";
import Inventory from "./pages/Inventory";
import Store from "./pages/Store";
import SalesMarketing from "./pages/SalesMarketing";
import Finance from "./pages/Finance";
import HumanResources from "./pages/HumanResources";
import Reports from "./pages/Reports";
import OperationalReports from "./pages/OperationalReports";
import Communications from "./pages/Communications";
import ExcelLoyalty from "./pages/ExcelLoyalty";
import Settings from "./pages/Settings";
import Logistics from "./pages/Logistics";
import DataAnalyst from "./pages/DataAnalyst";
import FieldOperations from "./pages/FieldOperations";
import Processing from "./pages/Processing";
import ITDepartment from "./pages/ITDepartment";
import Milling from "./pages/Milling";
import PermissionManagement from "./pages/PermissionManagement";
import Expenses from "./pages/Expenses";
import MyExpenses from "./pages/MyExpenses";
import ApplyLeave from "./pages/ApplyLeave";
import EURDocumentationPage from "./pages/EUDRDocumentation";
import Suppliers from "./pages/Suppliers";
import Approvals from "./pages/Approvals";
import Verify from "./pages/Verify";
import CoffeeBookings from "./pages/CoffeeBookings";
import PriceDisplay from "./pages/PriceDisplay";
import IdleDocumentary from "./pages/IdleDocumentary";
import ApproveAction from "./pages/ApproveAction";
import VerifyDevice from "./pages/VerifyDevice";
import ResetPassword from "./pages/ResetPassword";
import SubmitRequest from "./pages/SubmitRequest";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import Support from "./pages/Support";
import SupportTickets from "./pages/admin/SupportTickets";

// V2 System Pages
import V2DepartmentRouter from "./components/v2/V2DepartmentRouter";
import V2WalletDock from "./components/v2/V2WalletDock";
import GrnPairingListener from "./components/finance/GrnPairingListener";
import V2CoffeeReceipts from "./pages/v2/store/CoffeeReceipts";
import V2PendingLots from "./pages/v2/quality/PendingLots";
import V2AssessLot from "./pages/v2/quality/AssessLot";
import V2QualityDepartment from "./pages/v2/quality/QualityDepartment";
import V2InventoryIndex from "./pages/v2/inventory/Index";
import V2SalesIndex from "./pages/v2/sales/Index";
import V2AdminDashboard from "./pages/v2/admin/Dashboard";
import V2FinanceDashboard from "./pages/v2/finance/Dashboard";
import V2HRDashboard from "./pages/v2/hr/Dashboard";
import V2HRSalaryAdvances from "./pages/v2/hr/SalaryAdvances";
import V2HRTimeDeductions from "./pages/v2/hr/TimeDeductions";
import V2HRLoyaltyBalances from "./pages/v2/hr/LoyaltyBalances";
import V2HRLeaveManagement from "./pages/v2/hr/LeaveManagement";
import V2HRPerDiem from "./pages/v2/hr/PerDiem";
import V2HRPayroll from "./pages/v2/hr/Payroll";
import V2HRAirtime from "./pages/v2/hr/Airtime";
import V2HRAttendance from "./pages/v2/hr/Attendance";
import V2FieldOpsDashboard from "./pages/v2/field-operations/Dashboard";
import V2AnalyticsDashboard from "./pages/v2/analytics/Dashboard";
import V2EUDRDashboard from "./pages/v2/eudr/Dashboard";
import V2LogisticsDashboard from "./pages/v2/logistics/Dashboard";
import V2ProcessingDashboard from "./pages/v2/processing/Dashboard";
import V2MillingDashboard from "./pages/v2/milling/Dashboard";
import V2ProcurementDashboard from "./pages/v2/procurement/Dashboard";
import V2ITDashboard from "./pages/v2/it/Dashboard";
import V2HRAbsenceAppeals from "./pages/v2/hr/AbsenceAppeals";
import MyDeductionsPage from "./pages/v2/MyDeductionsPage";
import PrintQueuePage from "./pages/PrintQueue";
import V3Dashboard from "./pages/v3/Dashboard";
import V3Receiving from "./pages/v3/Receiving";
import V3Suppliers from "./pages/v3/Suppliers";
import V3Quality from "./pages/v3/Quality";
import V3Store from "./pages/v3/Store";
import V3GRNs from "./pages/v3/GRNs";
import V3Production from "./pages/v3/Production";
import V3Trade from "./pages/v3/Trade";
import V3Logistics from "./pages/v3/Logistics";
import V3Export from "./pages/v3/Export";
import V3Finance from "./pages/v3/Finance";
import V3Compliance from "./pages/v3/Compliance";
import V3Admin from "./pages/v3/Admin";

import FinanceReport from "./pages/reports/FinanceReport";
import DayBookReport from "./pages/reports/DayBookReport";
import ExpensesReport from "./pages/reports/ExpensesReport";
import ReconciliationReport from "./pages/reports/ReconciliationReport";
import RiskReport from "./pages/reports/RiskReport";
import StoreReports from "./pages/reports/StoreReports";
import SalesReports from "./pages/reports/SalesReports";
import AnalyticsReport from "./pages/reports/AnalyticsReport";
import GenerateReport from "./pages/reports/GenerateReport";
import FieldOperationsReport from "./pages/reports/FieldOperationsReport";
import ComparisonReport from "./pages/reports/ComparisonReport";
import ComparisonCharts from "./pages/reports/ComparisonCharts";
import EUDRDispatchReports from "./pages/reports/EUDRDispatchReports";
import WholeBusinessReport from "./pages/reports/WholeBusinessReport";
import ExecutiveDashboard from "./pages/reports/ExecutiveDashboard";
import LoanPortfolioReport from "./pages/reports/LoanPortfolioReport";
import YoPaymentsReport from "./pages/reports/YoPaymentsReport";
import UserActivityReport from "./pages/reports/UserActivityReport";
import CoffeeAuditTrailReportPage from "./pages/reports/CoffeeAuditTrailReport";
import DocumentManager from "./pages/admin/DocumentManager";
import StoreAuditComparison from "./pages/reports/StoreAuditComparison";
import ConfidentialPLReport from "./pages/reports/ConfidentialPLReport";
import SystemSettings from "./pages/admin/SystemSettings";
import SystemTransactions from "./pages/admin/SystemTransactions";
import AdminInitiateWithdrawal from "./pages/admin/AdminInitiateWithdrawal";
import Treasury from "./pages/admin/Treasury";
import PayoutStatus from "./pages/admin/PayoutStatus";
import LunchAllowances from "./pages/admin/LunchAllowances";
import LeaveRequests from "./pages/admin/LeaveRequests";
import ExcelReports from "./pages/admin/ExcelReports";
import UserStatement from "./pages/admin/UserStatement";
import PaymentTracker from "./pages/PaymentTracker";
import BackfillTrace from "./pages/admin/BackfillTrace";
import WalletAudit from "./pages/admin/WalletAudit";
import BudgetWallet from "./pages/BudgetWallet";
import BudgetManagement from "./pages/admin/BudgetManagement";
import PointInTimeBalances from "./pages/admin/PointInTimeBalances";
import UserDailyReports from "./pages/UserDailyReports";
import WorkTasks from "./pages/WorkTasks";
import { DailyReportReminder } from "./components/reports/DailyReportReminder";
import { MonthlyReportReminder } from "./components/reports/MonthlyReportReminder";
import { GlobalActivityTracker } from "./components/GlobalActivityTracker";
import { ITReadOnlyEnforcer } from "./components/ITReadOnlyEnforcer";
import { TraineeEnforcer } from "./components/trainee/TraineeEnforcer";
import { TraineeMasker } from "./components/trainee/TraineeMasker";
import { TraineeTour } from "./components/trainee/TraineeTour";
import { NonTraineeOnly } from "./components/trainee/NonTraineeOnly";
import { ITReadOnlyBanner } from "./components/ITReadOnlyBanner";
import { OvertimeNotification } from "./components/OvertimeNotification";
import RoleNotificationHandler from "./components/RoleNotificationHandler";
import MaintenanceGuard from "./components/MaintenanceGuard";
import LocationPermissionGate from "./components/LocationPermissionGate";
import MaintenanceRecovery from "./pages/MaintenanceRecovery";
import QuickLoans from "./pages/QuickLoans";
import Vault from "./pages/Vault";
import VaultGate from "./components/vault/VaultGate";
import Overdraft from "./pages/Overdraft";
import OverdraftAdmin from "./pages/admin/OverdraftAdmin";
import OverdraftAnalytics from "./pages/admin/OverdraftAnalytics";
import LoanAppeals from "./pages/admin/LoanAppeals";
import EntraDirectory from "./pages/admin/EntraDirectory";
import ProfileCompletionModal from "./components/ProfileCompletionModal";
import BankDetailsPrompt from "./components/BankDetailsPrompt";
import BirthdayNotification from "./components/BirthdayNotification";
import BirthdaySplash from "./components/BirthdaySplash";
import ContractRenewalGate from "./components/ContractRenewalGate";
import MeetingRewardsTeaserPopup from "./components/MeetingRewardsTeaserPopup";
import OffSeasonDirectivePopup from "./components/OffSeasonDirectivePopup";
import ChristmasGiftCardPopup from "./components/ChristmasGiftCardPopup";
import PayslipAccess from "./pages/PayslipAccess";

import SeasonalAdvisoryModal from "./components/SeasonalAdvisoryModal";
import { useInactivityTimer } from './hooks/useInactivityTimer';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import GlobalErrorCaptureInitializer from './components/GlobalErrorCaptureInitializer';
import AdminWithdrawalPinPrompt from './components/AdminWithdrawalPinPrompt';
import ScanWeighBridge from './pages/ScanWeighBridge';

// Disabled: Error Handler was causing infinite loops and performance issues
// const ErrorHandlerInitializer = () => {
//   const { initializeErrorHandlers } = useGlobalErrorHandler();
//   
//   useEffect(() => {
//     initializeErrorHandlers();
//   }, []);
//   
//   return null;
// };

// Inactivity Timer Component
const InactivityTimerInitializer = () => {
  useInactivityTimer();
  useKeyboardShortcuts();
  return null;
};

// Public marketing landing page for visitors; workspace dashboard for staff.
const HomeRoute = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Landing />;
  return (
    <ProtectedRoute>
      <Index />
    </ProtectedRoute>
  );
};

const App: React.ComponentType = () => {
  const queryClient = new QueryClient();

  return (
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
            <BrowserRouter>
              <RouteMetadata />
              <InactivityTimerInitializer />
              <OfflineSyncBoot />
              <OfflineIndicator />
              <MaintenanceGuard>
              <LocationPermissionGate>
              <GlobalActivityTracker />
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
                <BankDetailsPrompt />
                <BirthdaySplash />
                <BirthdayNotification />
                <ContractRenewalGate />
                <MeetingRewardsTeaserPopup />
                <OffSeasonDirectivePopup />
                <ChristmasGiftCardPopup />
                <SeasonalAdvisoryModal />
              </NonTraineeOnly>
              
              {/* <RoleNotificationHandler /> - Disabled due to performance issues */}
              
              <MarqueeBanner />
              <div className="px-4 pt-2"><ITReadOnlyBanner /></div>
              <GlobalHighlightBridge />
              <NonTraineeOnly>
                <V2WalletDock />
                <GrnPairingListener />
              </NonTraineeOnly>
              <Routes>
                <Route path="/auth" element={<Auth />} />
                <Route path="/careers" element={<Careers />} />
                <Route path="/payslip/:id" element={<ProtectedRoute><PayslipAccess /></ProtectedRoute>} />
                <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
                
                {/* Public verification route - no auth required */}
                <Route path="/verify" element={<Verify />} />
                <Route path="/verify/:code" element={<Verify />} />
                
                {/* Public unsubscribe route - no auth required */}
                <Route path="/unsubscribe" element={<Unsubscribe />} />
                {/* Public approval action route - no auth required */}
                <Route path="/approve-action" element={<ApproveAction />} />
                <Route path="/verify-device" element={<VerifyDevice />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/submit-request" element={<SubmitRequest />} />
                {/* Idle / inactive display — plays Great Agro Coffee documentary */}
                <Route path="/display" element={<IdleDocumentary />} />
                {/* Legacy price display TV (kept available on a dedicated route) */}
                <Route path="/price-display" element={<PriceDisplay />} />
                {/* Public employee profile - QR code scan destination */}
                <Route path="/employee/:id" element={<EmployeeProfile />} />
                
                {/* Maintenance recovery - accessible even during maintenance */}
                <Route path="/maintenance-recovery" element={<MaintenanceRecovery />} />
                
                {/* V2 System Routes - Department-based access */}
                <Route path="/v2" element={<ProtectedRoute><V2DepartmentRouter /></ProtectedRoute>} />
                {/* GRN QR scan destination — opens the GRN for Finance to pay against */}
                <Route path="/grn/:reference" element={<ProtectedRoute><GRNScanPay /></ProtectedRoute>} />
                <Route path="/scan/:sessionId" element={<MobileGrnScanner />} />
                <Route path="/approve-fp/:sessionId" element={<MobileApprovalConfirm />} />
                <Route path="/scan-qa/:sessionId" element={<MobileQualityFormScanner />} />
                <Route path="/scan-dispatch/:sessionId" element={<MobileDispatchFormScanner />} />
                <Route path="/v2/admin" element={<ProtectedRoute requiredRoles={["Administrator", "Super Admin"]}><V2AdminDashboard /></ProtectedRoute>} />
                <Route path="/v2/store" element={<ProtectedRoute requiredPermissions={["Store Management"]}><V2CoffeeReceipts /></ProtectedRoute>} />
                <Route path="/v2/quality" element={<ProtectedRoute requiredPermissions={["Quality Control"]}><V2QualityDepartment /></ProtectedRoute>} />
                <Route path="/v2/quality/assess/:id" element={<ProtectedRoute requiredPermissions={["Quality Control"]}><V2AssessLot /></ProtectedRoute>} />
                <Route path="/v2/inventory" element={<ProtectedRoute requiredPermissions={["Inventory", "Store Management"]}><V2InventoryIndex /></ProtectedRoute>} />
                <Route path="/v2/sales" element={<ProtectedRoute requiredPermissions={["Sales Marketing"]}><V2SalesIndex /></ProtectedRoute>} />
                <Route path="/v2/finance" element={<ProtectedRoute requiredPermissions={["Finance"]}><V2FinanceDashboard /></ProtectedRoute>} />
                <Route path="/v2/hr" element={<ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRDashboard /></ProtectedRoute>} />
                <Route path="/v2/hr/salary-advances" element={<ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRSalaryAdvances /></ProtectedRoute>} />
                <Route path="/v2/hr/time-deductions" element={<ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRTimeDeductions /></ProtectedRoute>} />
                <Route path="/v2/hr/loyalty-balances" element={<ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRLoyaltyBalances /></ProtectedRoute>} />
                <Route path="/v2/hr/leave" element={<ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRLeaveManagement /></ProtectedRoute>} />
                <Route path="/v2/hr/per-diem" element={<ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRPerDiem /></ProtectedRoute>} />
                <Route path="/v2/hr/payroll" element={<ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRPayroll /></ProtectedRoute>} />
                <Route path="/v2/hr/airtime" element={<ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRAirtime /></ProtectedRoute>} />
                <Route path="/v2/hr/attendance" element={<ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRAttendance /></ProtectedRoute>} />
                <Route path="/v2/hr/absence-appeals" element={<ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRAbsenceAppeals /></ProtectedRoute>} />
                <Route path="/my-deductions" element={<ProtectedRoute><MyDeductionsPage /></ProtectedRoute>} />
                <Route path="/print-queue" element={<ProtectedRoute><PrintQueuePage /></ProtectedRoute>} />
                <Route path="/v2/field-operations" element={<ProtectedRoute requiredPermissions={["Field Operations"]}><V2FieldOpsDashboard /></ProtectedRoute>} />
                <Route path="/v2/analytics" element={<ProtectedRoute requiredPermissions={["Data Analysis"]}><V2AnalyticsDashboard /></ProtectedRoute>} />
                <Route path="/v2/eudr" element={<ProtectedRoute requiredPermissions={["EUDR Documentation", "Store Management"]}><V2EUDRDashboard /></ProtectedRoute>} />
                <Route path="/v2/logistics" element={<ProtectedRoute requiredPermissions={["Logistics"]}><V2LogisticsDashboard /></ProtectedRoute>} />
                <Route path="/v2/processing" element={<ProtectedRoute requiredPermissions={["Processing"]}><V2ProcessingDashboard /></ProtectedRoute>} />
                <Route path="/v2/milling" element={<ProtectedRoute requiredPermissions={["Milling"]}><V2MillingDashboard /></ProtectedRoute>} />
                <Route path="/v2/procurement" element={<ProtectedRoute requiredPermissions={["Procurement"]}><V2ProcurementDashboard /></ProtectedRoute>} />
                <Route path="/v2/it" element={<ProtectedRoute requiredPermissions={["IT Management"]}><V2ITDashboard /></ProtectedRoute>} />

                {/* V3 Export Site — YEDA Coffee ERP */}
                <Route path="/v3" element={<ProtectedRoute><V3Dashboard /></ProtectedRoute>} />
                <Route path="/v3/receiving" element={<ProtectedRoute><V3Receiving /></ProtectedRoute>} />
                <Route path="/v3/suppliers" element={<ProtectedRoute><V3Suppliers /></ProtectedRoute>} />
                <Route path="/v3/quality" element={<ProtectedRoute><V3Quality /></ProtectedRoute>} />
                <Route path="/v3/store" element={<ProtectedRoute><V3Store /></ProtectedRoute>} />
                <Route path="/v3/grns" element={<ProtectedRoute><V3GRNs /></ProtectedRoute>} />
                <Route path="/v3/production" element={<ProtectedRoute><V3Production /></ProtectedRoute>} />
                <Route path="/v3/trade" element={<ProtectedRoute><V3Trade /></ProtectedRoute>} />
                <Route path="/v3/logistics" element={<ProtectedRoute><V3Logistics /></ProtectedRoute>} />
                <Route path="/v3/export" element={<ProtectedRoute><V3Export /></ProtectedRoute>} />
                <Route path="/v3/finance" element={<ProtectedRoute><V3Finance /></ProtectedRoute>} />
                <Route path="/v3/compliance" element={<ProtectedRoute><V3Compliance /></ProtectedRoute>} />
                <Route path="/v3/admin" element={<ProtectedRoute><V3Admin /></ProtectedRoute>} />
                
                {/* V1 System Routes */}
                <Route path="/" element={<HomeRoute />} />
                <Route path="/dashboard" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/approvals" element={
                  <ProtectedRoute>
                    <Approvals />
                  </ProtectedRoute>
                } />
                <Route path="/coffee-bookings" element={
                  <ProtectedRoute requiredRoles={["Administrator", "Super Admin"]}>
                    <CoffeeBookings />
                  </ProtectedRoute>
                } />
                <Route path="/procurement" element={
                  <ProtectedRoute requiredPermissions={["Procurement"]}>
                    <Procurement />
                  </ProtectedRoute>
                } />
                <Route path="/procurement-review" element={
                  <ProtectedRoute requiredPermissions={["Procurement"]}>
                    <ProcurementReview />
                  </ProtectedRoute>
                } />
                <Route path="/quality-control" element={
                  <ProtectedRoute requiredPermissions={["Quality Control", "Store Management"]}>
                    <QualityControl />
                  </ProtectedRoute>
                } />
                <Route path="/inventory" element={
                  <ProtectedRoute requiredPermissions={["Inventory"]}>
                    <Inventory />
                  </ProtectedRoute>
                } />
                <Route path="/store" element={
                  <ProtectedRoute requiredPermissions={["Store Management"]}>
                    <Store />
                  </ProtectedRoute>
                } />
                <Route path="/milling" element={
                  <ProtectedRoute requiredPermissions={["Milling"]}>
                    <Milling />
                  </ProtectedRoute>
                } />
                <Route path="/sales-marketing" element={
                  <ProtectedRoute requiredPermissions={["Sales Marketing"]}>
                    <SalesMarketing />
                  </ProtectedRoute>
                } />
                <Route path="/finance" element={
                  <ProtectedRoute requiredPermissions={["Finance"]}>
                    <Finance />
                  </ProtectedRoute>
                } />
                <Route path="/human-resources" element={
                  <ProtectedRoute requiredPermissions={["Human Resources"]}>
                    <HumanResources />
                  </ProtectedRoute>
                } />
                <Route path="/data-analyst" element={
                  <ProtectedRoute requiredPermissions={["Data Analysis"]}>
                    <DataAnalyst />
                  </ProtectedRoute>
                } />
                <Route path="/reports" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <Reports />
                  </ProtectedRoute>
                } />
                <Route path="/operational-reports" element={
                  <ProtectedRoute requiredPermissions={["Operational Reports"]}>
                    <OperationalReports />
                  </ProtectedRoute>
                } />
                <Route path="/communications" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Managing Director']}>
                    <Communications />
                  </ProtectedRoute>
                } />
                <Route path="/excel-loyalty" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Managing Director']}>
                    <ExcelLoyalty />
                  </ProtectedRoute>
                } />
                <Route path="/logistics" element={
                  <ProtectedRoute requiredPermissions={["Logistics"]}>
                    <Logistics />
                  </ProtectedRoute>
                } />
                <Route path="/field-operations" element={
                  <ProtectedRoute requiredPermissions={["Field Operations"]}>
                    <FieldOperations />
                  </ProtectedRoute>
                } />
                <Route path="/processing" element={
                  <ProtectedRoute requiredPermissions={["Processing"]}>
                    <Processing />
                  </ProtectedRoute>
                } />
                <Route path="/it-department" element={
                  <ProtectedRoute requiredPermissions={["IT Management"]}>
                    <ITDepartment />
                  </ProtectedRoute>
                } />
                <Route path="/settings" element={
                  <ProtectedRoute>
                    <Settings />
                  </ProtectedRoute>
                } />
                <Route path="/permissions" element={
                  <ProtectedRoute requiredPermissions={["Permissions Management"]}>
                    <PermissionManagement />
                  </ProtectedRoute>
                } />
                <Route path="/expenses" element={
                  <ProtectedRoute>
                    <Expenses />
                  </ProtectedRoute>
                } />
                <Route path="/apply-leave" element={<ProtectedRoute><ApplyLeave /></ProtectedRoute>} />
                <Route path="/my-expenses" element={
                  <ProtectedRoute>
                    <MyExpenses />
                  </ProtectedRoute>
                } />
                <Route path="/eudr-documentation" element={
                  <ProtectedRoute requiredPermissions={["EUDR Documentation", "Store Management"]}>
                    <EURDocumentationPage />
                  </ProtectedRoute>
                } />
                <Route path="/suppliers" element={
                  <ProtectedRoute>
                    <Suppliers />
                  </ProtectedRoute>
                } />
                <Route path="/vault" element={
                  <ProtectedRoute>
                    <Vault />
                  </ProtectedRoute>
                } />
                <Route path="/quick-loans" element={
                  <ProtectedRoute>
                    <VaultGate title="Loans & Salary Advances">
                      <QuickLoans />
                    </VaultGate>
                  </ProtectedRoute>
                } />
                <Route path="/overdraft" element={
                  <ProtectedRoute>
                    <VaultGate title="Overdraft">
                      <Overdraft />
                    </VaultGate>
                  </ProtectedRoute>
                } />
                <Route path="/admin/overdraft" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <OverdraftAdmin />
                  </ProtectedRoute>
                } />
                <Route path="/admin/overdraft-analytics" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <OverdraftAnalytics />
                  </ProtectedRoute>
                } />
                <Route path="/admin/microsoft-365" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <EntraDirectory />
                  </ProtectedRoute>
                } />
                <Route path="/admin/loan-appeals" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <LoanAppeals />
                  </ProtectedRoute>
                } />
                <Route path="/support" element={<Support />} />
                <Route path="/admin/support-tickets" element={
                  <ProtectedRoute>
                    <SupportTickets />
                  </ProtectedRoute>
                } />
                <Route path="/work-tasks" element={
                  <ProtectedRoute>
                    <WorkTasks />
                  </ProtectedRoute>
                } />
                <Route path="/user-daily-reports" element={
                  <ProtectedRoute>
                    <UserDailyReports />
                  </ProtectedRoute>
                } />
                <Route path="/reports/finance" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <FinanceReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/daybook" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <DayBookReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/expenses" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <ExpensesReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/reconciliation" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <ReconciliationReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/risk" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <RiskReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/store" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <StoreReports />
                  </ProtectedRoute>
                } />
                <Route path="/reports/sales" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <SalesReports />
                  </ProtectedRoute>
                } />
                <Route path="/reports/analytics" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <AnalyticsReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/generator" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <GenerateReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/field-operations" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <FieldOperationsReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/comparison" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <ComparisonReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/comparison-charts" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <ComparisonCharts />
                  </ProtectedRoute>
                } />
                <Route path="/reports/store-audit" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <StoreAuditComparison />
                  </ProtectedRoute>
                } />
                <Route path="/reports/confidential-pl" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <ConfidentialPLReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/eudr-dispatch" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <EUDRDispatchReports />
                  </ProtectedRoute>
                } />
                <Route path="/reports/whole-business" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <WholeBusinessReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/loans" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <LoanPortfolioReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/executive" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <ExecutiveDashboard />
                  </ProtectedRoute>
                } />
                <Route path="/reports/yo-payments" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <YoPaymentsReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/user-activity" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <UserActivityReport />
                  </ProtectedRoute>
                } />
                <Route path="/reports/audit-trail" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <CoffeeAuditTrailReportPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin/system-settings" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <SystemSettings />
                  </ProtectedRoute>
                } />
                <Route path="/admin/documents" element={
                  <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                    <DocumentManager />
                  </ProtectedRoute>
                } />
                <Route path="/admin/system-transactions" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <SystemTransactions />
                  </ProtectedRoute>
                } />
                <Route path="/admin/initiate-withdrawal" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <AdminInitiateWithdrawal />
                  </ProtectedRoute>
                } />
                <Route path="/admin/leave-requests" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <LeaveRequests />
                  </ProtectedRoute>
                } />
                <Route path="/admin/excel-reports" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Manager']}>
                    <ExcelReports />
                  </ProtectedRoute>
                } />
                <Route path="/admin/treasury" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <Treasury />
                  </ProtectedRoute>
                } />
                <Route path="/admin/lunch-allowances" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Finance']}>
                    <LunchAllowances />
                  </ProtectedRoute>
                } />
                <Route path="/admin/payout-status" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Finance']}>
                    <PayoutStatus />
                  </ProtectedRoute>
                } />
                <Route path="/payment-tracker" element={
                  <ProtectedRoute>
                    <PaymentTracker />
                  </ProtectedRoute>
                } />
                <Route path="/admin/user-statement" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <UserStatement />
                  </ProtectedRoute>
                } />
                <Route path="/admin/backfill-trace" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <BackfillTrace />
                  </ProtectedRoute>
                } />
                <Route path="/admin/wallet-audit" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <WalletAudit />
                  </ProtectedRoute>
                } />
                <Route path="/budget-wallet" element={
                  <ProtectedRoute>
                    <BudgetWallet />
                  </ProtectedRoute>
                } />
                <Route path="/admin/budget-management" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <BudgetManagement />
                  </ProtectedRoute>
                } />
                <Route path="/admin/point-in-time-balances" element={
                  <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                    <PointInTimeBalances />
                  </ProtectedRoute>
                } />
                <Route path="/scan-weighbridge" element={<ScanWeighBridge />} />
                <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              <AdminWithdrawalPinPrompt />
              <EbolaPrecautionPopup />
              </LocationPermissionGate>
              </MaintenanceGuard>
            </BrowserRouter>
          </CallProvider>
          </GroupCallProvider>
          </TooltipProvider>
        </PriceProvider>
        </LeaveEnforcementProvider>
      </AuthProvider>
    </QueryClientProvider>
    </HelmetProvider>
  );
};

export default App;
