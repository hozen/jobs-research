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
      const label=p===selected || !!p.record || (z>=17.5 && !used.some(v=>Math.abs(v.x-x)<(p.record||v.large?85:42) && Math.abs(v.y-y)<(p.record||v.large?40:23)));
      if(label) used.push({x,y,large:!!p.record});
      const b=p.b;
      b.className=(label?'':'dot')+(p===selected?' selected':'');
      b.style.left=x+'px';
      b.style.top=y+'px';
      b.style.zIndex=p===selected?'5':p.record?'4':label?'2':'1';
      const txt=label?String(p.num)+(p.record && z>=17?'\n'+p.record.area+'㎡'+(p.record.floors?' · '+p.record.floors+'层':''):''):'';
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
    space?.deselect();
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
      const b=button(q.zone+' / '+q.id.slice(3)+(q.record?' · '+space.kind(q.record):''),()=>locate(q));
      b.setAttribute('aria-pressed',String(p===q));
      matches.append(b);
    }
    matches.append(button('清除',()=>{clear();redraw()}));
    if(space)matches.append(...space.unplaced(p.num),space.info(p));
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
    const missing=space?.unplaced(Number(q))||[];
    if(list.length===1&&!missing.length){locate(list[0]);return}
    matches.replaceChildren(el('strong','',(list.length||missing.length)?q+'号 · 请选择位置':data?'未收录该楼号':failed?'楼号未加载，请刷新页面':'楼号加载中'));
    for(const row of missing)matches.append(row);
    for(const p of list) matches.append(button(p.zone+' / '+p.id.slice(3)+(p.record?' · '+space.kind(p.record):''),()=>locate(p)));
    matches.append(button('清除',()=>{clear();redraw()}));
    matches.hidden=false;
    redraw();
  };
  $('query').oninput=()=>{space?.deselect();selected=null;matches.hidden=true;redraw()};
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
    floors:['全部','2 层','3 层','其他','未知','有层数'],
    width:['全部','<8','8–12','>12','未知','已测宽'],
    garden:['全部','<50','50–100','>100','未知','已量院'],
    side:['全部','侧院线索','重点复看','贴邻风险','待核','两档合看'],
    gap:['全部','<12','12–18','>18','不足','有点距']
  };
  const names={side:'侧院筛查',area:'建筑面积',floors:'总层数',width:'面宽估算',garden:'花园估算',gap:'横向点距'};
  const help={
    side:'两侧都看，任一侧过近就先排除。点下方楼号看依据。绿、蓝仅供复看，路边和河岸绿化不计作私家花园。',
    area:'建面来自门牌档案，灰色为未知。点楼号看出处，筛选会同时更新下方档案。',
    floors:'总层数按公告优先，报道单独注明。地上层数需看分层图，灰色为未知。',
    width:'选中楼号后点「测宽 / 量院子」，沿正面点两个端点，保存到该楼号。屋檐和外墙可能有偏差。',
    garden:'选中楼号后点「测宽 / 量院子」，沿一块可用院落点至少三个角，避开房屋、车道和公共绿地。边界及使用权待核。',
    gap:'取同片区、南北差 ≤5 米的最近横向点距。除不足 12 米外，左右 26 米内都要有点。仅供找宽间距，不能代替面宽或花园面积。'
  };
  const palette=['','#67c9ff','#56f2aa','#ff9761','#c3cdd6'];
  const params=new URLSearchParams(location.search);
  const keys=Object.keys(bands);
  let mode=keys.includes(params.get('color'))?params.get('color'):'area';
  const filters={};
  const controls={};
  let auction=['judicial','asset'].includes(params.get('auction'))?params.get('auction'):'';
  let all=[],loaded=false,currentPin=null;
  const marks={star:'想复看',narrow:'窄面三层',strip:'窄边院',other:'其他排除'};
  const key=p=>'kq.review.v1:'+p.id+':'+p.num+':'+p.lon+':'+p.lat;
  const measureKey=p=>'kq.measures.v1:'+key(p);
  const group=v=>!v?'':v==='star'?'star':'skip';
  const aspect=()=> $('reviews').value;
  const classify=(v,lo,hi)=>v==null?4:v<lo?1:v<=hi?2:3;
  const kind=r=>({court:'历史法拍',report:'法拍汇总线索',asset:'企业资产拍卖'})[r.kind];
  const badge=r=>el('b','badge '+r.kind,r.kind==='asset'?'资':r.kind==='report'?'法?':'法');
  const tone=(p,k=mode)=>{
    const r=p.record;
    if(k==='side')return survey[p.id]?.[0]||4;
    if(k==='area')return classify(r?.area,180,250);
    if(k==='floors')return r?.floors==null?4:r.floors===2?1:r.floors===3?2:3;
    if(k==='width')return classify(p.width,8,12);
    if(k==='garden')return classify(p.garden,50,100);
    return classify(p.gap,12,18);
  };
  function match(p){
    if(filters.side && !p.id)return false;
    if(auction && (!p.record || (auction==='asset')!==(p.record.kind==='asset')))return false;
    if(aspect()!=='all' && (aspect()==='keep'?group(p.mark)==='skip':aspect()!==group(p.mark)))return false;
    return keys.every(k=>!filters[k]||(filters[k]===5?(k==='side'?tone(p,k)<=2:tone(p,k)!==4):tone(p,k)===filters[k]));
  }
  const addr=r=>r.lane+r.num+'号';
  const dot=i=>{const d=el('i');d.style.setProperty('--pin',palette[i]);return d};
  const details=r=>[addr(r),r.area+'㎡',r.floors?'总计 '+r.floors+' 层':'层数待核',r.year?r.year+' 年竣工':'',r.land?'独用土地 '+r.land+'㎡':''].filter(Boolean).join(' · ');
  // Never attach unnumbered examples to map points or use them to compute measurements.
  const outdoor=JSON.parse($('outdoorSources').textContent);
  const examples=$('outdoorDialog');
  function showOutdoor(index=0){
    const [name,source,url,description,photos]=outdoor[index];
    const title=el('div','albumBar');
    title.append(el('strong','','花园与外立面对照'),button('关闭',()=>examples.close()));
    const nav=el('div','albumTabs');
    outdoor.forEach(([label],i)=>{
      const b=button(label,()=>showOutdoor(i));
      b.setAttribute('aria-pressed',String(index===i));
      nav.append(b);
    });
    const grid=el('div','outdoorGrid');
    photos.forEach(([src,label])=>{
      const item=link('',src);
      item.referrerPolicy='no-referrer';
      const img=el('img');
      img.alt=name+' · '+label;
      img.referrerPolicy='no-referrer';
      img.onerror=()=>{img.remove();item.href=url;item.prepend(el('span','','图片加载失败，查看来源 ↗'))};
      img.src=src;
      item.append(img,el('span','',label+' ↗'));
      grid.append(item);
    });
    const foot=el('div','albumLinks');
    foot.append(link(source+' · 来源 ↗',url),el('span','','历史照片仅供对照，未确认门牌和院界。'));
    examples.replaceChildren(title,nav,el('p','outdoorText',description),grid,foot);
    if(!examples.open)examples.showModal();
    else nav.children[index].focus({preventScroll:true});
    examples.scrollTop=0;
  }
  $('outdoor').onclick=()=>showOutdoor();
  const viewKey=['garden','north','p3','p4','p5','aerial','entry'].indexOf(params.get('outdoor'));
  if(viewKey>=0&&!params.has('gallery'))requestAnimationFrame(()=>showOutdoor(viewKey));
  // Galleries belong to full addresses, including those without a map candidate.
  const album=$('kqAlbum');
  const albums=archive.filter(r=>r.gallery).sort((a,b)=>b.gallery.images.length-a.gallery.images.length);
  const entry=r=>{
    const b=button(r.gallery.summary+' · '+r.gallery.images.length+' 张',()=>openAlbum(r));
    b.className='btn albumEntry';
    return b;
  };
  function openAlbum(r){
    const g=r.gallery, items=g.images;
    const bar=el('div','albumBar');
    const house=el('select');
    house.setAttribute('aria-label','切换拍卖门牌');
    for(const h of albums)house.append(new Option(addr(h)+' · '+h.gallery.summary,h.gallery.id));
    house.value=g.id;
    house.onchange=()=>openAlbum(albums.find(h=>h.gallery.id===house.value));
    const close=button('关闭',()=>album.close());
    bar.append(house,close);
    const stage=el('div','albumStage'),tabs=el('div','albumTabs'),caption=el('div','albumCaption');
    const foot=el('div','albumLinks');
    const original=link('看原图 ↗',items[0][0]);
    original.referrerPolicy='no-referrer';
    foot.append(original,link(g.source+' ↗',g.url));
    if(r.report)foot.append(link('估价结果 · 1 页 PDF ↗',r.report));
    const p=located.get(r);
    if(p)foot.append(button('看邻栋与侧院',()=>{
      album.close();$('evidence').open=false;
      reset();mode='side';$('colorBy').value=mode;paint();choose(p);
      $('matches').scrollIntoView({block:'start'});
    }));
    let current=0;
    const buttons=items.map(([,label],i)=>button(label,()=>show(i)));
    function show(i){
      current=(i+items.length)%items.length;
      const [url,label,desc]=items[current];
      const img=el('img');
      img.alt=addr(r)+' · '+label;
      img.referrerPolicy='no-referrer';
      img.onerror=()=>{
        if(stage.contains(img))stage.replaceChildren(el('span','','图片未加载，请点下方原图或来源查看。'));
      };
      const full=link('',url);
      full.referrerPolicy='no-referrer';
      full.append(img);
      stage.replaceChildren(full);
      img.src=url;
      original.href=url;
      caption.replaceChildren(el('strong','',(current+1)+' / '+items.length+'　'+label),el('span','',desc));
      buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===current)));
    }
    if(items.length>1)tabs.append(...buttons);
    album.onkeydown=e=>{
      if(e.target===house)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(current+(e.key==='ArrowRight'?1:-1))}
    };
    let start;
    stage.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
    stage.ontouchend=e=>{
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
      if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.5)show(current+(dx<0?1:-1));
      start=null;
    };
    const title=el('div','albumTitle',details(r));
    album.replaceChildren(bar,title,tabs,stage,caption,el('p','albumNote',g.note),foot);
    show(0);
    if(!album.open)album.showModal();
    else house.focus({preventScroll:true});
    album.scrollTop=0;
  }
  $('photos').onclick=()=>openAlbum(albums[0]);
  $('photos').textContent='拍卖图集 · '+albums.length+' 套';
  const initial=albums.find(r=>r.gallery.id===params.get('gallery'));

  const sources=(node,r)=>{
    if(r.gallery)node.append(entry(r));
    if(r.report)node.append(link('估价结果 · 1 页 PDF ↗',r.report));
    node.append(link(r.source+' ↗',r.url));
    if(r.extra)node.append(link((r.extraLabel||'报道')+' ↗',r.extra));
  };
  function query(){
    let s='&color='+mode+'&band='+filters[mode];
    for(const k of keys)if(k!==mode && filters[k])s+='&f_'+k+'='+filters[k];
    return s+(auction?'&auction='+auction:'');
  }
  function reset(){
    for(const k of keys)filters[k]=0;
    auction='';$('reviews').value='all';
  }
  function filtered(){return !!auction||keys.some(k=>filters[k])||aspect()!=='all'}
  // Nearest label in the same row is a spacing cue only.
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
  const sector={
    '沪南路2727弄':'北片西部 · 2727弄附近','沪南路2729弄':'北片中部 · 2729弄附近',
    '沪南路2731弄':'北片东部 · 2731弄附近','秀沿路1155弄':'四期西区',
    '秀沿路1177弄3支弄':'四期东区 · 3支弄附近','秀沿路1168弄7支弄':'五期东区 · 7支弄附近'
  };
  const located=new Map();
  function archiveRow(r){
    const row=el('div','archiveRow'),p=located.get(r);
    row.append(badge(r),el('strong','',details(r)),el('small','',kind(r)+' · '+r.date));
    if(p)row.append(button('查看候选点',()=>{ $('evidence').open=false;choose(p) }));
    else{
      row.append(el('small','','门牌待定位'));
      const anchors=all.filter(q=>q.zone===sector[r.lane] && Math.abs(q.num-r.num)<=6);
      if(anchors.length)row.append(button('看邻号范围',()=>{
        reset();paint();$('evidence').open=false;$('numbers').checked=true;
        showBounds(anchors);
        $('map-title').textContent=addr(r)+' · 仅看邻号';
        $('map-subtitle').textContent='原图未收录此号。按同片区相邻号码取景，未给周边房屋加拍卖标记。';
      }));
      row.append(link('查门牌 ↗',amap(addr(r))));
    }
    sources(row,r);
    const note=el('small','',r.note);note.style.width='100%';row.append(note);
    return row;
  }
  function unplaced(n){return archive.filter(r=>r.num===n&&!located.has(r)).map(archiveRow)}
  // Keep the survey independent of local notes, auction evidence and measured areas.
  const survey=typeof KQ_SIDE==='object'?KQ_SIDE:{};
  const surveyKeys=Object.keys(survey),byId=new Map();
  const cue={疑:'难分辨',空:'疑有间隔',绿:'绿带或树冠',密:'屋面或硬地密集',路:'临路'};
  const explanations={
    weak:'屋顶定位不稳定，可能有遮挡或点位偏移，暂缓判断。',
    block:'影像更像成组建筑，不能据此划出单户侧院。',
    both:'两侧都有较近的同排标注和连续亮面，宽侧院可能性低。',
    left:'偏西侧同排标注较近，影像也较密。即使另一侧开阔，仍先排除。',
    right:'偏东侧同排标注较近，影像也较密。即使另一侧开阔，仍先排除。',
    close:'最近标注不足 11.5 米，有贴邻风险。方向或分户不明，需防止把同栋多号当作邻屋。',
    oblique:'近处有其他标注且一侧亮面密集，斜排或漏标可能影响判断。',
    hidden:'侧面有连续亮面，缺少近距离同排标号，可能是车道或漏标屋顶。',
    unclear:'看不清两侧是否同时留出可用空间，暂不列入候选。'
  };
  function surveyRow(p){
    const [c,s,l,r,n,h]=survey[p.id]||[4,'疑疑',-1,-1,-1,'暂缺影像分析'];
    const ref=i=>byId.get(surveyKeys[i]);
    const label=i=>{
      const q=ref(i);
      if(!q)return '未匹配';
      const metres=Math.round(Math.hypot((q.lon-p.lon)*95350,(q.lat-p.lat)*110870));
      return q.num+'号 · 约'+metres+'米'+(q.zone===p.zone?'':'（跨片区）');
    };
    return {name:bands.side[c],left:cue[s[0]]+' / '+label(l),right:cue[s[1]]+' / '+label(r),
      near:label(n),reason:explanations[h]||h,source:explanations[h]||!survey[p.id]?'自动初筛':'影像复看',
      ids:[l,r,n].map(i=>ref(i)?.id||'')};
  }
  function surveyDetails(p){
    const v=surveyRow(p), block=el('div','sideInfo');
    const title=el('strong','',v.name+' · '+v.source);
    title.prepend(dot(tone(p,'side')));
    block.append(title,el('span','',v.reason),
      el('small','','偏西 '+v.left+'　｜　偏东 '+v.right+'　｜　最近标注 '+v.near+'。均为点距，非墙距。'));
    return block;
  }
  const sideUrl=p=>location.origin+location.pathname+'?color=side&pin='+encodeURIComponent(p.id)+'#mapPanel';
  function exportSurvey(){
    const table=[['片区参考','楼号','点位ID','侧院筛查','分析方式','偏西影像及同排点距','偏东影像及同排点距','最近楼号点距','偏西ID','偏东ID','最近ID','依据','经度估算','纬度估算','档案候选建面㎡','档案候选总层数','地图定位','限制']];
    for(const p of all.filter(match)){
      const v=surveyRow(p);
      table.push([p.zone,p.num,p.id,v.name,v.source,v.left,v.right,v.near,...v.ids,v.reason,p.lon,p.lat,p.record?.area,p.record?.floors,sideUrl(p),'Wayback 44710 · 点距非墙距，私家院界及门牌待核']);
    }
    const csv=table.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
    const a=el('a');
    a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
    a.download='康桥半岛-侧院筛查-'+(table.length-1)+'点.csv';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function surveyList(hits){
    $('sidePanel').hidden=mode!=='side';
    $('sideQuick').setAttribute('aria-pressed',String(mode==='side'));
    if(mode!=='side')return;
    const found=hits.filter(p=>tone(p,'side')<=2).sort((a,b)=>tone(b,'side')-tone(a,'side'));
    $('sideSave').disabled=!hits.length||!surveyKeys.length;
    $('sideSave').textContent='导出当前 '+hits.length+' 点 CSV';
    $('sidePicks').replaceChildren(...found.map(p=>{
      const b=button((p.zone.startsWith('北片')?p.zone.slice(0,4):p.zone.split(' · ')[0])+' '+p.num,()=>choose(p));
      b.prepend(dot(tone(p,'side')));return b;
    }));
    if(!surveyKeys.length)$('filterHelp').textContent='侧院数据加载失败，请刷新页面。';
  }
  $('sideSave').onclick=exportSurvey;
  $('sideQuick').onclick=()=>{
    mode=mode==='side'?'area':'side';$('colorBy').value=mode;
    if(mode!=='side')filters.side=0;
    paint();redraw();
  };

  function init(points){
    for(const p of points)byId.set(p.id,p);
    all=points;
    loaded=true;
    for(const r of archive){
      const found=all.filter(p=>p.num===r.num && sector[r.lane] && p.zone===sector[r.lane]);
      if(found.length!==1)continue;
      const p=found[0];
      p.record=r;
      located.set(r,p);
      p.b.dataset.sale=r.kind;
      p.b.dataset.sign=r.kind==='asset'?'资':r.kind==='report'?'法?':'法';
    }
    for(const p of all){
      p.gap=lateral(p);
      try{
        const v=localStorage.getItem(key(p));if(Object.hasOwn(marks,v))p.mark=v;
        const saved=JSON.parse(localStorage.getItem(measureKey(p)));
        for(const k of ['width','garden'])if(Number.isFinite(saved?.[k])&&saved[k]>0)p[k]=saved[k];
      }catch{}
      describe(p);
    }
    paint();
    const requested=byId.get(params.get('pin'));
    if(initial)openAlbum(initial);
    if(requested)choose(requested);
    else if(filtered()&&!params.has('view'))fitHits();
    if((filtered()&&!all.some(match))||params.has('archive'))$('evidence').open=true;
  }
  const measures=p=>['面宽'+(p.width?'约 '+p.width+' 米':'待测'),'花园'+(p.garden?'约 '+p.garden+'㎡':'待测'),p.gap==null?'横向点距不足':'横向点距约 '+p.gap+' 米'].join(' · ');
  function describe(p){
    p.b.dataset.mark=group(p.mark);
    const r=p.record;
    const text=[p.num+'号',p.zone,p.id,r?kind(r)+' · '+details(r)+' · 候选点':'建面及层数未知',measures(p),survey[p.id]?bands.side[tone(p,'side')]:'',marks[p.mark]].filter(Boolean).join(' · ');
    p.b.title=text+' · '+p.views+' 个视图录入';
    p.b.setAttribute('aria-label',text);
  }
  function persist(p){
    try{
      localStorage.setItem(measureKey(p),JSON.stringify({width:p.width,garden:p.garden}));
      p.temporary=false;
    }catch{p.temporary=true}
    describe(p);
    if(!match(p))reset();
    paint();choose(p);
  }
  function info(p){
    currentPin=p;
    const row=el('div','pinInfo'),r=p.record;
    if(survey[p.id])row.append(surveyDetails(p));
    if(r){
      row.append(badge(r),el('strong','',kind(r)+' · '+r.date+' · '+details(r)),el('span','','位置待核。'+r.note));
      sources(row,r);
    }else row.append(el('strong','','建面、层数未知 · 未匹配拍卖档案'));
    if(!r?.gallery){
      const idx=p.zone.startsWith('五期')?4:p.zone.startsWith('四期')?3:p.zone.startsWith('北片东部')?2:1;
      row.append(button(outdoor[idx][0]+'相册对照 · 非本户',()=>showOutdoor(idx)));
    }
    row.append(el('span','',measures(p)));
    for(const k of ['width','garden'])if(p[k])row.append(button('清除'+names[k],()=>{delete p[k];persist(p)}));
    const label=el('label','','我的标记 ');
    const select=el('select');
    select.append(new Option('未标记',''));
    for(const [v,t] of Object.entries(marks))select.append(new Option(v==='star'?t:'排除 · '+t,v));
    select.value=p.mark||'';
    const hint=el('small','',p.temporary?'无法保存，仅本次有效':'标记和测量仅存本浏览器');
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
      if(mode==='side' && i && i<5 && loaded)name+=' '+all.filter(p=>tone(p,'side')===i).length;
      const b=button(name,()=>{filters[mode]=i===filters[mode]?0:i;apply()});
      if(i && i<5)b.prepend(dot(i));
      b.setAttribute('aria-pressed',String(i===filters[mode]));
      return b;
    });
    $('legend').replaceChildren(...options);
    $('filterHelp').textContent=help[mode];
    $('judicial').setAttribute('aria-pressed',String(auction==='judicial'));
    $('assets').setAttribute('aria-pressed',String(auction==='asset'));
    const summary=[];
    for(const k of keys){
      controls[k].value=filters[k];
      if(filters[k])summary.push(names[k]+' '+bands[k][filters[k]]);
    }
    $('refine').querySelector('summary').textContent=summary.length?summary.join(' / '):'组合筛选';
    const hits=all.filter(match);
    const known=all.filter(p=>tone(p)!==4).length;
    $('totals').textContent=loaded?'地图 '+hits.length+' / '+all.length+' 点 · '+names[mode]+'有值 '+known+' 处':'读取中…';
    if(loaded && mode==='side')$('totals').textContent='地图 '+hits.length+' / '+all.length+' 点 · 全图初筛';
    surveyList(hits);
    $('seeAll').disabled=!hits.length;
    $('seeAll').textContent=!hits.length?'无匹配点':hits.length===1?'定位结果':'查看匹配点';
    const rows=archive.filter(r=>match(located.get(r)||{record:r}));
    const count=rows.filter(r=>located.has(r)).length;
    $('archiveTitle').textContent='门牌与拍卖档案 '+rows.length+' / '+archive.length+' 条 · '+count+' 处候选点 · '+(rows.length-count)+' 条待定位';
    $('archiveRows').replaceChildren(...rows.map(archiveRow));
    if(!rows.length)$('archiveRows').append(el('p','small','暂无匹配档案，重置筛选查看全部记录。'));
    for(const p of all){
      const i=tone(p);
      p.b.dataset.tone=i===4?'unknown':String(i);
      p.b.style.setProperty('--pin',palette[i]);
      p.priority=!!p.record||i!==4;
    }
  }
  function apply(){
    clear();$('numbers').checked=true;
    paint();redraw();
    if(loaded && filtered()){
      fitHits();
      if(!all.some(match)&&$('archiveRows').querySelector('.archiveRow'))$('evidence').open=true;
    }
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
    reset();paint();
  }
  for(const k of keys){
    const raw=Number(params.get(k===mode?'band':'f_'+k));
    filters[k]=Number.isInteger(raw)&&raw>=0&&raw<bands[k].length?raw:0;
    const label=el('label','',names[k]+' ');
    const select=controls[k]=el('select');
    bands[k].forEach((v,i)=>select.append(new Option(v,i)));
    select.onchange=()=>{filters[k]=Number(select.value);apply()};
    label.append(select);$('criteria').append(label);
  }
  for(const [id,v] of [['judicial','judicial'],['assets','asset']]){
    $(id).onclick=()=>{auction=auction===v?'':v;$('evidence').open=false;apply()};
  }
  $('seeAll').onclick=fitHits;
  $('resetFilter').onclick=()=>{reset();$('evidence').open=false;apply()};
  $('reviews').onchange=apply;
  $('colorBy').value=mode;
  $('colorBy').onchange=()=>{mode=$('colorBy').value;paint();redraw()};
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
    const save=$('saveMeasure');
    save.hidden=true;
    if(currentPin && n>=2){
      const p=currentPin,k=n===2?'width':'garden';
      const factor=40075016.69/(world*Math.cosh(Math.PI*(1-2*vertices[0][1]/world)));
      const offsets=vertices.map(([x,y])=>[x-vertices[0][0],y-vertices[0][1]]);
      const value=n===2?+((Math.hypot(...offsets[1])*factor).toFixed(1)):Math.round(Math.abs(offsets.reduce((sum,[x,y],i)=>{
        const b=offsets[(i+1)%n];return sum+x*b[1]-y*b[0];
      },0))*factor**2/2);
      if(value>0){
        save.hidden=false;
        save.textContent=(p[k]?'更新':'保存')+p.num+'号'+names[k];
        save.onclick=()=>{p[k]=value;persist(p)};
      }
    }else if(!currentPin)msg+=' 如需保存，请退出测量并先选楼号。';
    $('measured').textContent=(currentPin?currentPin.zone+' '+currentPin.num+'号 · ':'')+msg;

  }
  return {init,info,match,reveal,deselect(){stop();currentPin=null},draw,add,active:()=>measuring,
    kind,unplaced,query};
}
