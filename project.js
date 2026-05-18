let threshold = 75;
let sessions = [];
let subjects = [];
let heatmapData = {};

// ── TABS ──
function switchTab(name) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  const names = ['dashboard','subjects','heatmap','simulate'];
  const idx = names.indexOf(name);
  document.querySelectorAll('.tab')[idx].classList.add('active');
  if (name === 'heatmap') buildHeatmap();
  if (name === 'simulate') { simulate(); calcGoal(); }
}

// ── CALCULATE ──
function calculate() {
  const attended = Math.max(0, parseInt(document.getElementById('attended').value) || 0);
  const total = Math.max(0, parseInt(document.getElementById('total').value) || 0);
  const safeAtt = Math.min(attended, total);
  const lateCount = sessions.filter(s => s.type === 'late').length;

  document.getElementById('statAttended').textContent = safeAtt;
  document.getElementById('statMissed').textContent = Math.max(0, total - safeAtt);
  document.getElementById('statLate').textContent = lateCount;
  document.getElementById('statTotal').textContent = total;

  if (total === 0) { setNeutral(); return; }

  const pct = safeAtt / total * 100;
  const state = pct >= threshold ? 'good' : pct >= threshold * 0.9 ? 'warn' : 'bad';

  document.getElementById('pctDisplay').textContent = pct.toFixed(1) + '%';
  document.getElementById('pctDisplay').className = 'pct-display ' + state;
  document.getElementById('barFill').style.width = Math.min(pct, 100) + '%';
  document.getElementById('barFill').className = 'bar-fill ' + state;
  document.getElementById('resultCard').className = 'result-card ' + state;

  const marker = document.getElementById('threshMarker');
  marker.style.left = Math.min(threshold, 100) + '%';
  marker.setAttribute('data-label', threshold + '%');

  const badge = document.getElementById('statusBadge');
  badge.textContent = {good:'✓ On Track', warn:'⚠ At Risk', bad:'✗ Below Limit'}[state];
  badge.className = 'status-badge ' + state;

  const insight = document.getElementById('insightText');
  insight.className = 'insight ' + state;
  const canMissEl = document.getElementById('canMissNum');

  if (state === 'good') {
    const canMiss = Math.max(0, Math.floor(safeAtt / (threshold / 100)) - total);
    canMissEl.textContent = canMiss;
    canMissEl.className = 'can-miss-num' + (canMiss === 0 ? ' zero' : '');
    insight.textContent = canMiss > 0
      ? `You can miss ${canMiss} more class${canMiss===1?'':'es'} and stay above ${threshold}%.`
      : `Right at the threshold — attend every class from here.`;
  } else {
    canMissEl.textContent = '0';
    canMissEl.className = 'can-miss-num zero';
    if (state === 'warn') {
      const needed = Math.ceil(threshold / 100 * total) - safeAtt;
      insight.textContent = `${(threshold-pct).toFixed(1)}% below required. Attend the next ${needed} class${needed===1?'':'es'} without missing.`;
    } else {
      const t = threshold / 100;
      const needed = t < 1 ? Math.ceil((total*t - safeAtt)/(1-t)) : '∞';
      insight.textContent = `Need ${needed} consecutive classes to recover to ${threshold}%.`;
    }
  }
  buildProjection(safeAtt, total);
}

function setNeutral() {
  document.getElementById('pctDisplay').textContent = '—%';
  document.getElementById('pctDisplay').className = 'pct-display neutral';
  document.getElementById('barFill').style.width = '0%';
  document.getElementById('barFill').className = 'bar-fill neutral';
  document.getElementById('resultCard').className = 'result-card neutral';
  document.getElementById('statusBadge').textContent = 'Enter data';
  document.getElementById('statusBadge').className = 'status-badge neutral';
  document.getElementById('insightText').textContent = 'Fill in your attendance data below.';
  document.getElementById('insightText').className = 'insight neutral';
  document.getElementById('canMissNum').textContent = '—';
  document.getElementById('canMissNum').className = 'can-miss-num neutral';
  document.getElementById('projCard').style.display = 'none';
}

// ── STEPPERS ──
function step(id, delta) {
  const el = document.getElementById(id);
  el.value = Math.max(0, (parseInt(el.value) || 0) + delta);
  calculate();
}

// ── THRESHOLD ──
function updateThreshold() {
  threshold = parseInt(document.getElementById('threshold').value);
  document.getElementById('thresholdVal').textContent = threshold + '%';
  document.getElementById('threshold2').value = threshold;
  document.getElementById('thresholdVal2').textContent = threshold + '%';
  calculate(); renderSubjects();
}

