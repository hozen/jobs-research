"""MIV daily public-data monitor, not a trading or automatic forecast engine."""
import argparse, datetime as dt, hashlib, json, math, pathlib, re, sys
from decimal import Decimal, ROUND_FLOOR
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIR = ROOT / "essays" / "coal-miv"
RISK = re.compile(r"年度报告|半年度报告|季度报告|业绩预告|业绩快报|收购|出售资产|投资|矿权|采矿权|探矿权|矿井|贷款|借款|债券|融资|担保|股本|增发|配股|回购|注销|分红|利润分配|权益分派|安全事故|停产|处罚|立案|诉讼|监管|控制权|董事长|总经理")
def load(path): return json.loads(path.read_text(encoding="utf-8"))
def write(path, value):
    tmp=path.with_suffix(".tmp"); tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8"); tmp.replace(path)
def dcf(f, r, m):
    if len(f)!=10 or not (0<r<1) or m<0 or not all(math.isfinite(x) for x in f): raise ValueError("invalid DCF")
    pv=sum(x/(1+r)**(i+1) for i,x in enumerate(f))
    tv=max(f[-1],0)*m/(1+r)**10
    return pv,tv
def floor_cent(x): return float(Decimal(str(x)).quantize(Decimal("0.01"), rounding=ROUND_FLOOR))
def tax_pv(c, profit_key, r):
    return sum(max(x,0)*c["dividend_payout"]*c["dividend_tax"]/(1+r)**(i+1) for i,x in enumerate(c[profit_key]))
def valuation(c, model, q=None):
    r,m=model["rate"],model["terminal_multiple"]
    a,b=dcf(c["fcfe"],r,m)
    total=a+b; unit=total/c["shares"]
    bear=sum(dcf(c["bear"],r,m)); bull=sum(dcf(c["bull"],r,m))
    v={"pv10":a,"terminal_pv":b,"equity":total,"value":unit,
       "terminal_share":b/total if total>0 else None,"bear_equity":bear,"bull_equity":bull,"currency":"CNY",
       "bear_value":bear/c["shares"],"bull_value":bull/c["shares"],"pretax_value_cny":unit}
    if c.get("market")=="HK":
        fx=(q or {}).get("fx",c["fx"])
        tax=tax_pv(c,"profit",r)
        v.update(currency="HKD",fx=fx,tax_pv=tax,value=(total-tax)/c["shares"]/fx,
                 bear_value=(bear-tax_pv(c,"bear_profit",r))/c["shares"]/fx,
                 bull_value=(bull-tax_pv(c,"bull_profit",r))/c["shares"]/fx)
    denom=c["shares"]*v.get("fx",1.0)
    tax=v.get("tax_pv",0.0)
    v["sensitivity_multiple"]={str(k):(sum(dcf(c["fcfe"],r,k))-tax)/denom for k in (0,5,8,10)}
    # Illustrative only: not an automatic assumption that debt can be rolled.
    if "principal" in c:
        rolled=[f+p for f,p in zip(c["fcfe"],c["principal"])]
        v["rollover_value"]=(sum(dcf(rolled,r,m))-tax)/denom
        v["terminal_rollover_only_value"]=(a+m*max(c["fcfe"][-1]+c["principal"][-1],0)/(1+r)**10-tax)/denom
    price=(q or {}).get("close",c["seed_close"])
    annuity=sum((1+r)**(-i) for i in range(1,11))
    v["reverse_steady_fcfe"]=(price*denom+tax)/(annuity+m/(1+r)**10)
    v.update(yellow=floor_cent(v["value"]),green=floor_cent(v["value"]*(1-c["mos"])))
    return v
def price_band(price,v):
    if v["value"]<=0: return "capital_gap"
    if Decimal(str(price))<=Decimal(str(v["green"])): return "discount"
    if Decimal(str(price))<=Decimal(str(v["yellow"])): return "at_value"
    return "above"
def classify(price, v, reasons):
    return "review" if reasons else price_band(price,v)
