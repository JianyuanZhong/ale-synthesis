'use strict';
const $=id=>document.getElementById(id);
const labels={'':'全部',A:'直接候选',B:'相邻方法',P:'题面登记',C:'未匹配',R:'仅列目录'};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let rows,titles,shown=[],picked=new Set(),level='',only=false,pilot=false,timer;
function fieldOptions(){
  const track=$('track').value;
  const fields=[...new Set(rows.filter(x=>!track||x.track===track).map(x=>x.field))];
  $('field').replaceChildren(new Option('全部领域',''),...fields.map(f=>new Option(f,f)));
}
function saveState(){
  const p=new URLSearchParams();
  for(const key of ['track','field','q']) if($(key).value)p.set(key,$(key).value);
  if(level)p.set('level',level);
  if(pilot)p.set('pilot','1');
  if(only)p.set('only','1');
  if(picked.size)p.set('pick',[...picked].map(i=>i.toString(36)).join('.'));
  const h=p.toString();
  history.replaceState(null,'',location.pathname+location.search+(h?'#'+h:''));
  $('fallback').hidden=true;
}
function readState(){
  const p=new URLSearchParams(location.hash.slice(1));
  $('track').value=p.get('track')||'';
  if(!$('track').value)$('track').value='';
  fieldOptions();
  $('field').value=p.get('field')||'';
  if(!$('field').value)$('field').value='';
  $('q').value=p.get('q')||'';
  level=Object.keys(labels).includes(p.get('level'))?p.get('level'):'';
  pilot=p.get('pilot')==='1';
  picked=new Set((p.get('pick')||'').split('.').filter(s=>/^[0-9a-z]{1,2}$/.test(s)).map(s=>parseInt(s,36)).filter(i=>i<rows.length));
  only=p.get('only')==='1'&&picked.size>0;
  draw();
}
function reset(){
  level='';only=false;pilot=false;
  $('q').value='';$('track').value='';fieldOptions();
}
function counter(){
  const n=shown.filter(x=>picked.has(x.i)).length;
  $('count').textContent='显示 '+shown.length+' 个方向 · '+new Set(shown.flatMap(x=>x.targets)).size+' 个候选题';
  $('all').checked=shown.length>0&&n===shown.length;
  $('all').indeterminate=n>0&&n<shown.length;
  $('all').disabled=$('export').disabled=shown.length===0;
  $('choose').textContent=only?'返回全部（已选 '+picked.size+'）':'已选 '+picked.size+(picked.size?' · 查看':'');
  $('choose').disabled=!picked.size&&!only;
  $('remove').hidden=!picked.size;
  $('share').title='复制当前筛选条件和勾选项。修改不会自动同步。';
  saveState();
}
function draw(){
  const q=$('q').value.trim().toLowerCase(),track=$('track').value,field=$('field').value;
  const sub=rows.filter(x=>(!only||picked.has(x.i))&&(!pilot||x.pilot)&&(!track||x.track===track)&&(!field||x.field===field)&&(!q||x.text.includes(q)));
  $('tabs').innerHTML=Object.entries(labels).map(([k,v])=>'<button data-level="'+k+'" aria-pressed="'+(k===level)+'">'+v+'<span>'+sub.filter(x=>!k||x.level===k).length+'</span></button>').join('');
  shown=sub.filter(x=>!level||x.level===level);
  $('list').innerHTML=shown.map(x=>{
    const selected=picked.has(x.i);
    const targets=x.targets.map(k=>'<div class="task"><em>'+esc(k)+'</em><span>'+esc(titles[k])+'</span></div>').join('');
    return '<tr class="'+(selected?'checked':'')+'"><td><input type="checkbox" aria-label="选择 '+esc(x.direction)+'" data-index="'+x.i+'" '+(selected?'checked':'')+'></td><td><small>'+esc(x.track)+' / '+esc(x.area)+'</small><b>'+esc(x.direction)+'</b><a href="'+esc(x.source)+'" target="_blank" rel="noopener" title="打开官网分类">'+esc(x.id)+' ↗</a></td><td><span class="tag '+x.level+'">'+labels[x.level]+'</span>'+(x.pilot?'<small class="test">简化版已测</small>':'')+'</td><td>'+(targets||'—')+'</td><td>'+esc(x.note)+'</td></tr>';
  }).join('');
  $('empty').hidden=shown.length!==0;
  $('global').classList.toggle('active',field===rows[0].field);
  $('pilot').classList.toggle('active',pilot);
  counter();
}
function toast(msg){
  clearTimeout(timer);$('notice').textContent=msg;$('notice').hidden=false;
  timer=setTimeout(()=>{$('notice').hidden=true},2800);
}
function bind(){
  $('tabs').onclick=e=>{const b=e.target.closest('button');if(b){level=b.dataset.level;draw()}};
  $('track').onchange=()=>{fieldOptions();draw()};
  $('field').onchange=$('q').oninput=draw;
  $('global').onclick=()=>{const active=$('field').value===rows[0].field;reset();if(!active){$('track').value='Health';fieldOptions();$('field').value=rows[0].field}draw()};
  $('pilot').onclick=()=>{let active=pilot;reset();pilot=!active;draw()};
  for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>{reset();$('track').value=b.dataset.track;fieldOptions();level='A';draw()};
  $('reset').onclick=$('restore').onclick=()=>{reset();draw()};
  $('choose').onclick=()=>{let prev=only;reset();only=!prev&&picked.size>0;draw()};
  $('remove').onclick=()=>{if(picked.size>1&&!confirm('清除已勾选的 '+picked.size+' 个方向？'))return;picked.clear();only=false;draw()};
  $('list').onchange=e=>{
    const b=e.target,i=Number(b.dataset.index);
    if(b.checked)picked.add(i);else picked.delete(i);
    if(only){if(!picked.size)only=false;draw()}else{b.closest('tr').classList.toggle('checked',b.checked);counter()}
  };
  $('all').onchange=e=>{for(const x of shown){if(e.target.checked)picked.add(x.i);else picked.delete(x.i)}if(!picked.size)only=false;draw()};
  $('share').onclick=async()=>{
    const url=location.href;
    try{await navigator.clipboard.writeText(url);toast('已复制当前视图，含 '+picked.size+' 个勾选项。后续修改需重新分享。')}
    catch{$('url').value=url;$('fallback').hidden=false;$('url').select()}
  };
  $('export').onclick=()=>{
    const lines=[['已选','赛道','领域','子领域','研究方向','方向 ID','匹配判断','候选编号与题目','简化试点','判断依据','官网','负责人','优先级','备注'],
      ...shown.map(r=>[picked.has(r.i)?'是':'',r.track,r.field,r.area,r.direction,r.id,labels[r.level],r.targets.map(k=>k+' '+titles[k]).join(' | '),r.pilot?'是':'',r.note,r.source,'','',''])];
    const csv='\ufeff'+lines.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='ALE-'+shown.length+'-directions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  $('back').onclick=e=>{e.preventDefault();window.scrollTo(0,0)};
  window.addEventListener('hashchange',readState);
}
async function start(){
  const response=await fetch('catalog.json');
  if(!response.ok)throw Error('catalog');
  const data=await response.json();
  titles=data.titles;
  rows=data.rows.map((x,i)=>({...x,i,text:[x.track,x.field,x.area,x.direction,x.id,x.note,...x.targets.map(k=>k+' '+titles[k])].join(' ').toLowerCase()}));
  readState();bind();
}
start().catch(()=>{$('count').textContent='清单加载失败，请刷新页面重试。'});
