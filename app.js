'use strict';
const $=id=>document.getElementById(id);
const labels={'':'全部',A:'直接候选',B:'相邻方法',P:'题面登记',C:'未匹配',R:'仅列目录'};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const uniq=a=>[...new Set(a)], keys=['fields','areas','directions'];
let rows,titles,zh,leads,examples,stage,delta,scope='',shown=[],groups=[],picked=new Set(),view='fields',level='',only=false,pilot=false,timer;
const direct=x=>x.level==='A';
const options=(id,values,all)=>$(id).replaceChildren(new Option(all,''),...uniq(values).map(v=>new Option(zh[v]||v,v)));
function fieldOptions(){
  options('field',rows.filter(x=>!$('track').value||x.track===$('track').value).map(x=>x.field),'全部大类');
}
function areaOptions(){
  options('area',rows.filter(x=>(!$('track').value||x.track===$('track').value)&&(!$('field').value||x.field===$('field').value)).map(x=>x.area),'全部小类');
}
function saveState(){
  const p=new URLSearchParams();
  if(view!=='fields'||level||$('track').value||$('q').value||picked.size)p.set('view',view);
  for(const key of ['track','field','area','q']) if($(key).value)p.set(key,$(key).value);
  if(level)p.set('level',level);
  if(scope)p.set('scope',scope);
  if(pilot)p.set('pilot','1');
  if(only)p.set('only','1');
  if(picked.size)p.set('pick',[...picked].map(i=>i.toString(36)).join('.'));
  const h=p.toString();
  history.replaceState(null,'',location.pathname+location.search+(h?'#'+h:''));
  $('fallback').hidden=true;
}
function readState(){
  const p=new URLSearchParams(location.hash.slice(1));
  view=keys.includes(p.get('view'))?p.get('view'):(p.size?'directions':'fields');
  for(const key of ['track','field','area']){
    if(key==='field')fieldOptions();
    if(key==='area')areaOptions();
    $(key).value=p.get(key)||'';
    if(!$(key).value)$(key).value='';
  }
  if(view==='fields')$('field').value='';
  if(view!=='directions')$('area').value='';
  $('q').value=p.get('q')||'';
  level=(view==='directions'?Object.keys(labels):['hit','gap']).includes(p.get('level'))?p.get('level'):'';
  scope=view==='directions'&&['additions','newhit','representatives'].includes(p.get('scope'))?p.get('scope'):'';
  pilot=p.get('pilot')==='1'&&view==='directions';
  picked=new Set((p.get('pick')||'').split('.').filter(s=>/^[0-9a-z]{1,2}$/.test(s)).map(s=>parseInt(s,36)).filter(i=>i<rows.length));
  only=p.get('only')==='1'&&picked.size>0&&view==='directions';
  draw();
}
function reset(){
  scope='';level='';only=false;pilot=false;
  $('q').value='';$('track').value='';fieldOptions();areaOptions();
}
function move(next,track='',field='',area=''){
  reset();view=next;$('track').value=track;fieldOptions();$('field').value=field;areaOptions();$('area').value=area;draw();
  if($('views').getBoundingClientRect().top<0)$('views').scrollIntoView();
}
function counter(){
  const n=shown.filter(x=>picked.has(x.i)).length;
  if(view==='directions')$('count').textContent='显示 '+shown.length+' 个方向 · '+new Set(shown.flatMap(x=>x.targets)).size+' 条题源线索';
  $('all').checked=shown.length>0&&n===shown.length;
  $('all').indeterminate=n>0&&n<shown.length;
  $('all').disabled=shown.length===0;
  $('export').disabled=!(view==='directions'?shown:groups).length;
  $('choose').textContent=only?'返回全部（已选 '+picked.size+'）':'已选 '+picked.size+(picked.size?' · 查看':'');
  $('choose').disabled=!picked.size&&!only;
  $('remove').hidden=!picked.size;
  $('share').title='复制当前筛选条件和勾选项。修改不会自动同步。';
  saveState();
}
function summarize(data){
  const fieldMode=view==='fields';
  const grouped=new Map();
  for(const x of data){
    const key=fieldMode?x.field:x.area;
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key).push(x);
  }
  return [...grouped].map(([key,items])=>{
    const a=items.filter(direct),b=items.filter(x=>x.level==='B'),f=items[0];
    const rep=a.find(x=>examples.includes(x.id))||a[0];
    const lead=items.find(x=>leads[x.id]);
    const status=a.length?'有直接候选':b.length?'仅相邻方法':items.every(x=>x.level==='R')?'仅列目录':items.some(x=>x.level==='P')?'有题面待补':'暂无匹配';
    return {key,items,rep,lead,status,track:f.track,field:f.field,area:f.area,hit:a.length,near:b.length,
            covered:uniq(a.map(x=>x.area)).length,areas:uniq(items.map(x=>x.area)).length};
  });
}
function groupNote(g){
  const k=g.rep?.targets[0];
  let html=k?'<div class="task"><em>'+k+'</em>'+esc(titles[k])+'</div>':'';
  if(k&&stage[k])html+='<small class="addition">本轮新增 · '+esc(stage[k])+'</small>';
  if(g.lead){
    const [title,url,proposal]=leads[g.lead.id];
    html+='<div class="proposal"><small>'+(k?'独立备选':'补题建议')+' · 公开数据</small><a target="_blank" rel="noopener" href="'+esc(url)+'">'+esc(title)+' ↗</a><div>'+esc(proposal)+'</div></div>';
  }
  return html||'<small>'+(g.near?'可借鉴方法，需新题源':g.status==='仅列目录'?'本轮未评估':'尚无直接候选')+'</small>';
}
function groupDraw(){
  const big=view==='fields',unit=big?'大类':'小类',q=$('q').value.trim().toLowerCase();
  const list=summarize(rows.filter(x=>(!$('track').value||x.track===$('track').value)&&(big||!$('field').value||x.field===$('field').value)))
    .filter(g=>!q||g.items.some(x=>x.text.includes(q)));
  const hits=list.filter(g=>g.hit).length;
  $('tabs').innerHTML=[['','全部',list.length],['hit','有直接候选',hits],['gap','待补题',list.length-hits]].map(([k,v,n])=>'<button data-level="'+k+'" aria-pressed="'+(k===level)+'">'+v+'<span>'+n+'</span></button>').join('');
  groups=list.filter(g=>!level||(level==='hit'?g.hit:!g.hit));
  const summary=['Health','Biology'].map(t=>{
    const sub=groups.filter(g=>g.track===t);
    return sub.length?t+' '+sub.length:'';
  }).filter(Boolean);
  $('count').textContent=['显示 '+groups.length+' 个'+unit,...summary].join(' · ');
  $('hint').textContent=(big?'点击大类查看小类。':'点击小类查看研究方向。')+'补题建议是待验证的公开数据来源，暂不计入覆盖。';
  $('grouphead').innerHTML='<tr><th>'+unit+'名称</th><th>候选情况</th>'+(big?'<th>小类覆盖</th>':'')+'<th>方向覆盖</th><th>代表题与补题建议</th></tr>';
  $('groupbody').innerHTML=groups.map((g,i)=>{
    const color=g.hit?'A':g.near?'B':g.status==='仅列目录'?'R':'C';
    return '<tr><td><small>'+esc(g.track)+(big?'':' · '+esc(zh[g.field]))+'</small><button class="drill" data-index="'+i+'">'+esc(zh[g.key])+' <span>›</span></button><small>'+esc(g.key)+'</small></td>'+
     '<td><span class="tag '+color+'">'+g.status+'</span></td>'+
     (big?'<td data-n="小类"><b>'+g.covered+' / '+g.areas+'</b><div class="stripes">'+Array.from({length:g.areas},(_,n)=>'<i class="'+(n<g.covered?'fill':'')+'"></i>').join('')+'</div></td>':'')+
     '<td data-n="方向"><b>'+g.hit+' / '+g.items.length+'</b></td><td>'+groupNote(g)+'</td></tr>';
  }).join('');
  $('empty').hidden=!!groups.length;
}
function draw(){
  for(const id of ['additions','newhit','representatives']){
    $(id).classList.toggle('active',scope===id);
    $(id).setAttribute('aria-pressed',scope===id);
  }
  const detail=view==='directions';
  $('detail').hidden=!detail;$('groups').hidden=detail;
  $('field').hidden=view==='fields';$('area').hidden=!detail;
  $('area').disabled=!detail;
  document.body.dataset.view=view;
  for(const b of $('views').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.view===view);
  $('global').classList.toggle('active',$('field').value===rows[0].field);
  $('pilot').classList.toggle('active',pilot);
  $('trail').innerHTML=view==='fields'?'':'<button class="plain" data-go="fields">全部大类</button> › '+(detail?'<button class="plain" data-go="areas">'+esc(zh[$('field').value]||'全部小类')+'</button> › '+esc(zh[$('area').value]||'研究方向'):esc(zh[$('field').value]||'全部小类'));
  if(!detail){groupDraw();counter();return}
  const q=$('q').value.trim().toLowerCase(),track=$('track').value,field=$('field').value;
  const sub=rows.filter(x=>(!scope||(scope==='additions'&&x.extra)||(scope==='newhit'&&delta[x.id]&&x.level==='A')||(scope==='representatives'&&examples.includes(x.id)))&&(!only||picked.has(x.i))&&(!pilot||x.pilot)&&(!track||x.track===track)&&(!field||x.field===field)&&(!$('area').value||x.area===$('area').value)&&(!q||x.text.includes(q)));
  $('tabs').innerHTML=Object.entries(labels).map(([k,v])=>'<button data-level="'+k+'" aria-pressed="'+(k===level)+'">'+v+'<span>'+sub.filter(x=>!k||x.level===k).length+'</span></button>').join('');
  shown=sub.filter(x=>!level||x.level===level);
  $('list').innerHTML=shown.map(x=>{
    const selected=picked.has(x.i);
    const targets=x.targets.map((k,pos)=>{
      const link=x.extra?.find(entry=>entry.key===k);
      let label=link?'<small class="addition">新增 · '+esc(stage[k])+' · '+labels[link.level]+'</small>':'';
      if(scope==='representatives'&&pos===0)label='<small class="addition">代表题</small>'+label;
      return '<div class="task"><em>'+esc(k)+'</em><span>'+esc(titles[k])+label+'</span></div>';
    }).join('');
    return '<tr class="'+(selected?'checked':'')+'"><td><input type="checkbox" aria-label="选择 '+esc(x.direction)+'" data-index="'+x.i+'" '+(selected?'checked':'')+'></td><td><small>'+esc(x.track)+' / '+esc(zh[x.field])+' / '+esc(zh[x.area])+'</small><b>'+esc(x.direction)+'</b><a href="'+esc(x.source)+'" target="_blank" rel="noopener" title="打开官网分类">'+esc(x.id)+' ↗</a></td><td><span class="tag '+x.level+'">'+labels[x.level]+'</span>'+(delta[x.id]?'<small class="test">原为'+labels[delta[x.id]]+'</small>':'')+(x.pilot?'<small class="test">简化版已测</small>':'')+'</td><td>'+(targets||'—')+'</td><td>'+esc(x.note)+'</td></tr>';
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
  for(const id of ['additions','newhit','representatives'])$(id).onclick=()=>{
    const active=scope===id;reset();view='directions';scope=active?'':id;draw()
  };
  $('tabs').onclick=e=>{const b=e.target.closest('button');if(b){level=b.dataset.level;draw()}};
  $('views').onclick=e=>{
    const b=e.target.closest('button');if(!b||b.dataset.view===view)return;
    const v=b.dataset.view;
    move(v,$('track').value,v==='fields'?'':$('field').value);
  };
  $('trail').onclick=e=>{
    const target=e.target.dataset.go;
    if(target==='fields')move('fields');
    if(target==='areas')move('areas',$('track').value,$('field').value);
  };
  $('groupbody').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    const g=groups[Number(b.dataset.index)];
    if(view==='fields')move('areas',g.track,g.field);else move('directions',g.track,g.field,g.area);
  };
  $('track').onchange=()=>{fieldOptions();areaOptions();draw()};
  $('field').onchange=()=>{areaOptions();draw()};
  $('area').onchange=$('q').oninput=draw;
  $('global').onclick=()=>{const active=$('field').value===rows[0].field;move('directions',active?'':'Health',active?'':rows[0].field)};
  $('pilot').onclick=()=>{let active=pilot;reset();view='directions';pilot=!active;draw()};
  for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>move('fields',b.dataset.track);
  $('reset').onclick=$('restore').onclick=()=>{reset();draw()};
  $('choose').onclick=()=>{let prev=only;reset();view='directions';only=!prev&&picked.size>0;draw()};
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
    let lines=[['已选','赛道','领域','子领域','研究方向','方向 ID','匹配判断','候选编号与题目','简化试点','判断依据','官网','旧版判断','新增来源与关联程度','代表题','负责人','优先级','备注'],
      ...shown.map(r=>[picked.has(r.i)?'是':'',r.track,r.field,r.area,r.direction,r.id,labels[r.level],r.targets.map(k=>k+' '+titles[k]).join(' | '),r.pilot?'是':'',r.note,r.source,labels[delta[r.id]||r.level],(r.extra||[]).map(t=>t.key+' '+stage[t.key]+' '+labels[t.level]).join(' | '),examples.includes(r.id)?r.targets[0]:'','','',''])];
    if(view!=='directions'){
      lines=[['赛道','大类','大类英文','小类','小类英文','候选情况','有直接候选的小类数','小类总数','直接候选方向数','方向总数','代表题编号','代表题名','代表方向ID','补题方向ID','补题建议（未验收）','数据来源','链接','负责人','优先级','备注'],
        ...groups.map(g=>{
          const k=g.rep?.targets[0],expanded=view==='areas',l=g.lead?leads[g.lead.id]:[];
          return [g.track,zh[g.field],g.field,expanded?zh[g.area]:'',expanded?g.area:'',g.status,g.covered,g.areas,g.hit,g.items.length,k||'',titles[k]||'',g.rep?.id||'',g.lead?.id||'',l[2]||'',l[0]||'',l[1]||'','','',''];
        })];
    }
    const csv='\ufeff'+lines.map(row=>row.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='ALE-'+(lines.length-1)+'-'+view+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  $('back').onclick=e=>{e.preventDefault();window.scrollTo(0,0)};
  window.addEventListener('hashchange',readState);
}
async function start(){
  const response=await fetch('catalog.json?v=3');
  if(!response.ok)throw Error('catalog');
  const data=await response.json();
  titles=data.titles;zh=data.zh;leads=data.leads;examples=data.examples;stage=data.stage;delta=data.delta;
  rows=data.rows.map((x,i)=>({...x,i,text:[x.track,x.field,x.area,zh[x.field],zh[x.area],x.direction,x.id,x.note,...(leads[x.id]||[]),...x.targets.map(k=>k+' '+titles[k])].join(' ').toLowerCase()}));
  readState();bind();
}
start().catch(()=>{$('count').textContent='清单加载失败，请刷新页面重试。'});