def date(s): return dt.date.fromisoformat(str(s)[:10])
def normalize_price(frame, dcol, pcol, today, code=None):
    if frame.empty: raise ValueError("empty quote")
    if code and "股票代码" in frame and any(str(x).zfill(6)!=code for x in frame["股票代码"]): raise ValueError("wrong security")
    rows=[]
    for _, row in frame.iterrows():
        day=date(row[dcol]); p=float(row[pcol])
        if day<=today and p>0 and math.isfinite(p): rows.append((day,p))
    if not rows: raise ValueError("invalid quotes")
    return max(rows,key=lambda x:x[0])
def expected_session(ak,today):
    get_calendar=getattr(ak,"calendar_trade_date_hist_sina",None) or ak.tool_trade_date_hist_sina
    frame=get_calendar()
    days=[date(x) for x in frame["trade_date"]]
    if not days or max(days)<today-dt.timedelta(days=7): raise ValueError("trade calendar coverage unavailable")
    eligible=[x for x in days if x<=today]
    if not eligible: raise ValueError("trade calendar empty")
    return max(eligible)
EM_ALLOWED=True
def hk_quote(ak,c,today):
    start=(today-dt.timedelta(days=20)).strftime("%Y%m%d"); end=today.strftime("%Y%m%d")
    code=c["hk_code"]
    a=normalize_price(ak.stock_hk_daily(symbol=code,adjust=""),"date","close",today)
    b=normalize_price(ak.stock_hk_hist(symbol=code,period="daily",start_date=start,end_date=end,adjust=""),"日期","收盘",today)
    if a[0]!=b[0] or abs(a[1]-b[1])>0.005: raise ValueError("HK quote sources disagree")
    frame=ak.currency_boc_sina(symbol="港币",date=a[0].strftime("%Y%m%d"))
    fxs=[float(row["央行中间价"])/100 for _,row in frame.iterrows() if date(row["日期"])==a[0]]
    if len(fxs)!=1 or not 0.5<fxs[0]<1.2: raise ValueError("same-date HKD/CNY central parity unavailable")
    return {"date":a[0].isoformat(),"close":a[1],"currency":"HKD","adjustment":"none","sources":["Sina HK via AKShare","Eastmoney HK via AKShare","BOC via Sina central parity"],"verified":True,"fx":fxs[0],"fx_date":a[0].isoformat()}
def quote(ak,c,today):
    global EM_ALLOWED
    if c.get("market")=="HK": return hk_quote(ak,c,today)
    start=(today-dt.timedelta(days=20)).strftime("%Y%m%d"); end=today.strftime("%Y%m%d")
    results=[]; failures=[]
    for name, method in [("Tencent via AKShare","stock_zh_a_hist_tx"),("Sina via AKShare","stock_zh_a_hist_sina")]:
        try:
            frame=getattr(ak,method)(symbol=c["exchange"]+c["code"],start_date=start,end_date=end,adjust="")
            results.append((name,normalize_price(frame,"date","close",today)))
        except Exception as exc: failures.append(name+": "+str(exc)[:160])
    if len(results)==1 and EM_ALLOWED:
        try:
            get_em=getattr(ak,"stock_zh_a_hist_em",None) or ak.stock_zh_a_hist
            frame=get_em(symbol=c["code"],period="daily",start_date=start,end_date=end,adjust="")
            results.append(("Eastmoney via AKShare",normalize_price(frame,"日期","收盘",today,c["code"])))
        except Exception as exc:
            EM_ALLOWED=False
            failures.append("Eastmoney: "+str(exc)[:160])
    if len(results)<2: raise ValueError("fewer than two quote sources: "+"; ".join(failures))
    (na,a),(nb,b)=results
    if a[0]!=b[0] or abs(a[1]-b[1])>0.005: raise ValueError("quote sources disagree: "+str(results))
    return {"date":a[0].isoformat(),"close":a[1],"currency":"CNY","adjustment":"none","sources":[na,nb],"verified":True}
