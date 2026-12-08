/* LaTuaSpesa v36: dettaglio delle spese raggruppato per categoria e filtrato per familiare e periodo.
 * Usa i permessi del workspace tramite shopping_expenses_report. Non modifica il database.
 */
const budgetDetailKey=name=>(String(name||"Non indicato").trim()||"Non indicato").toLocaleLowerCase("it");
let budgetDetailSnapshot=null,budgetDetailRequest=0,budgetDetailFingerprint="",budgetDetailLastFetch=0;

function budgetDetailRowsForPayer(rows,key){
  return key?rows.filter(e=>budgetDetailKey(e.paid_by)===key):rows;
}
function budgetDetailOptions(items){
  const selection=$("#budgetDetailPayer"),selected=selection.value;
  const previous=[...selection.options].find(o=>o.value===selected)?.textContent||selected;
  const members=new Map();
  for(const entry of items){
    const name=String(entry.paid_by||"Non indicato").trim()||"Non indicato",key=budgetDetailKey(name);
    if(!members.has(key))members.set(key,name);
  }
  // Anche un familiare senza spese nel periodo corrente può essere mantenuto come filtro.
  if(selected&&!members.has(selected))members.set(selected,previous);
  selection.replaceChildren();
  const all=document.createElement("option");all.value="";all.textContent="Tutti i familiari";selection.append(all);
  for(const [key,name] of [...members].sort((a,b)=>a[1].localeCompare(b[1],"it",{sensitivity:"base"}))){
    const opt=document.createElement("option");opt.value=key;opt.textContent=name;selection.append(opt);
  }
  selection.value=selected;
}
function renderBudgetCategoryDetail(){
  if(!budgetDetailSnapshot)return;
  const {range,items}=budgetDetailSnapshot,key=$("#budgetDetailPayer").value;
  const filtered=budgetDetailRowsForPayer(items,key);
  const payerName=[...$("#budgetDetailPayer").options].find(o=>o.value===key)?.textContent||"Tutti i familiari";
  const fingerprint=range.from+"|"+range.to+"|"+key+"|"+JSON.stringify(filtered);
  if(fingerprint===budgetDetailFingerprint)return;
  budgetDetailFingerprint=fingerprint;
  const sum=filtered.reduce((total,row)=>total+amountCents(row),0);
  $("#budgetCategoryDetailPeriod").textContent=range.label+" · "+fmtDate(range.from)+" – "+fmtDate(range.to)+" · "+payerName;
  $("#budgetCategoryDetailSummary").innerHTML=
    '<span>'+filtered.length+' moviment'+(filtered.length===1?'o':'i')+'</span><strong>'+esc(moneyEUR(sum/100))+'</strong>';
  const root=$("#budgetCategoryDetailGroups");
  if(!filtered.length){root.innerHTML='<div class="empty">Nessuna spesa per questo familiare nel periodo selezionato.</div>';return}
  const groups=new Map();
  for(const item of filtered){
    const category=String(item.category||"Altro");
    if(!groups.has(category))groups.set(category,[]);
    groups.get(category).push(item);
  }
  root.innerHTML=[...groups].sort((a,b)=>a[0].localeCompare(b[0],"it",{sensitivity:"base"})).map(([category,rows])=>{
    const categoryTotal=rows.reduce((total,row)=>total+amountCents(row),0);
    rows.sort((a,b)=>String(b.date).localeCompare(String(a.date))||
      String(a.title).localeCompare(String(b.title),"it",{sensitivity:"base"}));
    return '<section class="budgetDetailGroup" aria-label="Categoria '+esc(category)+'"><div class="budgetDetailHeader">'
      +'<b>'+esc(category)+' · '+rows.length+' voc'+(rows.length===1?'e':'i')+'</b>'
      +'<strong>'+esc(moneyEUR(categoryTotal/100))+'</strong></div>'
      +rows.map(e=>'<div class="budgetDetailRow"><div>'
        +'<div class="budgetDetailRowName">'+esc(e.title)+'</div>'
        +'<div class="budgetDetailRowInfo">'+esc(fmtDate(e.date))+' · '+esc(e.paid_by||"Non indicato")+'</div>'
        +(e.note?'<div class="budgetDetailRowNote">'+esc(e.note)+'</div>':'')
        +'</div><div class="budgetDetailRowAmount">'+esc(moneyEUR(e.amount))+'</div></div>').join("")
      +'</section>';
  }).join("");
}
async function loadBudgetCategoryDetail(silent=false){
  if(!workspace)return;
  let range;
  try{range=budgetReportRange()}catch(e){
    budgetDetailRequest++;budgetDetailSnapshot=null;budgetDetailFingerprint="";
    $("#budgetCategoryDetailStatus").textContent=e.message;
    $("#budgetCategoryDetailGroups").innerHTML="";
    $("#budgetCategoryDetailSummary").innerHTML="";
    return;
  }
  const currentRequest=++budgetDetailRequest;
  budgetDetailLastFetch=Date.now();
  if(!silent)$("#budgetCategoryDetailStatus").textContent="Caricamento delle spese del periodo…";
  try{
    const params={p_list_id:workspace.id,p_token:workspace.token,p_from:range.from,p_to:range.to};
    const [data,incomeData]=await Promise.all([
      rpc("shopping_expenses_report",params),rpc("shopping_incomes_report",params)
    ]);
    if(currentRequest!==budgetDetailRequest)return;
    if(!data||!Array.isArray(data.items))throw Error("Dati incompleti per il periodo");
    budgetDetailSnapshot={range,items:data.items};
    budgetDetailLastFetch=Date.now();
    budgetDetailOptions([...data.items,...(incomeData.items||[]).map(e=>({paid_by:e.received_by}))]);
    renderBudgetCategoryDetail();
    if(!silent||$("#budgetCategoryDetailStatus").textContent.startsWith("Caricamento")||
      $("#budgetCategoryDetailStatus").textContent.startsWith("Errore"))
      $("#budgetCategoryDetailStatus").textContent="Sincronizzato · "+data.items.length+" movimenti nel periodo";
  }catch(e){
    if(currentRequest!==budgetDetailRequest)return;
    console.error("Dettaglio bilancio:",e);
    budgetDetailSnapshot=null;budgetDetailFingerprint="";
    $("#budgetCategoryDetailSummary").innerHTML="";
    $("#budgetCategoryDetailGroups").innerHTML="";
    $("#budgetCategoryDetailStatus").textContent="Errore caricamento: "+(e.message||"Riprova");
  }
}
function syncBudgetDetailMonth(){
  if($("#budgetReportType").value!=="month")return;
  const month=$("#expenseMonth").value;
  if($("#budgetReportMonth").value!==month){$("#budgetReportMonth").value=month;void loadBudgetCategoryDetail()}
}
