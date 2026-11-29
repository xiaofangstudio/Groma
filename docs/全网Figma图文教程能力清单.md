# 全网 Figma 图文教程能力清单（Groma 对齐版）

> 整理：2026-11-29 ｜ 口径：只看教程文字与配图里实际出现的界面能力，不按 Figma 外观做皮；能一步闭环的搬进 Groma，已有但手感不一致的改成 Figma 式。B 站视频字幕接口被 robots.txt 拒绝，本清单只采用官方 Help Center、图文博客、教程 PDF 与可读搜索摘要。

## 1 教程样本

| 编号 | 教程 | 链接 | 配图里看到的关键操作 |
| --- | --- | --- | --- |
| T1 | Figma 官方：基础线框与原型 | https://help.figma.com/hc/en-us/articles/13666942319127-Create-a-basic-wireframe-and-prototype | 画板、形状、文本、原型点击 |
| T2 | Figma 官方：设计搜索图标 | https://help.figma.com/hc/en-us/articles/18886645808023-Design-a-search-icon | 24×24 图标框、像素网格、布尔并集 |
| T3 | Figma 官方：可复用图标网格 | https://help.figma.com/hc/en-us/articles/18770195788951-Create-a-reusable-icon-grid | safe/trim 区、组件、批量替换 |
| T4 | Figma 官方：布尔组合 | https://help.figma.com/hc/en-us/articles/31130266267287-FD4B-Combine-shapes-using-boolean-operations | Union/Subtract/Intersect/Exclude、图层嵌套 |
| T5 | Figma 官方：自动布局指南 | https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout | 方向、Gap、Padding、Hug/Fill/Fixed、Min/Max |
| T6 | Figma 官方：测量图层距离 | https://help.figma.com/hc/en-us/articles/360039956974-Measure-distances-between-layers | 按住 Alt 悬停出现红色距离线 |
| T7 | Figma 官方：导出格式与设置 | https://help.figma.com/hc/en-us/articles/13402894554519-Export-formats-and-settings | 1×/2×/3×、PNG/JPG/SVG/PDF、SVG 固定 1× |
| T8 | Figma 官方：导出静态设计 | https://help.figma.com/hc/en-us/articles/360040028114-Export-static-designs-from-Figma | 批量导出、倍率、切片 |
| T9 | Figma 官方：组件属性 | https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties | Boolean/Text/Instance swap/Numeric |
| T10 | Figma 官方：交互按钮组件 | https://help.figma.com/hc/en-us/articles/39712951432343-Design-an-interactive-button-component | 变体、组件属性、左右图标显隐 |
| T11 | Figma 官方：可复用列表组件 | https://help.figma.com/hc/en-us/articles/39989625366423-Create-a-reusable-list-component | 列表项组件、实例覆盖 |
| T12 | Figma 官方：变体 | https://help.figma.com/hc/en-us/articles/360056440594-Create-and-use-variants | 组件集、紫色虚线框、属性值命名 |
| T13 | Designlab Figma 101 | https://designlab.com/figma-101-course/design-the-next-two-app-screens | 新手上手、画板、形状、文本 |
| T14 | 1 Hour Guide | https://1hour.guide/en/tutorials/figma-basics/ | 工具栏、图层、描边 Weight |
| T15 | UNC Figma Tutorial PDF | https://applab.unc.edu/figma-tutorial.pdf | 帧、形状、对齐、导出 |
| T16 | Designmodo 组件属性 | https://designmodo.com/figma-component-properties/ | Boolean 显隐、Text 文案、Instance swap |
| T17 | PixelFine 自动布局 | https://pixelfineconverter.com/blog/figma-auto-layout/ | Hug/Fill/Fixed、Min/Max、嵌套 |
| T18 | PixelFine 批量导出 | https://pixelfineconverter.com/blog/figma-batch-export/ | 多画板导出、倍率 |
| T19 | Pixso 中文导出教程 | https://pixso.cn/designskills/how-does-figam-export-pictures/ | 1×/2×/3×、PNG/SVG |
| T20 | JustFigma 布尔图标 | https://justfigma.com/figma-boolean-operations-for-icons-and-ui-shapes/ | 布尔做图标、圆角、图层树 |
| T21 | JustFigma 现代 Logo | https://justfigma.com/how-to-design-a-modern-logo-using-figma/ | 形状组合、布尔、网格 |
| T22 | Thesovora 新手教程 | https://thesovora.com/articles/figma-tutorial-beginners/ | 画布、图层、组件、原型 |
| T23 | UIGuides 自动布局 | https://www.uiguides.com/guides/how-to-use-auto-layout-in-figma | 自动布局参数、响应式 |
| T24 | CodeChick 自动布局尺寸 | https://codechick.io/tutorials/figma/fig-autolayout-resizing | 三种尺寸模式 |
| T25 | Lenka Studio 响应式组件 | https://lenkastudio.com/blog/how-to-build-figma-auto-layout-system-responsive-components | Fill/Hug、Min/Max、响应式 |
| T26 | Noble Desktop 组件属性/变体 | https://www.nobledesktop.com/learn/figma/component-properties-variants | 属性与变体区别 |
| T27 | MyUXAcademy 新手 | https://myuxacademy.com/blog/figma-for-beginners/ | 基础工具、画板、组件 |