def disclosures(ak,c,reviewed,today):
    frame=ak.stock_zh_a_disclosure_report_cninfo(symbol=c["code"],market="沪深京",start_date=reviewed.strftime("%Y%m%d"),end_date=today.strftime("%Y%m%d"),category="")
    required={"公告标题","公告时间","公告链接"}
    if not required.issubset(frame.columns): raise ValueError("unexpected disclosure schema")
    if "代码" in frame and any(str(x).zfill(6)!=c["code"] for x in frame["代码"]): raise ValueError("wrong company disclosure")
    items={}
    for _,row in frame.iterrows():
        name=str(row["公告标题"]); url=str(row["公告链接"]); when=date(row["公告时间"])
        if when>reviewed and when<=today and RISK.search(name):
            if not url.startswith("https://") and not url.startswith("http://"): raise ValueError("invalid disclosure link")
            items[url]={"title":name,"date":when.isoformat(),"url":url}
    return sorted(items.values(),key=lambda x:(x["date"],x["url"]))
def bridge(c):
    if c["code"]=="000983":
        return [(a-b-d)*(1-c["minority_fraction"])-e+f-g-h for a,b,d,e,f,g,h in zip(c["ocf"],c["base_capex"],c["resource_payments"],c["project_capex"],c["project_fcfe"],c["interest"],c["principal"])]
    if "leakage" in c: return [a-b-d for a,b,d in zip(c["ocf"],c["capex"],c["leakage"])]
    return [a+i-b-d-e-f-g for a,i,b,d,e,f,g in zip(c["ocf"],c.get("investment_cash",[0]*10),c["capex"],c["interest"],c["minority"],c["principal"],c.get("priority_cash",[0]*10))]
def validate(model):
    if model["horizon_start"] != date(model["as_of"]).year+1 and model["horizon_start"] != date(model["as_of"]).year: raise ValueError("roll DCF horizon and valuation date consistently")
    assert len({c["code"] for c in model["companies"]})==len(model["companies"])
    for c in model["companies"]:
        if not (0<=c["mos"]<1 and c["shares"]>0): raise ValueError("bad configuration")
        if len(bridge(c))!=10 or any(abs(a-b)>0.011 for a,b in zip(bridge(c),c["fcfe"])): raise ValueError("FCFE bridge mismatch "+c["code"])
        for key in ("fcfe","bull","bear"): dcf(c[key],model["rate"],model["terminal_multiple"])
        if "investment_cash" in c and (len(c["investment_cash"])!=10 or not all(math.isfinite(x) for x in c["investment_cash"])): raise ValueError("invalid investment cash")
        for key in ("ocf","capex","interest","minority","principal","priority_cash"):
            if key in c and len(c[key])!=10: raise ValueError("invalid component length "+c["code"]+" "+key)
        if c.get("market")=="HK":
            if not (0.5<c["fx"]<1.2 and 0<=c["dividend_tax"]<=1 and 0<=c["dividend_payout"]<=1): raise ValueError("invalid HK settings")
            for key in ("profit","bear_profit","bull_profit"):
                if len(c[key])!=10 or not all(math.isfinite(x) for x in c[key]): raise ValueError("invalid profit scenario")
