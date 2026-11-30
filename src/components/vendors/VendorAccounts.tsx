import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useVendorAccounts, vendorAction, loadVendorStatement } from '@/hooks/useVendorAccounts';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ArrowLeft, Plus, RefreshCw, Search, Users } from 'lucide-react';
import VendorStatement from './VendorStatement';
import ActiveFilterChips from '@/components/admin/ActiveFilterChips';

const emptyForm = { name: '', phone: '', email: '', service_category: 'services', notes: '' };

export default function VendorAccounts() {
  const { toast } = useToast();
  const client = useQueryClient();
  const { data: vendors = [], isLoading, error, refetch } = useVendorAccounts();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const history = useQuery({ queryKey: ['vendor-statement', selected], enabled: Boolean(selected), queryFn: () => loadVendorStatement(selected) });
  const create = async () => {
    setSaving(true);
    try {
      const result = await vendorAction('create', { details: form });
      await client.invalidateQueries({ queryKey: ['vendor-accounts'] });
      await client.invalidateQueries({ queryKey: ['saved-service-providers'] });
      setSelected(result.vendor.id); setOpen(false); setForm(emptyForm);
      toast({ title: 'Vendor account created', description: result.vendor.vendor_number });
    } catch (e) { toast({ title: 'Account not created', description: e instanceof Error ? e.message : 'Please try again', variant: 'destructive' }); }
    finally { setSaving(false); }
  };
  const vendor = history.data?.vendor;
  return <section className="space-y-5">
    <div className="flex items-center justify-between flex-wrap gap-3">
      <div><h2 className="text-2xl font-display">Vendor accounts</h2><p className="text-sm text-muted-foreground">{vendors.length} service providers</p></div>
      <div className="flex gap-2">
        <Button variant="outline" size="icon" aria-label="Refresh vendor accounts" title="Refresh" onClick={() => { refetch(); if (selected) { history.refetch(); } }}><RefreshCw className="h-4 w-4" /></Button>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />New vendor</Button>
      </div>
    </div>
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {selected ? <>
      <Button variant="ghost" onClick={() => setSelected('')}><ArrowLeft className="h-4 w-4 mr-2" />All vendors</Button>
      {history.isLoading ? <p className="text-muted-foreground">Loading account…</p> : history.error ? <p role="alert" className="text-destructive">{history.error.message}</p> : vendor ? <>
        <header className="border-b pb-4 space-y-2">
          <Badge variant="outline">{vendor.vendor_number}</Badge>
          <h3 className="text-2xl font-display break-words">{vendor.name}</h3>
          <p className="text-muted-foreground break-words">{vendor.service_category.replace(/_/g, ' ')} · {vendor.phone || 'No phone'}{vendor.email ? ` · ${vendor.email}` : ''}</p>
          {vendor.notes && <p className="text-sm">{vendor.notes}</p>}
          <Button variant="outline" size="sm" onClick={() => window.open(`/submit-request?vendor=${vendor.id}`, '_blank', 'noopener,noreferrer')}>New payment request</Button>
        </header>
        {history.isRefetchError && <p role="alert" className="text-destructive">Account refresh failed. Reload before printing a current statement.</p>}
        <VendorStatement key={selected} vendor={vendor} requests={history.data.requests} payments={history.data.payments} refreshing={history.isFetching || history.isRefetchError} />
      </> : null}
    </> : <>
      <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search vendor accounts" className={`pl-9 ${search.trim() ? 'border-primary ring-1 ring-primary/30' : ''}`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, vendor number or phone" /></div>
      <ActiveFilterChips filters={search.trim() ? [{ key: 'search', label: 'Vendor', value: search.trim() }] : []} onClear={() => setSearch('')} />
      {isLoading ? <p className="text-muted-foreground">Loading vendors…</p> : <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{vendors.filter(v => `${v.name} ${v.vendor_number} ${v.phone}`.toLowerCase().includes(search.toLowerCase())).map(v => <Button key={v.id} variant="outline" className="h-auto p-4 justify-start whitespace-normal text-left" onClick={() => { setSelected(v.id); }}><Users className="h-5 w-5 mr-3 shrink-0 text-primary" /><span className="min-w-0 space-y-1"><span className="block font-semibold break-words">{v.name}</span><span className="block text-xs text-muted-foreground break-words">{v.vendor_number} · {v.service_category.replace(/_/g, ' ')}</span><span className="block text-xs text-muted-foreground">{v.phone || 'No phone'}</span></span></Button>)}</div>}
      {!isLoading && !error && !vendors.some(v => `${v.name} ${v.vendor_number} ${v.phone}`.toLowerCase().includes(search.toLowerCase())) && <p className="text-muted-foreground">No matching vendor accounts.</p>}
    </>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>New vendor account</DialogTitle></DialogHeader><div className="space-y-4">
      <div className="space-y-2"><Label htmlFor="vendor-name">Vendor name</Label><Input id="vendor-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} maxLength={200} /></div>
      <div className="space-y-2"><Label htmlFor="vendor-phone">Phone</Label><Input id="vendor-phone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></div>
      <div className="space-y-2"><Label htmlFor="vendor-email">Email (optional)</Label><Input id="vendor-email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></div>
      <div className="space-y-2"><Label>Service category</Label><Select value={form.service_category} onValueChange={value => setForm(f => ({ ...f, service_category: value }))}><SelectTrigger aria-label="Service category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="meals_catering">Meals / Catering</SelectItem><SelectItem value="services">Other services</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="vendor-notes">Notes (optional)</Label><Textarea id="vendor-notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
    </div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={saving || form.name.trim().length < 2 || !form.phone.trim()} onClick={create}>{saving ? 'Creating…' : 'Create account'}</Button></DialogFooter></DialogContent></Dialog>
  </section>;
}