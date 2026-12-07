const $ = id => document.getElementById(id);
const { day, iso, weekday, isWork, exceptions, passes, plan } = Metro;
const money = cents => '¥' + Number((cents / 100).toFixed(2));
const passLabel = type => type === '单次' ? '不买计次票' : `${type}（${passes[type][0]}次 / ${passes[type][1]}元）`;
const defaults = {fare:'5', start:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()), pass:'B', daily:'2'};
const saved = JSON.parse(localStorage.getItem('metroticket-settings') || '{}');
for (const [name,[count,price]] of Object.entries(passes)) $('pass').add(new Option(`${name} · ${count}次 / ${price}元`, name));
for (const id of ['fare','start','pass','daily']) $(id).value = saved[id] ?? defaults[id];
$('planning').value = saved.planning ?? defaults.start;
let overrides = JSON.parse(localStorage.getItem('metroticket-rides') || '{}');
let selected = [], editing;
const save = () => { const data={planning:$('planning').value,fare:$('fare').value,start:$('start').value,pass:$('pass').value,daily:$('daily').value}; localStorage.setItem('metroticket-settings',JSON.stringify(data)); localStorage.setItem('metroticket-rides',JSON.stringify(overrides)); };
function calendar() {
  if (editing !== undefined && iso(editing).slice(0,7) !== $('month').value) {
    editing = undefined;
    $('day-editor').hidden = true;
  }
  $('reset-calendar').disabled = Object.keys(overrides).length === 0;
  if (!$('month').value || !$('month').validity.valid) return;
  const first = day($('month').value + '-01');
  let html = [...'一二三四五六日'].map(s=>`<b>${s}</b>`).join('');
  html += '<i></i>'.repeat((weekday(first)+6)%7);
  for (let n=0; n<31; n++) {
    const d=first+n, key=iso(d);
    if (n && new Date(d*86400000).getUTCDate() === 1) break;
    const e=exceptions.get(d), custom=Object.hasOwn(overrides,key);
    html += `<button type="button" class="cell ${isWork(d)?'':'off'} ${selected.includes(d)?'selected':''} ${custom?'custom':''}" data-day="${d}" aria-pressed="${editing === d}">${n+1}<small>${custom?`乘${overrides[key]}次`:e ? e.work?'班':'休·'+e.label : ''}</small></button>`;
  }
  $('calendar').innerHTML=html;
  $('calendar').querySelectorAll('[data-day]').forEach(el => el.onclick=()=>editDay(Number(el.dataset.day)));
  $('prev').disabled=$('month').value==='1000-01'; $('next').disabled=$('month').value==='9999-12';
}
function editDay(d) {
  editing=d;
  $('calendar').querySelectorAll('[data-day]').forEach(el => el.setAttribute('aria-pressed', String(Number(el.dataset.day) === d)));
  const key=iso(d), editor=$('day-editor'); editor.hidden=false; $('edit-date').textContent=`设置 ${key} 出行次数`;
  if (Object.hasOwn(overrides,key) && ![0,1,2].includes(overrides[key])) { $('rides').value='custom'; $('custom-rides').value=overrides[key]; }
  else { $('rides').value=String(overrides[key] ?? (isWork(d)?Number($('daily').value):0)); }
  $('custom-rides').hidden=$('rides').value!=='custom';
}
$('rides').onchange=()=> $('custom-rides').hidden=$('rides').value!=='custom';
$('save-day').onclick=()=>{ const key=iso(editing), n=$('rides').value==='custom'?Number($('custom-rides').value):Number($('rides').value); if(!Number.isInteger(n)||n<0||n>20)return; overrides[key]=n; $('day-editor').hidden=true; render({keepMonth:true}); };
$('reset-calendar').onclick = () => {
  if (!window.confirm('清除所有日期的临时出行设置？票价、套餐和每日通勤次数不会改变。')) return;
  overrides = {};
  editing = undefined;
  $('day-editor').hidden = true;
  render({keepMonth:true});
};
function render({keepMonth = false} = {}) {
  const noPass = $('pass').value === 'none';
  $('activation-field').hidden = $('start').disabled = noPass;
  $('planning-field').hidden = $('planning').disabled = !noPass;
  save();
  if (!$('inputs').checkValidity()) { selected=[]; $('result').textContent='请补全有效的票价、日期和每日乘车次数。'; calendar(); return; }
  const r=plan($(noPass?'planning':'start').value,$('pass').value,Math.round($('fare').valueAsNumber*100),$('daily').valueAsNumber,overrides);
  selected=r.cycles.map(c=>c.next);
  $('result').innerHTML=(noPass ? `<p>当前无计次票，从首次实际乘车日 ${iso(selected[0])} 开始比较费用。</p>` : `<p>当前票有效至 ${iso(r.current.expiry)} 24:00（含激活日共 31 天）。${r.current.left?`到期预计剩余 ${r.current.left} 次。`:'预计在有效期内用尽。'}</p>`) + r.cycles.map(cycleCard).join('');
  if (!keepMonth || !$('month').value) $('month').value=iso(selected[0]).slice(0,7);
  calendar();
}
function cycleCard(r,index) {
  const buy=r.best.type!=='单次', from=iso(r.next), workdays=Array.from({length:31},(_,i)=>r.next+i).filter(d=>(isWork(d)||Object.hasOwn(overrides,iso(d)))&&Number(overrides[iso(d)] ?? 2)>0).length;
  return `<div class="advice"><small>第 ${index+1} 个周期</small><h3>${from} 起${buy?`购买 ${passLabel(r.best.type)}`:'不买计次票'}</h3><p>周期：${from} 至 ${iso(r.end)}　·　预计乘车 ${r.rides} 次　·　计入出行日 ${workdays} 天</p>${r.partial?`<p>当天前 ${r.partial} 次已由上一张票覆盖，从第 ${r.partial+1} 次乘车起算。</p>`:''}</div>
    <div class="table-wrap"><table><caption>${from} 至 ${iso(r.end)}：单张票费用对比</caption><thead><tr><th>计次票类型</th><th>计次票使用次数</th><th>单独付费次数</th><th>合计</th></tr></thead><tbody>${r.options.map(o=>`<tr ${o===r.best?'class="winner"':''}><td>${passLabel(o.type)}</td><td>${o.covered} 次</td><td>${r.rides-o.covered} 次</td><td>${money(o.cost)}</td></tr>`).join('')}</tbody></table></div><p>表内按 31 天只买一张票估算，超出票额按单次补足。若提前续票，两张表的日期可能重叠，合计金额不能相加。</p>`;
}
$('inputs').oninput=render; $('inputs').onsubmit=e=>e.preventDefault(); $('month').oninput=calendar;
for (const [id,step] of [['prev',-1],['next',1]]) $(id).onclick=()=>{ const dt=new Date(($('month').value || iso(selected[0] ?? day('2027-01-01')).slice(0,7))+'-01T00:00:00Z'); dt.setUTCMonth(dt.getUTCMonth()+step); $('month').value=dt.toISOString().slice(0,7); calendar(); };
render();
