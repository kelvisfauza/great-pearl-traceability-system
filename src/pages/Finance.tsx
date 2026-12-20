import { FinanceWalletOpsAndBalances } from '@/components/finance/FinanceWalletOpsAndBalances';
import FinanceSalaryPayments from '@/components/finance/FinanceSalaryPayments';
import AwardPerDiemDialog from '@/components/v2/hr/AwardPerDiemDialog';
import FinanceProviderReleases from '@/components/finance/FinanceProviderReleases';
import FinancePaymentHistory from '@/components/finance/FinancePaymentHistory';
import { FinanceOvertimePayments } from '@/components/finance/FinanceOvertimePayments';
import { FinanceInitiateWithdrawal } from '@/components/finance/FinanceInitiateWithdrawal';
import FinanceQuotationPayments from '@/components/finance/FinanceQuotationPayments';
import FinanceSamplingOrderPayments from '@/components/finance/FinanceSamplingOrderPayments';
import LunchAllowances from '@/pages/admin/LunchAllowances';
import React, { useState, lazy, Suspense } from 'react';
import { useSearchParams } from '@/lib/router-compat';
import Layout from '@/components/Layout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  DollarSign, Wallet, Receipt, Users, Coffee, HandCoins, Loader2, Zap, History,
  BookOpen, BarChart3, ChevronRight, Landmark, CalendarDays, LayoutDashboard, Gift,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useIsGrnInputOnly } from '@/hooks/useGrnInputRole';
import { FinanceCompletedToday } from '@/components/finance/FinanceStats';
import { FinanceWorkQueue } from '@/components/finance/FinanceWorkQueue';
import { FinanceDashboard } from '@/components/finance/FinanceDashboard';
import { PendingCashDeposits } from '@/components/finance/PendingCashDeposits';
import ChristmasGiftAwards from '@/components/ChristmasGiftAwards';
import ChristmasGiftsNotice from '@/components/admin/ChristmasGiftsNotice';
import { AwaitingDisbursementPanel } from '@/components/approval/AwaitingDisbursementPanel';
import { cn } from '@/lib/utils';
import heroImg from '@/assets/finance-hero.jpg';

const PendingApprovalRequests = lazy(() => import('@/components/finance/PendingApprovalRequests'));
const PendingCoffeePayments = lazy(() => import('@/components/finance/PendingCoffeePayments').then(m => ({ default: m.PendingCoffeePayments })));
const CompletedTransactions = lazy(() => import('@/components/finance/CompletedTransactions').then(m => ({ default: m.CompletedTransactions })));
const SupplierAdvancesPage = lazy(() => import('@/components/finance/SupplierAdvancesPage').then(m => ({ default: m.SupplierAdvancesPage })));
const PaymentHistory = lazy(() => import('@/components/finance/PaymentHistory').then(m => ({ default: m.PaymentHistory })));
const ExpenseManagement = lazy(() => import('@/components/finance/ExpenseManagement').then(m => ({ default: m.ExpenseManagement })));
const HRPayments = lazy(() => import('@/components/finance/HRPayments').then(m => ({ default: m.HRPayments })));
const WithdrawalRequestsManager = lazy(() => import('@/components/finance/WithdrawalRequestsManager').then(m => ({ default: m.WithdrawalRequestsManager })));
const DayBook = lazy(() => import('@/components/reports/DayBook'));
const FinanceReports = lazy(() => import('@/components/finance/FinanceReports').then(m => ({ default: m.FinanceReports })));
const SupplierAdvanceModal = lazy(() => import('@/components/finance/SupplierAdvanceModal'));
const SupplierLedgers = lazy(() => import('@/components/finance/SupplierLedgers'));
const InstantWithdrawalHistory = lazy(() => import('@/components/finance/InstantWithdrawalHistory'));
const FinanceReceiptLookup = lazy(() => import('@/components/finance/FinanceReceiptLookup'));
const VendorAccounts = lazy(() => import('@/components/vendors/VendorAccounts'));

const LoadingSpinner = () => (
  <div className="flex items-center justify-center py-12" role="status">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
    <span className="sr-only">Loading Finance section</span>
  </div>
);

