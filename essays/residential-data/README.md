# 浦东住宅资产地图 · 维护约定

- `villas.json`：原别墅研究的完整数组，保留 PDV-ID、来源、广告价格（万元）、分期口径、容积率及地理参照；价格档分别为 ≤1500万、>1500至3000万、>3000万、待核价。
- `apartments.json`：独立公寓候选数组，PDA-ID 永久不变；仅住宅商品房或待确认产权的候选，不含酒店式商办。观察池不能被视为达标名单。
- 公寓 `observations`：date（原样本日期）、kind（signed/asking）、rent_rmb_month（人民币/月）、area_sqm、rooms、source、note、checked_date、evidence。明确挂牌与平台签约，不把同一房源重复样本计作不同签约，不使用挂牌消失推断出租。样本不同质不得计算趋势；避免补造历史数据。
- `cashflow`：annual_growth（同质净有效签约租金年增长百分数）、vacancy_days（再次出租中位天数）、vacancy_pct、renewal_pct、net_yield_pct。缺失一律 null；未证明连续三年逐年增长、实际空置率≤5%、再次出租间隔中位数≤30天，不得设 status 为“已验证达标”；达标必须另记录证据、统计范围与方法。容积率以公寓地块分期为准，范围冲突使用 far_range，far 设 null。
- geo：有来源才置入地图，系统、精度和来源必填。同项目参照点必须明确标记；未验证填 null。
- `updates.json`：年月日倒序的公开变更记录，type 是 villa 或 apartment。仅有确证数据改变才新增记录；不得覆盖另一产品线。更新前重新获取 main 最新版本，避免并发覆盖；校验 JSON、唯一 ID、数据类型、链接、地理信息和页面加载后提交。禁止公开用户私人住址、财产、现金流、贷款、家庭及私人房源信息。
- 所有内容为公开社区研究，不构成买卖建议。原别墅页面快照独立保存。

- `villa-quality.json`：保留旧地图独立品质标杆筛选及来源；仅潜在判断，不能推定具体房产更好。

- `apartment-quality.json`：独立于现金流达标的居住质量候选，综合（benchmark）、园林/空间（resource）、重点排雷（conditional）；必须附具体优势、反证/待核项和公开来源，不能依据租金或容积率单项自动打标。对照仁恒河滨城公开社区指标，禁止提及私人居住情况。
