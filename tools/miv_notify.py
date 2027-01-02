"""Deliver only new research events, with an outbox for retry."""
import json, os, subprocess, sys
from miv_monitor import DIR, load, write

def gh(*args):
    return subprocess.run(["gh",*args],capture_output=True,text=True,check=True,timeout=60).stdout
def main():
    path=DIR/"latest.json"; data=load(path); left=[]
    for e in data.get("outbox",[]):
        tag="MIV-"+e["id"]; title=f"[{tag}] {e['name']} {e['status']} / {e['date']}"
        body=f"公开研究监控事件（非交易指令）\n\n公司：{e['name']}（{e['code']}）\n日期：{e['date']}\n收盘/上次有效报价：{e['close']} {e.get('currency','CNY（历史记录）')}\n状态：{e['status']}\n原因：{', '.join(e['reasons']) or '价格进入观察带'}\n\n估值需人工复核： https://hozen.github.io/jobs-research/essays/coal-miv/\n"
        for p in e.get("pending",[]): body+=f"\n- {p['date']} {p['title']} {p['url']}"
        try:
            items=json.loads(gh("issue","list","--state","all","--search",tag+" in:title","--limit","100","--json","title"))
            if not any(tag in i["title"] for i in items):
                print(gh("issue","create","--title",title,"--body",body,"--assignee","hozen"))
        except Exception as exc:
            print("pending notification",tag,str(exc),file=sys.stderr); left.append(e)
    data["outbox"]=left; write(path,data)
    return 1 if left else 0
if __name__=="__main__": sys.exit(main())
