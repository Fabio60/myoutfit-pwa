/* LaTuaSpesa v37: incassi separati e rendiconto entrate / uscite.
   Tutti gli importi sono aggregati in centesimi e non costituiscono trasferimenti tra familiari. */
const INCOME_PERSON_KEY="latuaspesa_income_person_v1";
let incomeSnapshot={items:[],years:[]},incomeYearLoaded=null,incomeEditingId=null;
let incomeFetching=false,incomeReloadQueued=false,incomeLastFetch=0,incomeLastFingerprint="";
const cashflowKey=name=>budgetDetailKey(name);
function cashflowRowsForMember(expenses,incomes,member){
 return {expenses:member?expenses.filter(e=>cashflowKey(e.paid_by)===member):expenses,
         incomes:member?incomes.filter(e=>cashflowKey(e.received_by)===member):incomes};
}
function cashflowPeriodData(expenses,incomes,months,member=""){
 const input=cashflowRowsForMember(expenses,incomes,member);
 const byMonth=new Map(months.map(m=>[m,{month:m,received:0,spent:0,net:0}]));
 const byMember=new Map();
 function add(row,type){
   const month=String(row.date||"").slice(0,7);
   if(!byMonth.has(month))return;
   const cents=amountCents(row),slot=byMonth.get(month),name=String(row[type==="received"?"received_by":"paid_by"]||"Non indicato").trim()||"Non indicato";
   const key=cashflowKey(name);
   if(!byMember.has(key))byMember.set(key,{name,key,received:0,spent:0,net:0});
   const person=byMember.get(key);
   slot[type]+=cents;person[type]+=cents;
 }
 for(const i of input.incomes)add(i,"received");
 for(const e of input.expenses)add(e,"spent");
 const table=[...byMonth.values()];
 for(const m of table)m.net=m.received-m.spent;
 const members=[...byMember.values()].sort((a,b)=>a.name.localeCompare(b.name,"it",{sensitivity:"base"}));
 for(const m of members)m.net=m.received-m.spent;
 return {months:table,members,totalReceived:table.reduce((s,m)=>s+m.received,0),
         totalSpent:table.reduce((s,m)=>s+m.spent,0),expenses:input.expenses,incomes:input.incomes};
}
function fillCashflowFilters(){
 const el=$("#cashflowMemberFilter"),prev=el.value;
 const people=new Map();
 for(const e of budgetSnapshot.items||[]){
   const name=String(e.paid_by||"").trim();if(name&&!people.has(cashflowKey(name)))people.set(cashflowKey(name),name);
 }
 for(const i of incomeSnapshot.items||[]){
   const name=String(i.received_by||"").trim();if(name&&!people.has(cashflowKey(name)))people.set(cashflowKey(name),name);
 }
 const old=[...el.options].find(o=>o.value===prev)?.textContent;
 if(prev&&!people.has(prev))people.set(prev,old||prev);
 const sorted=[...people].sort((a,b)=>a[1].localeCompare(b[1],"it",{sensitivity:"base"}));
 el.replaceChildren();
 const all=document.createElement("option");all.value="";all.textContent="Tutti i familiari";el.append(all);
 for(const [key,name] of sorted){
   const opt=document.createElement("option");opt.value=key;opt.textContent=name;el.append(opt);
 }
 el.value=prev;
 const datalist=$("#budgetMemberNames");datalist.replaceChildren();
 for(const [key,name] of sorted){
   const opt=document.createElement("option");opt.value=name;datalist.append(opt);
 }
}
function renderIncomeDashboard(){
 if(!$("#cashflowOverviewCard"))return;
 const year=expenseSelectedYear(),ready=incomeYearLoaded===year;
 $("#incomeFormCard").classList.toggle("hidden",!!budgetSnapshot.archived);
 if(!ready){
  $("#incomeLoading").textContent="Caricamento incassi…";
  for(const id of ["cashflowAnnualReceived","cashflowAnnualSpent","cashflowAnnualNet",
    "cashflowMonthReceived","cashflowMonthSpent","cashflowMonthNet"])$("#"+id).textContent="—";
  $("#cashflowMonthlyRows").innerHTML="";$("#cashflowMemberRows").innerHTML="";
  $("#incomeMonthList").innerHTML="";
  updateBudgetMonthReset();
  return;
 }
 const month=$("#expenseMonth").value,expenses=budgetSnapshot.items||[],incomes=incomeSnapshot.items||[];
 fillCashflowFilters();
 const keys=Array.from({length:12},(_,i)=>year+"-"+String(i+1).padStart(2,"0"));
 const selected=$("#cashflowMemberFilter").value;
 const all=cashflowPeriodData(expenses,incomes,keys),filtered=cashflowPeriodData(expenses,incomes,keys,selected);
 const current=filtered.months.find(m=>m.month===month)||{received:0,spent:0,net:0};
 for(const [id,value] of [
  ["cashflowAnnualReceived",filtered.totalReceived],
  ["cashflowAnnualSpent",filtered.totalSpent],
  ["cashflowAnnualNet",filtered.totalReceived-filtered.totalSpent],
  ["cashflowMonthReceived",current.received],
  ["cashflowMonthSpent",current.spent],
  ["cashflowMonthNet",current.net]])$("#"+id).textContent=moneyEUR(value/100);
 $("#cashflowAnnualNet").classList.toggle("cashflowNegative",filtered.totalReceived<filtered.totalSpent);
 $("#cashflowMonthNet").classList.toggle("cashflowNegative",current.net<0);
 const max=Math.max(1,...filtered.months.flatMap(m=>[m.received,m.spent]));
 $("#cashflowMonthlyRows").innerHTML=filtered.months.map((m,i)=>
   '<button type="button" class="cashflowMonthLine'+(m.month===month?' current':'')+'" data-cashflow-month="'+m.month+'">'
   +'<b>'+MONTH_NAMES[i]+'</b><span class="cashflowMonthBars">'
   +'<span class="cashflowBarTrack"><i class="incomeFill" style="width:'+(100*m.received/max).toFixed(2)+'%"></i></span>'
   +'<span class="cashflowBarTrack"><i class="expenseFill" style="width:'+(100*m.spent/max).toFixed(2)+'%"></i></span>'
   +'</span><span class="cashflowMonthValues"><b>+'+esc(moneyEUR(m.received/100))+'</b><span>−'+esc(moneyEUR(m.spent/100))+'</span></span>'
   +'<strong class="'+(m.net<0?'cashflowNegative':'')+'">'+esc(moneyEUR(m.net/100))+'</strong></button>'
 ).join("");
 $("#cashflowMonthlyRows").querySelectorAll("[data-cashflow-month]").forEach(b=>b.onclick=()=>selectExpenseMonth(b.dataset.cashflowMonth));
 const members=all.members;
 $("#cashflowMemberRows").innerHTML=members.length?members.map(p=>
   '<button type="button" class="cashflowMemberRow" data-cashflow-member="'+esc(p.key)+'">'
   +'<strong>'+esc(p.name)+'</strong><span>Entrate<br><b>'+esc(moneyEUR(p.received/100))+'</b></span>'
   +'<span>Uscite<br><b>'+esc(moneyEUR(p.spent/100))+'</b></span>'
   +'<span>Saldo<br><b class="'+(p.net<0?'cashflowNegative':'')+'">'+esc(moneyEUR(p.net/100))+'</b></span>'
   +'</button>').join(""):'<div class="empty">Nessun movimento nell’anno selezionato.</div>';
 $("#cashflowMemberRows").querySelectorAll("[data-cashflow-member]").forEach(b=>b.onclick=()=>{
   $("#cashflowMemberFilter").value=b.dataset.cashflowMember;
   renderIncomeDashboard();
 });
 const monthRows=incomes.filter(x=>String(x.date).slice(0,7)===month && (!selected||cashflowKey(x.received_by)===selected)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 $("#incomeLoading").textContent="Incassi del mese · "+monthRows.length+" moviment"+(monthRows.length===1?"o":"i");
 $("#incomeMonthList").innerHTML=monthRows.length?monthRows.map(e=>
   '<div class="expenseRow"><div class="expenseRowMain"><div class="expenseRowTitle">'+esc(e.title)+'</div>'
   +'<div class="expenseRowMeta">'+esc(fmtDate(e.date))+' · Incassato da '+esc(e.received_by)+'</div>'
   +(e.note?'<div class="expenseRowNote">'+esc(e.note)+'</div>':'')
   +'</div><div class="expenseRowRight"><strong class="incomeAmount">+'+esc(moneyEUR(e.amount))+'</strong>'
   +(budgetSnapshot.archived?'':'<div class="expenseActions"><button type="button" class="mini" data-income-edit="'+esc(e.id)+'">Modifica</button>'
   +'<button type="button" class="mini danger" data-income-delete="'+esc(e.id)+'">Elimina</button></div>')
   +'</div></div>').join(""):'<div class="empty">Nessun incasso nel mese selezionato.</div>';
 $("#incomeMonthList").querySelectorAll("[data-income-edit]").forEach(b=>b.onclick=()=>beginIncomeEdit(b.dataset.incomeEdit));
 $("#incomeMonthList").querySelectorAll("[data-income-delete]").forEach(b=>b.onclick=()=>deleteIncome(b.dataset.incomeDelete));
 updateBudgetMonthReset();
}
async function loadIncomeYear(silent=false){
 if(!workspace)return;
 if(incomeFetching){incomeReloadQueued=true;return}
 const year=expenseSelectedYear();
 if(!Number.isInteger(year)||year<2000||year>2100)return;
 incomeFetching=true;
 try{
  const result=await rpc("shopping_incomes_year_get",{p_list_id:workspace.id,p_token:workspace.token,p_year:year});
  if(expenseSelectedYear()!==year)return;
  incomeSnapshot={items:Array.isArray(result.items)?result.items:[],years:Array.isArray(result.years)?result.years:[]};
  incomeYearLoaded=year;incomeLastFetch=Date.now();
  const stamp=JSON.stringify(incomeSnapshot)+":"+$("#expenseMonth").value;
  if(incomeLastFingerprint!==stamp){
    incomeLastFingerprint=stamp;
    // Rendere consultabili anche gli anni con soli incassi.
    renderBudgetYears();
    renderIncomeDashboard();
  }
  if(!silent)$("#incomeLoading").textContent="Sincronizzato";
 }catch(e){
  console.error("Incassi:",e);
  incomeYearLoaded=null;renderIncomeDashboard();
  $("#incomeLoading").textContent="Impossibile aggiornare gli incassi: "+(e.message||"Riprova");
 }
 finally{incomeFetching=false;if(incomeReloadQueued){incomeReloadQueued=false;void loadIncomeYear(true)}}
}
function resetIncomeForm(){
 incomeEditingId=null;
 $("#incomeFormTitle").textContent="Aggiungi un incasso";
 $("#incomeSaveBtn").textContent="Registra incasso";
 $("#incomeCancelEdit").classList.add("hidden");
 $("#incomeTitle").value="";$("#incomeAmount").value="";$("#incomeNote").value="";
 const month=$("#expenseMonth").value||localDay().slice(0,7);
 $("#incomeDate").value=month===localDay().slice(0,7)?localDay():month+"-01";
}
function beginIncomeEdit(id){
 if(budgetSnapshot.archived){toast("Anno archiviato: riaprilo prima di modificare");return}
 const row=incomeSnapshot.items.find(e=>e.id===id);if(!row)return;
 incomeEditingId=id;$("#incomeFormTitle").textContent="Modifica incasso";$("#incomeSaveBtn").textContent="Salva modifiche";
 $("#incomeCancelEdit").classList.remove("hidden");
 $("#incomeTitle").value=row.title;$("#incomeAmount").value=String(row.amount).replace(".",",");
 $("#incomeDate").value=row.date;$("#incomeReceivedBy").value=row.received_by;$("#incomeNote").value=row.note||"";
 $("#incomeFormCard").scrollIntoView({behavior:"smooth",block:"start"});$("#incomeTitle").focus({preventScroll:true});
}
async function saveIncome(event){
 if(event)event.preventDefault();
 if(!workspace||$("#incomeSaveBtn").disabled)return;
 if(budgetSnapshot.archived){toast("Anno archiviato: riaprilo prima di registrare");return}
 const title=$("#incomeTitle").value.trim(),received=$("#incomeReceivedBy").value.trim(),
  raw=$("#incomeAmount").value.replace(/\s/g,"").replace(",","."),amount=Number(raw),
  date=$("#incomeDate").value,note=$("#incomeNote").value.trim();
 if(!title||!received||!/^\d+(\.\d{1,2})?$/.test(raw)||!Number.isFinite(amount)||
   amount<=0||amount>9999999.99||!date){toast("Verifica descrizione, importo, data e familiare");return}
 $("#incomeSaveBtn").disabled=true;
 try{
  const params={p_token:workspace.token,p_date:date,p_title:title,p_amount:amount,p_received_by:received,p_note:note};
  if(incomeEditingId)await rpc("shopping_incomes_update",{...params,p_income_id:incomeEditingId});
  else await rpc("shopping_incomes_add",{...params,p_list_id:workspace.id});
  localStorage.setItem(INCOME_PERSON_KEY,received);
  $("#expenseMonth").value=date.slice(0,7);resetIncomeForm();$("#incomeReceivedBy").value=received;
  syncBudgetDetailMonth();
  incomeLastFingerprint="";await loadExpenses();await loadIncomeYear();
  void loadBudgetCategoryDetail(true);
  toast("Incasso registrato e saldi aggiornati");
 }catch(e){console.error("Salvataggio incasso:",e);toast(e.message||"Impossibile salvare l'incasso")}
 finally{$("#incomeSaveBtn").disabled=false}
}
async function deleteIncome(id){
 const row=incomeSnapshot.items.find(x=>x.id===id);
 if(!row||budgetSnapshot.archived)return;
 if(!confirm('Eliminare l’incasso "'+row.title+'" di '+moneyEUR(row.amount)+'?'))return;
 try{
  await rpc("shopping_incomes_delete",{p_income_id:id,p_token:workspace.token});
  if(incomeEditingId===id)resetIncomeForm();
  incomeLastFingerprint="";await loadIncomeYear();void loadBudgetCategoryDetail(true);
  toast("Incasso eliminato");
 }catch(e){console.error("Elimina incasso:",e);toast(e.message||"Impossibile eliminare l'incasso")}
}
function initIncomeUI(){
 $("#incomeDate").value=localDay();
 $("#incomeReceivedBy").value=localStorage.getItem(INCOME_PERSON_KEY)||localStorage.getItem(EXPENSE_PAYER_KEY)||"";
 $("#incomeForm").addEventListener("submit",saveIncome);
 $("#incomeCancelEdit").onclick=resetIncomeForm;
 $("#cashflowMemberFilter").onchange=renderIncomeDashboard;
 $("#incomeRefresh").onclick=()=>loadIncomeYear();
}
