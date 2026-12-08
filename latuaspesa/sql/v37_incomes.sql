-- LaTuaSpesa v37: incassi separati dalle spese; accesso esclusivamente mediante RPC con token dello spazio.
-- Non vengono alterati né eliminati dati esistenti.
begin;

create table if not exists public.shopping_incomes (
 id uuid primary key default gen_random_uuid(),
 list_id uuid not null references public.shopping_lists(id) on delete cascade,
 income_date date not null default current_date,
 title text not null check (char_length(btrim(title)) between 1 and 150),
 amount numeric(12,2) not null check (amount > 0 and amount <= 9999999.99),
 received_by text not null check (char_length(btrim(received_by)) between 1 and 70),
 note text not null default '' check (char_length(note) <= 1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists shopping_incomes_list_date_idx on public.shopping_incomes(list_id,income_date desc);
alter table public.shopping_incomes enable row level security;
revoke all on table public.shopping_incomes from public,anon,authenticated;

create or replace function public.shopping_incomes_year_get(p_list_id uuid,p_token text,p_year integer)
returns jsonb language plpgsql security definer set search_path to ''
as $fn$
declare v_items jsonb;v_years jsonb;
begin
 if not public.shopping_can_access(p_list_id,p_token) then raise exception 'Accesso non autorizzato'; end if;
 if p_year not between 2000 and 2100 then raise exception 'Anno non valido'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'date',i.income_date,'title',i.title,
   'amount',i.amount,'received_by',i.received_by,'note',i.note,
   'created_at',i.created_at,'updated_at',i.updated_at)
   order by i.income_date desc,i.created_at desc),'[]'::jsonb) into v_items
 from public.shopping_incomes i
 where i.list_id=p_list_id and i.income_date>=make_date(p_year,1,1)
  and i.income_date<make_date(p_year+1,1,1);
 select coalesce(jsonb_agg(distinct extract(year from income_date)::integer),'[]'::jsonb)
 into v_years from public.shopping_incomes where list_id=p_list_id;
 return jsonb_build_object('items',v_items,'years',v_years,'year',p_year);
end $fn$;

create or replace function public.shopping_incomes_report(p_list_id uuid,p_token text,p_from date,p_to date)
returns jsonb language plpgsql security definer set search_path to ''
as $fn$
declare v_items jsonb;v_count integer;v_amount numeric(16,2);
begin
 if not public.shopping_can_access(p_list_id,p_token) then raise exception 'Accesso non autorizzato'; end if;
 if p_from is null or p_to is null or p_from>p_to or p_from<date '2000-01-01'
  or p_to>date '2100-12-31' or p_to>p_from+interval '5 years'
 then raise exception 'Periodo non valido: scegli fino a cinque anni'; end if;
 select count(*),coalesce(sum(i.amount),0)::numeric(16,2)
 into v_count,v_amount from public.shopping_incomes i
 where i.list_id=p_list_id and i.income_date between p_from and p_to;
 if v_count>5000 then raise exception 'Report incassi troppo grande (massimo 5000 movimenti)'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',i.id,'date',i.income_date,'title',i.title,'amount',i.amount,
  'received_by',i.received_by,'note',i.note)
  order by i.income_date,i.created_at,i.id),'[]'::jsonb) into v_items
 from public.shopping_incomes i where i.list_id=p_list_id and i.income_date between p_from and p_to;
 return jsonb_build_object('from',p_from,'to',p_to,'items',v_items,
  'count',v_count,'total',v_amount,'generated_at',now());
end $fn$;

create or replace function public.shopping_incomes_add(
 p_list_id uuid,p_token text,p_date date,p_title text,p_amount numeric,p_received_by text,p_note text)
