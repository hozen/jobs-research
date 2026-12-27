// One Web Mercator camera for both Esri imagery and the estimated WGS84 labels.
function createKangqiaoMap() {
  const box = $('sat'), pins = $('pins'), tiles = $('tiles'), matches = $('matches');
  const rad = Math.PI/180, world = 256*2**20, camera = [121.57108,31.14533];
  const project = (lon,lat) => [(lon+180)*world/360,
    (1-Math.asinh(Math.tan(lat*rad))/Math.PI)*world/2];
  const clamp = (v,a,b) => Math.min(b, Math.max(a,v));
  const [west,south] = project(121.55,31.115), [east,north] = project(121.6,31.16);
  const cache = new Map();
  let [cx,cy] = project(...camera), z=20, data, points=[], selected, frame, failed=false;
  const scale = () => 2**(z-20);
  const button = (text, action) => {
    const b = el('button','btn',text);
    b.type = 'button';
    b.onclick = action;
    return b;
  };
  const space=$('spaceTools') ? createSpaceTools({
    box,button,choose:locate,clear,redraw,
    showBounds(hits){
      clear();
      const xs=hits.map(p=>p.x),ys=hits.map(labelY);
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
      cx=(l+r)/2;cy=(t+b)/2;
      const ratio=Math.min(Math.max(1,box.clientWidth-100)/Math.max(r-l,1),Math.max(1,box.clientHeight-100)/Math.max(b-t,1));
      z=clamp(20+Math.log2(ratio),14,20);
      $('map-title').textContent='全图筛选 · '+hits.length+' 处';
      $('map-subtitle').textContent='跨分期显示，右侧保留原分期档案。';
      redraw();
    }
  }) : null;
  function updateError() {
    $('retry').hidden = !tiles.querySelector('[data-failed]');
  }
  function drawTiles(left,top,w,h) {
    const level=Math.min(20,Math.round(z)), size=256*2**(z-level);
    const needed=new Set(), version=$('base').value;
    for(let col=Math.floor(left/size);col<(left+w)/size;col++) {
      for(let row=Math.floor(top/size);row<(top+h)/size;row++) {
        const key=[version,level,row,col].join('/');
        needed.add(key);
        let tile=cache.get(key);
        if(!tile) {
          tile=el('div');
          tile.style.cssText='position:absolute;overflow:hidden';
          cache.set(key,tile);
          tiles.append(tile);
          const img=el('img');
          img.alt='';
          tile.append(img);
          // ArcGIS returns an empty response at levels without local imagery.
          // Clip the same release's parent tile, never silently switch dates.
          function load(depth) {
            const k=2**depth, r=Math.floor(row/k), c=Math.floor(col/k);
            const base=version==='current'
              ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'
              : 'https://wayback-'+((r+c)%2?'a':'b')+'.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/44710/';
            img.style.cssText='width:'+100*k+'%;height:'+100*k+'%;left:'+(-100*(col%k))+'%;top:'+(-100*(row%k))+'%';
            img.onerror=()=>{
              if(!tile.isConnected) return;
              if(depth<2) load(depth+1);
              else {tile.dataset.failed='true';img.hidden=true;updateError()}
            };
            img.src=base+[level-depth,r,c].join('/')+'?blankTile=false';
          }
          load(0);
        }
        const x=Math.round(col*size-left), y=Math.round(row*size-top);
        tile.style.left=x+'px';
        tile.style.top=y+'px';
        tile.style.width=(Math.round((col+1)*size-left)-x)+'px';
        tile.style.height=(Math.round((row+1)*size-top)-y)+'px';
      }
    }
    for(const [key,tile] of cache) if(!needed.has(key)){tile.remove();cache.delete(key)}
    updateError();
  }
  $('retry').onclick=()=>{
    for(const [key,t] of cache) if(t.dataset.failed){t.remove();cache.delete(key)}
    redraw();
  };
  // Visual label placement on release 44710 only, based on sampled rows.
  // Never alter point coordinates or apply the offset to other imagery.
  function labelY(p) {
    if($('base').value!=='44710'||!$('align').checked)return p.y;
    const metres=({'北片西部':8,'北片中部':8,'北片东部':7,'四期东区':6})[p.zone.slice(0,4)]||0;
    return p.y-metres*world/(40075016.69*Math.cos(p.lat*rad));
  }
  function drawPins(left,top,w,h) {
    const enabled=$('numbers').checked, s=scale();
    $('alignLabel').hidden=!enabled||$('base').value!=='44710';
    const visible=[];
    let filtered=0;
    for(const p of points) {
      const x=Math.round(p.x*s-left),y=Math.round(labelY(p)*s-top);
      const inside=enabled && x>=0 && x<w && y>=0 && y<h;
      if(inside && (!space || space.match(p))) visible.push({p,x,y});
      else {
        if(inside)filtered++;
        if(p.b.isConnected)p.b.remove();
      }
    }
    const used=[];
    visible.sort((a,b)=>Number(b.p===selected)-Number(a.p===selected) || Number(!!b.p.priority)-Number(!!a.p.priority));
    for(const {p,x,y} of visible) {
      const label=p===selected || (z>=17.5 && !used.some(v=>Math.abs(v.x-x)<42 && Math.abs(v.y-y)<23));
      if(label) used.push({x,y});
      const b=p.b;
      b.className=(label?'':'dot')+(p===selected?' selected':'');
      b.style.left=x+'px';
      b.style.top=y+'px';
      b.style.zIndex=p===selected?'3':label?'2':'1';
      const txt=label?String(p.num):'';
      if(b.textContent!==txt) b.textContent=txt;
      b.tabIndex=label?0:-1;
      if(!b.isConnected) pins.append(b);
    }
    let message=!data ? (failed?'楼号未加载，请刷新页面':'读取楼号中…')
      : !enabled ? '楼号已隐藏'
      : selected ? selected.num+'号 · '+selected.zone+' · '+selected.id+' · '+selected.note
      : !visible.length && filtered ? '筛选隐藏了视野内全部 '+filtered+' 处标注，点“重置筛选”查看'
      : !visible.length ? '此视野暂无楼号标注'
      : '视野内 '+visible.length+' 处标注'+(used.length<visible.length?' · 放大或点圆点查看楼号':' · 点楼号定位');
    if(space?.active())message='测量中 · 点图加顶点，拖动平移，双指缩放';
    $('status').textContent=+z.toFixed(1)+' 级 · '+message;
  }
  function render() {
    frame=null;
    const w=box.clientWidth,h=box.clientHeight,s=scale();
    const left=cx*s-w/2,top=cy*s-h/2;
    drawTiles(left,top,w,h);
    drawPins(left,top,w,h);
    space?.draw(left,top,s,world);
    $('plus').disabled=z>=21;
    $('minus').disabled=z<=14;
    const lon=cx/world*360-180, lat=Math.atan(Math.sinh((1-2*cy/world)*Math.PI))/rad;
    const mpp=40075016.69*Math.cos(lat*rad)/(world*s);
    const m=[5,10,20,50,100,200,500,1000].filter(n=>n/mpp<=110).pop();
    $('scale').style.width=(m/mpp)+'px';
    $('scale').textContent=m+' 米';
    $('wayback').href='https://livingatlas.arcgis.com/wayback/#mapCenter='+[lon.toFixed(6),lat.toFixed(6),Math.min(20,Math.round(z))].join('%2C')+'&mode=explore&active=44710';
    $('googleSat').href='https://www.google.com/maps/@?api=1&map_action=map&center='+lat+','+lon+'&zoom='+Math.round(z)+'&basemap=satellite';
    $('openSat').href=location.pathname+'?view='+[lon.toFixed(7),lat.toFixed(7),z.toFixed(2),$('base').value,Number($('numbers').checked),Number($('align').checked)].join(',')+(space?.query()||'')+'#mapPanel';
  }
  function redraw() {
    cx=clamp(cx,west,east);cy=clamp(cy,north,south);
    if(!frame) frame=requestAnimationFrame(render);
  }
  function clear() {
    space?.stop();
    if(selected || $('map-title').textContent.startsWith('全图筛选')){
      $('map-title').textContent='康桥半岛 · 自选范围';
      $('map-subtitle').textContent='点击分期可重新取景。';
    }
    selected=null;
    matches.hidden=true;
    $('query').value='';
  }
  function fly(lon,lat,zoom) {
    [cx,cy]=project(lon,lat);
    z=clamp(zoom,14,21);
    redraw();
  }
  function locate(p) {
    space?.reveal(p);
    selected=p;
    $('map-title').textContent=p.num+'号 · '+p.zone;
    $('map-subtitle').textContent='全图查询结果 · 位置为估算值，分期档案仍保留原选择。';
    $('numbers').checked=true;
    $('query').value=p.num;
    const list=points.filter(q=>q.num===p.num);
    matches.replaceChildren(el('strong','',p.num+'号 · '+list.length+' 处'));
    for(const q of list) {
      const b=button(q.zone+' / '+q.id.slice(3),()=>locate(q));
      b.setAttribute('aria-pressed',String(p===q));
      matches.append(b);
    }
    matches.append(button('清除',()=>{clear();redraw()}));
    if(space)matches.append(space.info(p));
    matches.hidden=false;
    fly(p.lon,p.lat,20);
  }
  $('lookup').onsubmit=e=>{
    e.preventDefault();
    const q=$('query').value.trim().replace(/号(楼)?$/,'');
    clear();
    $('query').value=q;
    if(!q){redraw();return}
    const list=points.filter(p=>p.num===Number(q));
    if(list.length===1){locate(list[0]);return}
    matches.replaceChildren(el('strong','',list.length?q+'号 · 请选择位置':data?'未收录该楼号':failed?'楼号未加载，请刷新页面':'楼号加载中'));
    for(const p of list) matches.append(button(p.zone+' / '+p.id.slice(3),()=>locate(p)));
    matches.append(button('清除',()=>{clear();redraw()}));
    matches.hidden=false;
    redraw();
  };
  $('query').oninput=()=>{matches.hidden=true;redraw()};
  $('numbers').onchange=()=>{if(!$('numbers').checked)clear();redraw()};
  $('align').onchange=redraw;
  $('base').onchange=redraw;
  function zoom(level,x=0,y=0) {
    const prev=scale();
    z=clamp(level,14,21);
    cx+=x*(1/prev-1/scale());cy+=y*(1/prev-1/scale());
    redraw();
  }
  $('plus').onclick=()=>zoom(Math.floor(z)+1);
  $('minus').onclick=()=>zoom(Math.ceil(z)-1);
  const pos=e=>{
    const rect=box.getBoundingClientRect();
    return [e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2];
  };
  box.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(z-clamp(e.deltaY*(e.deltaMode?0.18:0.008),-1,1),...pos(e));
  },{passive:false});
  box.ondblclick=e=>{if(!space?.active() && e.target===box)zoom(z+1,...pos(e))};
  box.onkeydown=e=>{
    const d={ArrowLeft:[-80,0],ArrowRight:[80,0],ArrowUp:[0,-80],ArrowDown:[0,80]}[e.key];
    if(d){cx+=d[0]/scale();cy+=d[1]/scale();redraw()}
    else if(['+','=','-'].includes(e.key))zoom(z+(e.key==='-'?-1:1));
    else return;
    e.preventDefault();
  };
  const touches=new Map();
  let drag=false,origin;
  function gesture(){
    const [a,b=a]=touches.values();
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])];
  }
  box.onpointerdown=e=>{
    if(e.button!==0 || touches.size>=2)return;
    if(!touches.size){drag=false;origin=pos(e)}else drag=true;
    touches.set(e.pointerId,pos(e));
    if(e.target===box)box.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{
    if(!touches.has(e.pointerId))return;
    const [x,y,d]=gesture(), [px,py]=pos(e);
    if(!drag && Math.hypot(px-origin[0],py-origin[1])<4)return;
    if(!box.hasPointerCapture(e.pointerId))box.setPointerCapture(e.pointerId);
    drag=true;
    touches.set(e.pointerId,[px,py]);
    const [nx,ny,nd]=gesture();
    cx+=(x-nx)/scale();cy+=(y-ny)/scale();
    zoom(z+(d&&nd?Math.log2(nd/d):0),nx,ny);
  };
  box.onpointercancel=box.onpointerup=box.onlostpointercapture=e=>touches.delete(e.pointerId);
  box.addEventListener('click',e=>{
    if(drag && e.detail){e.stopPropagation();return}
    if(space?.active()){
      e.stopPropagation();
      const [x,y]=pos(e);
      space.add(cx+x/scale(),cy+y/scale());
    }
  },true);
  new ResizeObserver(redraw).observe(box);
  fetch('residential-data/kq-numbers.json?v=1955').then(r=>{
    if(!r.ok)throw Error(r.status);
    return r.json();
  }).then(d=>{
    points=d.rows.map(([id,num,lon,lat,zone,views,note])=>{
      const [x,y]=project(lon,lat);
      const p={id,num,lon,lat,x,y,views,zone:d.zones[zone],note:d.notes[note]};
      p.b=button('',()=>locate(p));
      p.b.className='';
      p.b.setAttribute('aria-label',num+'号 · '+p.zone+' · '+id);
      p.b.title=num+'号 · '+p.zone+' · '+views+' 个视图录入';
      return p;
    });
    space?.init(points);
    data=d;
    redraw();
  }).catch(()=>{failed=true;redraw()});
  return {
    fit(extent) {
      clear();
      const [x1,y1]=project(extent[0],extent[1]),[x2,y2]=project(extent[2],extent[3]);
      cx=(x1+x2)/2;cy=(y1+y2)/2;
      z=clamp(20+Math.log2(Math.min(box.clientWidth/(x2-x1),box.clientHeight/(y1-y2))),14,20);
      redraw();
    },
    focus(){clear();fly(...camera,20)},
    restore(str) {
      const [x,y,level,version,labels,alignment]=str.split(',');
      if(!(x>=121.55&&x<=121.6&&y>=31.115&&y<=31.16&&level>=14&&level<=21))return;
      $('base').value=version==='current'?'current':'44710';
      $('numbers').checked=labels!=='0';
      $('align').checked=alignment!=='0';
      $('workspace').classList.add('fullwidth');
      $('fullView').textContent='恢复双栏';
      $('fullView').setAttribute('aria-pressed','true');
      fly(+x,+y,+level);
    }
  };
}

