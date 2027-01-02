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
