const $ = id => document.getElementById(id);
const fmtInt = n => Math.round(n).toLocaleString('en-US');
const fmtMoney = n => '$' + n.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
const fmtDate = s => new Date(`${s}T12:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric'});
let meta = null;
async function refresh() {
  const params = new URLSearchParams();
  for (const [id,key] of [['service','service'],['from','from'],['to','to'],['search','search']]) if ($(id).value) params.set(key,$(id).value);
  const data = await fetch('/api/usage?' + params).then(r=>r.json()); meta = data;
  const services = $('service'); const selected = services.value;
  services.innerHTML = '<option value="all">All services</option>' + data.services.map(s=>`<option value="${s}">${s}</option>`).join('');
  services.value = data.services.includes(selected) ? selected : 'all';
  if (!$('from').value) $('from').min = data.minDate;
  if (!$('to').value) $('to').max = data.maxDate;
  render(data);
}
function render(data) {
 const rows=data.rows, sum=k=>rows.reduce((a,r)=>a+(Number.isFinite(r[k])?r[k]:0),0), req=sum('requests'), errs=sum('errors');
 $('requests').textContent=fmtInt(req); $('errors').textContent=req?`${(errs/req*100).toFixed(2)}%`:'—';
 const latency=rows.filter(r=>Number.isFinite(r.p95_ms)); $('latency').textContent=latency.length?`${Math.round(latency.reduce((a,r)=>a+r.p95_ms,0)/latency.length)} ms`:'—';
 $('spend').textContent=fmtMoney(sum('cost_usd'));
 const visibleDates=[...new Set(rows.map(r=>r.date))].sort(); $('period').textContent=visibleDates.length?`${fmtDate(visibleDates[0])} — ${fmtDate(visibleDates.at(-1))}`:'No data';
 $('requestFoot').textContent=`${rows.length.toLocaleString()} daily service readings`;
 $('errorFoot').textContent=`${fmtInt(errs)} failed requests`;
 $('updatedAt').textContent=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
 $('rowCount').textContent=`${rows.length} readings`;
 drawChart(rows,visibleDates); drawInsights(rows); drawTable(rows);
 const q=data.dataQuality; $('quality').textContent=`DATA HYGIENE · ${q.duplicateRowsRemoved} duplicate removed · ${q.invalidValuesSetToNull} invalid values excluded`;
}
function drawChart(rows, dates) {
 $('axisStart').textContent=dates.length?fmtDate(dates[0]):'—'; $('axisMid').textContent=dates.length?fmtDate(dates[Math.floor((dates.length-1)/2)]):'—'; $('axisEnd').textContent=dates.length?fmtDate(dates.at(-1)):'—';
 if(!dates.length){$('chart').innerHTML='<div class="empty">No readings match these filters.</div>';return;}
 const byDate=new Map(dates.map(d=>[d,{req:0,err:0}])); rows.forEach(r=>{const d=byDate.get(r.date);d.req+=r.requests||0;d.err+=r.errors||0});
 const vals=[...byDate.values()], max=Math.max(1,...vals.map(x=>x.req));
 $('chart').innerHTML=vals.map((v,i)=>`<div class="bar-group" data-tip="${fmtDate(dates[i])} · ${fmtInt(v.req)} requests · ${fmtInt(v.err)} errors"><div class="bar req" style="height:${Math.max(2,v.req/max*100)}%"></div><div class="bar err" style="height:${Math.max(2,v.err/max*100)}%"></div></div>`).join('');
}
function drawInsights(rows){
 const groups=new Map(); rows.forEach(r=>{if(!groups.has(r.service))groups.set(r.service,[]);groups.get(r.service).push(r)});
 const scored=[...groups].map(([name,rs])=>{const req=rs.reduce((a,r)=>a+(r.requests||0),0),err=rs.reduce((a,r)=>a+(r.errors||0),0);return{name,rate:req?err/req:0,lat:rs.filter(r=>r.p95_ms!==null).reduce((a,r)=>a+r.p95_ms,0)/(rs.filter(r=>r.p95_ms!==null).length||1),cost:rs.reduce((a,r)=>a+(r.cost_usd||0),0)}}).sort((a,b)=>b.rate-a.rate);
 const picks=[]; if(scored.length){picks.push({title:`${scored[0].name} has the highest error rate`,body:`${(scored[0].rate*100).toFixed(2)}% across the selected period. Review recent failures first.`});const slow=[...scored].sort((a,b)=>b.lat-a.lat)[0];if(slow && slow.name!==scored[0].name)picks.push({title:`${slow.name} is the slowest service`,body:`Mean daily p95 is ${Math.round(slow.lat)} ms. Check for latency spikes.`});const spend=[...scored].sort((a,b)=>b.cost-a.cost)[0];if(spend&&spend.name!==scored[0].name&&spend.name!==slow.name)picks.push({title:`${spend.name} leads on spend`,body:`${fmtMoney(spend.cost)} accumulated in this date window.`});}
 $('insights').innerHTML=picks.length?picks.map(x=>`<div class="insight"><span class="insight-mark">!</span><div><b>${x.title}</b><p>${x.body}</p></div></div>`).join(''):'<div class="empty">No service readings to assess.</div>';
}
function drawTable(rows){
 const sorted=[...rows].sort((a,b)=>b.date.localeCompare(a.date)||a.service.localeCompare(b.service)).slice(0,100);
 $('tableBody').innerHTML=sorted.length?sorted.map(r=>{const rate=r.requests? r.errors/r.requests*100:null;return `<tr><td>${fmtDate(r.date)}</td><td>${r.service}</td><td><span class="badge">${r.region}</span></td><td>${fmtInt(r.requests)}</td><td class="rate ${rate>1?'high':''}">${rate===null?'—':rate.toFixed(2)+'%'}</td><td>${r.p95_ms===null?'—':r.p95_ms+' ms'}</td><td>${r.cost_usd===null?'—':fmtMoney(r.cost_usd)}</td></tr>`}).join(''):'<tr><td colspan="7" class="empty">No readings match these filters.</td>';
}
['service','from','to'].forEach(id=>$(id).addEventListener('change',refresh));let timer; $('search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(refresh,220)});$('reset').addEventListener('click',()=>{$('service').value='all';$('from').value='';$('to').value='';$('search').value='';refresh()});
refresh().catch(e=>{$('tableBody').innerHTML=`<tr><td colspan="7" class="empty">Could not load service data. ${e.message}</td></tr>`});