def run(model, previous, today, ak=None, seed=False):
    validate(model)
    old={c["code"]:c for c in previous.get("companies",[])}
    output={"version":model["version"],"model_as_of":model["as_of"],"checked_on":today.isoformat(),"rate":model["rate"],"terminal_multiple":model["terminal_multiple"],"mode":"baseline" if seed else "daily","companies":[],"events":[]}
    expected=None
    calendar_error=None
    if not seed:
        try: expected=expected_session(ak,today)
        except Exception as exc: calendar_error=str(exc)[:240]
    for c in model["companies"]:
        oldc=old.get(c["code"],{}); v=valuation(c,model); reasons=[]; pending=[]; errors=[]
        reviewed=date(c.get("reviewed_through",model["reviewed_through"]))
        asof=date(c.get("as_of",model["as_of"]))
        q=oldc.get("quote") or {"date":model["as_of"],"close":c["seed_close"],"currency":"CNY","adjustment":"none","sources":["2026-12-31 research baseline"],"verified":False}
        if c.get("market")=="HK" and q.get("currency")!="HKD":
            q={"date":model["as_of"],"close":c["seed_close"],"currency":"HKD","adjustment":"none","sources":["2026-12-31 HK research baseline"],"verified":False,"fx":c["fx"],"fx_date":c["fx_date"]}
        if seed: reasons.append("baseline_not_live_verified")
        else:
            try: q=quote(ak,c,today)
            except Exception as exc: reasons.append("quote_unavailable"); errors.append(str(exc)[:240]); q=dict(q,verified=False)
            try:
                pending=disclosures(ak,c,reviewed,today)
                # Never clear an earlier pending event just because an API page omits it.
                pending=sorted({x["url"]:x for x in [*oldc.get("pending",[]),*pending] if date(x["date"])>reviewed}.values(),key=lambda x:(x["date"],x["url"]))
            except Exception as exc:
                reasons.append("disclosures_unavailable"); errors.append(str(exc)[:240]); pending=[x for x in oldc.get("pending",[]) if date(x["date"])>reviewed]
        if not seed and calendar_error is not None: reasons.append("calendar_unavailable"); errors.append(calendar_error)
        if expected is not None and date(q["date"])!=expected: reasons.append("quote_not_latest_session")
        if c.get("market")=="HK" and q.get("fx_date")!=q.get("date"): reasons.append("fx_unavailable")
        v=valuation(c,model,q)
        if pending: reasons.append("material_disclosure_review")
        if (today-date(q["date"])).days>7 or date(q["date"])>today: reasons.append("stale_price")
        if (today-asof).days>model["max_model_age_days"] or asof>today: reasons.append("stale_model")
        if c.get("manual_red_flag"): reasons.append("manual_red_flag")
        if c.get("research_hold"): reasons.append("research_hold")
        anomaly=oldc.get("anomaly")
        if anomaly and date(anomaly["date"])<=reviewed: anomaly=None
        if not seed and q["verified"] and oldc.get("quote",{}).get("currency")==q.get("currency") and oldc.get("quote",{}).get("close") and abs(q["close"]/oldc["quote"]["close"]-1)>.20:
            anomaly={"date":q["date"],"prior_close":oldc["quote"]["close"],"new_close":q["close"]}
        if anomaly: reasons.append("abnormal_price_change")
        status=classify(q["close"],v,reasons)
        band=price_band(q["close"],v); fingerprint=json.dumps([status,sorted(reasons),[x["url"] for x in pending],model["version"]],ensure_ascii=False)
        item={"code":c["code"],"name":c["name"],"moat":c["moat"],"integrity":c["integrity"],"x":c["x"],"y":c["y"],"mos":c["mos"],"quote":q,"valuation":v,"pv_ratio":q["close"]/v["value"] if v["value"]>0 else None,"status":status,"price_band":band,"reasons":reasons,"pending":pending,"errors":errors,"anomaly":anomaly,"fingerprint":fingerprint}
        if not seed and oldc and oldc.get("fingerprint")!=fingerprint:
            if status in ("discount","at_value","review"):
                output["events"].append({"code":c["code"],"name":c["name"],"status":status,"date":q["date"],"close":q["close"],"currency":q["currency"],"reasons":reasons,"pending":pending})
        output["companies"].append(item)
    queued={e["id"]:e for e in previous.get("outbox",[]) if "id" in e}
    for event in output["events"]:
        event["id"]=hashlib.sha256(json.dumps([model["version"],event],sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:16]
        queued[event["id"]]=event
    output["outbox"]=[] if seed else list(queued.values())
    return output
def main():
    p=argparse.ArgumentParser(); p.add_argument("--seed",action="store_true"); args=p.parse_args()
    model=load(DIR/"model.json"); previous=load(DIR/"latest.json") if (DIR/"latest.json").exists() else {}
    today=date(model["as_of"]) if args.seed else dt.datetime.now(ZoneInfo("Asia/Shanghai")).date()
    ak=None
    if not args.seed:
        import akshare as ak
    output=run(model,previous,today,ak,args.seed)
    write(DIR/"latest.json",output)
    for c in output["companies"]: print(c["code"],c["quote"]["date"],c["quote"]["close"],c["status"],c["reasons"])
    if not args.seed and all(not c["quote"]["verified"] for c in output["companies"]): print("All quote checks failed; persisted review status.",file=sys.stderr)
if __name__=="__main__": main()
