from pathlib import Path
from lxml import html as lhtml
from lxml import etree
from html import escape
import json,re
base=Path('essays/multi-agent-research.html').read_text()
base=base.replace('（MIT License）。','（<a href="agent-papers/long-survey/LICENSE.txt">MIT License</a>）。')
soup=lhtml.fromstring(base)
for slug,n in [('metr',45),('externalization',54),('task-completion',29)]:
 sec=soup.xpath(f'//section[@id="{slug}"]')[0]
 # Keep title, original links and license; drop interim abstract only when complete data exists.
 d=Path('translate-output')/slug/'bilingual.json'
 if not d.exists(): continue
 dat=json.loads(d.read_text()); assert len(dat['pages'])==n
 assert [p['page'] for p in dat['pages']]==list(range(1,n+1))
 assert all(p['zh'] and p['en'] for p in dat['pages'])
 for item in list(sec):
  if item.tag=='h2' or (item.tag=='p' and any(v in item.get('class','').split() for v in ['meta','links'])):continue
  sec.remove(item)
 extra=lhtml.fragment_fromstring(f'''<p>完整中英对照 · {n} 页 · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>。原文及图表保留；中文为机器翻译，未逐句人工审校。</p>
 <div class="bilingual-reader" data-slug="{slug}" data-count="{n}">
 <div class="reader-nav"><button type="button" data-action="prev">上一页</button><input type="number" data-role="page" aria-label="原文页码" min="1" max="{n}" value="1"><span class="meta">/ {n}</span><button type="button" data-action="next">下一页</button><select data-role="language" aria-label="语言显示"><option value="both">中英对照</option><option value="zh">仅中文</option><option value="en">仅 English</option></select></div>
 <p data-role="status" class="reading-status">正在加载全文…</p><div data-role="body" aria-live="polite" aria-busy="true"></div>
 <div class="reader-notes"><h3>本页阅读笔记</h3><textarea data-role="note" aria-label="本页阅读笔记" placeholder="留下你的思考"></textarea><p data-role="note-state"></p><button type="button" data-action="export">导出全部本机笔记</button></div>
 <div class="reader-nav" style="position:static"><button data-action="prev" type="button">上一页</button><button data-action="next" type="button">下一页</button></div></div><p class="license">原文图表、公式、表格及引用以英文 PDF 原版版面为准。机器翻译可能出现术语和断行误差。</p>''',create_parent='div')
 for item in list(extra):sec.append(item)
script='''
(()=>{for(const box of document.querySelectorAll('.bilingual-reader')){
const slug=box.dataset.slug,count=Number(box.dataset.count),q=r=>box.querySelector('[data-role="'+r+'"]'),actions=a=>box.querySelectorAll('[data-action="'+a+'"]'),node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e},prefix='jobs-research-'+slug+'-notes-v1:';let data=null,page=1;
const pageFromHash=()=>{const m=location.hash.match(new RegExp('^#'+slug+'-p(\\\\d+)$'));return m?Math.max(1,Math.min(count,Number(m[1]))):1};
function mode(){box.classList.toggle('hide-english',q('language').value==='zh');box.classList.toggle('hide-chinese',q('language').value==='en')}
function pane(title,lang,blocks){const e=node('div','pane '+(lang==='en'?'english english-pane':'chinese-pane'));e.lang=lang;e.append(node('h3','',title));blocks.forEach(x=>e.append(node('p','',x)));return e}
function render(){if(!data)return;const v=data.pages[page-1];q('page').value=page;q('status').textContent='原文第 '+page+' 页 / '+count+' 页';for(const x of actions('prev'))x.disabled=page===1;for(const x of actions('next'))x.disabled=page===count;const body=q('body');body.replaceChildren();if(v.visual){const f=node('figure','reading-picture'),a=node('a'),img=node('img');a.href='agent-papers/'+slug+'/img/p'+String(page).padStart(3,'0')+'.webp';a.target='_blank';a.rel='noopener';img.src=a.href;img.loading='lazy';img.alt='原文第 '+page+' 页版面';a.append(img);f.append(a,node('figcaption','','原文完整页 · 点图放大'));body.append(f)} const paired=node('div','paired');paired.id=slug+'-p'+page;paired.append(pane('中文 · 机器译本','zh-CN',v.zh),pane('English · Original','en',v.en));body.append(paired);body.setAttribute('aria-busy','false');try{q('note').value=localStorage.getItem(prefix+page)||'';q('note-state').textContent=''}catch(e){q('note-state').textContent='本机存储不可用'}mode()}
function go(n,scroll){page=Math.max(1,Math.min(count,Number(n)||1));history.replaceState(null,'','#'+slug+'-p'+page);render();if(scroll)box.scrollIntoView({block:'start'})}
for(const a of ['prev','next'])actions(a).forEach((button,i)=>button.onclick=()=>go(page+(a==='prev'?-1:1),i>0));q('page').onchange=()=>go(q('page').value,false);q('language').onchange=mode;q('note').oninput=()=>{try{localStorage.setItem(prefix+page,q('note').value);q('note-state').textContent='已保存到当前浏览器'}catch(e){q('note-state').textContent='无法保存，请复制笔记'}};actions('export')[0].onclick=()=>{const notes={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(prefix)&&localStorage.getItem(k))notes[k.slice(prefix.length)]=localStorage.getItem(k)}const u=URL.createObjectURL(new Blob([JSON.stringify(notes,null,2)],{type:'application/json'})),a=node('a');a.href=u;a.download=slug+'-reading-notes.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#'+slug+'-p')){page=pageFromHash();render()}});
fetch('agent-papers/'+slug+'/bilingual.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(d=>{if(d.pages.length!==count||!d.pages.every((x,i)=>x.page===i+1&&x.en.length&&x.zh.length))throw Error('对照页数不完整');data=d;page=pageFromHash();render()}).catch(e=>{q('status').textContent='加载失败：'+e.message+'，请重试或打开原文链接。';q('body').setAttribute('aria-busy','false')});
}})();
'''
js=etree.Element('script');js.text=script;soup.xpath('//body')[0].append(js)
count=len(soup.xpath('//div[@class="bilingual-reader"]')); out=lhtml.tostring(soup,encoding='unicode',doctype='<!doctype html>')
if count==3:
 out=out.replace('149 页原文及作者发布的完整中文机器译本，并提供另外三篇开放授权论文的中英摘要。后三篇全文翻译尚未完成，未将摘要标为全文。','149 页原文及作者发布的完整中文机器译本，以及另三篇开放授权论文共 128 页完整中英对照。机器译本未逐句人工审校。')
 out=out.replace('以及相关论文摘要、原文入口和阅读批注','以及三篇论文全文中英对照、原文入口和阅读批注')
Path('translate-output/compiled.html').write_text(out)
print('compiled',count,'complete readers; not publishing incomplete data')
