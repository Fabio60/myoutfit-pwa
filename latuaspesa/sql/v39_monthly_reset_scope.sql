-- LaTuaSpesa v39: azzeramento mensile selettivo e atomico.
-- Nuova RPC, senza modificare la precedente shopping_expenses_reset_month.
-- Scelte: expenses (solo spese), incomes (solo incassi), both (entrambi).
-- Nessun dato viene cancellato durante la creazione della funzione.
begin;
create or replace function public.shopping_budget_reset_month(
  p_list_id uuid,
  p_token text,
  p_month date,
  p_scope text,
  p_expected_expenses_count integer,
  p_expected_expenses_total numeric,
  p_expected_incomes_count integer,
  p_expected_incomes_total numeric)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_start date;
  v_expenses_count integer := 0;
  v_incomes_count integer := 0;
  v_expenses_total numeric(16,2) := 0;
  v_incomes_total numeric(16,2) := 0;
  v_expenses_deleted integer := 0;
  v_incomes_deleted integer := 0;
begin
  if not public.shopping_can_access(p_list_id,p_token) then
    raise exception 'Accesso non autorizzato';
  end if;
  if p_month is null or p_month < date '2000-01-01' or p_month > date '2100-12-31' then
    raise exception 'Mese non valido';
  end if;
  if p_scope is null or p_scope not in ('expenses','incomes','both') then
    raise exception 'Selezione dei movimenti non valida';
  end if;

  v_start := date_trunc('month',p_month)::date;
  if exists (
    select 1 from public.shopping_expense_years y
    where y.list_id=p_list_id and y.year=extract(year from v_start)::integer and y.archived
  ) then
    raise exception 'Anno archiviato: riaprilo prima di azzerare un mese';
  end if;

  if p_scope in ('expenses','both') then
    select count(*)::integer,coalesce(sum(e.amount),0)::numeric(16,2)
      into v_expenses_count,v_expenses_total
    from public.shopping_expenses e
    where e.list_id=p_list_id and e.expense_date>=v_start
      and e.expense_date<(v_start+interval '1 month');

    if p_expected_expenses_count is null or p_expected_expenses_total is null
       or p_expected_expenses_count<>v_expenses_count
       or p_expected_expenses_total<>v_expenses_total then
       raise exception 'Le spese sono cambiate: aggiorna il bilancio e riprova';
    end if;
  end if;

  if p_scope in ('incomes','both') then
    select count(*)::integer,coalesce(sum(i.amount),0)::numeric(16,2)
      into v_incomes_count,v_incomes_total
    from public.shopping_incomes i
    where i.list_id=p_list_id and i.income_date>=v_start
      and i.income_date<(v_start+interval '1 month');

    if p_expected_incomes_count is null or p_expected_incomes_total is null
       or p_expected_incomes_count<>v_incomes_count
       or p_expected_incomes_total<>v_incomes_total then
       raise exception 'Gli incassi sono cambiati: aggiorna il bilancio e riprova';
    end if;
  end if;

  if v_expenses_count+v_incomes_count=0 then
    raise exception 'Nessun movimento da azzerare per la selezione';
  end if;

  if p_scope in ('expenses','both') then
    delete from public.shopping_expenses e
    where e.list_id=p_list_id and e.expense_date>=v_start
      and e.expense_date<(v_start+interval '1 month');
    get diagnostics v_expenses_deleted=row_count;
    if v_expenses_deleted<>v_expenses_count then
      raise exception 'Le spese sono cambiate durante la cancellazione: nessun dato eliminato';
    end if;
  end if;

  if p_scope in ('incomes','both') then
    delete from public.shopping_incomes i
    where i.list_id=p_list_id and i.income_date>=v_start
      and i.income_date<(v_start+interval '1 month');
    get diagnostics v_incomes_deleted=row_count;
    if v_incomes_deleted<>v_incomes_count then
      raise exception 'Gli incassi sono cambiati durante la cancellazione: nessun dato eliminato';
    end if;
  end if;

  return jsonb_build_object(
    'month',to_char(v_start,'YYYY-MM'),
    'scope',p_scope,
    'expenses_deleted',v_expenses_deleted,
    'expenses_total',v_expenses_total,
    'incomes_deleted',v_incomes_deleted,
    'incomes_total',v_incomes_total
  );
end $function$;

revoke execute on function public.shopping_budget_reset_month(uuid,text,date,text,integer,numeric,integer,numeric)
  from public,anon,authenticated;
grant execute on function public.shopping_budget_reset_month(uuid,text,date,text,integer,numeric,integer,numeric)
  to anon,authenticated;
commit;