returns uuid language plpgsql security definer set search_path to ''
as $fn$
declare v_id uuid;v_date date:=coalesce(p_date,current_date);
begin
 if not public.shopping_can_access(p_list_id,p_token) then raise exception 'Accesso non autorizzato'; end if;
 if v_date<date '2000-01-01' or v_date>date '2100-12-31'
  or nullif(btrim(p_title),'') is null or char_length(btrim(p_title))>150
  or p_amount is null or p_amount<=0 or p_amount>9999999.99 or p_amount<>round(p_amount,2)
  or nullif(btrim(p_received_by),'') is null or char_length(btrim(p_received_by))>70
  or char_length(coalesce(p_note,''))>1000
 then raise exception 'Dati incasso non validi'; end if;
 if exists(select 1 from public.shopping_expense_years where list_id=p_list_id
  and year=extract(year from v_date)::integer and archived)
 then raise exception 'Anno archiviato: riaprilo per registrare incassi'; end if;
 insert into public.shopping_incomes(list_id,income_date,title,amount,received_by,note)
 values(p_list_id,v_date,btrim(p_title),p_amount,btrim(p_received_by),btrim(coalesce(p_note,'')))
 returning id into v_id;
 return v_id;
end $fn$;

create or replace function public.shopping_incomes_update(
 p_income_id uuid,p_token text,p_date date,p_title text,p_amount numeric,p_received_by text,p_note text)
returns boolean language plpgsql security definer set search_path to ''
as $fn$
declare v_list uuid;v_old date;v_new date:=coalesce(p_date,current_date);v_count int;
begin
 select list_id,income_date into v_list,v_old from public.shopping_incomes where id=p_income_id for update;
 if v_list is null or not public.shopping_can_access(v_list,p_token) then raise exception 'Accesso non autorizzato'; end if;
 if v_new<date '2000-01-01' or v_new>date '2100-12-31'
  or nullif(btrim(p_title),'') is null or char_length(btrim(p_title))>150
  or p_amount is null or p_amount<=0 or p_amount>9999999.99 or p_amount<>round(p_amount,2)
  or nullif(btrim(p_received_by),'') is null or char_length(btrim(p_received_by))>70
  or char_length(coalesce(p_note,''))>1000
 then raise exception 'Dati incasso non validi'; end if;
 if exists(select 1 from public.shopping_expense_years
  where list_id=v_list and archived and year in(extract(year from v_old)::integer,extract(year from v_new)::integer))
 then raise exception 'Anno archiviato: riaprilo per modificare incassi'; end if;
 update public.shopping_incomes set income_date=v_new,title=btrim(p_title),amount=p_amount,
  received_by=btrim(p_received_by),note=btrim(coalesce(p_note,'')),updated_at=now()
 where id=p_income_id;
 get diagnostics v_count=row_count;
 return v_count=1;
end $fn$;

create or replace function public.shopping_incomes_delete(p_income_id uuid,p_token text)
returns boolean language plpgsql security definer set search_path to ''
as $fn$
declare v_list uuid;v_old date;v_count int;
begin
 select list_id,income_date into v_list,v_old from public.shopping_incomes where id=p_income_id for update;
 if v_list is null or not public.shopping_can_access(v_list,p_token) then raise exception 'Accesso non autorizzato'; end if;
 if exists(select 1 from public.shopping_expense_years where list_id=v_list
   and year=extract(year from v_old)::integer and archived)
 then raise exception 'Anno archiviato: riaprilo per eliminare incassi'; end if;
 delete from public.shopping_incomes where id=p_income_id;
 get diagnostics v_count=row_count;
 return v_count=1;
end $fn$;

revoke execute on function public.shopping_incomes_year_get(uuid,text,integer) from public,anon,authenticated;
revoke execute on function public.shopping_incomes_report(uuid,text,date,date) from public,anon,authenticated;
revoke execute on function public.shopping_incomes_add(uuid,text,date,text,numeric,text,text) from public,anon,authenticated;
revoke execute on function public.shopping_incomes_update(uuid,text,date,text,numeric,text,text) from public,anon,authenticated;
revoke execute on function public.shopping_incomes_delete(uuid,text) from public,anon,authenticated;
grant execute on function public.shopping_incomes_year_get(uuid,text,integer) to anon,authenticated;
grant execute on function public.shopping_incomes_report(uuid,text,date,date) to anon,authenticated;
grant execute on function public.shopping_incomes_add(uuid,text,date,text,numeric,text,text) to anon,authenticated;
grant execute on function public.shopping_incomes_update(uuid,text,date,text,numeric,text,text) to anon,authenticated;
grant execute on function public.shopping_incomes_delete(uuid,text) to anon,authenticated;
commit;