type Section = {
  value: string;
  label: string;
  hint: string;
  icon: React.ElementType;
  tone: string;
};

const SECTIONS: Section[] = [
  { value: 'dashboard', label: 'Dashboard', hint: 'Choose a Finance workspace from live count cards', icon: LayoutDashboard, tone: 'bg-primary/10 text-primary' },
  { value: 'action', label: 'Action needed', hint: 'Your queue and payouts waiting for Finance', icon: Zap, tone: 'bg-warning/15 text-warning' },
  { value: 'approvals', label: 'Approvals', hint: 'Requests waiting for Finance approval', icon: Zap, tone: 'bg-warning/15 text-warning' },
  { value: 'gifts', label: 'Christmas gifts', hint: 'Assessed staff gifts waiting for Finance approval', icon: Gift, tone: 'bg-accent/15 text-accent-foreground' },
  { value: 'coffee', label: 'Coffee payments', hint: 'Supplier lots ready to pay', icon: Coffee, tone: 'bg-primary/10 text-primary' },
  { value: 'receipts', label: 'Payment receipts', hint: 'Find, verify and print receipts', icon: Receipt, tone: 'bg-primary/10 text-primary' },
  { value: 'withdrawals', label: 'Withdrawals', hint: 'Staff wallet requests and payouts', icon: Wallet, tone: 'bg-accent/15 text-accent-foreground' },
  { value: 'cash-deposits', label: 'Cash deposits', hint: 'Deposits waiting for Finance confirmation', icon: BookOpen, tone: 'bg-accent/15 text-accent-foreground' },
  { value: 'supplier-accounts', label: 'Supplier accounts', hint: 'Kilograms, payments and balances', icon: BookOpen, tone: 'bg-primary/10 text-primary' },
  { value: 'vendor-accounts', label: 'Vendor accounts', hint: 'Services, requests and payments', icon: Users, tone: 'bg-primary/10 text-primary' },
  { value: 'advances', label: 'Advances', hint: 'Supplier advances and recoveries', icon: HandCoins, tone: 'bg-warning/15 text-warning' },
  { value: 'expenses', label: 'Expenses', hint: 'Company spending and records', icon: DollarSign, tone: 'bg-secondary text-secondary-foreground' },
  { value: 'hr', label: 'HR payments', hint: 'Salaries, per diem and staff pay', icon: Users, tone: 'bg-primary/10 text-primary' },
  { value: 'history', label: 'History', hint: 'Paid and completed transactions', icon: History, tone: 'bg-muted text-muted-foreground' },
  { value: 'daybook', label: 'Day book', hint: 'Daily cash record', icon: BookOpen, tone: 'bg-accent/15 text-accent-foreground' },
  { value: 'reports', label: 'Reports', hint: 'Print and analyse Finance work', icon: BarChart3, tone: 'bg-secondary text-secondary-foreground' },
];

const HISTORY_VIEWS = [
  { value: 'completed', label: 'Completed' },
  { value: 'payments', label: 'Coffee payments' },
  { value: 'releases', label: 'Released payouts' },
  { value: 'instant', label: 'Instant withdrawals' },
];

const kampalaNow = () => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hour12: false,
    timeZone: 'Africa/Kampala',
  }).format(new Date()));
  const date = new Intl.DateTimeFormat('en-UG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Kampala',
  }).format(new Date());
  return { hour, date };
};

