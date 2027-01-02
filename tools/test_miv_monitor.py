import datetime as dt, unittest
from unittest.mock import patch
import miv_monitor as m

class MIVTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model=m.load(m.DIR/"model.json")
        cls.cs=cls.model["companies"]
    def test_bridge_and_reference(self):
        m.validate(self.model)
        target={"600985":(10.526584,10.52,8.42),"000983":(2.602668,2.60,1.95),"601666":(3.229760,3.22,2.09),"600395":(1.076569,1.07,.64)}
        for c in self.cs:
            v=m.valuation(c,self.model)
            if c["code"] not in target:
                self.assertTrue(c.get("research_hold"), "new provisional company must remain in research hold")
                continue
            expected,y,g=target[c["code"]]
            self.assertAlmostEqual(v["value"],expected,places=6)
            self.assertEqual((v["yellow"],v["green"]),(y,g))
            self.assertEqual(m.price_band(g,v),"discount")
            self.assertNotEqual(m.price_band(g+.01,v),"discount")
            self.assertEqual(m.classify(g,v,["stale"]), "review")
    def test_terminal_sensitivity(self):
        for c in self.cs:
            p0,t0=m.dcf(c["fcfe"],.1,0)
            p8,t8=m.dcf(c["fcfe"],.1,8)
            self.assertEqual(p0,p8)
            self.assertEqual(t0,0)
            self.assertGreaterEqual(t8,0)
        self.assertLess(sum(m.dcf([-1]*10,.1,5)),0)
    def test_seed_and_outage(self):
        today=dt.date(2026,12,31)
        seed=m.run(self.model,{},today,seed=True)
        self.assertEqual(seed["events"],[])
        for c in seed["companies"]: self.assertEqual(c["status"],"review")
        failed=m.run(self.model,seed,today+dt.timedelta(days=1),ak=object())
        self.assertTrue(all(c["status"]=="review" and not c["quote"]["verified"] for c in failed["companies"]))
        self.assertEqual(len(failed["events"]),len(self.cs))
        again=m.run(self.model,failed,today+dt.timedelta(days=2),ak=object())
        self.assertEqual(again["events"],[])
        self.assertEqual(len(again["outbox"]),len(self.cs))
    def test_calendar_and_anomaly(self):
        today=dt.date(2027,1,4)
        seed=m.run(self.model,{},dt.date(2026,12,31),seed=True)
        def stale(ak,c,day):
            return {"date":"2026-12-31","close":c["seed_close"],"verified":True,"currency":"HKD" if c.get("market")=="HK" else "CNY"}
        with patch.object(m,"expected_session",return_value=today),patch.object(m,"quote",side_effect=stale),patch.object(m,"disclosures",return_value=[]):
            result=m.run(self.model,seed,today,ak=object())
        self.assertTrue(all("quote_not_latest_session" in c["reasons"] for c in result["companies"]))
        def low(ak,c,day):
            return {"date":day.isoformat(),"close":c["seed_close"]*.5,"verified":True,"currency":"HKD" if c.get("market")=="HK" else "CNY"}
        with patch.object(m,"expected_session",return_value=today),patch.object(m,"quote",side_effect=low),patch.object(m,"disclosures",return_value=[]):
            result=m.run(self.model,seed,today,ak=object())
            again=m.run(self.model,result,today,ak=object())
        self.assertTrue(all("abnormal_price_change" in c["reasons"] for c in again["companies"]))
    def test_research_hold(self):
        model={**self.model,"companies":[{**self.cs[0],"research_hold":True}]}
        today=dt.date(2027,1,4)
        def cheap(ak,c,day): return {"date":day.isoformat(),"close":0.01,"verified":True}
        with patch.object(m,"expected_session",return_value=today),patch.object(m,"quote",side_effect=cheap),patch.object(m,"disclosures",return_value=[]):
            result=m.run(model,{},today,ak=object())
        self.assertEqual(result["companies"][0]["status"],"review")
        self.assertEqual(result["companies"][0]["price_band"],"discount")
        self.assertIn("research_hold",result["companies"][0]["reasons"])
    def test_hk_tax_currency(self):
        for c in self.cs:
            if c.get("market")!="HK": continue
            v=m.valuation(c,self.model)
            self.assertEqual(v["currency"],"HKD")
            self.assertAlmostEqual(v["value"]*c["fx"]+v["tax_pv"]/c["shares"],v["pretax_value_cny"])
            self.assertLess(v["value"]*c["fx"],v["pretax_value_cny"])
            q={"fx":.9}
            self.assertAlmostEqual(m.valuation(c,self.model,q)["value"]*.9,v["value"]*c["fx"])
    def test_investment_cash_bridge(self):
        c=next(c for c in self.cs if c["code"]=="601088")
        base={**c,"investment_cash":[0]*10}
        uplift={**base,"investment_cash":[1]*10}
        self.assertTrue(all(abs(b-a-1)<1e-8 for a,b in zip(m.bridge(base),m.bridge(uplift))))
    def test_sensitivity_and_reverse_dcf(self):
        for c in self.cs:
            v=m.valuation(c,self.model)
            self.assertAlmostEqual(v["sensitivity_multiple"]["5"],v["value"])
            self.assertGreaterEqual(v["sensitivity_multiple"]["10"],v["sensitivity_multiple"]["8"])
            self.assertGreater(v["reverse_steady_fcfe"],0)
    def test_rounding_boundary(self):
        self.assertEqual(m.floor_cent(2.099344),2.09)
        self.assertEqual(m.floor_cent(.645942),.64)
if __name__=="__main__": unittest.main()
