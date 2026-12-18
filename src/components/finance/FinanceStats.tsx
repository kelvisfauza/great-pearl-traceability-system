import type { ElementType } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowUpRight,
  CheckCircle2,
  Coffee,
  DollarSign,
  ReceiptText,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFinanceStats } from '@/hooks/useFinanceStats';
import { cn } from '@/lib/utils';

const money = (value: number) => `UGX ${Math.abs(Number(value) || 0).toLocaleString()}`;

export const FinanceCompletedToday = () => {
  const { stats, loading } = useFinanceStats();

  return (
    <div className="w-full max-w-sm rounded-2xl border border-primary-foreground/15 bg-primary-foreground/10 p-5 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary-foreground/70">Today&apos;s output</p>
          <p className="mt-1 text-sm text-primary-foreground/80">Supplier payments and confirmed deposits</p>
        </div>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15">
          <CheckCircle2 className="h-5 w-5" />
        </span>
      </div>
      {loading ? (
        <div className="mt-5 space-y-2">
          <Skeleton className="h-9 w-28 bg-primary-foreground/15" />
          <Skeleton className="h-4 w-40 bg-primary-foreground/15" />
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-3xl font-semibold tracking-tight">{stats.completedToday}</p>
            <p className="text-xs text-primary-foreground/70">completed {stats.completedToday === 1 ? 'transaction' : 'transactions'}</p>
          </div>
          <p className="text-right text-sm font-semibold">{money(stats.completedTodayAmount)}</p>
        </div>
      )}
    </div>
  );
};

type StatCardProps = {
  label: string;
  value: string | number;
  detail: string;
  icon: ElementType;
  target: string;
  onNavigate: (section: string) => void;
  negative?: boolean;
};

const StatCard = ({ label, value, detail, icon: Icon, target, onNavigate, negative = false }: StatCardProps) => (
  <Card className="group h-full overflow-hidden border-border/70 bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
    <button
      type="button"
      onClick={() => onNavigate(target)}
      className="h-full w-full rounded-[inherit] text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      aria-label={`${label}: ${value}. Open ${target === 'coffee' ? 'coffee payments' : target === 'history' ? 'history' : target === 'daybook' ? 'day book' : 'Action needed'}`}
    >
      <CardContent className="flex h-full flex-col justify-between gap-5 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <span className={cn(
            'flex h-10 w-10 items-center justify-center rounded-xl',
            negative ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
          )}>
            <Icon className="h-5 w-5" />
          </span>
          <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
          <p className={cn('mt-1.5 text-2xl font-semibold tracking-tight', negative && 'text-destructive')}>{value}</p>
          <p className={cn('mt-1 flex items-center gap-1.5 text-xs text-muted-foreground', negative && 'text-destructive')}>
            {negative ? <TrendingDown className="h-3.5 w-3.5" /> : target === 'daybook' ? <TrendingUp className="h-3.5 w-3.5" /> : null}
            {detail}
          </p>
        </div>
      </CardContent>
    </button>
  </Card>
);

type FinanceStatsProps = {
  onNavigate: (section: string) => void;
};

export const FinanceStats = ({ onNavigate }: FinanceStatsProps) => {
  const { stats, loading } = useFinanceStats();

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Card key={item} className="border-border/70">
            <CardContent className="space-y-4 p-5">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Coffee payments"
        value={stats.pendingCoffeePayments}
        detail={`${money(stats.pendingCoffeeAmount)} awaiting payment`}
        icon={Coffee}
        target="coffee"
        onNavigate={onNavigate}
      />
      <StatCard
        label="Expense requests"
        value={stats.pendingExpenseRequests}
        detail={`${money(stats.pendingExpenseAmount)} in expense requests`}
        icon={ReceiptText}
        target="action"
        onNavigate={onNavigate}
      />
      <StatCard
        label="Available cash"
        value={`${stats.availableCash < 0 ? '−' : ''}${money(stats.availableCash)}`}
        detail={stats.availableCash < 0 ? 'Finance advance must be cleared first' : stats.availableCash > 0 ? 'Confirmed cash ready for use' : 'No confirmed cash available'}
        icon={DollarSign}
        target="daybook"
        onNavigate={onNavigate}
        negative={stats.availableCash < 0}
      />
      <StatCard
        label="Completed today"
        value={stats.completedToday}
        detail={`${money(stats.completedTodayAmount)} processed`}
        icon={CheckCircle2}
        target="history"
        onNavigate={onNavigate}
      />
    </div>
  );
};
