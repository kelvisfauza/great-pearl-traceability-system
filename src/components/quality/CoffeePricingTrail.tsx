import { useState } from 'react';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { pricingNumber, qualityPricingTrail, type PricingTrail } from '@/lib/coffeePricingTrail';
import type { QualityCalculatorInputs } from '@/lib/qualityPriceCalculator';

export function PricingTrailDetails({ trail }: { trail: PricingTrail }) {
  return (
    <div className="min-w-0 space-y-3">
      {trail.rejection && <p className="text-sm text-destructive">Rejected: {trail.rejection}</p>}
      <ol className="divide-y divide-border">
        {trail.steps.map((step, index) => (
          <li key={`${index}-${step.label}`} className="grid min-w-0 grid-cols-1 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <p className="text-sm font-medium">{index + 1}. {step.label}</p>
              <p className="mt-1 break-words font-mono text-xs text-muted-foreground">{step.formula}</p>
            </div>
            <div className="text-left text-sm tabular-nums sm:text-right">
              <p className={step.change !== undefined && step.change < 0 ? 'text-destructive' : 'text-foreground'}>
                {step.change === undefined ? '' : step.change < 0 ? '− ' : '+ '}{pricingNumber(step.value)} {step.unit}
              </p>
              {step.balance !== undefined && <p className="text-xs text-muted-foreground">Running price: {pricingNumber(step.balance)} UGX/kg</p>}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 font-semibold">
        <span>Calculated price</span>
        <span className="text-primary">{trail.rejection ? 'REJECTED' : trail.finalPrice === null ? '—' : `${pricingNumber(trail.finalPrice)} UGX/kg`}</span>
      </div>
    </div>
  );
}

export default function CoffeePricingTrail({ inputs, coffeeType }: { inputs: QualityCalculatorInputs; coffeeType: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'final' | 'outturn'>('final');
  return (
    <section className="min-w-0 border-t border-border pt-4">
      <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)} className="max-w-full gap-2">
        <Calculator className="h-4 w-4 shrink-0" /> Calculation trail
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </Button>
      {open && <div className="mt-4 min-w-0">
        {coffeeType.toLowerCase().includes('arabica') && <Tabs value={mode} onValueChange={(value) => setMode(value === 'outturn' ? 'outturn' : 'final')} className="mb-3">
          <TabsList><TabsTrigger value="final">Final price</TabsTrigger><TabsTrigger value="outturn">Outturn price</TabsTrigger></TabsList>
        </Tabs>}
        <PricingTrailDetails trail={qualityPricingTrail(inputs, coffeeType, mode)} />
      </div>}
    </section>
  );
}