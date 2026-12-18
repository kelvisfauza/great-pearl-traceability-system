import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface DayBookData {
  date: string;
  openingBalance: number;
  closingBalance: number;
  totalCashIn: number;
  totalCashOut: number;
  totalPurchases: number;
  totalSales: number;
  cashInTransactions: {
    type: string;
    description: string;
    amount: number;
    reference: string;
    inputBy?: string;
  }[];
  cashOutTransactions: {
    type: string;
    description: string;
    amount: number;
    reference: string;
    inputBy?: string;
  }[];
  purchases: {
    supplier: string;
    batchNumber: string;
    kilograms: number;
    amount: number;
    coffeeType: string;
    inputBy: string;
  }[];
  sales: {
    customer: string;
    coffeeType: string;
    weight: number;
    amount: number;
    inputBy: string;
  }[];
  suppliersPaid: {
    supplier: string;
    amount: number;
    batchNumber: string;
    advanceRecovered?: number;
    inputBy?: string;
  }[];
  advancesGiven: {
    supplier: string;
    amount: number;
    reference: string;
    inputBy?: string;
  }[];
  overtimeAdvances: {
    employee: string;
    amount: number;
    status: string;
  }[];
  totalOvertimeAdvances: number;
}

export const useDayBookData = (selectedDate: Date = new Date()) => {
  const [dayBookData, setDayBookData] = useState<DayBookData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Debounce to prevent excessive fetching when date changes rapidly
    const timeoutId = setTimeout(() => {
      fetchDayBookData();
    }, 300);
    
    return () => clearTimeout(timeoutId);
  }, [selectedDate]);

  const fetchDayBookData = async () => {
    setLoading(true);
    try {
      // Use local timezone date to match database records
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      const startOfDay = new Date(dateStr);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(dateStr);
      endOfDay.setHours(23, 59, 59, 999);

      const report: DayBookData = {
        date: dateStr,
        openingBalance: 0,
        closingBalance: 0,
        totalCashIn: 0,
        totalCashOut: 0,
        totalPurchases: 0,
        totalSales: 0,
        cashInTransactions: [],
        cashOutTransactions: [],
        purchases: [],
        sales: [],
        suppliersPaid: [],
        advancesGiven: [],
        overtimeAdvances: [],
        totalOvertimeAdvances: 0
      };

      // Calculate opening balance (sum of all confirmed transactions before today)
      const { data: transactionsBeforeToday } = await supabase
        .from('finance_cash_transactions')
        .select('amount')
        .eq('status', 'confirmed')
        .lt('confirmed_at', startOfDay.toISOString());

      if (transactionsBeforeToday && transactionsBeforeToday.length > 0) {
        report.openingBalance = transactionsBeforeToday.reduce((sum, t) => sum + Number(t.amount), 0);
      }

      // Fetch all cash transactions for the day (by confirmed date) - optimized with limited columns
      const { data: cashTransactions } = await supabase
        .from('finance_cash_transactions')
        .select('transaction_type, amount, notes, reference, confirmed_at, created_by')
        .eq('status', 'confirmed')
        .gte('confirmed_at', startOfDay.toISOString())
        .lte('confirmed_at', endOfDay.toISOString())
        .order('confirmed_at', { ascending: true });

      if (cashTransactions) {
        cashTransactions.forEach(transaction => {
          const amount = Math.abs(Number(transaction.amount));
          
          // Create friendly type labels
          let typeLabel = transaction.transaction_type;
          if (transaction.transaction_type === 'ADVANCE_RECOVERY') {
            typeLabel = 'Advance Recovery';
          } else if (transaction.transaction_type === 'DEPOSIT') {
            typeLabel = 'Cash Deposit';
          } else if (transaction.transaction_type === 'PAYMENT') {
            typeLabel = 'Payment';
          } else if (transaction.transaction_type === 'EXPENSE') {
            typeLabel = 'Expense';
          }
          
          const txData = {
            type: typeLabel,
            description: transaction.notes || transaction.transaction_type,
            amount: amount,
            reference: transaction.reference || '',
            inputBy: transaction.created_by || 'System'
          };

          if (transaction.transaction_type === 'DEPOSIT' || transaction.transaction_type === 'ADVANCE_RECOVERY') {
            report.totalCashIn += amount;
            report.cashInTransactions.push(txData);
          } else if (transaction.transaction_type === 'PAYMENT' || transaction.transaction_type === 'EXPENSE') {
            report.totalCashOut += amount;
            report.cashOutTransactions.push(txData);
            
            // Add to suppliers paid (only for PAYMENT type)
            if (transaction.transaction_type === 'PAYMENT') {
              const supplierMatch = transaction.notes?.match(/Payment to (.+?) -/);
              if (supplierMatch) {
                report.suppliersPaid.push({
                  supplier: supplierMatch[1]!,
                  amount: amount,
                  batchNumber: transaction.reference || '',
                  inputBy: transaction.created_by || 'System'
                });
              }
            }
          }
        });
      }

      // Fetch supplier advances from the current Supabase source of truth.
      const { data: advances, error: advancesError } = await supabase
        .from('supplier_advances')
        .select('id, supplier_id, issued_by, issued_at, amount_ugx, description, suppliers(name, code)')
        .gte('issued_at', startOfDay.toISOString())
        .lte('issued_at', endOfDay.toISOString());

      if (advancesError) console.error('Error fetching day book advances:', advancesError);
      (advances || []).forEach((advance: any) => {
        const advanceAmount = Number(advance.amount_ugx) || 0;
        const supplierName = advance.suppliers?.name || 'Unknown';
        const reference = advance.suppliers?.code || advance.id;
        
        report.totalCashOut += advanceAmount;
        report.advancesGiven.push({
          supplier: supplierName,
          amount: advanceAmount,
          reference
        });

        report.cashOutTransactions.push({
          type: 'Advance Given',
          description: `Advance to ${supplierName}`,
          amount: advanceAmount,
          reference,
          inputBy: advance.issued_by || 'Unknown'
        });
      });

      // Fetch payment records from supplier_payments table for the day
      const { data: paymentRecords } = await supabase
        .from('supplier_payments')
        .select('amount_paid_ugx, supplier_id, reference, suppliers(name)')
        .gte('created_at', startOfDay.toISOString())
        .lte('created_at', endOfDay.toISOString())
        .eq('status', 'POSTED');

      if (paymentRecords) {
        (paymentRecords as any[]).forEach(payment => {
          const amount = Number(payment.amount_paid_ugx) || 0;
          const supplierName = payment.suppliers?.name || 'Unknown';
          
          report.totalCashOut += amount;
          report.cashOutTransactions.push({
            type: 'Coffee Payment',
            description: `Payment to ${supplierName}`,
            amount: amount,
            reference: payment.reference || '',
            inputBy: 'Finance'
          });

          report.suppliersPaid.push({
            supplier: supplierName,
            amount: amount,
            batchNumber: payment.reference || '',
            inputBy: 'Finance'
          });
        });
      }

      // Fetch purchases from Supabase; values come from their linked finance lots.
      const { data: purchases, error: purchasesError } = await supabase
        .from('coffee_records')
        .select('id, supplier_name, batch_number, kilograms, coffee_type, created_by, finance_coffee_lots(total_amount_ugx)')
        .eq('date', dateStr);

      if (purchasesError) console.error('Error fetching day book purchases:', purchasesError);
      (purchases || []).forEach((purchase: any) => {
        const linkedLots = Array.isArray(purchase.finance_coffee_lots)
          ? purchase.finance_coffee_lots
          : purchase.finance_coffee_lots ? [purchase.finance_coffee_lots] : [];
        const purchaseAmount = linkedLots.reduce(
          (sum: number, lot: any) => sum + (Number(lot.total_amount_ugx) || 0),
          0
        );
        const kilograms = Number(purchase.kilograms) || 0;
        
        report.totalPurchases += purchaseAmount;
        report.purchases.push({
          supplier: purchase.supplier_name || 'Unknown',
          batchNumber: purchase.batch_number || purchase.id,
          kilograms: kilograms,
          amount: purchaseAmount,
          coffeeType: purchase.coffee_type || 'Unknown',
          inputBy: purchase.created_by || 'Store'
        });
      });

      // Fetch sales from Supabase for the day (by sale date, not record creation date)
      const { data: salesData } = await supabase
        .from('sales_transactions')
        .select('customer, coffee_type, weight, total_amount, date')
        .eq('date', dateStr);

      if (salesData) {
        salesData.forEach(sale => {
          const saleAmount = Number(sale.total_amount) || 0;
          const weight = Number(sale.weight) || 0;
          
          report.totalSales += saleAmount;
          report.sales.push({
            customer: sale.customer,
            coffeeType: sale.coffee_type,
            weight: weight,
            amount: saleAmount,
            inputBy: 'Sales'
          });
        });
      }

      // Fetch overtime/money requests (salary advances) for the day
      const { data: moneyRequests } = await supabase
        .from('approval_requests')
        .select('*')
        .in('type', ['Salary Advance', 'Withdrawal Request', 'Lunch/Refreshment Request', 'Money Request'])
        .gte('created_at', startOfDay.toISOString())
        .lte('created_at', endOfDay.toISOString())
        .in('status', ['Pending', 'Finance Approved', 'Approved', 'pending', 'finance_approved', 'approved']);

      if (moneyRequests) {
        (moneyRequests as any[]).forEach(request => {
          const amount = Number(request.amount) || 0;
          report.totalOvertimeAdvances += amount;
          report.overtimeAdvances.push({
            employee: request.requestedby_name || request.requestedby || 'Unknown',
            amount: amount,
            status: request.status
          });
        });
      }

      // Calculate closing balance
      report.closingBalance = report.openingBalance + report.totalCashIn - report.totalCashOut;

      setDayBookData(report);
    } catch (error) {
      console.error('Error fetching day book data:', error);
    } finally {
      setLoading(false);
    }
  };

  return { dayBookData, loading, refetch: fetchDayBookData };
};