function syncThreshold(val) {
  threshold = parseInt(val);
  document.getElementById('threshold').value = threshold;
  document.getElementById('thresholdVal').textContent = threshold + '%';
  document.getElementById('thresholdVal2').textContent = threshold + '%';
  calculate(); renderSubjects();
}

// ── SESSION LOG ──
function logSession(type) {
  const now = new Date();
  const label = now.toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  sessions.unshift({type, time: now, label});

  const attEl = document.getElementById('attended');
  const totEl = document.getElementById('total');
  const att = parseInt(attEl.value) || 0;
  const tot = parseInt(totEl.value) || 0;
  totEl.value = tot + 1;
  if (type === 'present' || type === 'late') attEl.value = att + 1;
  calculate(); renderLog();

  const key = new Date().toISOString().slice(0,10);
  heatmapData[key] = type;
  updateHeatmapStats();
  showToast(type==='present'?'✓ Marked present':type==='late'?'⏱ Marked late':'✗ Marked absent');
}

function renderLog() {
  const container = document.getElementById('sessionLog');
  document.getElementById('logEmpty').style.display = sessions.length ? 'none' : 'block';
  container.querySelectorAll('.log-entry').forEach(e => e.remove());
  sessions.slice(0,25).forEach((s, i) => {
    const div = document.createElement('div');
    div.className = 'log-entry';
    div.innerHTML = `<div class="log-dot ${s.type}"></div><span class="log-label">${s.type.charAt(0).toUpperCase()+s.type.slice(1)}</span><span class="log-time">${s.label}</span><button class="log-del" onclick="deleteSession(${i})">×</button>`;
    container.appendChild(div);
  });
}

function deleteSession(i) {
  const s = sessions[i];
  sessions.splice(i,1);
  const attEl = document.getElementById('attended');
  const totEl = document.getElementById('total');
  const att = parseInt(attEl.value)||0, tot = parseInt(totEl.value)||0;
  if (tot>0) totEl.value = tot-1;
  if ((s.type==='present'||s.type==='late')&&att>0) attEl.value = att-1;
  calculate(); renderLog();
}

// ── PROJECTION ──
function buildProjection(att, tot) {
  const card = document.getElementById('projCard');
  if (tot===0){card.style.display='none';return;}
  card.style.display = 'block';
  document.getElementById('projSubtitle').textContent = `current: ${att}/${tot}`;
  const body = document.getElementById('projBody');
  body.innerHTML = '';
  [5,10,15,20].forEach(n => {
    const ap = (((att+n)/(tot+n))*100).toFixed(1);
    const hp = (((att+Math.floor(n*.5))/(tot+n))*100).toFixed(1);
    const np = ((att/(tot+n))*100).toFixed(1);
    const sc = v => parseFloat(v)>=threshold?'acc':parseFloat(v)>=threshold*.9?'warn-c':'bad-c';
    const row = document.createElement('div');
    row.className = 'proj-row';
    row.innerHTML = `<div class="proj-cell">+${n}</div><div class="proj-cell ${sc(ap)}">${ap}%</div><div class="proj-cell ${sc(hp)}">${hp}%</div><div class="proj-cell ${sc(np)}">${np}%</div>`;
    body.appendChild(row);
  });
}

// ── SUBJECTS ──
function addSubject() {
  const name = document.getElementById('newSubjName').value.trim();
  const att = parseInt(document.getElementById('newSubjAtt').value)||0;
  const tot = parseInt(document.getElementById('newSubjTot').value)||0;
  if (!name){showToast('Enter a subject name');return;}
  subjects.push({name, attended:Math.min(att,tot), total:tot});
  document.getElementById('newSubjName').value = '';
  document.getElementById('newSubjAtt').value = '';
  document.getElementById('newSubjTot').value = '';
  renderSubjects();
  showToast('Subject added');
}

function deleteSubject(i) {
  subjects.splice(i,1); renderSubjects();
}

