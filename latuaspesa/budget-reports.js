/* LaTuaSpesa - Report v34. Il documento e creato sul telefono, non caricato su server esterni. */
function reportTableHtml(title,groups){
 if(!groups.length)return "<h2>"+esc(title)+"</h2><p>Nessun dato.</p>";
 return "<h2>"+esc(title)+"</h2><table><thead><tr><th>Descrizione</th><th class='num'>Totale</th></tr></thead><tbody>"
   +groups.map(([name,cents])=>"<tr><td>"+esc(name)+"</td><td class='num'>"+esc(moneyEUR(cents/100))+"</td></tr>").join("")
   +"</tbody></table>";
}
function reportHtmlPage(report,range){
 const s=budgetReportSummary(report,range);
 const incomes=Array.isArray(report.incomes)?report.incomes:[];
 const cash=cashflowPeriodData(s.rows,incomes,s.byMonth.map(row=>row[0]));
 const cashRows=cash.months.map(m=>"<tr><td>"+esc(m.month)+"</td><td class='num'>"+esc(moneyEUR(m.received/100))+"</td>"
   +"<td class='num'>"+esc(moneyEUR(m.spent/100))+"</td><td class='num'>"+esc(moneyEUR(m.net/100))+"</td></tr>").join("");
 const incomeRows=incomes.length?incomes.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(e=>
   "<tr><td>"+esc(fmtDate(e.date))+"</td><td>"+esc(e.title)
   +(e.note?"<small>Nota: "+esc(e.note)+"</small>":"")+"</td><td>"+esc(e.received_by)
   +"</td><td class='num'>"+esc(moneyEUR(e.amount))+"</td></tr>").join(""):"<tr><td colspan='4'>Nessun incasso nel periodo.</td></tr>";
 const max=Math.max(1,...s.byMonth.map(x=>x[1]));
 const bars=s.byMonth.length
   ?s.byMonth.map(([month,cents])=>"<div class='barrow'><span>"+esc(month)+"</span><div class='track'><div style='width:"+((cents/max)*100).toFixed(2)+"%'></div></div><b>"+esc(moneyEUR(cents/100))+"</b></div>").join("")
   :"<p>Nessun movimento nel periodo.</p>";

 const people=familyComparisonDataset(s.rows,s.byMonth.map(row=>row[0]));
 const familyMaximum=Math.max(1,...people.months.flatMap(row=>row.values));
 const familyBars=people.members.length?people.months.map(row=>
    people.members.map((person,i)=>"<div class='personbarrow'><span>"+esc(row.month+" · "+person.name)+"</span>"
      +"<div class='track'><div style='width:"+((row.values[i]/familyMaximum)*100).toFixed(2)+"%;background:"+person.color+"'></div></div>"
      +"<b>"+esc(moneyEUR(row.values[i]/100))+"</b></div>").join("")
 ).join(""):"<p>Nessun familiare con spese registrate nel periodo.</p>";
 const rows=s.rows.length?s.rows.map(e=>"<tr><td>"+esc(fmtDate(e.date))+"</td><td>"+esc(e.title)
   +(e.note?"<small>Nota: "+esc(e.note)+"</small>":"")+"</td><td>"+esc(e.category)
   +"</td><td>"+esc(e.paid_by)+"</td><td class='num'>"+esc(moneyEUR(e.amount))+"</td></tr>").join("")
   :"<tr><td colspan='5'>Nessun movimento registrato.</td></tr>";
 const style="@page{size:A4;margin:16mm 13mm}body{font-family:Arial,Helvetica,sans-serif;color:#1c3135;margin:0;font-size:11px}"
   +"h1{font-size:22px;margin:0 0 7px;color:#115e69}h2{font-size:15px;color:#12545e;margin:20px 0 7px;border-bottom:1px solid #d5e0e0;padding-bottom:5px}"
   +"p{line-height:1.45}small{display:block;color:#697c7f;font-size:9px;margin-top:3px}.subtitle{color:#667c81}"
   +".summary{background:#f0f7f8;padding:14px;border:1px solid #d5e5e7;border-radius:7px;display:flex;justify-content:space-between;margin:16px 0}"
   +".summary strong{font-size:20px;color:#115e69}.summary span{font-size:12px}"
   +"table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0 16px}th,td{border-bottom:1px solid #e5eeee;text-align:left;padding:7px 5px;vertical-align:top;word-break:break-word}"
   +"th{background:#e8f2f3;color:#234e55}.num{text-align:right;white-space:nowrap}tr{break-inside:avoid;page-break-inside:avoid}"
   +".barrow{display:grid;grid-template-columns:73px 1fr 88px;gap:12px;align-items:center;margin:5px 0;break-inside:avoid}.barrow b{text-align:right;font-size:10px}"
   +".personbarrow{display:grid;grid-template-columns:138px 1fr 88px;gap:10px;align-items:center;margin:4px 0;break-inside:avoid}.personbarrow b{text-align:right;font-size:10px}"
   +".track{height:13px;background:#edf2f2;border-radius:4px;overflow:hidden}.track div{height:100%;background:#167f93}"
   +".meta{border-top:1px solid #ddd;padding-top:8px;margin-top:24px;color:#8a9597;font-size:9px}@media print{a{color:inherit}}";
 return "<!doctype html><html lang='it'><head><meta charset='utf-8'><title>LaTuaSpesa - "+esc(range.label)+"</title><style>"+style+"</style></head><body>"
   +"<h1>LaTuaSpesa · Bilancio familiare</h1><p class='subtitle'>"+esc(range.label)+" · "+esc(fmtDate(range.from))+" - "+esc(fmtDate(range.to))+"</p>"
   +"<div class='summary'><span>Entrate<br><strong>"+esc(moneyEUR(cash.totalReceived/100))+"</strong></span>"
   +"<span>Uscite<br><strong>"+esc(moneyEUR(cash.totalSpent/100))+"</strong></span>"
   +"<span>Saldo netto<br><strong>"+esc(moneyEUR((cash.totalReceived-cash.totalSpent)/100))+"</strong></span></div>"
   +reportTableHtml("Spese per categoria",s.byCategory)
   +reportTableHtml("Spese per familiare",s.byPerson)
   +reportTableHtml("Incassi per familiare",cash.members.map(p=>[p.name,p.received]).filter(x=>x[1]>0))
   +"<h2>Entrate, uscite e saldo per mese</h2><table><thead><tr><th>Mese</th><th class='num'>Entrate</th><th class='num'>Uscite</th><th class='num'>Saldo</th></tr></thead><tbody>"+cashRows+"</tbody></table>"
   +"<h2>Confronto tra mesi</h2>"+bars
   +"<h2>Confronto mensile tra familiari</h2>"+familyBars
   +"<h2>Elenco analitico dei movimenti</h2><table><thead><tr><th style='width:16%'>Data</th><th style='width:31%'>Voce / nota</th><th style='width:19%'>Categoria</th><th style='width:17%'>Pagato da</th><th class='num' style='width:17%'>Importo</th></tr></thead><tbody>"+rows+"</tbody></table>"
   +"<h2>Elenco incassi</h2><table><thead><tr><th>Data</th><th>Descrizione / nota</th><th>Incassato da</th><th class='num'>Importo</th></tr></thead><tbody>"+incomeRows+"</tbody></table>"
   +"<p class='meta'>Report generato il "+esc(new Date().toLocaleString("it-IT"))+" · LaTuaSpesa · Il documento contiene solo i movimenti registrati nel periodo selezionato.</p></body></html>";
}
let budgetPdfLibraryPromise=null;
function ensureBudgetPdfLibrary(){
 if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
 if(budgetPdfLibraryPromise)return budgetPdfLibraryPromise;
 budgetPdfLibraryPromise=new Promise((resolve,reject)=>{
   const script=document.createElement("script");
   script.src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/4.2.1/jspdf.umd.min.js";
   script.async=true;
   script.onload=()=>window.jspdf?.jsPDF?resolve(window.jspdf.jsPDF):reject(Error("Libreria PDF non disponibile"));
   script.onerror=()=>reject(Error("Impossibile caricare il generatore PDF. Verifica la connessione o usa Stampa."));
   document.head.appendChild(script);
 }).catch(err=>{budgetPdfLibraryPromise=null;throw err});
 return budgetPdfLibraryPromise;
}
function buildBudgetPdf(report,range,jsPDF){
 const s=budgetReportSummary(report,range),doc=new jsPDF({orientation:"portrait",unit:"mm",format:"a4",compress:true});
 const incomes=Array.isArray(report.incomes)?report.incomes:[];
 const cash=cashflowPeriodData(s.rows,incomes,s.byMonth.map(row=>row[0]));
 doc.setProperties({title:"LaTuaSpesa - "+range.label,subject:"Rendiconto bilancio familiare",author:"LaTuaSpesa"});
 const left=15,right=195,usable=right-left;
 let y=17;
 function ensureSpace(height){if(y+height>272){doc.addPage();y=17}}
 function textLine(content,size=10,bold=false,color=[29,50,54]){
   doc.setFont("helvetica",bold?"bold":"normal");
   doc.setFontSize(size);doc.setTextColor(...color);
   const lines=doc.splitTextToSize(reportPdfText(content),usable);
   ensureSpace(lines.length*(size*.36+2)+3);
   doc.text(lines,left,y);y+=lines.length*(size*.36+2)+3;
 }
 function section(title){
   ensureSpace(14);y+=3;doc.setDrawColor(192,213,218);doc.line(left,y,right,y);y+=6;textLine(title,13,true,[20,96,109]);
 }
 function groupRows(rows){
   if(!rows.length){textLine("Nessun dato nel periodo",9);return}
   doc.setFontSize(9);
   for(const [name,cents] of rows){
     const label=doc.splitTextToSize(reportPdfText(name),124);
     ensureSpace(Math.max(6,label.length*4.4+1));
     doc.setFont("helvetica","normal");doc.setTextColor(45,64,69);doc.text(label,left,y);
     doc.setFont("helvetica","bold");doc.text(reportPdfMoney(cents),right,y,{align:"right"});
     y+=Math.max(6,label.length*4.4+1);
   }
 }
 doc.setFillColor(232,246,247);doc.rect(0,0,210,47,"F");
 textLine("LaTuaSpesa | Bilancio familiare",18,true,[14,98,108]);
 textLine(range.label,11,true,[40,79,86]);
 textLine(fmtDate(range.from)+" - "+fmtDate(range.to),9,false,[78,96,99]);
 y=Math.max(y,53);
 textLine("ENTRATE: "+reportPdfMoney(cash.totalReceived)+"   |   USCITE: "+reportPdfMoney(cash.totalSpent),11,true,[21,95,107]);
 textLine("SALDO NETTO: "+reportPdfMoney(cash.totalReceived-cash.totalSpent)+"   |   MOVIMENTI: "+(s.rows.length+incomes.length),11,true,[21,95,107]);
 section("Entrate per familiare");groupRows(cash.members.map(p=>[p.name,p.received]).filter(x=>x[1]>0));
 section("Entrate / uscite / saldo per mese");
 for(const m of cash.months){
   textLine(m.month+" | Entrate "+reportPdfMoney(m.received)+" | Uscite "+reportPdfMoney(m.spent)+" | Saldo "+reportPdfMoney(m.net),8);
 }
 section("Totali per categoria");groupRows(s.byCategory);
 section("Totali per familiare");groupRows(s.byPerson);
 section("Andamento mensile");
 const max=Math.max(1,...s.byMonth.map(x=>x[1]));
 if(!s.byMonth.length)textLine("Nessun movimento nel periodo",9);
 for(const [month,cents] of s.byMonth){
   ensureSpace(8);
   doc.setFont("helvetica","normal");doc.setFontSize(8.5);doc.setTextColor(35,59,61);
   doc.text(reportPdfText(month),left,y);
   doc.setFillColor(234,241,243);doc.roundedRect(50,y-4,85,4,1,1,"F");
   if(cents>0){doc.setFillColor(22,126,150);doc.roundedRect(50,y-4,Math.max(1,85*cents/max),4,1,1,"F")}
   doc.setFont("helvetica","bold");doc.text(reportPdfMoney(cents),right,y,{align:"right"});
   y+=7;
 }

 section("Confronto mensile tra familiari");
 const people=familyComparisonDataset(s.rows,s.byMonth.map(row=>row[0]));
 if(!people.members.length)textLine("Nessuna spesa attribuita a familiari nel periodo.",9);
 else{
   const maxPerPerson=Math.max(1,...people.months.flatMap(row=>row.values));
   for(const month of people.months){
     ensureSpace(10);textLine(month.month,9,true,[34,80,89]);
     for(let i=0;i<people.members.length;i++){
       ensureSpace(7);
       const person=people.members[i],cents=month.values[i];
       doc.setFont("helvetica","normal");doc.setFontSize(8);doc.setTextColor(34,53,58);
       const label=doc.splitTextToSize(reportPdfText(person.name),47);
       doc.text(label[0]||"",left+3,y);
       doc.setFillColor(232,239,243);doc.roundedRect(71,y-3.5,61,3.8,1,1,"F");
       if(cents>0){
         const rgb=(person.color.match(/[0-9a-f]{2}/gi)||[]).map(hex=>parseInt(hex,16));
         doc.setFillColor(...rgb);doc.roundedRect(71,y-3.5,Math.max(1,61*cents/maxPerPerson),3.8,1,1,"F");
       }
       doc.setFont("helvetica","bold");doc.text(reportPdfMoney(cents),right,y,{align:"right"});
       y+=6.5;
     }
     y+=2;
   }
 }
 section("Dettaglio spese");
 function detailHeader(){
   ensureSpace(11);
   doc.setFillColor(229,242,244);doc.rect(left,y-5,usable,8,"F");
   doc.setFont("helvetica","bold");doc.setFontSize(8);doc.setTextColor(36,70,76);
   doc.text("Data",15,y);doc.text("Voce / nota",36,y);doc.text("Categoria",105,y);
   doc.text("Pagato da",142,y);doc.text("Importo",195,y,{align:"right"});
   y+=8;
 }
 detailHeader();
 if(!s.rows.length)textLine("Nessuna spesa registrata in questo periodo.",9);
 for(const e of s.rows){
   doc.setFont("helvetica","normal");doc.setFontSize(7.5);doc.setTextColor(34,53,58);
   const desc=reportPdfText(e.title)+(e.note?" | Nota: "+reportPdfText(e.note):"");
   const cols=[
     doc.splitTextToSize(reportPdfText(fmtDate(e.date)),19),
     doc.splitTextToSize(desc,65),
     doc.splitTextToSize(reportPdfText(e.category),34),
     doc.splitTextToSize(reportPdfText(e.paid_by),24)
   ];
   const rh=Math.max(7,...cols.map(x=>x.length*3.4+3));
   if(y+rh>272){doc.addPage();y=17;detailHeader()}
   doc.text(cols[0],15,y);doc.text(cols[1],36,y);
   doc.text(cols[2],105,y);doc.text(cols[3],142,y);
   doc.text(reportPdfMoney(amountCents(e)),195,y,{align:"right"});
   y+=rh;doc.setDrawColor(228,235,237);doc.line(left,y-2,right,y-2);
 }
 section("Dettaglio incassi");
 if(!incomes.length)textLine("Nessun incasso nel periodo.",9);
 for(const e of incomes.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))){
   textLine(fmtDate(e.date)+" | "+e.received_by+" | "+e.title+" | +"+reportPdfMoney(amountCents(e))
     +(e.note?" | "+e.note:""),8);
 }
 const pages=doc.getNumberOfPages();
 for(let page=1;page<=pages;page++){
   doc.setPage(page);doc.setDrawColor(190,207,211);doc.line(left,280,right,280);
   doc.setFont("helvetica","normal");doc.setTextColor(98,116,122);doc.setFontSize(8);
   doc.text("LaTuaSpesa - Report "+reportPdfText(range.label),left,286);
   doc.text("Pagina "+page+" / "+pages,right,286,{align:"right"});
 }
 return doc;
}
let budgetReportBusy=false;
async function createBudgetReport(mode){
 if(!workspace||budgetReportBusy)return;
 let target=null,range;
 try{range=budgetReportRange()}catch(e){toast(e.message);return}
 // Usa lo stesso familiare dell'elenco dettagliato.
 const selectedMember=$("#budgetDetailPayer").value;
 const memberName=[...$("#budgetDetailPayer").options].find(o=>o.value===selectedMember)?.textContent||"Familiare";
 if(selectedMember)range.label+=" · "+memberName;
 if(mode==="print"){
   target=window.open("","_blank");
   if(!target){toast("Consenti l'apertura della finestra di stampa");return}
   target.document.write("<!doctype html><title>Preparazione report...</title><p>Preparazione report LaTuaSpesa...</p>");
   target.document.close();
 }
 budgetReportBusy=true;
 $("#budgetReportPdfBtn").disabled=true;$("#budgetReportPrintBtn").disabled=true;
 $("#budgetReportStatus").textContent="Preparazione report in corso...";
 try{
   const params={p_list_id:workspace.id,p_token:workspace.token,p_from:range.from,p_to:range.to};
   const [data,incomeData]=await Promise.all([
     rpc("shopping_expenses_report",params),rpc("shopping_incomes_report",params)
   ]);
   if(!data||!Array.isArray(data.items)||!incomeData||!Array.isArray(incomeData.items))
     throw Error("Il report non contiene dati validi");
   data.incomes=incomeData.items;
   if(selectedMember){
     data.items=budgetDetailRowsForPayer(data.items,selectedMember);
     data.incomes=data.incomes.filter(e=>budgetDetailKey(e.received_by)===selectedMember);
     data.count=data.items.length+data.incomes.length;
     data.total=data.items.reduce((sum,e)=>sum+amountCents(e),0)/100;
   }
   if(mode==="print"){
     target.document.open();target.document.write(reportHtmlPage(data,range));target.document.close();
     target.focus();
     setTimeout(()=>{if(!target.closed)target.print()},350);
     $("#budgetReportStatus").textContent="Report pronto: "+data.items.length+" spese e "+data.incomes.length+" incassi.";
   }else{
     const jsPDF=await ensureBudgetPdfLibrary();
     const pdf=buildBudgetPdf(data,range,jsPDF);
     const suffix=selectedMember?"_"+memberName.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"_").slice(0,36):"";
     const safeName="LaTuaSpesa_Bilancio_"+range.type+"_"+range.from+"_"+range.to+suffix+".pdf";
     pdf.save(safeName);
     $("#budgetReportStatus").textContent="PDF generato: "+data.items.length+" spese, "+data.incomes.length+" incassi; saldo "+moneyEUR(
       data.incomes.reduce((sum,e)=>sum+amountCents(e),0)/100-data.items.reduce((sum,e)=>sum+amountCents(e),0)/100)+".";
   }
 }catch(e){
   if(target&&!target.closed)target.close();
   console.error("Report bilancio:",e);
   $("#budgetReportStatus").textContent="Report non generato: "+(e.message||"errore di connessione");
   toast("Impossibile generare il report");
 }finally{
   budgetReportBusy=false;
   $("#budgetReportPdfBtn").disabled=false;$("#budgetReportPrintBtn").disabled=false;
 }
}