## 2 本轮真正搬进 Groma 的六组

| 教程能力 | 教程证据 | Groma 落点 | 边界 |
| --- | --- | --- | --- |
| 选中对象下方显示 `W × H` | T2、T5 配图 | 选择层绘制深色尺寸徽标，缩放跟随 | 只对单选主对象显示 |
| Alt 悬停测距 | T6 | 红色测量线、端点刻度、距离值；按住 Alt 即时出现 | 单选中 + 悬停另一对象 |
| 像素网格 | T2 | 状态栏“像素”开关；≥600% 叠加 1px 网格，每 8px 加重 | 视图辅助，不进入导出 |
| `Shift+A` / `Shift+Alt+A` | T5、T17 | 开启/移除自动布局；多选先编组 | 与 Figma 快捷键一致 |
| Hug/Fixed 的 Min/Max | T5、T24、T25 | 自动布局四字段，0＝不限制；Hug/Fixed/Grid/Wrap 都收上下界 | 未做独立列宽/跨列 |
| 导出 1×/2×/3× | T7、T8、T18、T19 | 导出面板倍率扩到 3× | SVG/HTML 仍按 1× |
| `Ctrl+Alt+K` 创建组件 | T10、T12 | 快捷键与 Figma 对齐 | 无 |
| Boolean / Text 组件属性 | T9、T10、T16、T26 | 主组件内子层“设为显隐/文本属性”，实例右侧开关/单行输入 | Instance swap / Numeric / Slot 未做 |

## 3 明确仍未搬

- PDF 导出、组件 Instance swap / Numeric / Slot。
- Smart Animate 按图层匹配补间；现有只是淡入 + 缩放。
- 自动布局独立列宽、跨列；Dev Mode、评论、插件市场、AI 文生图。
- FigJam、Slides、Sites 等 Figma 其他产品不塞进主编辑器。

## 4 验收

- `npx vitest run --exclude src/bench/foundation.bench.test.ts`：47 文件 / 327 tests 全绿。
- 真实 EXE 工程 `教程能力验收2.groma`：
  - 像素网格：744%，`120 × 44` 尺寸徽标与红色像素网格同屏。
  - 尺寸约束：Min W 360 / Max W 392 / Min H 120 / Max H 0。
  - 组件属性：实例显示 Boolean 开关与 Text 单行输入，主组件原值不变。
  - 截图：`shots/tutorial2-pixel.png`、`tutorial2-limits.png`、`tutorial2-component-props.png`、`tutorial2-size.png`。
