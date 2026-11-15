#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 MiYOSMART iQ 文章用的数据图（两栏：眼轴增长 / 屈光度变化）。

数据来源：视频引用的 HOYA 6 个月中期 RCT 数据（APAO 2026, 2 月 5–8 日，香港）
→ 原值来自视频转录，核验情况见 docs/data-checks/miyosmart-iq-video-data-check.md
→ 结论：这是**厂商新闻稿 / 会议报告口径**，非同行评议论文 → 图上标注，避免读者误读为定论。

用法：python3 docs/sources/miyosmart-iq-chart.py
输出：essays/img/miyosmart-iq-review/chart-trial-6m.jpg
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
OUT = REPO / "essays/img/miyosmart-iq-review/chart-trial-6m.jpg"

# 中文字体（这台机装了 Noto Serif CJK）
for p in ["/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc",
          "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"]:
    if Path(p).exists():
        font_manager.fontManager.addfont(p)
plt.rcParams["font.family"] = ["Noto Serif CJK SC", "Noto Serif CJK JP", "DejaVu Serif"]
plt.rcParams["axes.unicode_minus"] = False

GROUPS = ["单光镜片\n（对照组）", "MiYOSMART\n（原版 DIMS）", "MiYOSMART iQ\n（DIMS TED）"]
AXIAL = [0.184, 0.106, 0.015]          # 6 个月眼轴增长 mm（视频：.184 / .106 / .015）
SPH = [-0.25, -0.10, 0.16]            # 6 个月屈光度变化 D（视频：-0.25 / -0.1 / +0.16）
INK = "#1a1a1a"
GREY = "#b8b8b8"
ACCENT = "#d4503a"

fig, axes = plt.subplots(1, 2, figsize=(11, 4.4), dpi=170)
fig.patch.set_facecolor("white")

for ax, vals, title, unit, note in [
    (axes[0], AXIAL, "6 个月眼轴增长（axial elongation）", "mm", "眼轴越短 = 近视进展越少"),
    (axes[1], SPH, "6 个月屈光度变化（spherical equivalent）", "D", "负值 = 近视加深；正值 = 度数变浅"),
]:
    colors = [GREY, "#8a8a8a", ACCENT]
    bars = ax.bar(range(3), vals, color=colors, width=0.58)
    ax.set_title(title, fontsize=12.5, color=INK, pad=12)
    ax.set_xticks(range(3)); ax.set_xticklabels(GROUPS, fontsize=9.5, color=INK)
    ax.set_ylabel(unit, fontsize=10, color="#666")
    ax.axhline(0, color="#999", lw=0.8)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    ax.spines["left"].set_color("#ddd"); ax.spines["bottom"].set_color("#ddd")
    ax.tick_params(colors="#666", labelsize=9)
    rng = max(abs(v) for v in vals)
    for b, v in zip(bars, vals):
        off = (rng * 0.04) if v >= 0 else -(rng * 0.04)
        va = "bottom" if v >= 0 else "top"
        ax.text(b.get_x() + b.get_width() / 2, v + off, f"{v:+.3f}" if v < 0 else f"{v:.3f}",
                ha="center", va=va, fontsize=11, color=INK)
    ax.text(0.5, -0.34, note, transform=ax.transAxes, ha="center", fontsize=9, color="#888")
    ax.set_ylim(min(min(vals) - rng * 0.35, 0), max(vals) + rng * 0.3)

fig.suptitle("MiYOSMART iQ：厂商公布的 6 个月中期数据（n≈200，4–12 岁）",
             fontsize=13.5, color=INK, y=1.0)
fig.text(0.5, -0.06, "口径：HOYA 新闻稿 / APAO 2026 会议报告，尚未同行评议；12 个月数据已于 ARVO 2026 更新（见正文核验表）",
         ha="center", fontsize=8.5, color="#999")
fig.tight_layout()
OUT.parent.mkdir(parents=True, exist_ok=True)
fig.savefig(OUT, format="jpg", facecolor="white", bbox_inches="tight", pil_kwargs={"quality": 90})
print("已生成:", OUT, OUT.stat().st_size, "bytes")
