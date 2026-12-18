import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Coffee,
  HandCoins,
  Inbox,
  Landmark,
  ReceiptText,
  RefreshCw,
  WalletCards,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useFinanceStats } from '@/hooks/useFinanceStats';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type WorkRequest = {
  id: string;
  type: string | null;
  title: string | null;
  amount: number | null;
  created_at: string | null;
  requestedby: string | null;
  requestedby_name?: string | null;
};

type FinanceWorkQueueProps = {
  onNavigate: (section: string) => void;
  onOpenAdvance: () => void;
};

const money = (value: number) => `UGX ${(Number(value) || 0).toLocaleString()}`;

const waitingTime = (value: string | null) => {
  if (!value) return 'Waiting time unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waiting time unavailable';
  return `Waiting ${formatDistanceToNowStrict(date)}`;
};

export const FinanceWorkQueue = ({ onNavigate, onOpenAdvance }: FinanceWorkQueueProps) => {
  const { stats, loading: statsLoading, refetch: refetchStats } = useFinanceStats();
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['finance-v1-work-queue'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const [requestsResponse, perDiemResponse, depositsResponse] = await Promise.all([
        supabase
          .from('approval_requests')
          .select('id,type,title,amount,created_at,requestedby,requestedby_name', { count: 'exact' })
          .in('status', ['Pending Finance', 'Admin Approved', 'pending_finance'])
          .order('created_at', { ascending: true })
          .limit(5),
        supabase
          .from('per_diem_requests')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending')
          .not('approved_at', 'is', null)
          .not('approved_by', 'is', null)
          .not('printed_at', 'is', null),
        supabase
          .from('finance_cash_transactions')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending'),
      ]);

      if (requestsResponse.error) throw requestsResponse.error;
      if (perDiemResponse.error) throw perDiemResponse.error;
      if (depositsResponse.error) throw depositsResponse.error;

      return {
        requests: (requestsResponse.data || []) as WorkRequest[],
        requestCount: requestsResponse.count || 0,
        perDiemCount: perDiemResponse.count || 0,
        depositCount: depositsResponse.count || 0,
      };
    },
  });

  const requests = data?.requests || [];
  const requestCount = data?.requestCount || 0;
  const perDiemCount = data?.perDiemCount || 0;
  const depositCount = data?.depositCount || 0;
  const totalOpen = stats.pendingCoffeePayments + requestCount + perDiemCount + depositCount;
  const loading = isLoading || statsLoading;

  const refresh = () => {
    void refetch();
    void refetchStats();
  };

  const categoryRows = [
    {
      label: 'Coffee lots to pay',
      detail: money(stats.pendingCoffeeAmount),
      count: stats.pendingCoffeePayments,
      icon: Coffee,
      target: 'coffee',
    },
    {
      label: 'Per diem awards',
      detail: 'Admin-approved requests',
      count: perDiemCount,
      icon: WalletCards,
      target: 'action',
    },
    {
      label: 'Cash deposits to confirm',
      detail: 'Confirm recorded cash received',
      count: depositCount,
      icon: Landmark,
      target: 'action',
    },
  ];

  return (
    <Card className="overflow-hidden border-border/70 shadow-sm" data-testid="finance-work-queue">
      <CardHeader className="border-b bg-card px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg">Your work queue</CardTitle>
                <Badge variant={totalOpen > 0 ? 'secondary' : 'outline'}>
                  {loading ? 'Checking…' : `${totalOpen} open`}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">Start with the oldest request, then clear the other waiting work.</p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={isFetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isFetching && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {error ? (
          <Alert variant="destructive" className="m-4 w-auto">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Work queue unavailable</AlertTitle>
            <AlertDescription>The saved Finance work could not be read. Use Refresh to try again; no empty queue is assumed.</AlertDescription>
          </Alert>
        ) : (
          <div className="grid 2xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.75fr)]">
            <section aria-label="Oldest Finance requests" className="border-b p-4 sm:p-5 2xl:border-b-0 2xl:border-r">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Next requests</h3>
                <span className="text-xs text-muted-foreground">Oldest first</span>
              </div>
              {isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((item) => <Skeleton key={item} className="h-[76px] w-full rounded-xl" />)}
                </div>
              ) : requests.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 p-6 text-center">
                  <CheckCircle2 className="mb-3 h-8 w-8 text-success" />
                  <p className="font-medium">No Finance-stage requests waiting</p>
                  <p className="mt-1 text-sm text-muted-foreground">Check the other waiting work or open a quick tool.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {requests.map((request) => {
                    const isWithdrawal = `${request.type || ''} ${request.title || ''}`.toLowerCase().includes('withdrawal');
                    const target = isWithdrawal ? 'withdrawals' : 'action';
                    return (
                      <button
                        type="button"
                        key={request.id}
                        onClick={() => onNavigate(target)}
                        className="group flex w-full flex-col gap-3 rounded-xl border border-border/70 bg-card p-3 text-left transition-all duration-200 hover:border-primary/35 hover:bg-primary/5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center"
                      >
                        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground sm:flex">
                          {isWithdrawal ? <WalletCards className="h-4 w-4" /> : <ReceiptText className="h-4 w-4" />}
                        </span>
                        <span className="w-full min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="truncate text-sm font-semibold">{request.title || request.type || 'Finance request'}</span>
                            <Badge variant="outline" className="text-[10px] font-normal">{request.type || 'Request'}</Badge>
                          </span>
                          <span className="mt-1 block truncate text-xs text-muted-foreground">
                            {request.requestedby_name || request.requestedby || 'Staff request'} · {waitingTime(request.created_at)}
                          </span>
                        </span>
                        <span className="flex w-full shrink-0 items-center justify-between border-t pt-2 text-right sm:block sm:w-auto sm:border-0 sm:pt-0">
                          <span className="block text-sm font-semibold">{money(Number(request.amount) || 0)}</span>
                          <span className="flex items-center justify-end gap-1 text-xs text-primary sm:mt-1">
                            Open <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  {requestCount > requests.length && (
                    <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => onNavigate('action')}>
                      View all {requestCount} requests <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  )}
                </div>
              )}
            </section>

            <aside className="bg-muted/20 p-4 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold">Also waiting</h3>
              <div className="grid gap-2 sm:grid-cols-3 2xl:grid-cols-1">
                {categoryRows.map((row) => (
                  <button
                    type="button"
                    key={row.label}
                    onClick={() => onNavigate(row.target)}
                    className="flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/35 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <row.icon className="h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{row.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{row.detail}</span>
                    </span>
                    <Badge variant={row.count > 0 ? 'secondary' : 'outline'}>{row.count}</Badge>
                  </button>
                ))}
              </div>

              <Separator className="my-5" />

              <div className="mb-3 flex items-center gap-2">
                <Inbox className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold">Quick tools</h3>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-2">
                <Button type="button" variant="outline" size="sm" className="h-auto justify-start whitespace-normal px-3 py-2.5 text-left" onClick={onOpenAdvance}>
                  <HandCoins className="mr-2 h-4 w-4 shrink-0" /> Supplier advance
                </Button>
                <Button type="button" variant="outline" size="sm" className="h-auto justify-start whitespace-normal px-3 py-2.5 text-left" onClick={() => onNavigate('receipts')}>
                  <ReceiptText className="mr-2 h-4 w-4 shrink-0" /> Find receipt
                </Button>
                <Button type="button" variant="outline" size="sm" className="h-auto justify-start whitespace-normal px-3 py-2.5 text-left" onClick={() => onNavigate('daybook')}>
                  <BookOpen className="mr-2 h-4 w-4 shrink-0" /> Day book
                </Button>
                <Button type="button" variant="outline" size="sm" className="h-auto justify-start whitespace-normal px-3 py-2.5 text-left" onClick={() => onNavigate('reports')}>
                  <BarChart3 className="mr-2 h-4 w-4 shrink-0" /> Reports
                </Button>
              </div>
            </aside>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
