# 数据核验表 · Risk Is Redrawing the Map of World Trade

- 原文：ProMarket（芝加哥大学 Stigler 中心），2026-12-01
  https://www.promarket.org/2026/12/01/risk-is-redrawing-the-map-of-world-trade/
- 作者：Juanma Castro-Vincenzi、Adry Gracio、Gaurav Khanna、Nitya Pandalai-Nayar
- 底层论文：《Supply Chain Risk, Trade and Economic Fragility》
  - NBER Working Paper 35496（2026-07）https://www.nber.org/papers/w35496
  - BFI Working Paper 2026-102（2026-07）https://bfi.uchicago.edu/wp-content/uploads/2026/07/BFI_WP_2026-102.pdf
  - 原文正文链接的 SSRN `abstract_id=7155739` 被 Cloudflare 拦截（403），未能直接打开；作者主页
    https://www.castrovincenzi.com/research 与 Google Scholar 均指向同一篇 NBER 35496，可互为印证。
- 核验方法：全部模型数字以 BFI WP 2026-102 正文 / 图表注为准做反查（`/tmp/bfi_risk.txt`，pdftotext 抽取，4366 行）。

| # | 原文表述 | 论文原文依据 | 结论 |
|---|---|---|---|
| 1 | 50 个国家、3 个生产阶段、1995–2023 年贸易数据 | "a three-stage, fifty-country model"；"bilateral HS-6 trade flows from BACI and tariffs for 1995-2023"（第 167–168 行） | ✅ 一致 |
| 2 | 有风险经济体平均福利比无风险基准低约 15% | "global welfare decreases by 15.15% on average"（第 1678 行） | ✅ 一致（15.15% ≈ "about 15%"） |
| 3 | 美国进口成本 +17.5 个百分点，约等于 2025 年提出的关税平均幅度 | "increases iceberg trade costs on imports into the United States by 17.5 percentage points, using recent proposed U.S. tariffs to discipline the magnitude"（第 2093 行） | ✅ 一致（但"2025 年平均"是作者的校准口径，不是可独立复算的统计量） |
| 4 | 不含美国：福利损失 0.03%（无风险）→ 0.06%（有风险） | "excluding the US, welfare falls by 0.03% in the deterministic case, versus 0.06% under risk (twice as large)"（第 2210 行） | ✅ 一致 |
| 5 | 含美国：全球损失 0.07% → 0.19%，"几乎三倍" | "including the US, the global decline is 0.07% versus 0.19% (nearly three times as large)"（第 2210 行） | ✅ 一致（0.19/0.07 = 2.71，原文自己写 "nearly three times"） |
| 6 | 中国风险上升至全球总风险 +5%：中国投入品价格 −1.3% | "Chinese input prices decline by 1.34%"（第 2082 行） | ✅ 一致 |
| 7 | 同一情景：中国福利 −4% | "China experiences a welfare loss of 3.96%"（第 2087 行） | ✅ 一致（3.96% ≈ "about 4%"） |
| 8 | 全球上游产出 −1%，下游约 −0.6% | "Stage 1 value falls by 1%, while stage 3 value falls by 0.58%"（第 1978–1980 行） | ✅ 一致（原文"roughly 0.6%"对应 0.58%） |
| 9 | 9 阶段下风险福利损失"约小 40%（9% 而非 15%）" | "the welfare loss relative to the deterministic benchmark is smaller under the 9-stage economy (-8.76%, against -15.15% in 3-stage economy)"（脚注 13，第 2355 行） | ✅ 一致（8.76/15.15 = 57.8%，即小约 42%） |
| 10 | 上游阶段投入品更容易替代（替代弹性 ρ 越大） | "ρ1 = 0.87, ρ2 = 0.84, ρ3 = 0.68"（第 1162、1384 行）；"Stage 1 … ρ̂s 0.87 0.84 0.68" | ✅ 一致（上游 ρ 最大 = 最好替代） |
| 11 | 大多数国家"下游风险比等量上游风险更伤福利" | 论文 4.2.2 节 + Figure 9（第 1809、1911 行）：both shocks calibrated to raise aggregate risk by 5% | ✅ 与论文结论方向一致（原文"just over half the countries"是作者的表述，未在正文找到逐条计数，按作者转述采信） |
| 12 | 苹果把 iPhone 组装迁往印度以对冲中美关税升级 | 非论文结论，属公开事实背景 | 📌 普遍报道，本次未逐条溯源；作为背景陈述采信 |
| 13 | 引用 McKinsey / Deloitte 供应链韧性调查 | Deloitte 链接 HTTP 200；McKinsey 链接对脚本返回 000（反爬），人工可打开 | 📌 链接可用性已查，McKinsey 仅机器人不可达 |
| 14 | 原文图 1 的 Note 与图 3 的 Note 文字完全相同 | 两图分别为确定性 vs 风险、美国贸易成本；论文中对应的是不同图（Fig 8 / Fig 12 与 Fig 1） | ⚠️ 疑为原文编辑重复粘贴；译文照录并加译注提示 |
| 15 | 原文称"Figure 1. Deterministic vs. Risky" | 论文 Figure 1 标题是 "Sequential production and welfare costs of upstream vs downstream risk"，与原文图注不符 | ⚠️ 编号不对应，同上加注 |

## 无法核验 / 未核验

- 论文的估计量（替代弹性、风险参数）依赖作者私有数据处理流程，无法外部复算；本译文只核对"作者报告的数字"，不独立重估。
- 各反事实情景均为模型模拟（model counterfactuals），不是历史观测；不应读成"已经发生的贸易事实"。
- 原文附带的 4 张图（5 个图块）为论文图表截图，已本地化；未改动任何数据点。