const Finance = () => {
  const { hasPermission, employee } = useAuth() as any;
  const scanOnly = useIsGrnInputOnly();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);

  if (!hasPermission('Finance')) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center p-6">
          <Card className="max-w-md w-full">
            <CardContent className="text-center py-8">
              <DollarSign className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">You don&apos;t have permission to access Finance management.</p>
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  const sections = scanOnly ? SECTIONS.filter(s => s.value === 'history') : SECTIONS;
  const historyViews = scanOnly ? HISTORY_VIEWS.filter(v => v.value === 'payments') : HISTORY_VIEWS;
  const requestedSection = searchParams.get('section');
  const active = sections.some(section => section.value === requestedSection) ? requestedSection! : sections[0]!.value;
  const requestedHistoryView = searchParams.get('view');
  const historyView = historyViews.some(view => view.value === requestedHistoryView) ? requestedHistoryView! : historyViews[0]!.value;
  const { hour, date } = kampalaNow();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (employee?.name || '').split(' ')[0];
  const current = sections.find(s => s.value === active) || sections[0]!;

  const selectSection = (value: string) => {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('section', value);
      return next;
    }, { replace: true });
  };

  const selectHistoryView = (value: string) => {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('view', value);
      return next;
    }, { replace: true });
  };

  const renderSection = () => {
    switch (current.value) {
      case 'dashboard':
        return <div className="space-y-6"><ChristmasGiftsNotice onOpen={() => selectSection('gifts')} /><FinanceWorkQueue onNavigate={selectSection} onOpenAdvance={() => setShowAdvanceModal(true)} /></div>;
      case 'gifts':
        return <ChristmasGiftAwards />;
      case 'approvals':
        return <div className="space-y-6"><AwaitingDisbursementPanel /><PendingApprovalRequests /></div>;
      case 'cash-deposits':
        return <PendingCashDeposits />;
      case 'action':
        return (
          <div className="space-y-6">
            <ChristmasGiftsNotice onOpen={() => selectSection('gifts')} />
            <FinanceWorkQueue onNavigate={selectSection} onOpenAdvance={() => setShowAdvanceModal(true)} />
            <section aria-label="Finance per diem awards" className="space-y-3"><h3 className="font-semibold">Per diem — awaiting Finance award</h3><AwardPerDiemDialog financeAward /></section>
            <LunchAllowances financeOnly />
            <PendingCashDeposits />
            <AwaitingDisbursementPanel />
            <FinanceSalaryPayments />
            <PendingApprovalRequests />
            <FinanceWalletOpsAndBalances />
            <FinanceProviderReleases />
            <FinanceOvertimePayments />
            <FinanceQuotationPayments />
            <FinanceSamplingOrderPayments />
            <FinanceInitiateWithdrawal />
          </div>
        );
      case 'coffee': return <PendingCoffeePayments />;
      case 'receipts': return <FinanceReceiptLookup />;
      case 'withdrawals': return <div className="space-y-6"><AwaitingDisbursementPanel /><WithdrawalRequestsManager /><InstantWithdrawalHistory /></div>;
      case 'supplier-accounts': return <SupplierLedgers />;
      case 'vendor-accounts': return <div className="space-y-6"><VendorAccounts /><FinanceProviderReleases /></div>;
      case 'advances': return <SupplierAdvancesPage />;
      case 'expenses': return <ExpenseManagement />;
      case 'hr': return <div className="space-y-6"><section aria-label="Finance per diem awards" className="space-y-3"><h3 className="font-semibold">Per diem — awaiting Finance award</h3><AwardPerDiemDialog financeAward /></section><FinanceSalaryPayments /><FinanceOvertimePayments /><HRPayments /></div>;
      case 'daybook': return <DayBook />;
      case 'reports': return <FinanceReports />;
      case 'history':
        return (
          <div className="space-y-4">
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Transaction history views">
              {historyViews.map(view => (
                <Button
                  variant="ghost"
                  key={view.value}
                  onClick={() => selectHistoryView(view.value)}
                  className={cn(
                    'shrink-0 rounded-lg border px-4 py-1.5 text-sm font-medium transition-all',
                    historyView === view.value
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  {view.label}
                </Button>
              ))}
            </div>
            {historyView === 'completed' && <CompletedTransactions />}
            {historyView === 'payments' && <PaymentHistory />}
            {historyView === 'releases' && <FinancePaymentHistory />}
            {historyView === 'instant' && <InstantWithdrawalHistory />}
          </div>
        );
      default: return null;
    }
  };

  return (
    <Layout>
      <div className="min-h-screen bg-muted/20 pb-10">
        <div className="mx-auto max-w-[1500px] space-y-5 p-3 sm:p-5 xl:p-6">
          <section className="relative overflow-hidden rounded-2xl border border-primary-foreground/10 bg-primary text-primary-foreground shadow-xl">
            <div className="absolute inset-x-0 top-0 z-10 h-1 bg-accent" />
            <img
              src={heroImg}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-primary via-primary/95 to-primary/75" />
            <div className="relative grid items-center gap-7 px-5 py-7 sm:px-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:px-9 lg:py-8">
              <div className="max-w-3xl">
                <div className="flex flex-wrap items-center gap-3 text-xs text-primary-foreground/75">
                  <span className="inline-flex items-center gap-2 font-medium uppercase tracking-[0.16em]">
                    <Landmark className="h-4 w-4" /> Finance operations
                  </span>
                  <span className="hidden h-1 w-1 rounded-full bg-primary-foreground/40 sm:block" />
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5" /> {date}
                  </span>
                </div>
                <h1 className="mt-4 font-display text-3xl leading-tight sm:text-4xl">
                  {greet}{firstName ? `, ${firstName}` : ''}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-foreground/80 sm:text-base">
                  Choose the work you need from the dashboard, or start with the requests that have waited longest.
                </p>
                {!scanOnly && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => selectSection('action')}
                      className="bg-accent text-accent-foreground hover:bg-accent/90"
                    >
                      <Zap className="mr-1.5 h-4 w-4" /> Open work queue
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAdvanceModal(true)}
                      className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                    >
                      <HandCoins className="mr-1.5 h-4 w-4" /> Give supplier advance
                    </Button>
                  </div>
                )}
              </div>
              {!scanOnly && <FinanceCompletedToday />}
            </div>
          </section>

          {!scanOnly && <FinanceDashboard activeSection={active} onNavigate={selectSection} />}

          <div className="grid items-start gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
            <Card className="overflow-hidden border-border/70 shadow-sm xl:sticky xl:top-4">
              <div className="hidden border-b px-4 py-3 xl:block">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Workspace sections</p>
              </div>
              <nav aria-label="Finance sections" data-testid="finance-section-nav" className="flex gap-1 overflow-x-auto p-2 xl:flex-col xl:overflow-visible">
                {sections.map(section => {
                  const Icon = section.icon;
                  const on = section.value === current.value;
                  return (
                    <button
                      key={section.value}
                      type="button"
                      aria-current={on ? 'page' : undefined}
                      aria-label={section.label}
                      onClick={() => selectSection(section.value)}
                      className={cn(
                        'group flex min-w-[180px] shrink-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring xl:min-w-0 xl:w-full',
                        on
                          ? 'border-primary bg-primary text-primary-foreground shadow-md'
                          : 'border-transparent bg-transparent text-foreground hover:border-border hover:bg-muted/70',
                      )}
                    >
                      <span className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                        on ? 'bg-primary-foreground/15 text-primary-foreground' : section.tone,
                      )}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{section.label}</span>
                        <span className={cn('mt-0.5 hidden truncate text-xs xl:block', on ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                          {section.hint}
                        </span>
                      </span>
                      <ChevronRight className={cn('h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5', on ? 'text-primary-foreground/80' : 'text-muted-foreground/60')} />
                    </button>
                  );
                })}
              </nav>
            </Card>

            <main className="min-w-0">
              <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm">
                <div className="flex items-center gap-3 border-b border-t-2 border-b-border border-t-accent bg-card px-4 py-4 sm:px-5">
                  <div className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', current.tone)}>
                    <current.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl leading-none sm:text-2xl">{current.label}</h2>
                    <p className="mt-1 truncate text-xs text-muted-foreground sm:text-sm">{current.hint}</p>
                  </div>
                </div>
                <CardContent className="p-3 sm:p-5">
                  <Suspense fallback={<LoadingSpinner />}>
                    <div key={current.value} className="animate-fade-in">{renderSection()}</div>
                  </Suspense>
                </CardContent>
              </Card>
            </main>
          </div>
        </div>
      </div>

      <Suspense fallback={null}>
        <SupplierAdvanceModal open={showAdvanceModal} onClose={() => setShowAdvanceModal(false)} />
      </Suspense>
    </Layout>
  );
};

export default Finance;
