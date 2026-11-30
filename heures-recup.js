/* Compteur personnel de recuperation - Chabanal et fils.
   Calcul de 5 % des journées effectivement travaillées, depuis le 05/10/2026.
   Les entrees sont sauvegardees dans la cle prise en charge par le cloud existant. */
(function(){
"use strict";
const KEY="metier_heures_recuperation_v1";
const PIN="19910426";
const START_DATE="2026-10-05";
const RECOVERY_PERCENT=5;
const DAILY_WORK_MIN=420; // 35 h / 5 jours
// Calendrier civil français : calcul UTC à midi, sans décalage d'heure d'été.
function dateUTC(iso){return new Date(iso+"T12:00:00Z")}
function isoUTC(d){return d.toISOString().slice(0,10)}
function plusDays(iso,n){const d=dateUTC(iso);d.setUTCDate(d.getUTCDate()+n);return isoUTC(d)}
function easter(y){
 const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
 return y+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
}
function holidays(y){
 const fixed=["01-01","05-01","05-08","07-14","08-15","11-01","11-11","12-25"].map(x=>y+"-"+x);
 const p=easter(y);
 return new Set([...fixed,plusDays(p,1),plusDays(p,39),plusDays(p,50)]);
}
function isWorkday(iso){
 const day=dateUTC(iso).getUTCDay();
 return day!==0&&day!==6&&!holidays(Number(iso.slice(0,4))).has(iso);
}
function leaveFractions(entries,today){
 const fractions=new Map();
 for(const e of entries){
  if(e.cancelledAt||e.date<START_DATE||e.date>today)continue;
  const type=e.type||"recovery";
  if(type==="cp"){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(e.endDate||"")||e.endDate<e.date)continue;
   for(let d=e.date;d<=e.endDate&&d<=today;d=plusDays(d,1)){
    if(isWorkday(d))fractions.set(d,1);
   }
  }
 }
 for(const e of entries){
  if(e.cancelledAt||(e.type&&e.type!=="recovery")||e.date<START_DATE||e.date>today)continue;
  let remain=Math.max(0,Number(e.days)||0),d=e.date,limit=0;
  while(remain>0&&d<=today&&limit++<366){
   if(isWorkday(d)){
    const part=Math.min(1,remain);
    fractions.set(d,Math.min(1,(fractions.get(d)||0)+part));
    remain-=part;
   }
   d=plusDays(d,1);
  }
 }
 return fractions;
}
function accruedMinutes(today,entries){
 const leave=leaveFractions(entries,today);
 let total=0;
 // Journée créditée à partir du lendemain pour éviter de créditer des heures non encore travaillées.
 for(let d=START_DATE;d<today;d=plusDays(d,1)){
  if(isWorkday(d))total+=DAILY_WORK_MIN*(1-(leave.get(d)||0))*RECOVERY_PERCENT/100;
 }
 return Math.round(total);
}
const DEFAULT_DAY_MIN=420;
const byId=id=>document.getElementById(id);
let unlocked=false;
const defaults=()=>({dayMinutes:DEFAULT_DAY_MIN,entries:[]});
function read(){
  try{
    const value=JSON.parse(localStorage.getItem(KEY)||"null");
    if(!value||typeof value!=="object"||Array.isArray(value))return defaults();
    return {
      dayMinutes:Number.isFinite(Number(value.dayMinutes))&&Number(value.dayMinutes)>=60&&Number(value.dayMinutes)<=720?Math.round(Number(value.dayMinutes)):DEFAULT_DAY_MIN,
      entries:Array.isArray(value.entries)?value.entries.filter(e=>e&&typeof e==="object"&&typeof e.id==="string"):[]
    };
  }catch(_){return defaults()}
}
function write(value){
  try{localStorage.setItem(KEY,JSON.stringify(value));return true}
  catch(e){alert("Impossible de sauvegarder le compteur sur cet appareil. Aucune modification effectuée.");return false}
}
const fmtNum=(n,decimals=2)=>Number(n).toLocaleString("fr-FR",{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
function fmtMinutes(m){
  const neg=m<0?"−":"",min=Math.abs(Math.round(m));
  return neg+Math.floor(min/60)+" h "+String(min%60).padStart(2,"0")+" min";
}
function parisToday(){
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const pick=t=>parts.find(p=>p.type===t)?.value||"";
  return pick("year")+"-"+pick("month")+"-"+pick("day");
}
function frenchDate(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso||"")))return String(iso||"");
  return iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(0,4);
}
function show(element){if(element)element.hidden=false}
function hide(element){if(element)element.hidden=true}
function releaseIfClosed(){
  if(byId("recupPinOverlay").hidden&&byId("recupHoursOverlay").hidden){
    document.documentElement.classList.remove("recup-modal-open");
  }
}
function closePin(){
  hide(byId("recupPinOverlay"));
  byId("recupPinInput").value="";
  byId("recupPinError").textContent="";
  releaseIfClosed();
}
function closeHours(){
  unlocked=false;
  hide(byId("recupHoursOverlay"));
  releaseIfClosed();
}
window.openRecoveryHoursLock=function(){
  if(!byId("recupPinOverlay")||!byId("recupHoursOverlay"))return;
  closeHours();
  byId("recupPinInput").value="";
  byId("recupPinError").textContent="";
  document.documentElement.classList.add("recup-modal-open");
  show(byId("recupPinOverlay"));
  setTimeout(()=>byId("recupPinInput")?.focus(),0);
};
window.closeRecoveryHoursLock=closePin;
window.closeRecoveryHours=closeHours;
function unlock(event){
  if(event)event.preventDefault();
  const input=byId("recupPinInput");
  if(input.value.replace(/\D/g,"")!==PIN){
    byId("recupPinError").textContent="Code incorrect.";
    input.value="";input.focus();return;
  }
  unlocked=true;
  closePin();
  document.documentElement.classList.add("recup-modal-open");
  show(byId("recupHoursOverlay"));
  byId("recupLeaveDate").value=parisToday();
  render();
  byId("recupHoursClose").focus();
}
function render(){
  if(!unlocked||byId("recupHoursOverlay").hidden)return;
  const data=read(),today=parisToday();
  const earned=accruedMinutes(today,data.entries);
  const entries=data.entries.filter(e=>!e.cancelledAt&&(!e.type||e.type==="recovery")&&e.date<=today&&e.date>=START_DATE&&Number(e.days)>0);
  const spentDays=entries.reduce((sum,e)=>sum+Number(e.days),0);
  const spentMins=Math.round(spentDays*DEFAULT_DAY_MIN);
  const balance=earned-spentMins;
  const balanceDays=balance/DEFAULT_DAY_MIN;
  const lead=byId("recupBalanceHeader");
  lead.dataset.tone=balance>=0?"positive":"negative";
  byId("recupBalanceDays").textContent=fmtNum(balanceDays)+" jour"+(Math.abs(balanceDays)===1?"":"s");
  byId("recupBalanceHours").textContent=fmtMinutes(balance)+" disponibles";
  byId("recupEarnedHours").textContent=fmtMinutes(earned);
  byId("recupEarnedDays").textContent=fmtNum(earned/DEFAULT_DAY_MIN)+" jours accumulés";
  byId("recupSpentDays").textContent=fmtNum(spentDays)+" jours";
  byId("recupSpentHours").textContent=fmtMinutes(spentMins)+" déduites";
  byId("recupDailyHours").value="7";
  byId("recupLeaveDate").max=today;
  if(!byId("recupLeaveDate").value||byId("recupLeaveDate").value>today)byId("recupLeaveDate").value=today;
  const list=byId("recupHistory");
  list.replaceChildren();
  if(data.entries.length===0){
    const empty=document.createElement("p");
    empty.className="recup-muted";
    empty.textContent="Aucun congé consommé enregistré pour le moment.";
    list.appendChild(empty);
  }else{
    const ordered=[...data.entries].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt)));
    for(const entry of ordered){
      const cancelled=!!entry.cancelledAt;
      const item=document.createElement("div");
      item.className="recup-history-row"+(cancelled?" recup-cancelled":"");
      const info=document.createElement("div");
      const title=document.createElement("strong");
      title.textContent=(entry.type==="cp"?"CP "+frenchDate(entry.date)+" au "+frenchDate(entry.endDate):frenchDate(entry.date)+" · "+fmtNum(Number(entry.days)||0)+" j récupération")+(cancelled?" · Annulé":entry.date<START_DATE?" · Hors période":"");
      const note=document.createElement("div");
      note.className="recup-muted";
      note.textContent=entry.note||(entry.type==="cp"?"Congés payés (hors compteur de récupération)":"Récupération consommée");
      info.append(title,note);item.appendChild(info);
      if(!cancelled){
        const cancel=document.createElement("button");
        cancel.className="recup-small-button";
        cancel.type="button";
        cancel.textContent="Annuler";
        cancel.setAttribute("aria-label","Annuler le congé du "+frenchDate(entry.date));
        cancel.addEventListener("click",()=>{
          if(!unlocked)return;
          if(!confirm("Annuler cette entrée du "+frenchDate(entry.date)+" ? Elle restera visible dans l’historique."))return;
          const fresh=read();
          const found=fresh.entries.find(e=>e.id===entry.id);
          if(!found||found.cancelledAt)return;
          found.cancelledAt=new Date().toISOString();
          if(write(fresh))render();
        });
        item.appendChild(cancel);
      }
      list.appendChild(item);
    }
  }
}
function saveLeave(event){
  event.preventDefault();
  if(!unlocked)return;
  const date=byId("recupLeaveDate").value;
  const days=Number(byId("recupLeaveDays").value);
  const note=byId("recupLeaveNote").value.trim().slice(0,180);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<START_DATE||date>parisToday()){
    alert("Choisissez une date comprise entre le 05/10/2026 et aujourd’hui.");return;
  }
  if(!Number.isFinite(days)||days<=0||days>1||Math.round(days*2)/2!==days||!isWorkday(date)){
    alert("Choisissez un jour ouvré non férié et 0,5 ou 1 journée de récupération.");return;
  }
  const data=read();
  data.entries.push({
    id:(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():"r-"+Date.now()+"-"+Math.random().toString(36).slice(2),
    date,days,type:"recovery",note,createdAt:new Date().toISOString()
  });
  if(write(data)){
    byId("recupLeaveDays").value="";
    byId("recupLeaveNote").value="";
    render();
  }
}
function saveDayHours(){
  if(!unlocked)return;
  const hours=Number(byId("recupDailyHours").value);
  if(!Number.isFinite(hours)||hours<1||hours>12||Math.round(hours*4)!==hours*4){
    alert("Indiquez une durée de 1 à 12 heures par jour (par pas de 15 minutes).");return;
  }
  const data=read();
  alert("Une journée de récupération vaut toujours 7 heures selon votre accord. Ce réglage est désormais fixe.");
}

