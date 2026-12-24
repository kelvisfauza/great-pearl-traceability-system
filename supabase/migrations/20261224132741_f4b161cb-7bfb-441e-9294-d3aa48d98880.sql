-- Reactions to chat messages: one per person per message.
create table public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
grant select, insert, update, delete on public.message_reactions to authenticated;
grant all on public.message_reactions to service_role;
alter table public.message_reactions enable row level security;

create policy message_reactions_select_member on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id)));
create policy message_reactions_insert_own on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id)));
create policy message_reactions_update_own on public.message_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id)));
create policy message_reactions_delete_own on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

-- Messages a person removed from their own view only ("delete for me").
create table public.message_hidden (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index message_hidden_user_idx on public.message_hidden (user_id);
grant select, insert, delete on public.message_hidden to authenticated;
grant all on public.message_hidden to service_role;
alter table public.message_hidden enable row level security;

create policy message_hidden_select_own on public.message_hidden for select to authenticated
  using (user_id = auth.uid());
create policy message_hidden_insert_own on public.message_hidden for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id)));
create policy message_hidden_delete_own on public.message_hidden for delete to authenticated
  using (user_id = auth.uid());

-- Open chats refresh at once when a reaction changes or a message is deleted for everyone.
create or replace function public.doorbell_message_reactions()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform public.ring_doorbell(array(
    select distinct p.user_id from public.messages m
    join public.conversation_participants p on p.conversation_id = m.conversation_id
    where m.id = coalesce(new.message_id, old.message_id)), 'messages_changed');
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.doorbell_message_reactions() from public, anon, authenticated;

create trigger doorbell_message_reactions
  after insert or update or delete on public.message_reactions
  for each row execute function public.doorbell_message_reactions();

create or replace function public.doorbell_messages_deleted()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform public.ring_doorbell(array(
    select distinct p.user_id from gone g
    join public.conversation_participants p on p.conversation_id = g.conversation_id), 'messages_changed');
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.doorbell_messages_deleted() from public, anon, authenticated;

create trigger doorbell_messages_deleted
  after delete on public.messages
  referencing old table as gone
  for each statement execute function public.doorbell_messages_deleted();