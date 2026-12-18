import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  BarChart3,
  BookOpen,
  Coffee,
  DollarSign,
  HandCoins,
  History,
  Landmark,
  RefreshCw,
  Receipt,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type CountResult = {
  value: number | null;
  error: string | null;
};

type DashboardCard = {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  tone: string;
  count?: CountResult;
  countLabel?: string;
  detail?: string;
  actionable?: boolean;
};

const readCount = async (request: PromiseLike<any>): Promise<CountResult> => {
  try {
    const result = await request;
    if (result.error) throw result.error;
    return { value: result.count ?? 0, error: null };
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : 'Count unavailable',
    };
  }
};

const combineCounts = (...results: Array<CountResult | undefined>): CountResult => {
  const available = results.filter((result): result is CountResult => Boolean(result));
  if (available.some(result => result.error)) {
    return { value: null, error: 'One or more staff payment counts are unavailable' };
  }
  return {
    value: available.reduce((total, result) => total + (result.value ?? 0), 0),
    error: null,
  };
};

const emptyCount: CountResult = { value: null, error: 'Count has not loaded' };

export function FinanceDashboard({ activeSection, onNavigate }: { activeSection: string; onNavigate: (section: string) => void }) {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['finance-v1-dashboard-counts'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const [
        approvals,
        coffee,
        salaries,
        perDiem,
        overtime,
        salaryApprovals,
        vendors,
        providerPayments,
        pendingWithdrawals,
        withdrawalPayouts,
        expenses,
        suppliers,
        cashDeposits,
      ] = await Promise.all([
        readCount((supabase as any).from('approval_requests').select('id', { count: 'exact', head: true }).in('status', ['Pending Finance', 'Admin Approved'])),
        readCount((supabase as any).from('finance_coffee_lots').select('id', { count: 'exact', head: true }).eq('finance_status', 'READY_FOR_FINANCE').eq('payment_status', 'UNPAID')),
        readCount((supabase as any).from('employee_salary_payments').select('id', { count: 'exact', head: true }).in('status', ['pending_finance', 'processing'])),
        readCount((supabase as any).from('per_diem_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending').not('printed_at', 'is', null).not('approved_at', 'is', null).not('approved_by', 'is', null)),
        readCount((supabase as any).from('monthly_overtime_reviews').select('id', { count: 'exact', head: true }).eq('status', 'approved').in('payout_status', ['awaiting_finance', 'failed'])),
        readCount((supabase as any).from('approval_requests').select('id', { count: 'exact', head: true }).eq('type', 'Salary Payment').in('status', ['Pending Finance', 'Admin Approved'])),
        readCount((supabase as any).from('service_providers').select('id', { count: 'exact', head: true })),
        readCount((supabase as any).from('provider_submission_requests').select('id', { count: 'exact', head: true }).eq('status', 'awaiting_finance')),
        readCount((supabase as any).from('approval_requests').select('id', { count: 'exact', head: true }).eq('type', 'Withdrawal Request').eq('status', 'pending_finance')),
        readCount((supabase as any).from('approval_requests').select('id', { count: 'exact', head: true }).eq('type', 'Withdrawal Request').eq('status', 'approved').eq('channel', 'MOBILE_MONEY').in('payout_status', ['failed', 'processing'])),
        readCount((supabase as any).from('approval_requests').select('id', { count: 'exact', head: true }).eq('type', 'Expense Request').eq('status', 'Pending Finance')),
        readCount((supabase as any).from('suppliers').select('id', { count: 'exact', head: true })),
        readCount((supabase as any).from('finance_cash_transactions').select('id', { count: 'exact', head: true }).eq('transaction_type', 'DEPOSIT').eq('status', 'pending')),
      ]);

      return {
        approvals,
        coffee,
        salaries,
        perDiem,
        overtime,
        salaryApprovals,
        vendors,
        providerPayments,
        withdrawals: combineCounts(pendingWithdrawals, withdrawalPayouts),
        expenses,
        suppliers,
        cashDeposits,
      };
    },
  });

  const hrAndSalaries = data
    ? combineCounts(data.salaries, data.perDiem, data.overtime, data.salaryApprovals)
    : emptyCount;

  const vendorDetail = isLoading
    ? 'Loading payment releases…'
    : data?.providerPayments.error
      ? 'Awaiting-payment count unavailable'
      : `${(data?.providerPayments.value ?? 0).toLocaleString()} awaiting payment release`;

  const cards: DashboardCard[] = [
    {
      id: 'approvals',
      title: 'Approvals',
      description: 'Review and approve requests waiting for Finance.',
      icon: Zap,
      tone: 'bg-warning/15 text-warning',
      count: data?.approvals ?? emptyCount,
      countLabel: 'awaiting Finance',
      actionable: true,
    },
    {
      id: 'coffee',
      title: 'Coffee payments',
      description: 'Pay supplier lots that are ready for Finance.',
      icon: Coffee,
      tone: 'bg-primary/10 text-primary',
      count: data?.coffee ?? emptyCount,
      countLabel: 'lots ready to pay',
      actionable: true,
    },
    {
      id: 'hr',
      title: 'HR & salaries',
      description: 'Process salaries, per diem and staff payments.',
      icon: Users,
      tone: 'bg-accent/15 text-accent-foreground',
      count: hrAndSalaries,
      countLabel: 'items to process',
      actionable: true,
    },
    {
      id: 'vendor-accounts',
      title: 'Vendors',
      description: 'Open service-provider accounts and payment records.',
      icon: Landmark,
      tone: 'bg-secondary text-secondary-foreground',
      count: data?.vendors ?? emptyCount,
      countLabel: 'registered accounts',
      detail: vendorDetail,
    },
    {
      id: 'withdrawals',
      title: 'Withdrawals',
      description: 'Approve wallet withdrawals and resolve payouts.',
      icon: Wallet,
      tone: 'bg-primary/10 text-primary',
      count: data?.withdrawals ?? emptyCount,
      countLabel: 'needing attention',
      actionable: true,
    },
    {
      id: 'expenses',
      title: 'Expenses',
      description: 'Review company spending and expense requests.',
      icon: DollarSign,
      tone: 'bg-warning/15 text-warning',
      count: data?.expenses ?? emptyCount,
      countLabel: 'awaiting approval',
      actionable: true,
    },
    {
      id: 'cash-deposits',
      title: 'Cash deposits',
      description: 'Confirm cash deposits recorded by staff.',
      icon: BookOpen,
      tone: 'bg-accent/15 text-accent-foreground',
      count: data?.cashDeposits ?? emptyCount,
      countLabel: 'deposits to confirm',
      actionable: true,
    },
    {
      id: 'supplier-accounts',
      title: 'Supplier accounts',
      description: 'Check supplier kilograms, payments and balances.',
      icon: Users,
      tone: 'bg-primary/10 text-primary',
      count: data?.suppliers ?? emptyCount,
      countLabel: 'supplier profiles',
    },
    {
      id: 'advances',
      title: 'Supplier advances',
      description: 'Review advances and outstanding recoveries.',
      icon: HandCoins,
      tone: 'bg-secondary text-secondary-foreground',
    },
    {
      id: 'receipts',
      title: 'Payment receipts',
      description: 'Find, verify and print saved payment receipts.',
      icon: Receipt,
      tone: 'bg-primary/10 text-primary',
    },
    {
      id: 'daybook',
      title: 'Day book',
      description: 'Open the daily cash and transaction record.',
      icon: BookOpen,
      tone: 'bg-accent/15 text-accent-foreground',
    },
    {
      id: 'history',
      title: 'Payment history',
      description: 'Find completed payments and released payouts.',
      icon: History,
      tone: 'bg-muted text-muted-foreground',
    },
    {
      id: 'reports',
      title: 'Finance reports',
      description: 'Print and analyse saved Finance records.',
      icon: BarChart3,
      tone: 'bg-secondary text-secondary-foreground',
    },
  ];

  const unavailable = data
    ? [data.approvals, data.coffee, hrAndSalaries, data.vendors, data.withdrawals, data.expenses, data.suppliers, data.cashDeposits]
      .filter(result => result.error).length
    : 0;

  const renderCount = (card: DashboardCard) => {
    if (isLoading) return <span className="inline-block h-9 w-16 animate-pulse rounded-md bg-muted" aria-label="Loading count" />;
    if (!card.count || card.count.error) return '—';
    return (card.count.value ?? 0).toLocaleString();
  };

  const isDashboard = activeSection === 'dashboard';
  const selectedCard = cards.find(card => card.id === activeSection);

  return (
    <div className="space-y-4" data-testid="finance-dashboard">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl">{isDashboard ? 'Choose your work' : 'Finance workspaces'}</h3>
            <Badge variant="outline" className="bg-primary/5 text-primary">
              {selectedCard ? `Selected: ${selectedCard.title}` : 'Live saved records'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {isDashboard
              ? 'Select a card and its real items or tools will appear below. Counts refresh automatically.'
              : 'Use the selected workspace below, or select another card to change your work.'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="w-fit">
          <RefreshCw className={cn('mr-2 h-4 w-4', isFetching && 'animate-spin')} />
          Refresh counts
        </Button>
      </div>

      {unavailable > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Some counts are unavailable</AlertTitle>
          <AlertDescription>Those cards show a dash instead of a misleading zero. You can still select the workspace or refresh the counts.</AlertDescription>
        </Alert>
      )}

      <div
        role="group"
        aria-label="Finance workspace selectors"
        className={cn(
          isDashboard
            ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
            : 'flex gap-2 overflow-x-auto pb-2',
        )}
      >
        {cards.map(card => {
          const Icon = card.icon;
          const selected = activeSection === card.id;
          const hasAction = card.actionable && !card.count?.error && (card.count?.value ?? 0) > 0;
          return (
            <button
              key={card.id}
              type="button"
              aria-label={`Select ${card.title} workspace`}
              aria-pressed={selected}
              data-testid={`finance-card-${card.id}`}
              onClick={() => onNavigate(card.id)}
              className={cn(
                'group relative overflow-hidden rounded-xl border bg-card text-left shadow-sm transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                isDashboard ? 'min-h-[160px] p-4' : 'min-w-[190px] max-w-[220px] shrink-0 p-3',
                selected
                  ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                  : 'border-border/80 hover:border-primary/40 hover:bg-primary/5',
              )}
            >
              <div className={cn('absolute inset-y-0 left-0 w-1 bg-primary transition-opacity', selected ? 'opacity-100' : 'opacity-0')} />
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', card.tone)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{card.title}</p>
                    {!isDashboard && card.count && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {card.count.error ? 'Count unavailable' : `${(card.count.value ?? 0).toLocaleString()} ${card.countLabel || ''}`}
                      </p>
                    )}
                  </div>
                </div>
                {selected && <Check className="h-5 w-5 shrink-0 text-primary" aria-label="Selected" />}
                {isDashboard && !selected && card.actionable && !isLoading && (
                  <Badge variant={hasAction ? 'secondary' : 'outline'} className={cn(hasAction && 'bg-warning/15 text-foreground')}>
                    {card.count?.error ? 'Count unavailable' : hasAction ? 'Needs action' : 'Up to date'}
                  </Badge>
                )}
              </div>

              {isDashboard && (
                <div className="mt-4">
                  {card.count && (
                    <div className="flex items-baseline gap-2">
                      <div className="min-h-9 font-display text-3xl font-bold leading-none text-foreground">{renderCount(card)}</div>
                      {card.countLabel && <p className="text-xs text-muted-foreground">{card.countLabel}</p>}
                    </div>
                  )}
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{card.description}</p>
                  {card.detail && <p className="mt-1 text-xs font-medium text-primary">{card.detail}</p>}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
