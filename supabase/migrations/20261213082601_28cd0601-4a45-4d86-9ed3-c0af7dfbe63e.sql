CREATE OR REPLACE FUNCTION per_diem_private.award(p_id uuid)
 RETURNS public.per_diem_requests
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r public.per_diem_requests%rowtype; aid uuid; actor text; uid text;
begin
 if auth.uid() is null or not public.is_active_staff() or not public.can_process_finance() then raise exception 'Only an active Finance-authorized processor may award per diem'; end if;
 select * into r from public.per_diem_requests where id=p_id for update;
 if r.id is null or r.status<>'pending' or r.printed_at is null or r.approved_at is null or r.approved_by is null then raise exception 'Administrator approval is required before awarding per diem'; end if;
 perform pg_advisory_xact_lock(hashtext('per_diem_sunday:'||r.employee_id::text));
 perform per_diem_private.check_sunday(r);
 if not exists(select 1 from public.employees where id=r.employee_id and disabled is not true) then raise exception 'Employee account is disabled'; end if;
 select name into actor from public.employees where lower(email)=lower(auth.jwt()->>'email') limit 1;
 actor:=coalesce(actor,auth.jwt()->>'email'); uid:=public.get_unified_user_id(r.employee_email);
 insert into public.per_diem_awards(employee_id,employee_email,employee_name,amount,reason,awarded_by) values(r.employee_id::text,r.employee_email,r.employee_name,r.amount,(r.form_data->>'purpose') || ' (Ref: ' || r.document_number || ')',actor) returning id into aid;
 insert into public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) values(uid,'DEPOSIT',r.amount,r.document_number,'PER_DIEM',jsonb_build_object('type','per_diem','reason',r.form_data->>'purpose','work_type',r.form_data->>'workType','ref_number',r.document_number,'request_id',r.id,'awarded_by',actor,'employee_name',r.employee_name,'sunday_dates',r.form_data->'sundayDates','finance_awarded_by',auth.uid(),'admin_approved_by',r.approved_by));
 update public.per_diem_requests set status='awarded',award_id=aid where id=r.id returning * into r;
 return r;
end $function$;
REVOKE ALL ON FUNCTION per_diem_private.award(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION per_diem_private.award(uuid) TO authenticated;
REVOKE INSERT ON public.per_diem_awards FROM PUBLIC, anon, authenticated;
CREATE POLICY per_diem_finance_award_read ON public.per_diem_requests FOR SELECT TO authenticated
USING (public.is_active_staff() AND public.can_process_finance() AND status='pending' AND printed_at IS NOT NULL AND approved_at IS NOT NULL AND approved_by IS NOT NULL);
