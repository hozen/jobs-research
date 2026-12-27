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
    const metres=({A:8,B:8,C:7,D:6})[p.id[3]]||0;
    return p.y-metres*world/(40075016.69*Math.cos(p.lat*rad));
  }
  function drawPins(left,top,w,h) {
    const enabled=$('numbers').checked, s=scale();
    $('alignLabel').hidden=!enabled||$('base').value!=='44710';
    const visible=[];
    for(const p of points) {
      const x=Math.round(p.x*s-left),y=Math.round(labelY(p)*s-top);
      if(enabled && x>=0 && x<w && y>=0 && y<h) visible.push({p,x,y});
      else if(p.b.isConnected) p.b.remove();
    }
    const used=[];
    visible.sort((a,b)=>Number(b.p===selected)-Number(a.p===selected));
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
      : !visible.length ? '此视野暂无楼号标注'
      : '视野内 '+visible.length+' 处标注'+(used.length<visible.length?' · 放大或点黄点查看楼号':' · 点楼号定位');
    $('status').textContent=+z.toFixed(1)+' 级 · '+message;
  }
  function render() {
    frame=null;
    const w=box.clientWidth,h=box.clientHeight,s=scale();
    const left=cx*s-w/2,top=cy*s-h/2;
    drawTiles(left,top,w,h);
    drawPins(left,top,w,h);
    $('plus').disabled=z>=21;
    $('minus').disabled=z<=14;
    const lon=cx/world*360-180, lat=Math.atan(Math.sinh((1-2*cy/world)*Math.PI))/rad;
    const mpp=40075016.69*Math.cos(lat*rad)/(world*s);
    const m=[5,10,20,50,100,200,500,1000].filter(n=>n/mpp<=110).pop();
    $('scale').style.width=(m/mpp)+'px';
    $('scale').textContent=m+' 米';
    $('wayback').href='https://livingatlas.arcgis.com/wayback/#mapCenter='+[lon.toFixed(6),lat.toFixed(6),Math.min(20,Math.round(z))].join('%2C')+'&mode=explore&active=44710';
    $('googleSat').href='https://www.google.com/maps/@?api=1&map_action=map&center='+lat+','+lon+'&zoom='+Math.round(z)+'&basemap=satellite';
    $('openSat').href=location.pathname+'?view='+[lon.toFixed(7),lat.toFixed(7),z.toFixed(2),$('base').value,Number($('numbers').checked),Number($('align').checked)].join(',')+'#mapPanel';
  }
  function redraw() {
    cx=clamp(cx,west,east);cy=clamp(cy,north,south);
    if(!frame) frame=requestAnimationFrame(render);
  }
  function clear() {
    if(selected){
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
    matches.hidden=false;
    fly(p.lon,p.lat,20);
  }
  $('lookup').onsubmit=e=>{
    e.preventDefault();
    const q=$('query').value.trim().replace(/号(楼)?$/,'');
    if(!q){clear();redraw();return}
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
  box.ondblclick=e=>{if(e.target===box)zoom(z+1,...pos(e))};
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
  box.addEventListener('click',e=>{if(drag && e.detail)e.stopPropagation()},true);
  new ResizeObserver(redraw).observe(box);
  fetch('residential-data/kq-numbers.json').then(r=>{
    if(!r.ok)throw Error(r.status);
    return r.json();
  }).then(d=>{
    points=d.rows.map(([id,num,lon,lat,zone,views,note])=>{
      const [x,y]=project(lon,lat);
      const p={id,num,lon,lat,x,y,zone:d.zones[zone],note:d.notes[note]};
      p.b=button('',()=>locate(p));
      p.b.className='';
      p.b.setAttribute('aria-label',num+'号 · '+p.zone+' · '+id);
      p.b.title=num+'号 · '+p.zone+' · '+views+' 个视图录入';
      return p;
    });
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
