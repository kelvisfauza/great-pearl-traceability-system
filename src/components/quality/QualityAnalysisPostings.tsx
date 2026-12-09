import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useQualityPostingCounts } from '@/components/quality/useQualityPostingCounts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { printSamplingOrder } from '@/components/v2/quality/tabs/SamplingOrdersTab';
import { RefreshCw, Mail, Eye, Loader2, Download, Save } from 'lucide-react';
import { labRows } from '@/lib/qualityLabReport';
import { SystemAnalysisFormButton } from '@/components/quality/SystemAnalysisFormButton';
import { postingReviewStage, hasSavedPostingReview } from '@/lib/qualityPostingReview';

const labels: Record<string,string> = {pending:'Awaiting review',reviewed:'Reviewed',needs_correction:'Needs correction'};
const stageLabels: Record<string,string> = {awaiting_links:'Awaiting link confirmation',awaiting_admin:'Awaiting administrator review',reviewed:'Administrator reviewed',needs_correction:'Needs correction'};
export default function QualityAnalysisPostings() {
  const { isAdmin, employee } = useAuth();
  const canLink = isAdmin() || ['tumwinealex@greatpearlcoffee.com','nuwagabagadaffi@greatpearlcoffee.com'].includes((employee?.email||'').toLowerCase());
  const [filter,setFilter] = useState('all');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(0);
  const [selected,setSelected] = useState<any>(null);
  const [notes,setNotes] = useState('');
  const [review,setReview] = useState('reviewed');
  const [fileUrl,setFileUrl] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [orderId,setOrderId] = useState('none');
  const [reviewers,setReviewers] = useState<Record<string,string>>({});
  const presenceRef = useRef<any>(null);
  const myName = employee?.name || employee?.email || 'Someone';
  const myKey = (employee?.email || 'anon').toLowerCase();
  useEffect(()=>{
    const ch = supabase.channel('quality-postings-review',{config:{presence:{key:myKey}}});
    ch.on('presence',{event:'sync'},()=>{
      const state:any = ch.presenceState(); const map:Record<string,string> = {};
      Object.entries(state).forEach(([key,metas]:any)=>{ if(key===myKey) return; (metas||[]).forEach((m:any)=>{ if(m.posting_id) map[m.posting_id]=m.name; }); });
      setReviewers(map);
    }).subscribe();
    presenceRef.current = ch;
    return ()=>{ supabase.removeChannel(ch); };
  },[myKey]);
  useEffect(()=>{ const ch=presenceRef.current; if(!ch) return; ch.track({posting_id: selected?.id || null, name: myName}).catch(()=>{}); },[selected?.id,myName]);
  const [deliveryId,setDeliveryId] = useState('none');
  const candidates=useQuery({queryKey:['quality-posting-candidates',selected?.id],enabled:!!selected,queryFn:async()=>{
    const res=await (supabase as any).rpc('quality_posting_candidates',{p_id:selected.id});if(res.error)throw res.error;return res.data;
  }});
  const quickCreate=async()=>{
    if(!selected||deliveryId==='none')return;
    const d=candidates.data?.deliveries?.find((x:any)=>x.id===deliveryId);
    const w=window.open('','_blank','width=800,height=1000');
    setBusy(true);setError('');
    try{
      const when=new Date(d?.date||selected.analysis_date||selected.received_at).toISOString();
      const by=(employee as any)?.name||employee?.email||'';
      const ins=await (supabase as any).from('quality_sampling_orders').insert({supplier_name:d?.supplier_name||selected.supplier_name||'Unknown',sample_type:'delivery',delivery_time:when,sampled_by:by,created_by_email:employee?.email||'',created_by_name:(employee as any)?.name||null,status:'assessed',received_at:when,received_by:by,assessed_by:by,assessed_at:when,linked_batch_number:d?.batch_number||selected.batch_number||null,linked_store_record_id:deliveryId,notes:`Created from quality posting ${selected.form_number||selected.subject||''}`.trim()}).select().single();
      if(ins.error)throw ins.error;
      const res=await (supabase as any).rpc('link_quality_posting',{p_id:selected.id,p_order_id:ins.data.id,p_delivery_id:deliveryId});
      if(res.error)throw res.error;
      printSamplingOrder(ins.data, w);
      await reloadSelected(selected.id);await refresh();
    }catch(e:any){w?.close();setError(e.message);}finally{setBusy(false);}
  };
  const link=async()=>{
    if(!selected)return;setBusy(true);setError('');
    try{const res=await (supabase as any).rpc('link_quality_posting',{p_id:selected.id,p_order_id:orderId==='none'?null:orderId,p_delivery_id:deliveryId==='none'?null:deliveryId});if(res.error)throw res.error;if(res.data?.ok!==true)throw new Error(res.data?.error||'Links were not confirmed');await reloadSelected(selected.id);await refresh();}
    catch(e:any){setError(e.message);}finally{setBusy(false);}
  };
  const rows = useQuery({queryKey:['quality-outlook-postings',filter,page,isAdmin()],refetchInterval:60_000,queryFn:async()=>{
    let q=(supabase as any).from('quality_analysis_postings').select('*, linked_delivery:coffee_records!quality_analysis_postings_linked_delivery_id_fkey(id,batch_number,supplier_name,date,kilograms)',{count:'exact'}).order('received_at',{ascending:false}).range(page*25,page*25+24);
    if(filter!=='all') q=q.eq('status',filter);
    const res=await q; if(res.error) throw res.error; return {items:res.data as any[],count:res.count as number};
  }});
  const pageFormNumbers=Array.from(new Set((rows.data?.items||[]).map((item:any)=>(item.form_number||'').trim()).filter(Boolean))).sort();
  const formCopies=useQuery({queryKey:['quality-posting-form-copies',pageFormNumbers],enabled:pageFormNumbers.length>0,queryFn:async()=>{
    const res=await (supabase as any).from('quality_analysis_postings').select('id,form_number,received_at,status,reviewed_at,linked_delivery_id,linked_at').in('form_number',pageFormNumbers).order('received_at',{ascending:false}).limit(1000);
    if(res.error)throw res.error;return res.data as any[];
  }});
  const otherCopies=(id:string)=>{const item=rows.data?.items.find((row:any)=>row.id===id);const key=(item?.form_number||'').trim().toLowerCase();return key?(formCopies.data||[]).filter((copy:any)=>copy.id!==id&&(copy.form_number||'').trim().toLowerCase()===key):[];};
  const linkedDeliveryLabel=(item:any)=>{const d=item.linked_delivery;if(!d)return item.linked_delivery_id?`Delivery ${item.linked_delivery_id}`:'No linked delivery';return [d.batch_number||'Batch not recorded',d.supplier_name||'Supplier not recorded',d.date?new Date(d.date).toLocaleDateString():'Date not recorded',d.kilograms!=null?`${d.kilograms} kg`:'Weight not recorded'].join(' · ');};
  const status=useQuery({queryKey:['quality-outlook-status'],refetchInterval:60_000,queryFn:async()=>{
    const res=await (supabase as any).rpc('quality_outlook_status'); if(res.error) throw res.error; return res.data;
  }});
  const counts=useQualityPostingCounts();
  const refresh=async()=>{await Promise.all([rows.refetch(),status.refetch(),counts.refetch()]);};
  const reloadSelected=async(id:string)=>{
    const res=await (supabase as any).from('quality_analysis_postings').select('*, linked_delivery:coffee_records!quality_analysis_postings_linked_delivery_id_fkey(id,batch_number,supplier_name,date,kilograms)').eq('id',id).single();
    if(res.error)throw res.error;
    setSelected(res.data);setOrderId(res.data.linked_sampling_order_id||'none');setDeliveryId(res.data.linked_delivery_id||'none');
    setNotes(res.data.review_notes??'');setReview(res.data.status==='pending'?'reviewed':res.data.status);
    return res.data;
  };
  const sync=async(action='sync')=>{
    setBusy(true);setError('');
    try {const res=await supabase.functions.invoke('quality-outlook-sync',{body:{action}});
      if(res.error) throw new Error(res.error instanceof FunctionsHttpError ? await res.error.context.text() : res.error.message);
      if(!res.data?.ok) throw new Error(res.data?.error ?? 'Outlook collection failed');
      await refresh();
    } catch(e:any){setError(e.message);} finally{setBusy(false);}
  };
  const open=async(item:any)=>{
    setOrderId(item.linked_sampling_order_id || 'none');setDeliveryId(item.linked_delivery_id || 'none');
    setSelected(item);setNotes(item.review_notes ?? '');setReview(item.status==='pending'?'reviewed':item.status);setFileUrl('');setError('');
    const result=await supabase.storage.from('quality-outlook-postings').createSignedUrl(item.storage_path,600);
    if(result.error)setError(result.error.message);else setFileUrl(result.data.signedUrl);
  };
  const save=async()=>{
    if(!selected)return;setBusy(true);setError('');
    try{const res=await (supabase as any).rpc('review_quality_posting',{p_id:selected.id,p_status:review,p_notes:notes});if(res.error)throw res.error;if(res.data?.ok!==true)throw new Error(res.data?.error||'Review was not saved');const saved=await reloadSelected(selected.id);if(!hasSavedPostingReview(saved,review))throw new Error('The saved review could not be confirmed. Refresh this posting before trying again.');setSelected(null);await refresh();}
    catch(e:any){setError(e.message);}finally{setBusy(false);}
  };
  const visible=rows.data?.items.filter(item=>[item.subject,item.sender_name,item.sender_email,item.form_number,item.supplier_name,item.batch_number,item.filename].join(' ').toLowerCase().includes(search.toLowerCase())) ?? [];
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold flex items-center gap-2"><Mail className="h-5 w-5"/>Quality Analysis Postings</h2>
      <p className="text-sm text-muted-foreground">Outlook · {status.data?.last_success_at ? `Last checked ${new Date(status.data.last_success_at).toLocaleString()}`:'Not checked yet'}</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={refresh}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button>
      <Button disabled={busy || status.data?.paused} onClick={()=>sync()}>{busy?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Mail className="mr-2 h-4 w-4"/>}Check Outlook</Button>
      {status.data?.paused && isAdmin() && <Button variant="outline" disabled={busy} onClick={()=>sync('resume')}>Resume collection</Button>}</div>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {([{key:'all',label:'Total postings',value:counts.data?.total},{key:'pending',label:'Awaiting review',value:counts.data?.pending},{key:'reviewed',label:'Reviewed',value:counts.data?.reviewed},{key:'needs_correction',label:'Needs correction',value:counts.data?.needs_correction}] as const).map(tile=>
        <Button variant="outline" key={tile.key} type="button" onClick={()=>{setFilter(tile.key);setPage(0);}} aria-pressed={filter===tile.key} className={`h-auto flex-col items-start whitespace-normal rounded-md border bg-card p-3 text-left transition-colors hover:border-primary/60 ${filter===tile.key?'border-primary ring-1 ring-primary/40':''}`}>
          <div className="text-2xl font-semibold tabular-nums">{counts.isLoading?<Loader2 className="h-5 w-5 animate-spin"/>:(tile.value ?? 0)}</div>
          <div className="text-sm text-muted-foreground">{tile.label}</div>
        </Button>)}
    </div>
    {(error || rows.error || formCopies.error || status.error || status.data?.last_error) && <Alert variant="destructive"><AlertDescription className="break-words">{error || (rows.error as Error)?.message || (formCopies.error as Error)?.message || (status.error as Error)?.message || status.data?.last_error}</AlertDescription></Alert>}
    <div className="flex flex-wrap gap-3"><Input className="max-w-sm" placeholder="Search this page" aria-label="Search postings" value={search} onChange={e=>setSearch(e.target.value)}/>
    <Select value={filter} onValueChange={v=>{setFilter(v);setPage(0);}}><SelectTrigger className="w-52"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All postings{counts.data?` (${counts.data.total})`:''}</SelectItem>{Object.entries(labels).map(([value,label])=><SelectItem key={value} value={value}>{label}{counts.data?` (${(counts.data as any)[value] ?? 0})`:''}</SelectItem>)}</SelectContent></Select></div>
    <div className="overflow-x-auto border rounded-md"><Table><TableHeader><TableRow><TableHead>Posted by</TableHead><TableHead>Analysis form</TableHead><TableHead>Supplier / Batch</TableHead><TableHead>Status</TableHead><TableHead>Attachment</TableHead></TableRow></TableHeader>
    <TableBody>{rows.isLoading?<TableRow><TableCell colSpan={5}>Loading postings…</TableCell></TableRow>:visible.length===0?<TableRow><TableCell colSpan={5} className="text-center py-10 text-muted-foreground">No quality analysis postings found.</TableCell></TableRow>:visible.map(item=>{const copies=otherCopies(item.id);return <TableRow key={item.id}>
      <TableCell><div>{item.sender_name || item.sender_email}</div></TableCell>
      <TableCell><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{item.form_number || 'Number not recorded'}</span>{copies.length>0 && <Badge variant="destructive">Repeated form number · {copies.length+1} copies</Badge>}</div><div className="text-xs text-muted-foreground mt-1">Received {new Date(item.received_at).toLocaleString()}</div><div className="text-xs mt-1">Linked delivery: {linkedDeliveryLabel(item)}</div><div className="text-sm text-muted-foreground max-w-64 break-words mt-1">{item.subject}</div></TableCell>
      <TableCell>{item.supplier_name || 'Not recorded'}<div className="text-sm text-muted-foreground">{item.batch_number || 'Batch not recorded'}</div><Badge variant="outline">{item.link_method ? (item.link_method==='admin_confirmed'?'Links confirmed':'Exact reference linked') : 'Unlinked'}</Badge></TableCell>
      <TableCell><Badge variant={item.status==='needs_correction'?'destructive':'secondary'}>{stageLabels[postingReviewStage(item)]}</Badge>{item.reviewed_at && <div className="text-xs text-muted-foreground mt-1">Review saved · {new Date(item.reviewed_at).toLocaleString()}</div>}</TableCell>
      <TableCell><Button size="sm" variant="outline" onClick={()=>{ if(reviewers[item.id] && !window.confirm(`${reviewers[item.id]} is already reviewing this posting. Open it anyway?`)) return; open(item); }}><Eye className="mr-2 h-4 w-4"/>Review</Button>{reviewers[item.id] && <div className="mt-1"><Badge variant="destructive">Being reviewed by {reviewers[item.id]}</Badge></div>}</TableCell>
    </TableRow>})}</TableBody></Table></div>
    <div className="flex justify-between items-center gap-3"><span className="text-sm text-muted-foreground">{rows.data?.count ?? 0} postings · Page {page+1}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page+1)*25 >= (rows.data?.count ?? 0)} onClick={()=>setPage(p=>p+1)}>Next</Button></div></div>
    <Dialog open={!!selected} onOpenChange={v=>{if(!v)setSelected(null);}}><DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Quality Analysis Posting</DialogTitle></DialogHeader>
      {selected && <>{reviewers[selected.id] && <Alert variant="destructive"><AlertDescription>{reviewers[selected.id]} is also reviewing this posting right now.</AlertDescription></Alert>}{otherCopies(selected.id).length>0 && <Alert variant="destructive"><AlertDescription><p className="font-medium">This form number is used by {otherCopies(selected.id).length+1} postings. Check the received date and linked delivery before saving.</p><ul className="mt-2 space-y-1">{otherCopies(selected.id).map((copy:any)=><li key={copy.id}>Other copy: received {new Date(copy.received_at).toLocaleString()} · {copy.linked_delivery_id?'Delivery linked':'Delivery not linked'} · {copy.reviewed_at?`Reviewed ${new Date(copy.reviewed_at).toLocaleString()}`:labels[copy.status]||copy.status}</li>)}</ul></AlertDescription></Alert>}<div className="space-y-1 break-words"><p className="font-medium">{selected.subject}</p><p className="text-sm text-muted-foreground">{selected.sender_name} · {selected.sender_email}</p><p className="text-sm">Form: {selected.form_number || 'Not recorded'} · Analysis date: {selected.analysis_date || 'Not recorded'}</p><p className="text-sm">Received: {new Date(selected.received_at).toLocaleString()}</p><p className="text-sm">Linked delivery: {linkedDeliveryLabel(selected)}</p></div>
      <div className="flex flex-wrap gap-2"><Badge variant="outline">{selected.linked_delivery_id?'Delivery linked':'Delivery not linked'}</Badge><Badge variant={selected.status==='needs_correction'?'destructive':'secondary'}>{stageLabels[postingReviewStage(selected)]}</Badge>{selected.reviewed_at && <span className="text-sm text-muted-foreground">Review saved · {new Date(selected.reviewed_at).toLocaleString()}</span>}</div>
      <div className="space-y-3 border-t pt-3"><h3 className="font-semibold">Sampling order & delivery</h3>
      {candidates.error && <Alert variant="destructive"><AlertDescription>{(candidates.error as Error).message}</AlertDescription></Alert>}
      <p className="text-sm">Sampling reference: {selected.sampling_order_number || 'Not recorded'} · {selected.link_method || 'Not linked'}</p>
      {canLink ? <><Select value={orderId} onValueChange={v=>{setOrderId(v);const order=candidates.data?.orders?.find((o:any)=>o.id===v);setDeliveryId(order?.linked_store_record_id || 'none');}}><SelectTrigger aria-label="Linked sampling order"><SelectValue placeholder="Sampling order"/></SelectTrigger><SelectContent><SelectItem value="none">No sampling order</SelectItem>{selected.linked_sampling_order_id && !candidates.data?.orders?.some((o:any)=>o.id===selected.linked_sampling_order_id) && <SelectItem value={selected.linked_sampling_order_id}>Current order · {selected.linked_sampling_order_id}</SelectItem>}{candidates.data?.orders?.map((o:any)=><SelectItem key={o.id} value={o.id}>{o.order_number} · {o.supplier_name} · {new Date(o.delivery_time).toLocaleDateString()} · {o.reason}</SelectItem>)}</SelectContent></Select>
      <Select value={deliveryId} onValueChange={setDeliveryId}><SelectTrigger aria-label="Linked delivery"><SelectValue placeholder="Delivery"/></SelectTrigger><SelectContent><SelectItem value="none">No delivery</SelectItem>{deliveryId!=='none' && !candidates.data?.deliveries?.some((d:any)=>d.id===deliveryId) && <SelectItem value={deliveryId}>Linked delivery · {deliveryId}</SelectItem>}{candidates.data?.deliveries?.map((d:any)=><SelectItem key={d.id} value={d.id}>{d.batch_number} · {d.supplier_name} · {d.date} · {d.kilograms} kg · {d.reason}</SelectItem>)}</SelectContent></Select><Button variant="outline" disabled={busy || candidates.isLoading} onClick={link}><Save className="mr-2 h-4 w-4"/>Confirm links</Button>{orderId==='none' && <Button variant="secondary" disabled={busy || candidates.isLoading || deliveryId==='none'} title={deliveryId==='none'?'Pick the delivery first':undefined} onClick={quickCreate}>Quick create sampling order & print</Button>}{orderId==='none' && deliveryId==='none' && <p className="text-xs text-muted-foreground w-full">Pick the delivery first to quick-create a sampling order.</p>}</> : <p className="text-sm break-words">Order: {selected.linked_sampling_order_id || 'Not linked'} · Delivery: {selected.linked_delivery_id || 'Not linked'}</p>}
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="border-t pt-3"><h3 className="font-semibold">Scanned lab results</h3>
        {selected.lab_extracted_at ? <><Table><TableBody>{labRows(selected).map(([label,value]) => <TableRow key={label}><TableCell>{label}</TableCell><TableCell>{value}</TableCell></TableRow>)}</TableBody></Table>
          {selected.lab_results?.comments && <p className="text-sm">{selected.lab_results.comments}</p>}
          {selected.status === 'reviewed' && selected.linked_delivery_id && <SystemAnalysisFormButton recordId={selected.linked_delivery_id} />}
        </> : <p className="text-sm text-muted-foreground">Awaiting lab scan</p>}
      </div>
      {fileUrl && <><Button asChild variant="outline"><a href={fileUrl} target="_blank" rel="noopener noreferrer"><Download className="mr-2 h-4 w-4"/>{selected.filename}</a></Button>{selected.mime_type.startsWith('image/')?<img src={fileUrl} alt="Quality analysis form" className="max-h-[50vh] w-full object-contain"/>:<iframe src={fileUrl} title="Quality analysis attachment" className="w-full h-[50vh] border rounded-md"/>}</>}
      {isAdmin()?<><h3 className="font-semibold border-t pt-3">Administrator review</h3><Select value={review} onValueChange={setReview}><SelectTrigger aria-label="Review status"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(labels).map(([value,label])=><SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select><Textarea aria-label="Administrator review notes" placeholder="Review notes" maxLength={4000} value={notes} onChange={e=>setNotes(e.target.value)}/><Button disabled={busy} onClick={save}><Save className="mr-2 h-4 w-4"/>{busy?'Saving…':'Save administrator review'}</Button></>:<p className="text-sm">{selected.review_notes || 'No administrator notes yet.'}</p>}</>}
    </DialogContent></Dialog>
  </section>;
}