function renderSubjects() {
  const list = document.getElementById('subjectList');
  list.innerHTML = '';
  if (!subjects.length) {
    list.innerHTML = '<div style="text-align:center;padding:28px;color:var(--muted);font-size:12px">No subjects yet. Add one above.</div>';
    ['streakBest','streakCurrent','overallPct'].forEach(id=>document.getElementById(id).textContent='—');
    return;
  }
  subjects.forEach((s,i)=>{
    const pct = s.total>0?(s.attended/s.total*100):0;
    const state = s.total===0?'neutral':pct>=threshold?'good':pct>=threshold*.9?'warn':'bad';
    const div = document.createElement('div');
    div.className = 'subject-item';
    div.innerHTML = `
      <div>
        <div class="subj-name">${s.name}</div>
        <div class="subj-sub">${s.attended}/${s.total} classes</div>
        <div class="subj-bar-wrap"><div class="subj-bar ${state}" style="width:${Math.min(pct,100)}%"></div></div>
      </div>
      <div class="subj-pct ${state}">${s.total>0?pct.toFixed(1)+'%':'—'}</div>
      <button class="subj-del" onclick="deleteSubject(${i})">×</button>
    `;
    list.appendChild(div);
  });

  const tAtt = subjects.reduce((a,s)=>a+s.attended,0);
  const tTot = subjects.reduce((a,s)=>a+s.total,0);
  document.getElementById('overallPct').textContent = tTot>0?(tAtt/tTot*100).toFixed(1)+'%':'—';

  // streak from sessions
  let cur=0,best=0,tmp=0;
  for(let s of sessions){if(s.type==='present'||s.type==='late'){tmp++;best=Math.max(best,tmp);}else tmp=0;}
  tmp=0;
  for(let s of sessions){if(s.type==='present'||s.type==='late')tmp++;else break;}
  cur=tmp;
  document.getElementById('streakBest').textContent = best||'—';
  document.getElementById('streakCurrent').textContent = cur||'—';
}

// ── HEATMAP ──
function buildHeatmap() {
  const grid = document.getElementById('heatmapGrid');
  grid.innerHTML = '';
  const today = new Date(); today.setHours(0,0,0,0);
  const start = new Date(today); start.setDate(start.getDate()-start.getDay()-63);
  for(let i=0;i<70;i++){
    const d = new Date(start); d.setDate(d.getDate()+i);
    const key = d.toISOString().slice(0,10);
    const isFuture = d > today;
    const status = heatmapData[key];
    const label = d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
    const cell = document.createElement('div');
    cell.className = 'hm-day'+(isFuture?' future':'')+(status?' '+status:'');
    cell.setAttribute('data-tip',`${label}${status?': '+status:': no data'}`);
    if(!isFuture) cell.addEventListener('click',()=>toggleHmDay(key,cell,d));
    grid.appendChild(cell);
  }
  updateHeatmapStats();
}

function toggleHmDay(key,cell,d){
  const cycle=[null,'present','late','absent'];
  const cur = heatmapData[key]||null;
  const next = cycle[(cycle.indexOf(cur)+1)%cycle.length];
  if(next===null) delete heatmapData[key]; else heatmapData[key]=next;
  cell.className='hm-day'+(next?' '+next:'');
  const label = d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
  cell.setAttribute('data-tip',`${label}${next?': '+next:': no data'}`);
  updateHeatmapStats();
}

function updateHeatmapStats(){
  const vals=Object.values(heatmapData);
  const present=vals.filter(v=>v==='present'||v==='late').length;
  const absent=vals.filter(v=>v==='absent').length;
  const total=present+absent;
  document.getElementById('hmPresent').textContent=present;
  document.getElementById('hmAbsent').textContent=absent;
  document.getElementById('hmRate').textContent=total>0?(present/total*100).toFixed(1)+'%':'—';
}

function fillHeatmapRandom(){
  heatmapData={};
  const today=new Date();today.setHours(0,0,0,0);
  const start=new Date(today);start.setDate(start.getDate()-63);
  for(let i=0;i<70;i++){
    const d=new Date(start);d.setDate(d.getDate()+i);
    if(d>today)continue;
    const dow=d.getDay();
    if(dow===0||dow===6)continue;
    const r=Math.random();
    heatmapData[d.toISOString().slice(0,10)]=r<.75?'present':r<.86?'late':'absent';
  }
  buildHeatmap();
  showToast('Demo data loaded');
}

function clearHeatmap(){heatmapData={};buildHeatmap();showToast('Cleared');}

// ── SIMULATOR ──
function simulate(){
  const att=parseInt(document.getElementById('simAtt').value)||0;
  const tot=parseInt(document.getElementById('simTot').value)||0;
  const future=parseInt(document.getElementById('simFuture').value);
  const rate=parseInt(document.getElementById('simRate').value);
  document.getElementById('simFutureVal').textContent=future;
  document.getElementById('simRateVal').textContent=rate+'%';
  const willAtt=Math.round(future*rate/100);
  const nAtt=att+willAtt, nTot=tot+future;
  const fp=nTot>0?(nAtt/nTot*100).toFixed(1):'—';
  const col=parseFloat(fp)>=threshold?'var(--accent)':parseFloat(fp)>=threshold*.9?'var(--yellow)':'var(--red)';
  const st=parseFloat(fp)>=threshold?'✓ On Track':parseFloat(fp)>=threshold*.9?'⚠ At Risk':'✗ Below Limit';
  document.getElementById('simResult').innerHTML=`Attending <strong>${rate}%</strong> of the next <strong>${future}</strong> classes = attending <strong>${willAtt}</strong> of them.<br>Final: <strong>${nAtt}/${nTot}</strong> = <strong style="color:${col}">${fp}% — ${st}</strong>`;

  const body=document.getElementById('whatifBody');
  body.innerHTML='';
  [0,25,50,75,100].forEach(r=>{
    const wa=Math.round(10*r/100);
    const na=att+wa,nt=tot+10;
    const fp2=nt>0?(na/nt*100).toFixed(1):'—';
    const sc=parseFloat(fp2)>=threshold?'acc':parseFloat(fp2)>=threshold*.9?'warn-c':'bad-c';
    const row=document.createElement('div');
    row.className='proj-row';
    row.innerHTML=`<div class="proj-cell">${r}%</div><div class="proj-cell">${wa}/10</div><div class="proj-cell ${sc}">${fp2}%</div><div class="proj-cell ${sc}">${parseFloat(fp2)>=threshold?'✓ Safe':parseFloat(fp2)>=threshold*.9?'⚠ Risk':'✗ Below'}</div>`;
    body.appendChild(row);
  });
}

