/* Chabanal et fils — statistiques locales en lecture seule. */
(function statisticsModule(root,doc){
"use strict";
const months=["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const types={chaudiere:"Chaudière",pac_air_air:"PAC air/air",adoucisseur:"Adoucisseur"};
// Règle métier commune aux fiches clients : seule une régie explicite est hors contrat.
const contractValue=c=>typeof clientContractValue==="function"?clientContractValue(c):(c?.contractType==="regit"?"regit":"contrat");
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const arr=x=>Array.isArray(x)?x.filter(Boolean):[];
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x)?x:{};
const day=x=>{let s=String(x??"").slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return "";const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:""};
const dateOf=x=>{let d=day(x.iso);if(d)return d;const m=String(x.date||"").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?day(m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")):""};
const diff=(a,b)=>a&&b?(Date.parse(b)-Date.parse(a))/86400000:NaN;
const todayParis=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const fmt=n=>Number.isFinite(n)?n.toLocaleString("fr-FR",{maximumFractionDigits:1}):"—";
const pct=(n,d)=>d?100*n/d:NaN;
const avg=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:NaN;
const uniq=a=>[...new Set(a)];
const sum=a=>a.reduce((s,n)=>s+n,0);
const sorted=(a,key)=>[...a].sort((a,b)=>key(b)-key(a));
const tally=(list,fn)=>{const m=new Map();for(const x of list){let k=fn(x)||"Non renseigné";if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return [...m].sort((a,b)=>b[1].length-a[1].length||String(a[0]).localeCompare(String(b[0]),"fr"))};
function classify(i){
 const explicit=norm(i.nature||i.interventionType||"");
 if(["entretien","depannage","sav","devis","installation","autre","mixte"].includes(explicit))return {type:explicit,source:"Saisi"};
 const t=norm(i.description);
 if(/\b(?:entretien|maintenance annuelle|ramonage)\b/.test(t)){
  if(/\b(?:panne|depannage|remplacement|reparation|fuite|defaut)\b/.test(t))return {type:"mixte",source:"Estimé"};
  return {type:"entretien",source:"Estimé"};
 }
 if(/\b(?:devis)\b/.test(t)&&!/\b(?:remplacement effectue|remplace|repare)\b/.test(t))return {type:"devis",source:"Estimé"};
 if(/\b(?:sav|s a v)\b/.test(t))return {type:"sav",source:"Estimé"};
 if(/\b(?:depannage|panne|defaut|remplacement|remplace|reparation|repare|fuite|hs|en panne)\b/.test(t))return {type:"depannage",source:"Estimé"};
 if(/\b(?:installation neuve|mise en service|pose de)\b/.test(t))return {type:"installation",source:"Estimé"};
 return {type:"inconnu",source:"Non classé"};
}
const kindLabel={entretien:"Entretien",depannage:"Dépannage",sav:"SAV",devis:"Devis",installation:"Installation",autre:"Autre",mixte:"Entretien + autre action",inconnu:"Non classé"};
const components=[["Vase d’expansion",/vase d.?expansion|vase expansion/],["Circulateur",/circulateur|pompe chauffage/],["Électrodes",/electrode/],["Carte électronique",/carte electronique|carte de regulation|carte mere|circuit imprime/],["Sonde",/\bsonde/],["Ventilateur",/ventilateur|extracteur/],["Vanne trois voies",/vanne (?:3|trois) voies|v3v/],["Échangeur",/echangeur/],["Disconnecteur",/disconnecteur/],["Soupape",/soupape/],["Gicleur",/gicleur/],["Brûleur",/bruleur/],["Pressostat",/pressostat/],["Compresseur",/compresseur/]];
function build(data,filter={},today=todayParis()){
 const yearNow=Number(today.slice(0,4)),monthNow=Number(today.slice(5,7)),allClients=arr(data.clients).filter(c=>c.id&&!c.isNew);
 // Regroupement statistique uniquement : mêmes clés pour le diagramme et le filtre.
 // Pas de rapprochement approximatif entre communes de noms réellement différents.
 const cityKey=value=>norm(value).replace(/œ/g,"oe").replace(/æ/g,"ae").replace(/[\s\u002d\u2010-\u2015\u2212\u0027\u2018\u2019\u02bc]+/g," ").trim();
 const cleanCity=value=>String(value??"").trim().replace(/\s+/g," ").replace(/\s*[\u002d\u2010-\u2015\u2212]\s*/g,"-").replace(/[\u2018\u2019\u02bc]/g,"’");
 const cityRawKey=c=>{const k=cityKey(c.city);return k&&k!=="non renseigne"?k:""};
 const variants=new Map();
 for(const c of allClients){
  const k=cityRawKey(c);if(!k)continue;
  const label=cleanCity(c.city);if(!variants.has(k))variants.set(k,new Map());
  const v=variants.get(k);v.set(label,(v.get(label)||0)+1);
 }
 const prettyCity=value=>value.toLocaleLowerCase("fr").replace(/(^|[\s\-’'])(\p{L})/gu,(_,a,b)=>a+b.toLocaleUpperCase("fr")).replace(/([\s-])(De|Du|Des|La|Le|Les|Sur|Sous|En|Et|Lès)(?=[\s-]|$)/g,(_,a,b)=>a+b.toLocaleLowerCase("fr"));
 const accentScore=x=>Array.from(x.normalize("NFD")).filter(ch=>/[\u0300-\u036f]/.test(ch)).length;
 const labels=new Map([...variants].map(([key,v])=>{
  const choices=[...v].sort((a,b)=>accentScore(b[0])-accentScore(a[0])||b[1]-a[1]||a[0].localeCompare(b[0],"fr"));
  return [key,prettyCity(choices[0][0])];
 }));
 const city=c=>labels.get(cityRawKey(c))||"Non renseigné";
 const clientList=allClients.filter(c=>(!filter.city||cityKey(city(c))===cityKey(filter.city))&&(!filter.contract||contractValue(c)===filter.contract));
 const ids=new Set(clientList.map(c=>String(c.id))), models=new Map(arr(data.models).map(m=>[String(m.id),m]));
 const allEvents=[], invalid=[];
 for(const c of clientList)for(const i of arr(c.interventions)){const d=dateOf(i);const rec={c,i,date:d,...classify(i)};if(!d||d>today)invalid.push(rec);else allEvents.push(rec)}
 const year=filter.year||String(yearNow),events=allEvents.filter(x=>year==="all"||x.date.startsWith(year+"-"));
 const yearEvents=y=>allEvents.filter(x=>x.date.startsWith(y+"-"));
 const histories=new Map(clientList.map(c=>[c.id,[]]));
 for(const e of allEvents)histories.get(e.c.id).push(e);
 for(const a of histories.values())a.sort((x,y)=>x.date.localeCompare(y.date));
 const last=c=>histories.get(c.id).at(-1)?.date||"";
 const lastAge=c=>diff(last(c),today);
 const since=(n)=>{const d=new Date(today+"T00:00:00Z");const targetMonth=d.getUTCMonth()-n;const date=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(targetMonth);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(date,end));return d.toISOString().slice(0,10)};
 const recent=allEvents.filter(e=>e.date>=since(12));
 const ratios=clientList.map(c=>{const a=histories.get(c.id);if(!a.length)return {c,v:NaN,recent:0};const f=a[0].date,l=a.at(-1).date;let y=Number(l.slice(0,4))-Number(f.slice(0,4));if(l.slice(5)>f.slice(5))y++;return {c,v:a.length/Math.max(1,y),recent:a.filter(e=>e.date>=since(12)).length}});
 const selectedEvents=new Set(events);const returns=[];for(const c of clientList){const a=histories.get(c.id);for(let j=1;j<a.length;j++){const e=a[j];if(selectedEvents.has(e)&&diff(a[j-1].date,e.date)>0&&diff(a[j-1].date,e.date)<=30)returns.push(e)}}
 const equipment=[],pacGroups=[],orphans=[];
 const assignment=obj(data.assignments),serials=obj(data.serials);
 for(const c of clientList){
  const bag=obj(serials[c.id]),groups=new Map();
  for(const g of arr(bag.__pac_installations_v1))if(g.id)groups.set(g.id,g);
  for(const [k,g] of Object.entries(bag))if(k.startsWith("__pac_installation_v1__")&&g?.id)groups.set(g.id,g);
  const groupedIds=new Set();
  for(const g of groups.values()){
   pacGroups.push({c,g});for(const [role,u] of [["Groupe extérieur",g.outdoor],...arr(g.indoors).map(u=>["Unité intérieure",u])]){
    if(!u?.modelId)continue;groupedIds.add(String(u.modelId));const m=models.get(String(u.modelId));if(!m){orphans.push({c,id:u.modelId});continue}
    equipment.push({c,m,serial:String(u.serial||""),year:Number(u.year)||0,role,group:g.id});
   }
  }
  for(const id of uniq(arr(assignment[c.id]).map(String))){if(groupedIds.has(id))continue;const m=models.get(id);if(!m){orphans.push({c,id});continue}equipment.push({c,m,serial:typeof bag[id]==="string"?bag[id]:"",year:Number(bag["__year__"+id])||0,role:m.type==="pac_air_air"?"Attribution simple":"",group:""})}
 }
 const validAge=e=>Number.isInteger(e.year)&&e.year>=1900&&e.year<=yearNow;
 const boilers=equipment.filter(e=>e.m.type==="chaudiere"),boilerAges=boilers.filter(validAge),withoutEquip=clientList.filter(c=>!equipment.some(e=>e.c.id===c.id));
 const stockRecords=Object.values({...obj(data.stockCache),...obj(data.stockPending)}).map(x=>x?.value).filter(x=>x&&!x.deleted);
 const stockBrands=stockRecords.filter(x=>x.kind==="brand"),stock=stockRecords.filter(x=>x.kind==="item");
 const stockBrand=x=>{const s=stockBrands.find(b=>b.id===x.brandId)?.name||"Marque inconnue";return /^(ariston|chaffoteaux|ariston chaffoteaux|chaffoteaux ariston)$/.test(norm(s).replace(/[^a-z0-9]+/g," ").trim())?"Ariston / Chaffoteaux":s};
 const notes=Object.values(obj(data.notifications)).filter(n=>n?.id&&!n.deleted&&ids.has(String(n.clientId)));
 const status=n=>n.status==="sav_done"?"Terminé":n.status==="treated"?"Commandé":"À commander";
 const noteDate=(n,k)=>day(n[k]);const durations=(k1,k2)=>notes.map(n=>diff(noteDate(n,k1),noteDate(n,k2))).filter(x=>Number.isFinite(x)&&x>=0);
 const mPlan=months.map((label,j)=>{const m=j+1,expected=clientList.filter(c=>Number(c.maintenanceMonth)===m),y=year==="all"?String(yearNow):year,completed=expected.filter(c=>histories.get(c.id).some(e=>e.date.startsWith(y+"-"+String(m).padStart(2,"0"))&&["entretien","mixte"].includes(e.type))),remaining=expected.filter(c=>!completed.includes(c));return {label,expected,completed,remaining}});
 const parts=components.map(([label,re])=>({label,list:events.filter(e=>re.test(norm(e.i.description)+" "+norm(e.i.component)))})).filter(x=>x.list.length).sort((a,b)=>b.list.length-a.list.length);
 const dueForecast=[];
 for(const c of clientList){
  const m=Number(c.maintenanceMonth);if(!Number.isInteger(m)||m<1||m>12)continue;
  let y=yearNow;let due=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
  if(due<today){y++;due=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)}
  const ym=due.slice(0,7);
  if(histories.get(c.id).some(e=>e.date.startsWith(ym)&&["entretien","mixte"].includes(e.type))){y++;due=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)}
  dueForecast.push({c,due,days:diff(today,due)});
 }
 const badDateClients=uniq(invalid.map(e=>e.c));
 const duplicateGroups=tally(clientList.filter(c=>norm(c.name)&&norm(c.address)),c=>norm(c.name)+"|"+norm(c.address)+"|"+norm(c.postal)).filter(x=>x[1].length>1);
 const currentYear=year==="all"?yearNow:Number(year);
 const periodEnd=currentYear===yearNow?today:currentYear<yearNow?`${currentYear}-12-31`:`${currentYear}-01-01`;
 const comparison=year==="all"?null:{current:yearEvents(currentYear).length,previous:yearEvents(currentYear-1).filter(e=>e.date.slice(5)<=periodEnd.slice(5)).length};
 return {today,yearNow,monthNow,year,allClients,clientList,allEvents,events,invalid,badDateClients,city,last,lastAge,recent,ratios,returns,equipment,boilers,boilerAges,validAge,pacGroups,orphans,withoutEquip,models:arr(data.models),stock,stockBrands,stockBrand,notes,status,durations,mPlan,parts,dueForecast,duplicateGroups,comparison,years:uniq(allEvents.map(e=>e.date.slice(0,4)).concat(String(yearNow))).sort().reverse(),cities:uniq(allClients.map(city)).sort((a,b)=>a.localeCompare(b,"fr")),diagnostics:arr(data.diagnostics)};
}
if(!doc)return {build,classify,dateOf};
const read=k=>{try{return JSON.parse(localStorage.getItem(k)||"{}")}catch{return {}}};
const snapshot=()=>({clients:typeof clients!=="undefined"?clients:[],models:typeof equipmentModels!=="undefined"?equipmentModels:[],assignments:typeof equipmentAssignments!=="undefined"?equipmentAssignments:{},serials:typeof equipmentSerialNumbers!=="undefined"?equipmentSerialNumbers:{},diagnostics:typeof diagnosticBrands!=="undefined"?diagnosticBrands:[],stockCache:read("chabanal_stock_cache_v1"),stockPending:read("chabanal_stock_pending_v1"),notifications:read("metier_notifications_pieces_v1")});
const state={year:String(todayParis().slice(0,4)),city:"",contract:"",tab:"overview",capacity:5,days:20,low:1,detail:null,detailQuery:""};
let drill=[],lastData=null,exportRows=[];
const tabs=[["overview","Synthèse"],["activity","Activité"],["clients","Clientèle"],["maintenance","Entretiens"],["equipment","Équipements"],["reliability","Fiabilité"],["stock","Stock / SAV"],["quality","Qualité"],["insights","Observatoire"]];
const icon='<svg class="home-icon signature-line-icon" xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18M7 16v-4m5 4V8m5 8V5"/></svg>';
function init(){
 if(doc.getElementById("statistics"))return;
 const home=doc.querySelector("#home .home-actions"),main=doc.querySelector("main");if(!home||!main)return;
 const b=doc.createElement("button");b.type="button";b.className="card click home-tile";b.id="statisticsTile";b.innerHTML=icon+'<div><div class="home-label">Statistiques</div><div class="muted home-tile-sub">Analyse de l’activité</div></div>';b.addEventListener("click",()=>root.openStatistics());home.appendChild(b);
 const sec=doc.createElement("section");sec.id="statistics";sec.className="hidden";sec.innerHTML='<div class="stats-head"><button type="button" class="secondary" data-stats-back>← Retour</button><button type="button" class="secondary" data-stats-refresh>Actualiser</button><button type="button" class="secondary" data-stats-export>CSV</button><button type="button" class="secondary" data-stats-print>Imprimer / PDF</button></div><div id="statisticsContent"></div>';main.appendChild(sec);
 sec.addEventListener("click",onClick);sec.addEventListener("change",onChange);sec.addEventListener("input",e=>{if(e.target.id==="statsDetailSearch"){state.detailQuery=e.target.value;renderDetailList()}});
 const css=doc.createElement("style");css.textContent=`
#statisticsTile{font:inherit;text-align:left;width:100%;color:#f5f2ec}#statisticsTile .home-icon{color:#dcc292}
#statistics{color:#f5f2ec;min-width:0}#statistics .stats-head{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
#statistics h2{margin:0 0 8px;font-size:23px;color:#f5f2ec}#statistics h3{margin:0 0 12px;color:#e5d3ae;font-size:16px}
#statistics .stats-sub{color:#a9bac9;font-size:12px;line-height:1.55;margin:6px 0}
#statistics .stats-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}#statistics select,#statistics input{min-width:0;width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:10px}
#statistics .stats-tabs{display:flex;gap:6px;overflow-x:auto;padding:3px 1px 9px;margin:8px 0 12px;scrollbar-width:thin}#statistics .stats-tabs button{flex:none;padding:9px 11px;font-size:12px;border:1px solid #405568;background:#142b3c;color:#b9c9d6;border-radius:9px}#statistics .stats-tabs button[aria-selected="true"]{border-color:#ad9872;color:#f0dfbd;background:#293b46}
#statistics .stats-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:12px 0}
#statistics .stats-kpi,#statistics .stats-panel{background:linear-gradient(145deg,#132b3e,#0d2234);border:1px solid #35495b;border-radius:13px;color:#f5f2ec;text-align:left;min-width:0}
#statistics .stats-kpi{padding:13px;display:flex;flex-direction:column;gap:6px;font:inherit;overflow-wrap:anywhere}
#statistics .stats-kpi strong{font-size:clamp(20px,4vw,30px);color:#dcc292;font-variant-numeric:tabular-nums}#statistics .stats-kpi small{font-size:12px;color:#bccbd7;line-height:1.3}
#statistics button.stats-kpi:hover,#statistics button.stats-bar:hover{border-color:#a48d65}#statistics .stats-panel{padding:14px;margin:10px 0}
#statistics .stats-bar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;width:100%;margin:5px 0;padding:7px 4px;background:transparent;color:#e8eef3;border:1px solid transparent;text-align:left;font-size:13px;font-weight:500;min-width:0}
#statistics .stats-bar span:first-child{overflow-wrap:anywhere}#statistics .stats-bar b{color:#e5d3ae;font-variant-numeric:tabular-nums}#statistics .stats-track{grid-column:1/-1;background:#263f53;height:8px;border-radius:5px;overflow:hidden}#statistics .stats-track i{height:100%;display:block;background:linear-gradient(90deg,#9c8866,#dcc292);border-radius:5px}
#statistics .stats-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#statistics .stats-grid .stats-panel{margin:0}
#statistics .stats-note{border-left:2px solid #a48d65;background:#172e40;padding:10px 12px;border-radius:5px;color:#c6d3de;font-size:12px;line-height:1.5;margin:10px 0}
#statistics .stats-detail-row{width:100%;text-align:left;background:#142d42;color:#f5f2ec;border:1px solid #35495b;margin:4px 0;padding:9px;overflow-wrap:anywhere;font-weight:500}
#statistics .stats-alert{border-left-color:#c87960}#statistics .stats-ring{width:108px;height:108px;border-radius:50%;display:grid;place-items:center;margin:10px auto}#statistics .stats-ring>span{display:grid;place-items:center;background:#10263a;width:76px;height:76px;border-radius:50%;font-weight:750;color:#dcc292}
#statistics .stats-compare{display:flex;gap:5px;align-items:flex-end;min-height:125px;justify-content:space-between}#statistics .stats-col{flex:1;min-width:0;display:grid;gap:4px;text-align:center;padding:0;background:none;color:#c6d3de;font-size:9px}#statistics .stats-pair{height:100px;display:flex;align-items:flex-end;justify-content:center;gap:2px}#statistics .stats-pair i{width:35%;background:#dcc292;border-radius:3px 3px 0 0}#statistics .stats-pair i+ i{background:#66859c}
#statistics .stats-config{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#statistics .stats-config label{font-size:12px;color:#c6d3de}
#statistics .stats-list{max-height:65vh;overflow:auto}#statistics .stats-insight{display:block;width:100%;padding:12px;text-align:left;margin:6px 0;border:1px solid #405568;color:#e5d3ae;background:#142d42;white-space:normal}#statistics .stats-insight small{display:block;color:#b9c9d6;font-weight:400;margin-top:5px;line-height:1.4}
@media(max-width:650px){#statistics .stats-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#statistics .stats-grid{grid-template-columns:1fr}#statistics .stats-filters{grid-template-columns:repeat(2,minmax(0,1fr))}#statistics .stats-kpi{padding:11px}#statistics .stats-panel{padding:12px}#statisticsTile{grid-column:1/-1}}
@media print{body>*{display:none!important}body>main{display:block!important}main>*{display:none!important}main>#statistics:not(.hidden){display:block!important}#statistics .stats-head,#statistics .stats-tabs,#statistics .stats-filters{display:none!important}}
`;doc.head.appendChild(css);
}
function register(title,items){const rows=arr(items);drill.push({title,items:rows});return drill.length-1}
const cRows=a=>a.map(c=>({id:c.id,label:c.name||"Sans nom",sub:c.city||""}));
const eRows=a=>a.map(e=>({id:e.c.id,label:e.c.name||"Sans nom",sub:e.date+" · "+kindLabel[e.type]+" ("+e.source+") · "+String(e.i.description||"").slice(0,180)}));
const eqRows=a=>a.map(e=>({id:e.c.id,label:[e.m.brand,e.m.model].filter(Boolean).join(" ")||"Modèle",sub:(e.c.name||"")+" · "+(e.year||"Année inconnue")+(e.role?" · "+e.role:"")}));
const noteRows=(d,a)=>a.map(n=>({id:n.clientId,label:n.clientName||"Client",sub:d.status(n)+" · "+String(n.description||"").slice(0,180)+" · "+(day(n.createdAt)||"Date inconnue")}));
const stockRows=(d,a)=>a.map(x=>({label:x.reference||"Référence",sub:d.stockBrand(x)+" · "+(x.designation||"")+" · Qté "+(Number(x.quantity)||0)}));
function kpi(title,value,items){exportRows.push([title,String(value)]);const body="<strong>"+esc(value)+"</strong><small>"+esc(title)+"</small>";return items?'<button type="button" class="stats-kpi" data-drill="'+register(title,items)+'">'+body+'</button>':'<div class="stats-kpi">'+body+'</div>'}
const kpis=a=>'<div class="stats-kpis">'+a.join("")+'</div>';
const panel=(title,body,note="")=>'<div class="stats-panel"><h3>'+esc(title)+'</h3>'+body+(note?'<p class="stats-sub">'+esc(note)+'</p>':"")+'</div>';
const notice=(s,alert=false)=>'<div class="stats-note'+(alert?" stats-alert":"")+'">'+esc(s)+'</div>';
function bars(title,series,note="",maxVal){const max=maxVal||Math.max(1,...series.map(x=>x.value));return panel(title,series.length?series.map(x=>{const value=Number(x.value)||0;exportRows.push([title+" / "+x.label,x.display||String(value)]);const inner='<span>'+esc(x.label)+'</span><b>'+esc(x.display??fmt(value))+'</b><span class="stats-track"><i style="width:'+Math.min(100,Math.max(0,100*value/max))+'%"></i></span>';return x.items?'<button class="stats-bar" type="button" data-drill="'+register(title+" · "+x.label,x.items)+'">'+inner+'</button>':'<div class="stats-bar">'+inner+'</div>'}).join(""):'<p class="stats-sub">Aucune donnée disponible.</p>',note)}
function groups(title,list,fn,rows,limit=15,note=""){return bars(title,tally(list,fn).slice(0,limit).map(([label,a])=>({label,value:a.length,items:rows(a)})),note)}
const grid=(...s)=>'<div class="stats-grid">'+s.join("")+'</div>';
function monthly(d){
 const y=d.year==="all"?d.yearNow:Number(d.year),a=d.allEvents.filter(e=>e.date.startsWith(y+"-")),b=d.allEvents.filter(e=>e.date.startsWith((y-1)+"-"));
 const counts=months.map((m,i)=>[a.filter(e=>Number(e.date.slice(5,7))===i+1),b.filter(e=>Number(e.date.slice(5,7))===i+1)]);
 const max=Math.max(1,...counts.flatMap(x=>x.map(v=>v.length)));
 const html='<div class="stats-compare">'+counts.map(([x,z],i)=>{exportRows.push([months[i]+" "+y,x.length],[months[i]+" "+(y-1),z.length]);return '<button type="button" class="stats-col" data-drill="'+register(months[i]+" "+y+" / "+(y-1),eRows([...x,...z]))+'" aria-label="'+esc(months[i]+": "+x.length+" / "+z.length)+'"><span>'+x.length+' / '+z.length+'</span><span class="stats-pair"><i style="height:'+100*x.length/max+'%"></i><i style="height:'+100*z.length/max+'%"></i></span><span>'+months[i].slice(0,3)+'</span></button>'}).join("")+'</div>';
 return panel("Interventions mensuelles · "+y+" / "+(y-1),html,"Champagne : "+y+" · Bleu acier : "+(y-1)+". Toucher un mois pour consulter les interventions.");
}
function maintenance(d){
 const y=d.year==="all"?d.yearNow:Number(d.year),now=d.monthNow;
 const overdue=d.mPlan.filter((_,i)=>y<d.yearNow||y===d.yearNow&&i+1<now).flatMap(x=>x.remaining);
 const current=d.mPlan[now-1];
 const target=y===d.yearNow?current:d.mPlan.reduce((a,b)=>a.expected.length>b.expected.length?a:b);
 const planned=target.remaining.length,cap=state.days*state.capacity;
 return kpis([kpi("Clients avec mois renseigné",fmt(sum(d.mPlan.map(m=>m.expected.length))),cRows(d.clientList.filter(c=>Number(c.maintenanceMonth)>=1&&Number(c.maintenanceMonth)<=12))),kpi("Entretiens repérés",fmt(sum(d.mPlan.map(m=>m.completed.length))),cRows(d.mPlan.flatMap(m=>m.completed))),kpi("Mois écoulés sans entretien repéré",fmt(overdue.length),cRows(overdue)),kpi("Mois sans renseignement",fmt(d.clientList.filter(c=>!Number(c.maintenanceMonth)).length),cRows(d.clientList.filter(c=>!Number(c.maintenanceMonth))))])+notice("Le mois renseigné représente une échéance habituelle, pas un rendez-vous. Un entretien est repéré par sa description, durant le mois prévu. Les retards sont des alertes à vérifier.")+
 bars("Charge annuelle · clients prévus",d.mPlan.map(m=>({label:m.label,value:m.expected.length,display:m.completed.length+" / "+m.expected.length,items:cRows(m.expected)})),"Réalisés repérés / attendus. Cliquer pour ouvrir les fiches.")+
 bars("Reste à vérifier par mois",d.mPlan.map(m=>({label:m.label,value:m.remaining.length,items:cRows(m.remaining)})))+
 panel("Simulateur · "+target.label,'<div class="stats-config"><label>Jours disponibles<input type="number" min="1" max="31" data-config="days" value="'+state.days+'"></label><label>Entretiens / jour<input type="number" min="1" max="20" data-config="capacity" value="'+state.capacity+'"></label></div>'+kpis([kpi("Reste à traiter (estimé)",planned,cRows(target.remaining)),kpi("Capacité mensuelle",cap),kpi("Charge",fmt(pct(planned,cap))+" %"),kpi("Marge disponible",cap-planned)]),"Capacité saisie manuellement, indépendante du compteur privé d’heures.")+
 (y===d.yearNow?panel("Prévision à 30, 60 et 90 jours",kpis([30,60,90].map(days=>{const a=d.dueForecast.filter(x=>x.days<=days);return kpi("Sous "+days+" jours",a.length,a.map(x=>({id:x.c.id,label:x.c.name||"Client",sub:"Échéance estimée : "+x.due})))})),"Échéance estimée au dernier jour du mois renseigné ; les entretiens déjà repérés ce mois sont exclus. Projection glissante, même après décembre."):"");
}
function renderTab(d){
 const ratioHigh=d.ratios.filter(r=>r.v>1.5),regie=d.clientList.filter(c=>contractValue(c)==="regit"),contract=d.clientList.filter(c=>contractValue(c)==="contrat");
 const pending=d.notes.filter(n=>d.status(n)!=="Terminé"),zero=d.stock.filter(x=>Number(x.quantity)===0),old=d.boilerAges.filter(e=>d.yearNow-e.year>=20),last12=d.clientList.filter(c=>d.last(c)&&d.lastAge(c)<=365);
 const inactive=d.clientList.filter(c=>d.last(c)&&d.lastAge(c)>365);
 switch(state.tab){
 case "overview":return kpis([kpi("Clients enregistrés",d.clientList.length,cRows(d.clientList)),kpi("Interventions · période",d.events.length,eRows(d.events)),kpi("Clients sous contrat",contract.length,cRows(contract)),kpi("Clients vus · 12 mois",last12.length,cRows(last12)),kpi("Équipements attribués · unités",d.equipment.length,eqRows(d.equipment)),kpi("Commandes et SAV ouverts",pending.length,noteRows(d,pending))])+monthly(d)+panel("Accès aux analyses",tabs.slice(1).map(([key,label])=>'<button type="button" class="stats-insight" data-tab="'+key+'">'+esc(label)+' →</button>').join(""));
 case "activity":{
 const weekday=["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];const comp=d.comparison;const monthCount=d.year==="all"?Math.max(1,uniq(d.events.map(e=>e.date.slice(0,7))).length):Number(d.year)===d.yearNow?d.monthNow:12;
 return kpis([kpi("Interventions",d.events.length,eRows(d.events)),kpi("Clients visités",uniq(d.events.map(e=>e.c.id)).length,cRows(uniq(d.events.map(e=>e.c)))),kpi("Moyenne / mois",fmt(d.events.length/monthCount)),kpi("Moyenne / jour avec intervention",fmt(d.events.length/uniq(d.events.map(e=>e.date)).length)),kpi("Évolution N / N-1 à date",comp&&comp.previous?fmt(100*(comp.current-comp.previous)/comp.previous)+" %":"—"),kpi("Retours sous 30 jours",d.returns.length,eRows(d.returns))])+monthly(d)+grid(groups("Historique annuel",d.allEvents,e=>e.date.slice(0,4),eRows,30),groups("Jours de la semaine",d.events,e=>weekday[new Date(e.date+"T00:00Z").getUTCDay()],eRows,7))+groups("Nature des interventions · estimation",d.events,e=>kindLabel[e.type],eRows,15,"Les descriptions libres ne garantissent pas la nature réelle de l’intervention.")+notice("La moyenne journalière porte sur les jours avec au moins une intervention enregistrée, et non sur les jours contractuellement travaillés.");
 }
 case "clients":{
 const buckets=[["Moins de 12 mois",last12],["12 à 24 mois",d.clientList.filter(c=>d.lastAge(c)>365&&d.lastAge(c)<=730)],["24 à 36 mois",d.clientList.filter(c=>d.lastAge(c)>730&&d.lastAge(c)<=1095)],["Plus de 36 mois",d.clientList.filter(c=>d.lastAge(c)>1095)],["Jamais / date inconnue",d.clientList.filter(c=>!d.last(c))]];
 const ratioBuckets=[["0 à 1",r=>r.v<=1],["Plus de 1 à 1,5",r=>r.v>1&&r.v<=1.5],["Plus de 1,5 à 2",r=>r.v>1.5&&r.v<=2],["Plus de 2 à 3",r=>r.v>2&&r.v<=3],["Plus de 3",r=>r.v>3],["Non calculable",r=>!Number.isFinite(r.v)]];
 const opportunity=regie.filter(c=>d.ratios.find(r=>r.c===c)?.recent>=2);
 const p=pct(contract.length,d.clientList.length);
 return kpis([kpi("Clients sous contrat",contract.length,cRows(contract)),kpi("Régie",regie.length,cRows(regie)),kpi("Non visités depuis > 12 mois",inactive.length,cRows(inactive)),kpi("Régie · ≥ 2 visites sur 12 mois",opportunity.length,cRows(opportunity)),kpi("Ratio historique > 1,5",ratioHigh.length,cRows(ratioHigh.map(r=>r.c)))])+
 grid(panel("Part de clients sous contrat",'<div class="stats-ring" style="background:conic-gradient(#dcc292 '+(Number.isFinite(p)?p:0)+'%,#66859c 0)"><span>'+esc(fmt(p))+' %</span></div>'+bars("Statut",[{label:"Contrat",value:contract.length,items:cRows(contract)},{label:"Régie",value:regie.length,items:cRows(regie)}]),"Par défaut, tout client est sous contrat sauf si sa fiche indique Régie.") ,bars("Dernière intervention",buckets.map(([label,a])=>({label,value:a.length,items:cRows(a)}))))+
 groups("Répartition par commune",d.clientList,d.city,cRows,d.cities.length,"Variantes de casse, accents, espaces et tirets regroupées. Noms réellement différents conservés.")+bars("Ratio interventions / an · historique",ratioBuckets.map(([label,fn])=>{const a=d.ratios.filter(fn);return {label,value:a.length,items:cRows(a.map(r=>r.c))}}),"Durée première–dernière intervention arrondie à l’année supérieure, minimum un an, dates valides.")+
 bars("Clients les plus visités · 12 mois",sorted(d.ratios,r=>r.recent).filter(r=>r.recent).slice(0,15).map(r=>({label:r.c.name,value:r.recent,items:cRows([r.c])})));
 }
 case "maintenance":return maintenance(d);
 case "equipment":{
 const ageBuckets=[["0–5 ans",0,5],["6–10 ans",6,10],["11–15 ans",11,15],["16–20 ans",16,20],["Plus de 20 ans",21,999]];
 const boilerType=e=>({condensation:"Condensation",tirage_naturel:"Tirage naturel",fioul:"Fioul"}[e.m.boilerType]||"Non renseigné");
 const simplePac=d.equipment.filter(e=>e.m.type==="pac_air_air"&&!e.group);
 return kpis([kpi("Chaudières attribuées",d.boilers.length,eqRows(d.boilers)),kpi("Installations PAC structurées",d.pacGroups.length,cRows(d.pacGroups.map(x=>x.c))),kpi("PAC · attributions simples",simplePac.length,eqRows(simplePac)),kpi("Unités PAC",d.equipment.filter(e=>e.m.type==="pac_air_air").length,eqRows(d.equipment.filter(e=>e.m.type==="pac_air_air"))),kpi("Adoucisseurs",d.equipment.filter(e=>e.m.type==="adoucisseur").length,eqRows(d.equipment.filter(e=>e.m.type==="adoucisseur"))),kpi("Âge moyen chaudières connues",fmt(avg(d.boilerAges.map(e=>d.yearNow-e.year)))+" ans"),kpi("Chaudières ≥ 20 ans",old.length,eqRows(old)),kpi("Modèles au catalogue · global",d.models.length)])+
 grid(groups("Technologies chaudières",d.boilers,boilerType,eqRows),groups("Marques d’unités attribuées",d.equipment,e=>e.m.brand||"Non renseigné",eqRows,20))+
 bars("Âge des chaudières",ageBuckets.map(([label,a,b])=>{const list=d.boilerAges.filter(e=>d.yearNow-e.year>=a&&d.yearNow-e.year<=b);return {label,value:list.length,items:eqRows(list)}}).concat([{label:"Année inconnue ou invalide",value:d.boilers.length-d.boilerAges.length,items:eqRows(d.boilers.filter(e=>!d.validAge(e)))}]))+
 groups("Modèles les plus attribués",d.equipment,e=>[e.m.brand,e.m.model].filter(Boolean).join(" "),eqRows,20)+groups("Installations PAC · configuration",d.pacGroups,x=>({mono:"Mono",bi:"Bi",tri:"Tri",quadri:"Quadri"}[x.g.split]||"Non renseigné"),a=>cRows(a.map(x=>x.c)))+notice("Les unités intérieures et extérieures PAC sont comptées séparément. Les anciennes attributions simples ne prouvent pas le nombre d’installations.");
 }
 case "reliability":{
 const possible=d.events.filter(e=>["depannage","sav","mixte"].includes(e.type)),classified=d.events.filter(e=>e.type!=="inconnu"),structured=d.events.filter(e=>e.source==="Saisi"),attributed=possible.filter(e=>e.i.equipmentModelId&&String(e.i.equipmentModel||"").trim()),codes=possible.filter(e=>String(e.i.faultCode||"").trim()),explicitParts=possible.filter(e=>String(e.i.component||"").trim()),outcomes=d.events.filter(e=>String(e.i.outcome||"").trim());
 return kpis([kpi("Dépannages / SAV / mixtes repérés",possible.length,eRows(possible)),kpi("Retours sous 30 jours",d.returns.length,eRows(d.returns)),kpi("Interventions classées",fmt(pct(classified.length,d.events.length))+" %",eRows(classified)),kpi("Non classées",d.events.length-classified.length,eRows(d.events.filter(e=>e.type==="inconnu")))])+
 bars("Composants mentionnés",d.parts.map(x=>({label:x.label,value:x.list.length,items:eRows(x.list)})),"Une intervention peut citer plusieurs composants. Mention ≠ panne ou remplacement confirmé.")+
 groups("Natures repérées",d.events,e=>kindLabel[e.type],eRows)+groups("Clients concernés par retours rapprochés",d.returns,e=>e.c.name||"Sans nom",eRows,20)+
 kpis([kpi("Nature saisie explicitement",structured.length,eRows(structured)),kpi("Dépannages avec modèle attribué",attributed.length,eRows(attributed)),kpi("Codes défauts saisis",codes.length,eRows(codes))])+
 grid(groups("Dépannages attribués · marques",attributed,e=>e.i.equipmentBrand||"Non renseigné",eRows,20),groups("Dépannages attribués · modèles",attributed,e=>[e.i.equipmentBrand,e.i.equipmentModel].filter(Boolean).join(" "),eRows,20))+
 grid(groups("Composants renseignés",explicitParts,e=>e.i.component,eRows,20),groups("Codes défauts saisis",codes,e=>String(e.i.faultCode).toUpperCase().trim(),eRows,20))+
 groups("Résultats explicitement saisis",outcomes,e=>({resolved:"Terminée / résolue",return:"Retour nécessaire",waiting_part:"En attente de pièce"}[e.i.outcome]||"Autre"),eRows)+
 notice("Les classements par marque/modèle utilisent uniquement les dépannages reliés explicitement à un modèle au moment de la saisie. Aucun taux de panne pour 100 appareils n’est présenté sans historique fiable du parc exposé.")+
 panel("Base documentaire · global",kpis([kpi("Marques diagnostic",d.diagnostics.length),kpi("Codes défauts documentés",sum(d.diagnostics.map(x=>arr(x.codes).length))) ]),"Codes du catalogue, pas fréquence des pannes réelles.");
 }
 case "stock":{
 const low=d.stock.filter(x=>Number(x.quantity)>0&&Number(x.quantity)<=state.low),past=pending.filter(n=>diff(day(n.createdAt),d.today)>15),closed=d.notes.filter(n=>d.status(n)==="Terminé"),closedPeriod=closed.filter(n=>d.year==="all"||day(n.savCompletedAt).startsWith(d.year+"-"));
 return notice("Stock global (non filtré par ville ou contrat), d’après le cache local et les modifications en attente. Les notifications suivent les filtres clients ; les délais portent sur l’historique conservé.")+
 kpis([kpi("Références stock",d.stock.length,stockRows(d,d.stock)),kpi("Pièces en stock",fmt(sum(d.stock.map(x=>Number(x.quantity)||0)))),kpi("Ruptures",zero.length,stockRows(d,zero)),kpi("Stock faible",low.length,stockRows(d,low)),kpi("Sans code-barres",d.stock.filter(x=>!String(x.barcode||"").trim()).length,stockRows(d,d.stock.filter(x=>!String(x.barcode||"").trim())))])+
 panel("Seuil de stock faible",'<label class="stats-sub">Quantité maximale du stock faible (hors ruptures)<input type="number" min="1" max="100" data-config="low" value="'+state.low+'"></label>')+
 groups("Références par marque",d.stock,d.stockBrand,a=>stockRows(d,a),20)+
 kpis([kpi("À commander",pending.filter(n=>d.status(n)==="À commander").length,noteRows(d,pending.filter(n=>d.status(n)==="À commander"))),kpi("Commandé",pending.filter(n=>d.status(n)==="Commandé").length,noteRows(d,pending.filter(n=>d.status(n)==="Commandé"))),kpi("SAV terminé · période",closedPeriod.length,noteRows(d,closedPeriod)),kpi("En attente > 15 jours",past.length,noteRows(d,past)),kpi("Délai moyen de commande (jours)",fmt(avg(d.durations("createdAt","treatedAt")))),kpi("Délai moyen de clôture (jours)",fmt(avg(d.durations("createdAt","savCompletedAt"))))])+
 groups("Statuts SAV · historique",d.notes,d.status,a=>noteRows(d,a))+groups("SAV clôturés par mois · période",closedPeriod,n=>day(n.savCompletedAt).slice(0,7)||"Date inconnue",a=>noteRows(d,a),24);
 }
 case "quality":{
 const checks=[["Adresse",d.clientList,c=>Boolean(String(c.address||"").trim()&&String(c.city||"").trim()),cRows],["Téléphone",d.clientList,c=>Boolean(String(c.phone||"").trim()),cRows],["Email",d.clientList,c=>Boolean(String(c.email||"").trim()),cRows],["Mois d’entretien",d.clientList,c=>Number(c.maintenanceMonth)>=1&&Number(c.maintenanceMonth)<=12,cRows],["Équipement attribué",d.clientList,c=>!d.withoutEquip.includes(c),cRows],["Technologie chaudière",d.boilers,e=>["condensation","tirage_naturel","fioul"].includes(e.m.boilerType),eqRows],["Année chaudière",d.boilers,d.validAge,eqRows],["Numéro de série",d.equipment,e=>Boolean(String(e.serial||"").trim()),eqRows]];
 return bars("Complétude · cliquer pour voir les manques",checks.map(([label,list,fn,rows])=>{const missing=list.filter(x=>!fn(x));const p=pct(list.length-missing.length,list.length);return {label,value:Number.isFinite(p)?p:0,display:fmt(p)+" % ("+missing.length+" manquants)",items:rows(missing)}}),"Pourcentage calculé uniquement sur les fiches concernées.",100)+
 kpis([kpi("Dates invalides ou futures",d.invalid.length,cRows(d.badDateClients)),kpi("Groupes de doublons potentiels",d.duplicateGroups.length,cRows(d.duplicateGroups.flatMap(x=>x[1]))),kpi("Attributions sans modèle",d.orphans.length,cRows(uniq(d.orphans.map(x=>x.c))))])+notice("Doublons potentiels : même nom, adresse et code postal. Aucun nettoyage automatique. L’état de synchronisation reflète uniquement ce que l’application connaît localement.");
 }
 case "insights":{
 const futureMonth=d.monthNow===12?0:d.monthNow,upcoming=d.mPlan[futureMonth].expected,older=d.boilerAges.filter(e=>d.yearNow-e.year>=20&&ratioHigh.some(r=>r.c===e.c)),opportunity=regie.filter(c=>d.ratios.find(r=>r.c===c)?.recent>=2),late=pending.filter(n=>diff(day(n.createdAt),d.today)>15),missing=d.clientList.filter(c=>!Number(c.maintenanceMonth));
 const a=[["Anticiper "+months[futureMonth],upcoming.length+" clients ont ce mois d’entretien renseigné.",cRows(upcoming)],["Renouvellement à évaluer",older.length+" chaudières de 20 ans ou plus chez des clients au ratio > 1,5. À confirmer techniquement.",eqRows(older)],["Contrats potentiels",opportunity.length+" clients en régie ont au moins deux visites sur 12 mois.",cRows(opportunity)],["Ruptures de stock",zero.length+" références sont à zéro.",stockRows(d,zero)],["SAV à surveiller",late.length+" dossiers ouverts depuis plus de 15 jours.",noteRows(d,late)],["Fiches à compléter",missing.length+" clients sans mois d’entretien.",cRows(missing)]];
 return notice("Analyse par règles locales, sans IA externe. Les alertes ne sont ni des diagnostics ni des recommandations automatiques de remplacement.")+a.map(([t,s,rows])=>'<button type="button" class="stats-insight" data-drill="'+register(t,rows)+'">'+esc(t)+'<small>'+esc(s)+'</small></button>').join("");
 }
 default:return "";
 }
}
function renderDetailList(){
 const box=doc.getElementById("statsDetailList");if(!box||!state.detail)return;
 const q=norm(state.detailQuery),rows=state.detail.items.filter(x=>!q||norm(x.label+" "+x.sub).includes(q));box.innerHTML='<p class="stats-sub">'+rows.length+' résultat(s) · '+Math.min(rows.length,300)+' affiché(s)</p>'+rows.slice(0,300).map((x,i)=>x.id?'<button class="stats-detail-row" type="button" data-open-client="'+esc(x.id)+'">'+esc(x.label)+'<div class="stats-sub">'+esc(x.sub)+'</div></button>':'<div class="stats-detail-row">'+esc(x.label)+'<div class="stats-sub">'+esc(x.sub)+'</div></div>').join("");
}
function render(){
 const content=doc.getElementById("statisticsContent");if(!content)return;
 try{
  drill=[];exportRows=[];const d=build(snapshot(),state);lastData=d;
  const check=doc.getElementById("cloudSyncDetails")?.textContent||"Dernière vérification non disponible",status=doc.getElementById("cloudSyncStatus")?.textContent||"";
  const option=(v,l,sel)=>'<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(l)+'</option>';
  const allYears=uniq([String(d.yearNow),...d.years,...(state.year==="all"?[]:[state.year])]).sort().reverse();
  const header='<h2>Statistiques</h2><p class="stats-sub">Données de cet appareil · '+esc(check)+' · '+esc(status)+'</p><div class="stats-filters"><label class="stats-sub">Période<select data-filter="year">'+option("all","Tout l’historique",state.year)+allYears.map(y=>option(y,y,state.year)).join("")+'</select></label><label class="stats-sub">Commune<select data-filter="city">'+option("","Toutes",state.city)+d.cities.map(c=>option(c,c,state.city)).join("")+'</select></label><label class="stats-sub">Clientèle<select data-filter="contract">'+[["","Tous"],["contrat","Contrat"],["regit","Régie"]].map(([v,l])=>option(v,l,state.contract)).join("")+'</select></label></div><div class="stats-tabs" role="tablist">'+tabs.map(([k,l])=>'<button type="button" role="tab" data-tab="'+k+'" aria-selected="'+(state.tab===k)+'">'+esc(l)+'</button>').join("")+'</div>';
  if(state.detail){content.innerHTML=header+panel(state.detail.title,'<button type="button" class="secondary" data-detail-close>← Analyse</button><label class="stats-sub">Rechercher dans les résultats<input id="statsDetailSearch" value="'+esc(state.detailQuery)+'"></label><div class="stats-list" id="statsDetailList"></div>');renderDetailList();return}
  content.innerHTML=header+renderTab(d)+notice("La période filtre les interventions et les clôtures SAV ; le parc, la clientèle et la qualité décrivent la situation locale actuelle. Aucun enregistrement métier n’est modifié.");
 }catch(e){content.textContent="Statistiques momentanément indisponibles. Les données métier restent inchangées.";console.error("Statistiques",e)}
}
function onClick(e){
 const b=e.target.closest("button");if(!b)return;
 if(b.hasAttribute("data-stats-back")){root.appGoBack();return}
 if(b.hasAttribute("data-stats-refresh")){state.detail=null;render();return}
 if(b.hasAttribute("data-stats-export")){download();return}
 if(b.hasAttribute("data-stats-print")){root.print();return}
 if(b.dataset.tab){state.tab=b.dataset.tab;state.detail=null;render();return}
 if(b.dataset.drill!==undefined){state.detail=drill[Number(b.dataset.drill)]||null;state.detailQuery="";render();return}
 if(b.hasAttribute("data-detail-close")){state.detail=null;state.detailQuery="";render();return}
 if(b.dataset.openClient){root.openClient(b.dataset.openClient)}
}
function onChange(e){const t=e.target;if(t.dataset.filter){state[t.dataset.filter]=t.value;state.detail=null;render()}if(t.dataset.config){const k=t.dataset.config;state[k]=Math.max(1,Math.min(k==="days"?31:k==="capacity"?20:100,Math.round(Number(t.value)||1)));render()}}
function download(){
 const cell=v=>'"'+String(v??"").replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
 const rows=state.detail?[["Libellé","Détail"],...state.detail.items.map(x=>[x.label,x.sub])]:[["Indicateur","Valeur"],...exportRows];
 const blob=new Blob(["\ufeff"+rows.map(a=>a.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=doc.createElement("a");a.href=url;a.download="chabanal-statistiques-"+state.tab+"-"+state.year+".csv";doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
root.renderStatistics=()=>{init();render()};
root.openStatistics=function(){init();for(const id of ["home","client","equipment","diagnostic","stock"]){doc.getElementById(id)?.classList.add("hidden")}root.stockCloseScanner?.();doc.getElementById("statistics").classList.remove("hidden");state.detail=null;render();root.scrollTo(0,0)};
init();
})(window,document);