// The archive holds source addresses. Spatial labels are candidates, never titles.
function createSpaceTools({box,button,choose,showBounds,clear,redraw}) {
  const archive=JSON.parse($('areaArchive').textContent);
  const bands={
    area:['全部','<180','180–250','>250','未知','有面积'],
    gap:['全部','<12','12–18','>18','不足']
  };
  const palette=['','#67c9ff','#56f2aa','#ff9761','#c3cdd6'];
  const params=new URLSearchParams(location.search);
  let mode=params.get('color')==='gap'?'gap':'area';
  let band=[1,2,3,4,...(mode==='area'?[5]:[])].includes(+params.get('band'))?+params.get('band'):0;
  let all=[],loaded=false;
  const marks={star:'想复看',narrow:'窄面三层',strip:'窄边院',other:'其他排除'};
  const key=p=>'kq.review.v1:'+p.id+':'+p.num+':'+p.lon+':'+p.lat;
  const group=v=>!v?'':v==='star'?'star':'skip';
  const aspect=()=> $('reviews').value;
  const classify=(v,lo,hi)=>v==null?4:v<lo?1:v<=hi?2:3;
  const tone=p=>mode==='area'?classify(p.record?.area,180,250):classify(p.gap,12,18);
  const areaText=p=>p.record?p.record.area+'㎡ · 位置待核':'建面未知';
  const gapText=p=>p.gap==null?'横向点距样本不足':'横向点距约 '+p.gap+' 米';
  const match=p=>(!band||(band===5?tone(p)!==4:tone(p)===band)) && (aspect()==='all'||(aspect()==='keep'?group(p.mark)!=='skip':aspect()===group(p.mark)));
  const addr=r=>r.lane+r.num+'号';
  const dot=i=>{const d=el('i');d.style.setProperty('--pin',palette[i]);return d};
  const sources=(node,r)=>{
    node.append(link(r.source+' ↗',r.url));
    if(r.extra)node.append(link('报道 ↗',r.extra));
  };
  // Use only the same sector. With sparse labels, missing neighbours cannot imply space.
  function lateral(p){
    let left=Infinity,right=Infinity;
    for(const q of all){
      if(q===p || q.zone!==p.zone || Math.abs(q.lat-p.lat)*111100>5)continue;
      const dx=(q.lon-p.lon)*111320*Math.cos(p.lat*Math.PI/180);
      if(dx<0)left=Math.min(left,-dx);
      else if(dx>0)right=Math.min(right,dx);
    }
    const near=Math.round(Math.min(left,right));
    return near<12||Math.max(left,right)<=26?near:null;
  }
  function init(points){
    all=points;
    loaded=true;
    let count=0;
    for(const r of archive){
      // Never assign by number alone. Separate east/west, branch lanes and duplicate names.
      const sector=({'沪南路2727弄':'北片西部 · 2727弄附近','沪南路2729弄':'北片中部 · 2729弄附近','沪南路2731弄':'北片东部 · 2731弄附近','秀沿路1177弄3支弄':'四期东区 · 3支弄附近','秀沿路1168弄7支弄':'五期东区 · 7支弄附近'})[r.lane];
      const found=all.filter(p=>p.num===r.num && sector && p.zone===sector);
      const row=el('div','archiveRow');
      row.append(dot(classify(r.area,180,250)),el('strong','',addr(r)+' · '+r.area+'㎡'));
      if(found.length===1){
        const p=found[0];
        p.record=r;count++;
        row.append(button('查看候选点',()=>{ $('evidence').open=false; choose(p) }));
      }else row.append(el('small','','待定位'));
      sources(row,r);
      const note=el('small','',r.note);note.style.width='100%';row.append(note);
      $('archiveRows').append(row);
    }
    $('archiveTitle').textContent='全部门牌档案 '+archive.length+' 条 · '+count+' 处候选点 · '+(archive.length-count)+' 条待定位';
    for(const p of all){
      p.gap=lateral(p);
      try{const v=localStorage.getItem(key(p));if(Object.hasOwn(marks,v))p.mark=v}catch{}
      describe(p);
    }
    paint();
    if(band && !params.has('view'))fitHits();
  }
  function describe(p){
    p.b.dataset.mark=group(p.mark);
    const text=[p.num+'号',p.zone,p.id,areaText(p),gapText(p),marks[p.mark]].filter(Boolean).join(' · ');
    p.b.title=text+' · '+p.views+' 个视图录入';
    p.b.setAttribute('aria-label',text);
  }
  function info(p){
    const row=el('div','pinInfo');
    row.append(el('strong','',areaText(p)),el('span','',gapText(p)));
    if(p.record){
      row.append(el('span','',addr(p.record)+' · '+p.record.note));
      sources(row,p.record);
    }
    const label=el('label','','我的标记 ');
    const select=el('select');
    select.append(new Option('未标记',''));
    for(const [v,t] of Object.entries(marks))select.append(new Option(v==='star'?t:'排除 · '+t,v));
    select.value=p.mark||'';
    const hint=el('small','','仅本浏览器保存');
    select.onchange=()=>{
      p.mark=select.value;
      try{
        if(p.mark)localStorage.setItem(key(p),p.mark);
        else localStorage.removeItem(key(p));
      }catch{hint.textContent='无法保存，仅本次有效'}
      describe(p);
      if(!match(p))clear();
      paint();redraw();
    };
    label.append(select);row.append(label,hint);
    return row;
  }
  function paint(){
    const options=bands[mode].map((name,i)=>{
      const b=button(name,()=>{band=i===band?0:i;apply()});
      if(i && i<5)b.prepend(dot(i));
      b.setAttribute('aria-pressed',String(i===band));
      return b;
    });
    $('legend').replaceChildren(...options);
    $('filterHelp').textContent=mode==='area'
      ? '彩色为同片区、同号的面积线索，灰色为未知。点色块筛选，点击楼号核对来源。'
      : '同区南北差 ≤5 米，取最近东西向标注距离，四舍五入至米。除不足 12 米外，左右 26 米内都要有点。漏标会放大间距，不能据此认定面宽或花园大小。';
    const hits=all.filter(match);
    const known=all.filter(p=>tone(p)!==4).length;
    $('totals').textContent=loaded?'全图 '+hits.length+' / '+all.length+' 点 · '+(mode==='area'?'有面积线索 ':'可比点距 ')+known+' 处':'读取中…';
    $('seeAll').disabled=!hits.length;
    $('seeAll').textContent=!hits.length?'无匹配':hits.length===1?'定位结果':'查看匹配点';
    for(const p of all){
      const i=tone(p);
      p.b.dataset.tone=i===4?'unknown':String(i);
      p.b.style.setProperty('--pin',palette[i]);
      p.priority=i!==4;
    }
  }
  function apply(){
    clear();$('numbers').checked=true;
    paint();redraw();
    if(loaded && (band||aspect()!=='all'))fitHits();
  }
  function fitHits(){
    const hits=all.filter(match);
    if(!hits.length)return;
    if(hits.length===1){choose(hits[0]);return}
    $('numbers').checked=true;
    showBounds(hits);
  }
  function reveal(p){
    stop();
    if(match(p))return;
    band=0;$('reviews').value='all';paint();
  }
  $('seeAll').onclick=fitHits;
  $('resetFilter').onclick=()=>{band=0;$('reviews').value='all';apply()};
  $('reviews').onchange=apply;
  $('colorBy').value=mode;
  $('colorBy').onchange=()=>{mode=$('colorBy').value;band=0;apply()};
  paint();

  // Store measured vertices in map coordinates so the outline follows zoom and pan.
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.id='trace';svg.setAttribute('aria-hidden','true');box.append(svg);
  let measuring=false, vertices=[];
  function stop(){
    if(!measuring)return;
    measuring=false;vertices=[];svg.replaceChildren();
    box.classList.remove('measuring');$('measureBar').hidden=true;
    $('ruler').setAttribute('aria-pressed','false');redraw();
  }
  $('ruler').onclick=()=>{
    if(measuring){stop();return}
    measuring=true;$('evidence').open=false;
    box.classList.add('measuring');$('measureBar').hidden=false;
    $('ruler').setAttribute('aria-pressed','true');redraw();
  };
  $('exitMeasure').onclick=stop;
  $('undoMeasure').onclick=()=>{vertices.pop();redraw()};
  $('clearMeasure').onclick=()=>{vertices=[];redraw()};
  box.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
  function add(x,y){vertices.push([x,y]);redraw()}
  function draw(left,top,s,world){
    if(!measuring)return;
    const points=vertices.map(([x,y])=>[x*s-left,y*s-top]);
    const n=points.length;
    svg.replaceChildren();
    function shape(tag,attrs){
      const node=document.createElementNS(svg.namespaceURI,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      svg.append(node);
    }
    $('undoMeasure').disabled=$('clearMeasure').disabled=!n;
    let msg=n?'点另一端测宽，再沿可用院落边界加点。':'先放大，点两端测宽。沿同一块院子依次点角，自动闭合。';
    if(n>=2){
      const coords=points.map(p=>p.join(',')).join(' ');
      const kind=n>2?'polygon':'polyline';
      shape(kind,{points:coords,fill:'none',stroke:'#102632','stroke-width':5});
      shape(kind,{points:coords,fill:n>2?'#5efbba44':'none',stroke:'#71ffd2','stroke-width':2.5});
      const metres=40075016.69/(world*s*Math.cosh(Math.PI*(1-2*vertices[0][1]/world)));
      const a=points[n-2],b=points[n-1];
      const last=Math.hypot(a[0]-b[0],a[1]-b[1])*metres;
      const area=Math.abs(points.reduce((sum,[x,y],i)=>{
        const next=points[(i+1)%n];return sum+x*next[1]-y*next[0];
      },0))*metres**2/2;
      msg=(n===2?'宽约 ':'末边约 ')+last.toFixed(1)+' 米'+(n>2?' · 圈内约 '+Math.round(area)+'㎡':' · 继续点角可量面积')+'。影像估算，边界及使用权待核。';
    }
    for(const [cx,cy] of points)shape('circle',{cx,cy,r:4,fill:'#fff',stroke:'#153732','stroke-width':2});
    $('measured').textContent=msg;
  }
  return {init,info,match,reveal,stop,draw,add,active:()=>measuring,
    query:()=>'&color='+mode+'&band='+band};
}
