# 煤炭 MIV 维护说明

页面：`essays/coal-miv/index.html`。初始模型是 2026-12-31 研究情景，非实时价值；公开仓库不存储用户资产或持仓信息。

- DEV: `tools/miv_monitor.py` 计算 FCFE、估值及状态，`tools/miv_notify.py` 发送状态变化 issue 并保留重试队列。
- TEST: `python -m unittest discover -s tools -p test_miv_monitor.py -v`；不访问网络。实际行情/公告需在 Actions 首次手动运行时验证。
- VAL: 基准 10%/5x，未取整每股价值约 10.526584 / 2.602668 / 3.229760 / 1.076569；严格安全边际线 8.42 / 1.95 / 2.09 / 0.64。负现值是资金缺口而非负股票价值。
- 每个工作日北京时间16:10（GitHub 定时可能延迟）运行，双源查询 + 巨潮披露。节假日使用最后有效交易日，未取得交易日历确认的最新交易日、超过7天或模型超过120天冻结。
- 新财报/重大公告只触发复核。人工核实全部 pending、更新每家公司 reviewed_through、as_of、shares/forecast/assumptions/sources/ratings（如果变化），变更 model.version 并提交；更新前勿解除警报。
- 原始数据条目每次写入 latest.json，Git历史留痕。公开页面优先拉取 raw 当前版本，不依赖机器人提交触发 Pages 重建；若网络回落至缓存，页面显示来源和日期。
- 运行失败不得把旧报价当新报价。首次 GitHub Actions 实际运行需验证 AKShare 来源可访问，GitHub issue 权限与通知设置。
- 终值使用第十年股东现金流5倍，尤其山西/盘江终值贡献较高；少数权益及未来融资路径仍需审查。无自动交易。

原始文档： https://akshare.akfamily.xyz/data/stock/stock_quote.html 和 https://akshare.akfamily.xyz/data/stock/stock_finance.html 。

## 2027-01-02 七家公司扩容
- 共11家公司；新增七家所有研究情景均设置 research_hold（并非管理层失信标记），待真实十年规划兑现、债务合同、维持/扩张Capex、少数权益复核之后才解除。
- 神华01088、中煤01898采用H股港元主口径。按预计归母会计净利润×分红率×20%折现计算股息个人税（神华65%、中煤35%为情景，2027以后不是承诺）。公司FCFE及终值先以人民币计算，税后股权价值以同日报价人民币/港元换算；终值视作出售价格而非分红，不重复扣税。未来税制、汇率及分红率不确定。
- 新增港股双源Sina/Eastmoney及中行公布央行中间价适配器。尚未经生产网络实测；同日FX缺失、双源或交易日历不一致立即冻结，A/H休市差异保守冻结。A股公告继续检查；H股专项公告待补充HKEX交叉核验。
- 新增模型数据来源和逐年明细见 model.json。2026年12月31日参考价格，2027年1月2日初步研究。模型中性情景可复算，悲乐观FCFE仅独立现金流情景；需补齐分项桥接、完整十年审查。