// CP distincts de la récupération : périodes déclarées sans débit du solde.
function setupCP(){
 const form=byId("recupLeaveForm");
 if(!form)return;
 const parent=form.parentElement;
 const panel=document.createElement("div");panel.className="recup-panel";
 panel.innerHTML='<h3>🏖 Congés payés (25 jours séparés)</h3><p class="recup-muted">Déclarer une période de CP pour exclure ces journées du calcul des 5 %. Les week-ends et jours fériés sont automatiquement exclus. Aucun débit de récupération.</p><form id="recupCPForm"><div class="recup-leave-grid"><div><label for="recupCPStart">Du</label><input id="recupCPStart" type="date" min="2026-10-05" required></div><div><label for="recupCPEnd">Au (inclus)</label><input id="recupCPEnd" type="date" min="2026-10-05" required></div></div><button class="recup-action" type="submit">Enregistrer les CP</button></form>';
 parent.insertAdjacentElement("afterend",panel);
 panel.querySelector("form").addEventListener("submit",event=>{
  event.preventDefault();if(!unlocked)return;
  const date=byId("recupCPStart").value,endDate=byId("recupCPEnd").value,today=parisToday();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{4}-\d{2}-\d{2}$/.test(endDate)||date<START_DATE||endDate>today||endDate<date){
   alert("Sélectionnez une période de CP passée ou en cours depuis le 05/10/2026.");return;
  }
  if((dateUTC(endDate)-dateUTC(date))/86400000>365){alert("Période trop longue.");return}
  const data=read();
  data.entries.push({id:crypto.randomUUID?crypto.randomUUID():"cp-"+Date.now(),type:"cp",date,endDate,createdAt:new Date().toISOString()});
  if(write(data))render();
 });
 const p=byId("recupHoursOverlay").querySelector(".recup-muted");
 if(p&&p.textContent.includes("35 h de travail"))p.textContent="Depuis le 05/10/2026 · 5 % des journées réellement travaillées (7 h/jour). Week-ends, 11 jours fériés nationaux et CP déclarés exclus. Une journée de récupération prise déduit 7 h et ne génère aucun crédit. Les CP sont indépendants des récupérations.";
 const settings=byId("recupDailyHours")?.closest(".recup-panel");
 if(settings)settings.hidden=true;
 const days=byId("recupLeaveDays");
 if(days){days.max="1";days.step="0.5";days.placeholder="0,5 ou 1";}
 const label=byId("recupLeaveForm")?.closest(".recup-panel")?.querySelector("h3");
 if(label)label.textContent="➖ Déduire une récupération (7 h/jour)";
 const hist=byId("recupHistory")?.closest(".recup-panel")?.querySelector("h3");
 if(hist)hist.textContent="📋 Historique récupérations et CP";
}
setupCP();
byId("recupPinForm")?.addEventListener("submit",unlock);
byId("recupLeaveForm")?.addEventListener("submit",saveLeave);
byId("recupSaveDayHours")?.addEventListener("click",saveDayHours);
byId("recupPinInput")?.addEventListener("input",e=>{e.target.value=e.target.value.replace(/\D/g,"").slice(0,8);byId("recupPinError").textContent=""});
for(const id of ["recupPinOverlay","recupHoursOverlay"]){
  byId(id)?.addEventListener("click",e=>{
    if(e.target!==e.currentTarget)return;
    if(id==="recupPinOverlay")closePin();else closeHours();
  });
}
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(!byId("recupPinOverlay")?.hidden)closePin();
  else if(!byId("recupHoursOverlay")?.hidden)closeHours();
});
window.recoveryHoursRemoteUpdate=render;
window.addEventListener("storage",e=>{if(e.key===KEY)render()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)render()});
window.addEventListener("focus",render);
setInterval(render,30000);
})();