function calcGoal(){
  const att=parseInt(document.getElementById('goalAtt').value)||0;
  const tot=parseInt(document.getElementById('goalTot').value)||0;
  const target=parseInt(document.getElementById('goalTarget').value);
  document.getElementById('goalTargetVal').textContent=target+'%';
  if(tot===0){document.getElementById('goalResult').innerHTML='Enter your current attendance.';return;}
  const curPct=(att/tot*100).toFixed(1);
  const t=target/100;
  if(att/tot>=t){
    const canMiss=Math.max(0,Math.floor(att/t)-tot);
    document.getElementById('goalResult').innerHTML=`Current: <strong>${curPct}%</strong>. Already at ${target}%! You can miss <strong>${canMiss}</strong> more class${canMiss===1?'':'es'}.`;
  } else {
    const needed=t<1?Math.ceil((tot*t-att)/(1-t)):'∞';
    document.getElementById('goalResult').innerHTML=`Current: <strong>${curPct}%</strong>. Need <strong>${needed}</strong> consecutive class${needed===1?'':'es'} to reach <strong>${target}%</strong>.`;
  }
}

// ── PRESET / RESET ──
function loadPreset(att,tot){
  document.getElementById('attended').value=att;
  document.getElementById('total').value=tot;
  calculate();
}

function resetAll(){
  document.getElementById('attended').value='';
  document.getElementById('total').value='';
  document.getElementById('threshold').value=75;
  document.getElementById('threshold2').value=75;
  threshold=75;
  document.getElementById('thresholdVal').textContent='75%';
  document.getElementById('thresholdVal2').textContent='75%';
  sessions=[]; renderLog(); setNeutral();
  ['statAttended','statMissed','statLate','statTotal'].forEach(id=>document.getElementById(id).textContent='0');
  showToast('Reset complete');
}

// ── EXPORT ──
function exportCSV(){
  const att=document.getElementById('attended').value||0;
  const tot=document.getElementById('total').value||0;
  const pct=tot>0?(att/tot*100).toFixed(1):0;
  let csv='Type,Date\n';
  sessions.forEach(s=>csv+=`${s.type},${s.label}\n`);
  csv+=`\nSummary\nAttended,${att}\nTotal,${tot}\nPercentage,${pct}%\nThreshold,${threshold}%\n`;
  subjects.forEach((s,i)=>{
    const p=s.total>0?(s.attended/s.total*100).toFixed(1):0;
    csv+=`\nSubject ${i+1},${s.name}\nAttended,${s.attended}\nTotal,${s.total}\nPercentage,${p}%\n`;
  });
  const blob=new Blob([csv],{type:'text/csv'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='attendance.csv';a.click();
  showToast('CSV downloaded');
}

function copyReport(){
  const att=document.getElementById('attended').value||0;
  const tot=document.getElementById('total').value||0;
  const pct=tot>0?(att/tot*100).toFixed(1):'—';
  let r=`ATTENDANCE REPORT\n${'─'.repeat(28)}\nAttended: ${att}/${tot} (${pct}%)\nThreshold: ${threshold}%\n`;
  if(subjects.length){r+=`\nSUBJECTS\n`;subjects.forEach(s=>{const p=s.total>0?(s.attended/s.total*100).toFixed(1)+'%':'—';r+=`• ${s.name}: ${s.attended}/${s.total} (${p})\n`;});}
  navigator.clipboard.writeText(r).then(()=>showToast('Copied to clipboard!'));
}

// ── TOAST ──
let toastTimer;
function showToast(msg){
  const t=document.getElementById('toast');
  t.textContent=msg;t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.remove('show'),2200);
}

calculate();