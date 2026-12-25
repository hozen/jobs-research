"""Offline EN->ZH inference of the three CC BY papers. Exact original blocks retained."""
import json, os, re, sys, time, zipfile, shutil
from pathlib import Path
from transformers import MarianTokenizer
import ctranslate2

ROOT=Path('translate-output'); PACK=Path('translation-inputs')
# Input originals are versioned JSON files derived from verified PDFs.
# Render the full source page as an image to preserve tables, diagrams and equations.
import fitz, hashlib
from PIL import Image
sources={
 'metr':'https://arxiv.org/pdf/2503.14499v4',
 'externalization':'https://arxiv.org/pdf/2604.08224v1',
 'task-completion':'https://arxiv.org/pdf/2606.20683v1',
}
for slug,url in sources.items():
 folder=ROOT/slug;folder.mkdir(parents=True,exist_ok=True);(folder/'img').mkdir(exist_ok=True)
 shutil.copy(PACK/(slug+'.json'),folder/'original.json')
 pdf=Path('/tmp')/(slug+'.pdf')
 import subprocess
 subprocess.run(['curl','--fail','--location','--retry','3','--retry-delay','5','--max-time','180','-o',str(pdf),url],check=True)
 doc=fitz.open(pdf);data=json.loads((folder/'original.json').read_text());assert len(doc)==len(data['pages'])
 for page in doc:
  # Verify against the prior downloaded version's actual extracted original text.
  blocks=[b[4].strip() for b in page.get_text('blocks',sort=True) if len(b)>6 and b[6]==0 and b[4].strip()]
  assert blocks==data['pages'][page.number]['en'], f'original version mismatch: {slug} page {page.number+1}'
  pix=page.get_pixmap(matrix=fitz.Matrix(1.15,1.15),alpha=False)
  Image.frombytes('RGB',(pix.width,pix.height),pix.samples).save(folder/'img'/f'p{page.number+1:03d}.webp','WEBP',quality=82,method=5)
 print('Verified all source pages and rendered original graphics:',slug,len(doc),flush=True)
MODEL='Helsinki-NLP/opus-mt-en-zh'
T=MarianTokenizer.from_pretrained(MODEL)
translator=ctranslate2.Translator('/tmp/opus-ct2',device='cpu',compute_type='int8',intra_threads=max(1,(os.cpu_count() or 2)-1),inter_threads=1)
for slug,n in [('metr',45),('externalization',54),('task-completion',29)]:
 d=json.loads((ROOT/slug/'original.json').read_text());assert len(d['pages'])==n
 inputs=[]; mapping=[]; groups=[]
 for idx,p in enumerate(d['pages']):
  assert p['page']==idx+1 and p['en'];p['zh']=['']*len(p['en'])
  for j,block in enumerate(p['en']):
   text=re.sub(r'(?<=\w)-\n(?=[a-z])','',block);text=re.sub(r'\s+',' ',text).strip()
   # Non-prose/formula-only/numeric blocks are retained exactly, not hallucinated.
   if not re.search('[A-Za-z]{3}',text):p['zh'][j]=block;continue
   sentences=re.split(r'(?<=[.!?;])\s+(?=[A-Z0-9“\"(])',text)
   group=[]
   curr=[]
   for s in sentences:
    ids=T.encode(s,add_special_tokens=False)
    for k in range(0,len(ids),380):
     part=ids[k:k+380]
     if curr and len(curr)+len(part)>380: group.append(curr);curr=[]
     if part: curr.extend(part)
   if curr:group.append(curr)
   if not group:p['zh'][j]=block;continue
   for seq in group:
    inputs.append(T.convert_ids_to_tokens(seq+[T.eos_token_id]));mapping.append((idx,j))
 # Sort by token lengths to reduce padding; reconstruct exact order.
 order=sorted(range(len(inputs)),key=lambda i:len(inputs[i]));results=['']*len(inputs)
 start=time.time()
 for begin in range(0,len(order),12):
  batch=order[begin:begin+12];res=translator.translate_batch([inputs[i] for i in batch],beam_size=2,max_decoding_length=470,max_batch_size=12)
  for i,r in zip(batch,res):
   decoded=T.decode(T.convert_tokens_to_ids(r.hypotheses[0]),skip_special_tokens=True).strip()
   assert decoded, f'empty translation {slug} {mapping[i]}'
   results[i]=decoded
  if begin%120==0:print(slug,begin,'/',len(order),'segments; seconds',round(time.time()-start),flush=True)
 for (idx,j),r in zip(mapping,results): d['pages'][idx]['zh'][j]+=(' ' if d['pages'][idx]['zh'][j] else '')+r
 for p in d['pages']:
  assert len(p['en'])==len(p['zh']) and all(x.strip() for x in p['zh']);assert (ROOT/slug/'img'/f'p{p["page"]:03d}.webp').is_file()
 assert sum(len(re.findall('[\u3400-\u9fff]', x)) for p in d['pages'] for x in p['zh'])>1000,slug
 (ROOT/slug/'bilingual.json').write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')))
 print('COMPLETE',slug,n,'pages',sum(len(p['en']) for p in d['pages']),'blocks',flush=True)
