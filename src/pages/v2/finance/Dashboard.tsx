import { FinanceWalletOpsAndBalances } from '@/components/finance/FinanceWalletOpsAndBalances';
import FinanceSalaryPayments from '@/components/finance/FinanceSalaryPayments';
import AwardPerDiemDialog from '@/components/v2/hr/AwardPerDiemDialog';
import { FinanceOvertimePayments } from '@/components/finance/FinanceOvertimePayments';
import { FinanceInitiateWithdrawal } from '@/components/finance/FinanceInitiateWithdrawal';
import FinanceProviderReleases from '@/components/finance/FinanceProviderReleases';
import FinancePaymentHistory from '@/components/finance/FinancePaymentHistory';
import FinanceQuotationPayments from '@/components/finance/FinanceQuotationPayments';
import FinanceSamplingOrderPayments from '@/components/finance/FinanceSamplingOrderPayments';
import { useState } from "react";
import V2Navigation from "@/components/v2/V2Navigation";
import PriceTicker from "@/components/PriceTicker";
import PoolMomoDepositsPanel from "@/components/admin/PoolMomoDepositsPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Wallet, GitCompare, ArrowDownUp, Search, FileText, CreditCard, QrCode, Receipt, UserCheck, Printer } from "lucide-react";
import GRNScannerDialog from "@/components/finance/GRNScannerDialog";
import FinanceOverviewTab from "@/components/v2/finance/tabs/FinanceOverviewTab";
import PendingPaymentsTab from "@/components/v2/finance/tabs/PendingPaymentsTab";
import TransactionReconciliationTab from "@/components/v2/finance/tabs/TransactionReconciliationTab";
import AdvancesRecoveriesTab from "@/components/v2/finance/tabs/AdvancesRecoveriesTab";
import DuplicateDetectionTab from "@/components/v2/finance/tabs/DuplicateDetectionTab";
import FinanceReportsTab from "@/components/v2/finance/tabs/FinanceReportsTab";
import { PaymentHistory } from "@/components/finance/PaymentHistory";
import GrnReferralsTab from "@/components/v2/finance/tabs/GrnReferralsTab";
import { useIsGrnInputOnly } from "@/hooks/useGrnInputRole";
import PendingApprovalRequests from "@/components/finance/PendingApprovalRequests";
import { AwaitingDisbursementPanel } from "@/components/approval/AwaitingDisbursementPanel";
import PaymentReceiptsTab from "@/components/v2/finance/tabs/PaymentReceiptsTab";
import LunchAllowances from "@/pages/admin/LunchAllowances";

const allTabs = [
  { id: "overview", label: "Overview", icon: Wallet },
  { id: "payments", label: "Pending Payments", icon: CreditCard },
  { id: "release", label: "Release Payments", icon: Wallet },
  { id: "referrals", label: "Referrals", icon: UserCheck },
  { id: "receipts", label: "Receipts", icon: Printer },
  { id: "history", label: "Payment History", icon: Receipt },
  { id: "reconciliation", label: "Reconciliation", icon: GitCompare },
  { id: "advances", label: "Advances", icon: ArrowDownUp },
  { id: "duplicates", label: "Duplicates", icon: Search },
  { id: "reports", label: "Reports", icon: FileText },
];

// Scan-only GRN input officers only get these
const SCAN_ONLY_TABS = ["overview", "payments", "referrals", "receipts"];

const FinanceDashboard = () => {
  const scanOnly = useIsGrnInputOnly();
  const tabs = scanOnly ? allTabs.filter(t => SCAN_ONLY_TABS.includes(t.id)) : allTabs;
  const [activeTab, setActiveTab] = useState("overview");
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 sm:p-6">
        <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Finance Department</h1>
            <p className="text-muted-foreground mt-1">Payments, reconciliation & financial reporting</p>
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={() => setScannerOpen(true)} className="gap-2">
              <QrCode className="h-4 w-4" /> Scan GRN to Pay
            </Button>
            <PriceTicker />
          </div>
        </div>
        <GRNScannerDialog open={scannerOpen} onOpenChange={setScannerOpen} />
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-1"><V2Navigation /></div>
          <div className="lg:col-span-4">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/50 p-1">
                {tabs.map(tab => (
                  <TabsTrigger key={tab.id} value={tab.id} className="flex items-center gap-1.5 text-xs sm:text-sm px-2 py-1.5">
                    <tab.icon className="h-3.5 w-3.5" /><span className="hidden sm:inline">{tab.label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="overview"><FinanceOverviewTab />{!scanOnly && <div className="mt-4 space-y-4"><section aria-label="Finance per diem awards" className="space-y-3"><h3 className="font-semibold">Per diem — awaiting Finance award</h3><AwardPerDiemDialog financeAward /></section><LunchAllowances financeOnly /></div>}</TabsContent>
              <TabsContent value="payments"><PendingPaymentsTab /></TabsContent>
              <TabsContent value="referrals"><GrnReferralsTab /></TabsContent>
              <TabsContent value="receipts"><PaymentReceiptsTab /></TabsContent>
              {!scanOnly && (
                <>
                  <TabsContent value="release"><div className="space-y-6"><section aria-label="Finance per diem awards" className="space-y-3"><h3 className="font-semibold">Per diem — awaiting Finance award</h3><AwardPerDiemDialog financeAward /></section><LunchAllowances financeOnly /><FinanceSalaryPayments /><PoolMomoDepositsPanel canDeposit={false} /><FinanceWalletOpsAndBalances /><FinanceOvertimePayments /><FinanceInitiateWithdrawal /><FinanceProviderReleases /><FinancePaymentHistory /><FinanceQuotationPayments /><FinanceSamplingOrderPayments /><AwaitingDisbursementPanel /><PendingApprovalRequests /></div></TabsContent>
                  <TabsContent value="history"><PaymentHistory /></TabsContent>
                  <TabsContent value="reconciliation"><TransactionReconciliationTab /></TabsContent>
                  <TabsContent value="advances"><AdvancesRecoveriesTab /></TabsContent>
                  <TabsContent value="duplicates"><DuplicateDetectionTab /></TabsContent>
                  <TabsContent value="reports"><FinanceReportsTab /></TabsContent>
                </>
              )}
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinanceDashboard;
