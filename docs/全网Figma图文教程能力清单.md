> 2026-12-04 第十九批：3 项「库版本 / 变量导入导出 / 命名版本」链路落地——**本机库发布历史与回滚**（每版自动变更摘要（新增/删除/改动层数与层名）、指纹、子树快照，上限 8 条；回滚写回旧快照并生成新版本，摘要「回滚到 vN」；导入与从来源更新剥掉历史）、**变量批量导入导出**（JSON `groma-variables` v1 与 CSV `集合,Mode,变量,类型,值,引用` 双向；同名集合合并、同名变量覆盖保 id、新 Mode 追加、类型冲突与坏值跳过；导入即时刷新绑定、一条历史）、**命名版本与固定**（版本历史命名即固定，`snapshots/labels.json` 存 name/pinned，20 份清理只淘汰未固定版本）。逐条映射、边界与 5 张配图见 `docs/Figma官方教程原样记录-第六批库版本变量与命名版本.md`。真实 EXE 全部断言通过（v2→v3 摘要「结构不变」→回滚 v1 指纹 `62645748→518392515` / 当前 v4；导入主色 `#E24A4A` + 新描边「0 新集合 / 合并 1 集合 / 写入 2 变量」；「上线前基线」落盘）。未做：库级批量发布、人工变更备注、CSV Mode 顺序保真、非 hex 颜色、导入预览、分支合并。
> 2026-12-04 第十八批：3 项「阴影扩散 / 小地图 / 打包导出」链路落地——**投影扩散**与**内阴影扩散**（-256–256，画布走阴影剪影 alpha 的 max/min 滤波，SVG 改 `feMorphology` 链路，CSS/tokens 补第 4 长度）、**画布小地图**（152×100，整页缩排 + 黄框视口，点击/拖动跳转，`Shift+M` 开关，小于视口 1.5 倍自动收起，底图缓存只重贴图）、**ZIP 打包导出**（导出弹窗「打包为 ZIP」，Rust 侧纯 std store ZIP + `预览.html`，包内画板名 + 倍率、重名编号）。逐条映射、边界与 6 张配图见 `docs/Figma官方教程原样记录-第五批扩散小地图与打包.md`。真实 EXE 全部断言通过（扩散 0/26/-14、内阴影 12、小地图点击指纹变化与开关、ZIP 6 文件 + 预览页经 Expand-Archive 校验）。未做：扩散只扩某一侧、HTML drop-shadow 的扩散、ZIP deflate 压缩与子目录、小地图跨页。
> 2026-12-04 第十七批：3 项「蒙版边缘 / 图案填充」链路落地——**蒙版羽化**（右栏「蒙版 → 羽化」0–512，带羽化即由 `clipPath` 改走像素蒙版，`sigma = feather × 0.5 × 缩放`，SVG 输出 `feGaussianBlur` + `mask-type="alpha"`）、**蒙版扩展**（同段「扩展」-512–512，正外扩负内收，alpha 通道可分离 max/min 滤波，SVG 对应 `feMorphology`）、**图案填充**（填充类型 4 类，5 种图案 + 单元 4–512 / 粗细 / 角度 / 前景色 / 底色，画布 tile、SVG `<pattern>`、CSS 渐变近似三路一致）。蒙版面板提示行同步显示「· 羽化 N / 扩展 N」。逐条映射、边界与 7 张配图见 `docs/Figma官方教程原样记录-第四批蒙版与图案.md`。真实 EXE 全部断言通过（羽化 14 柔圆、扩展 22 由 120→约 164、内收 -18 由 140→约 104、四种图案与 `圆点 26px` 行摘要、切网格、单元 26→40、两次撤销回退）。未做：自定义贴图图案、图案仅扩某一侧、羽化后的蒙版描边参与柔化、PDF 拆图案。
> 2026-12-04 第十六批：9 项「选区颜色 / 查找替换 / 实例治理 / 复制为图片」链路落地——**选区颜色面板**（纯色 / 渐变 stop / 描边统计 + 点色块批量改色）、**查找替换文本** `Ctrl+Shift+F`（命中预览、区分大小写、限定所选子树、替换一处 / 全部）、**选中所有相同文本**、**选中所有实例**、**重置全部实例覆盖**、**复制为 SVG**、**复制为 PNG 2x**（桌面端接 Tauri 剪贴板插件）。逐条映射、界面位置与 11 张配图见 `docs/Figma官方教程原样记录-第三批九项.md`。真实 EXE 全部断言通过（`#F2B705 ×4`、改色 4 层、两条复制提示、相同文本 3 层、实例 2 层、重置置灰、查找 4 行替换 4 处）。未做：颜色样式 / 变量替换、正则查找与跨页查找、多选复制、复制倍率选择、切图复制。
> 2026-12-02 第十五批：11 项「选择 / 替换 / 排序 / 改名」链路一次落地——**粘贴并替换** `Ctrl+Shift+R`、**相同描边**、**相同效果**、**相同字体**、**匹配图层**、**反选** `Ctrl+Shift+A`、**选择所有兄弟层**、**选择父级** `Shift+Enter`、**Tab / Shift+Tab 切兄弟层**、**反转图层顺序**、**图层名双击就地改名**。快速操作由 15 项扩到 26 项，图层右键补 4 项。4 个官方来源、逐条映射与 11 张配图见 `docs/Figma官方教程原样记录-第二批十一项.md`。真实 EXE 10 项断言全过（相同描边/效果/字体/匹配图层各 2 层、反选 3 层、兄弟 3 层、父级「小组」、Tab 往返、顺序反转、改名、粘贴替换 X160/Y20 不漂移）。未做：目标 frame 自动居中、近似属性匹配、反选进入画板内部、跨父级反转。
> 2026-12-02 第十四批：10 个教程主题一次落地——**原位粘贴** `Ctrl+Shift+V`、**顺/逆时针 90°** `Shift+R` / `Alt+Shift+R`、**数字键不透明度**（1–9/0，两位连按）、**Alt+眼睛隐藏其他**、**Alt+锁锁定其他**、**选择所有相同填充**、**对齐到像素网格**、**Tidy up**、**选择容器直接子层**、**快速操作面板** `Ctrl+/`（15 项）。10 个独立来源、逐条原文与 10 张配图见 `docs/Figma官方教程原样记录-十项批量.md`。真实 EXE 全部通过（像素 `40.4/120.6/80.5/60.2 → 40/121/81/60`、整理 B=96/C=172、隐藏/锁定各 8 层、子层 9、快速操作 15 项）。未做：粘贴目标 frame 自动居中、任意角度输入、持续像素吸附、二维 Tidy up、按描边/效果/字体匹配、递归选子层、插件命令。
> 2026-12-02 第十三批：官方 `Sample colors with the eyedropper tool` 的**吸管工具**已落地——`I` 切换、悬停预览 HEX、点击套到选中层的纯色填充/描边、空选点击复制到剪贴板，图片与画板背景都可取样。原文与 3 张官方配图见 `docs/Figma官方教程原样记录-吸管工具.md`。未做：Shift 套用颜色样式/变量、Ctrl+Shift+Enter 新建样式、Tab 切颜色模型、跨应用全屏取样。
> 2026-12-02 第十二批：官方 `Resize layers with the scale tool` 的**缩放工具**已落地——`K` 激活、拖四角等比缩放、右栏缩放面板（3×3 方向锚点、0.5/1/2× 预设、倍数输入、W/H 自动跟随）；文字、描边、圆角、虚线、效果与自动布局参数一起缩，锁定层跳过，组件实例只缩本体。原文与 2 张官方配图见 `docs/Figma官方教程原样记录-缩放工具.md`。未做：缩放后逐层约束重排、旋转层按旋转包围盒缩放。
> 2026-12-02 第十一批：官方 `Create and manage prototype flows` 的**流程起点**已落地——顶层画板右栏勾选「流程起点」、填写流程描述；画板标签前出品牌黄播放三角；演示侧栏按显式起点列出全部流程并显示描述，没勾选时仍按连线自动推断。顺带修掉演示侧栏切流程后标题/描述不跟随的问题。原文与 2 张官方配图见 `docs/Figma官方教程原样记录-流程起点.md`。未做：拖拽流程名移动起点、连线自动建起点。
> 2026-12-02 第十批：上一批遗留全部收口，并新增官方 `Set small and big nudge values`。**旋转原点** `Alt+R` 拖目标点（四种导出与布尔一起跟随）、**Match (optional)** 正则筛层、**双击画板名就地改名**、**单个属性复制**（右栏属性标题聚焦 + `Ctrl+C` / `Ctrl+V`）、**微调步长**（默认 1/10，可改并持久化）。逐条原文见 `docs/Figma官方教程原样记录-旋转与翻转.md`、`-重命名与样式.md`、`-微调步长.md`。本批没有遗留作业。
# 全网 Figma 图文教程能力清单（Groma 对齐版）

> 2026-12-01 第九批：官方 `Rename Layers` 与 `Copy and paste properties` 已落地——`Ctrl+R` / 右键批量改名（`{name}`、`{n}`、`{N}` + 起始序号 + 预览），`Ctrl+Alt+C` / `Ctrl+Alt+V` 跨层复制填充/描边/效果/混合/不透明度/圆角。逐条原文与 2 张官方配图见 `docs/Figma官方教程原样记录-重命名与样式.md`。未做：`Match (optional)` 正则、双击就地改名、单个属性复制。

> 2026-12-01 第八批：官方同篇 **Equations** 已落地——右栏数字字段支持 `+10` / `*2` / `^2` / `(x/2)+6` / `Mixed+100`，`x` 与 `Mixed` 表示当前值，失焦或回车结算。逐条原文见 `docs/Figma官方教程原样记录-旋转与翻转.md` 的 Equations 段。未做：多选 `Mixed` 占位与批量加减。

> 2026-12-01 第七批：官方 `Adjust alignment, rotation, position, and dimensions` 的**旋转与翻转**已落地——拖手旋转改为整度、`Shift` 走 10° 档（图里画的是框外拖手 + Shift 吸附，官方为 15°，按用户要求改 10°）；新增**水平/垂直翻转**（右键菜单 + `Shift H` / `Shift V`，绕自身中心镜像，可与旋转叠加，Canvas/SVG/HTML/CSS 四处导出一致）。逐条原文与 3 张官方配图见 `docs/Figma官方教程原样记录-旋转与翻转.md`。未做：旋转原点 `Alt R` 拖目标点。

> 2026-12-04 第七批（网页导出与设备边框）：Figma 的**设备预览 / 导出套设备壳**已落地——导出弹窗 PNG/JPG/HTML 可选 8 格边框（无边框 + 手机/手机·打孔/平板/笔记本/显示器/电视/手表，自绘矢量、屏幕洞真挖空、按宽高比推荐），HTML 变设备预览页（纸感舞台 + 投影 + 「无边框 / 全屏」切换，点屏幕或 `F` 切换、`Esc` 退出），PNG/JPG 走位图合成（PNG 透明 / JPG 纸底）。逐条原文与 5 张配图见 `docs/Figma官方教程原样记录-第七批网页导出与设备边框.md`。

> 2026-12-01 第六批：官方 `Create interactive components with variants` 的**互动组件（Change to）**已落地——原型动作新增「切换变体」，实例按 hover / click / press 自动切到同变体集的其它变体，演示期间记住状态；同时修掉选中框顶部“天线式”旋转手柄，改成 Figma 式框外四角旋转。逐条原文与 5 张官方配图见 `docs/Figma官方教程原样记录-互动组件.md`。

> 2026-12-01 第五批：官方 `Create overlays in your prototypes` 的**浮层（overlay）**已落地——Open / Swap / Close overlay 三个动作、七种位置 + 手动偏移、点击外部关闭、背后遮罩（无/变暗/模糊 + 强度）、浮层内的热区与栈式关闭。逐条原文与 4 张官方配图见 `docs/Figma官方教程原样记录-原型浮层.md`。

> 2026-12-01 第四批：官方 `Play your prototypes` 的**演示视图（Present）与内联预览（Preview）**已落地——内联预览浮层、演示视图（流程栏/计数/设备/重新开始）、选项菜单（推荐缩放 + 其他缩放 + 高级设置 + 隐藏界面）、设备菜单（8 档设备 + 3 档设备缩放 + 设备框）、键盘翻页与热点提示。逐条原文与 9 张官方配图见 `docs/Figma官方教程原样记录-演示视图与预览.md`。

> 2026-12-01 第三批：官方 `Explore text properties` 的 **Type settings 全量选项**已落地——两端对齐、垂直对齐、下划线/删除线、字母大小写四档、悬挂标点、悬挂列表、首行缩进、列表间距、垂直裁剪，并顺手把列表编号改成按段落计数。逐条原文与 4 张官方配图见 `docs/Figma官方教程原样记录-文本面板全量选项.md`。

> 2026-11-30 第二批：官方教程的滚动/Overflow/Fixed/Sticky、自动布局 Ignore auto layout、文本 Truncate/Max lines/Wrap style 已落地，逐条原文与 15 张配图见 `docs/Figma官方教程原样记录-滚动与排版.md`。本清单第 5 节是这一批的映射与边界。

> 整理：2026-11-29 ｜ 口径：只看教程文字与配图里实际出现的界面能力，不按 Figma 外观做皮；能一步闭环的搬进 Groma，已有但手感不一致的改成 Figma 式。B 站视频字幕接口被 robots.txt 拒绝，本清单只采用官方 Help Center、图文博客、教程 PDF 与可读搜索摘要。

## 0 第十批十项（2026-12-02）

| # | 能力 | 教程来源 |
| --- | --- | --- |
| 01 | 粘贴到原位 | https://help.figma.com/hc/en-us/articles/4409078832791-Copy-and-paste-objects |
| 02 | 顺/逆时针旋转 90° | https://help.figma.com/hc/en-us/articles/360039956914-Adjust-alignment-rotation-position-and-dimensions |
| 03 | 数字键不透明度 | https://webdesign.tutsplus.com/tutorials/essential-figma-shortcuts--cms-35478 |
| 04 | Alt+眼睛隐藏其他 | https://help.figma.com/hc/en-us/articles/360041112614-Toggle-visibility-to-hide-layers |
| 05 | Alt+锁锁定其他 | https://help.figma.com/hc/en-us/articles/360041596573 |
| 06 | 选择所有相同填充 | https://help.figma.com/hc/en-us/articles/23570416033943-Use-the-actions-menu-in-Figma-Design |
| 07 | 对齐到像素网格 | https://help.figma.com/hc/en-us/articles/360041065034-Adjust-your-zoom-and-view-options |
| 08 | Tidy up 整理所选图层 | https://help.figma.com/hc/en-us/articles/360040450233-Arrange-layers-with-Smart-selection |
| 09 | 快速操作面板 | https://help.figma.com/hc/en-us/articles/360040328653-Use-shortcuts-and-quick-actions |
| 10 | 选择容器直接子层 | https://help.figma.com/hc/en-us/articles/360040449873-Select-layers-and-objects |

逐条原文要点、Groma 入口、真实 EXE 数据与配图见 `docs/Figma官方教程原样记录-十项批量.md`。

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
| T28 | Figma 官方：原型滚动与溢出 | https://help.figma.com/hc/en-us/articles/360039818734-Prototype-scroll-and-overflow-behavior | Overflow 四档、Scroll position 三档、Fixed/Sticky、Preserve/Reset |
| T29 | Figma 官方：自动布局属性 | https://help.figma.com/hc/en-us/articles/360040451373-Explore-auto-layout-properties | Ignore auto layout（旧称 absolute position）、约束例外 |
| T30 | Figma 官方：文本属性 | https://help.figma.com/hc/en-us/articles/360039956634-Explore-text-properties | Truncate text、Max lines、Wrap style 三档 |
| T31 | 同上（Type settings 面板配图） | https://help.figma.com/hc/en-us/articles/360039956634-Explore-text-properties | 第四档两端对齐、垂直三档、Decoration、Case 四档、Vertical trim、Hanging punctuation/lists、Paragraph indent、Numbers、Variable |
| T32 | Figma 官方：播放原型 | https://help.figma.com/hc/en-us/articles/360040318013-Play-your-prototypes | Preview 内联预览、Present 演示视图、Presentation view layout、Options menu、两种缩放、Frame ordering and navigation、Hide UI |
| T33 | Figma 官方：原型浮层 | https://help.figma.com/hc/en-us/articles/360039818254-Create-overlays-in-your-prototypes | Open/Swap/Close overlay、七种位置 + 手动、点击外部关闭、背后遮罩、浮层动画 |
| T34 | Figma 官方：互动组件 | https://help.figma.com/hc/en-us/articles/360061175334-Create-interactive-components-with-variants | Change to、变体交互随实例带入、Interactions / Variant interactions 分区、状态记忆 |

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

## 5 第二批：官方滚动 / 绝对定位 / 文本排版（2026-11-30）

原文逐条记录与 15 张官方配图：`docs/Figma官方教程原样记录-滚动与排版.md`；配图目录 `docs/tutorial-assets/figma-2026-11-30/`。

| 教程能力 | 教程证据 | Groma 落点 | 边界 |
| --- | --- | --- | --- |
| 内容超出画板才能滚 | T28 A3 | 滚动画板按内容外沿生成扩展底图，并夹取滚轮 | 只对 Frame |
| Clip content | T28 A4 | 画板右栏“裁剪超出画板” | 与 overflow 分开 |
| Overflow 四档 | T28 A5–A6 | 画板“滚动：无 / 垂直 / 水平 / 双向” | 只对画板生效 |
| Scroll position 三档 | T28 A7–A8 | 子层“滚动位置：随父层 / 固定 / 吸顶” | 每层只能一种 |
| Fixed | T28 A9 | 从底图剔除后透明贴回，始终原位；覆盖层置于最上 | 自动布局内必须先“忽略自动布局” |
| Sticky | T28 A10 | 先随滚，到顶停住；嵌套时按直接父层上下界停靠/离开 | 只支持纵向滚动 |
| Fixed/Scrolls 视觉分组 | T28 A9 配图 | 未做 Layers 分组，仅检查器标注 | 不假装有 |
| Preserve / Reset scroll | T28 A11 | 原型连接“保持滚动位置”；播放器按画板记忆滚动，返回也恢复 | 只覆盖滚动位置，不含交互组件/视频状态 |
| Ignore auto layout | T29 | 自动布局子层复选框；退出流、保留 x/y、父 Hug 不计、画布可拖 | 旧名 absolute position |
| Truncate text | T30 C2 | 文本“截断文本”，超出最多行补 `…` | 固定宽度才按宽折行 |
| Max lines | T30 C3 | 文本“最多行”1–100 | 未接 max height 互斥 |
| Wrap style 三档 | T30 C4 | 文本“换行：自动 / 均衡 / 末行避孤” | 整层级；单行/Auto width 不生效 |
| 两端对齐 | T31 Basics 配图第四档 | 对齐按钮第四枚，Canvas 按空格/逐字摊开，SVG `textLength` | 末行不参与 |
| 垂直对齐三档 | T31 Typography 第 8 项 | 文本面板第二排“顶部/垂直居中/底部” | 只在文本框高度内计算 |
| Decoration | T31 Basics | 同排“下划线 / 删除线”按钮 | 不做 `›` 里更多装饰 |
| Letter case 四档 | T31 Basics / Details | “大小写：原始/全大写/全小写/首字母大写/小型大写” | 小型大写按 0.85 倍近似 |
| Vertical trim | T31 Basics | “垂直裁剪”开关，文本上移并收紧 Auto height | 按字号比例近似，非字体度量 |
| Hanging punctuation | T31 Details | “悬挂标点”开关，行首标点左移一个字符宽 | 只认常见中英引号/括号 |
| Hanging lists | T31 Details | “悬挂列表”开关，序号画到框外，裁剪区外扩 | 与首行缩进叠加时前缀继续外挂 |
| Paragraph indent | T31 Details | “首行缩进”数字，只收窄段落第一行 | 上限 500，且不超过框宽 60% |
| List spacing | T31 Details 之外的面板项 | “列表间距”数字，仅列表样式生效并计入 Auto height | 不作用于无列表文本 |
| Numbers / OpenType / Variable | T31 Details / Variable 配图 | 未做 | 需要字体特性与文本选区，Canvas 无对应能力，不做假开关 |

验收：

- `npx tsc --noEmit` 通过；全量 49 文件 / 342 tests 全绿。
- 真实 EXE `教程三组验收.groma`：绝对定位 X=236/Y=18 且勾选；截断标题“换行=均衡、截断=开、最多行=2”，第二行末省略号；390×700 滚动画板下滚 700 后 Sticky 到顶、Fixed 底栏不动。
- 截图：`shots/tutorial3-absolute.png`、`tutorial3-text.png`、`tutorial3-scroll-settings.png`、`tutorial3-sticky-setting.png`、`tutorial3-scroll-before.png`、`tutorial3-scroll-after.png`。

第三批（2026-12-01，T31）：

- `npx tsc --noEmit` 通过；全量 49 文件 / 347 tests 全绿（textLayout 7 项、schema 30 项）。
- 真实 EXE `教程三组验收.groma`：悬挂样例“悬挂标点/悬挂列表=开、首行缩进=24、列表间距=10、段距=6”；大写标题“大小写=upper、下划线=开、画布全大写带下划线”；两端对齐按钮 `aria-pressed=true`；垂直居中样例“垂直居中=开、垂直裁剪=开”，文字落在 96 高框的垂直中线上。
- 截图：`shots/tutorial3-type-indent.png`、`tutorial3-type-case.png`、`tutorial3-type-vertical.png`、`tutorial3-final.png`。
## 6 第四批：演示视图与内联预览（2026-12-01）

原文逐条记录与 9 张官方配图：`docs/Figma官方教程原样记录-演示视图与预览.md`；配图目录 `docs/tutorial-assets/figma-2026-12-01-preview/`。

| 教程能力 | 教程证据 | Groma 落点 | 边界 |
| --- | --- | --- | --- |
| 顶栏 Preview / Present 两个入口 | T32 配图 figma-20 | 顶栏「演示」拆分按钮：主按钮进演示视图，箭头菜单给「演示（Ctrl+Alt+Enter）」「预览（Shift+Space）」 | 无 |
| 内联预览浮层 | T32 Inline preview | `Shift+Space` 打开画布浮层，带工具条与可拖拽缩放 | 不跟随画布点选以外的自动跳转 |
| 内联溢出菜单 | T32 配图 figma-23 | 缩放菜单五项：适应宽度、响应式、跟随原型、窗口缩到 100%、重置宽高比 | 响应式只铺满区域不重排 |
| 演示视图顶栏 | T32 配图 figma-24/25 | 返回、流程侧栏、批注、流程名、分享、选项、全屏 | 分享/批注禁用并注明原因 |
| 演示视图底部 | T32 配图 figma-26 | ‹ 计数 n / 总数 ›、设备下拉、重新开始 R | 无 |
| 选项菜单分组 | T32 配图 figma-27 | 推荐组（实际尺寸 100%、响应式 Z）+ 其他缩放组（适应宽度、适应宽高、填满屏幕）+ 高级设置▸ + 隐藏界面 Ctrl\ | 离线可用/辅助功能禁用 |
| 设备与设备缩放 | T32 配图 figma-28 | 8 档设备（官方分辨率）+ 适应屏幕 / 放大到填满 / 设备 100% + 显示设备框 | 设备选择不写回工程 |
| Frame ordering and navigation | T32 正文 | 顶层面板按 x 再 y 排序；← → Space N 翻页；R 回流程起点 | 无历史栈，只按顺序 |
| Hide UI | T32 Options menu | Ctrl+\ 隐藏顶栏与底栏，出现恢复提示，Esc 恢复 | 不改 URL |
| 点击时显示提示 | T32 Options menu | 热区蓝色描边 + 脉冲 900ms | 无 |

同批顺带修复（用户插话）：

- 布尔运算结果外观改为继承**最上层源**的填充/描边/不透明度，布尔组插入**最上层源**的层级位置（此前取最底层，表现为“只显示下面的那个颜色”，且层级可能落到其它图层后面）。几何基准仍是底层源，差集语义保持“底层减上层”。
- 验收：`布尔验收.groma` 两矩形并集整体为顶层深色 `#1F2937`，层树 `布尔测试板 → 圆形 C`、`并集 1`。

第四批（2026-12-01，T32）验收：

- `npx tsc --noEmit` 通过；全量 50 文件 / 359 tests 全绿（presentation 11 项、boolean 11 项）。
- 真实 EXE `演示视图验收.groma`：流程列表 `["欢迎页"]`、计数 `1 / 3`、选项 7 项、高级 4 项、设备 12 项、Z 改变舞台宽度、→ 到 `2 / 3`、R 回 `1 / 3`、Ctrl+\ 隐藏与 Esc 恢复、点击提示出现 1 个热区、`Shift+Space` 内联预览溢出菜单 5 项，全部通过。
- 截图：`shots/present-view.png`、`present-options.png`、`present-advanced.png`、`present-device.png`、`present-device-mac.png`、`present-next.png`、`present-bare.png`、`present-hints.png`、`preview-inline.png`、`preview-more.png`、`present-final.png`、`boolean-after.png`。


## 7 第五批：原型浮层（2026-12-01）

原文逐条记录与 4 张官方配图：`docs/Figma官方教程原样记录-原型浮层.md`；配图目录 `docs/tutorial-assets/figma-2026-12-01-overlay/`。

| 教程能力 | 教程证据 | Groma 落点 | 边界 |
| --- | --- | --- | --- |
| 连接动作五类 | T33 Overlay actions + Prototype actions | 右栏「动作」：导航到 / 打开浮层 / 交换浮层 / 关闭浮层 / 返回 | 无 |
| 设置落在浮层画板本身 | T33 Edit or delete an overlay | `SceneNode.overlay` 挂在浮层画板上，任何指向它的连接复用同一套设置 | 画布不画浮层角标 |
| 位置七预设 + 手动 | T33 配图 figma-31 | 左上/顶部居中/右上/居中/左下/底部居中/右下/手动 X·Y | 不用图标按钮切换 |
| Close when clicking outside | T33 配图 figma-31 | 「点击浮层外部关闭」勾选，点遮罩关闭栈顶 | 无 |
| Add background behind overlay | T33 配图 figma-31 | 背后遮罩三档（无/变暗/模糊）+ 不透明度百分比 | 只支持黑色遮罩 |
| 浮层动画 | T33 配图 figma-32 | 出现时 180ms 淡入上移；转场沿用瞬时/溶解/滑动/智能动画与时长 | 不接 Push / Move in 的逐层补间 |
| Swap overlay 沿用原设置 | T33 Swap between overlays | 交换时保留位置与遮罩，只换内容；新画板自己的设置不生效 | 不进历史 |
| Close overlay | T33 旁证 Prototype actions | 「关闭浮层」清空栈；Esc 先关浮层再退演示 | 无 |

第五批（2026-12-01，T33）验收：

- `npx tsc --noEmit` 通过；全量 51 文件 / 369 tests 全绿（overlay 10 项）。
- 真实 EXE `浮层验收.groma`：浮层 300×220 居中（相对 0.115/0.359/0.769/0.282）、遮罩 0.45；交换为 300×180、遮罩 `blur(6px)` 0.2；关闭/点外部/Esc 后浮层均归零且不退出演示；检查器出现「浮层」组（动作 navigate、位置 center、遮罩 dim）。
- 截图：`shots/overlay-menu.png`、`overlay-swap.png`、`overlay-inspector.png`、`overlay-final.png`。

同批 UI 修整：演示视图与内联预览外壳由深色改为家族化浅色（纸感白 + 黄色品牌色），所有菜单、设备框、流程栏同步换色；`present-*` / `preview-*` 截图已重截。

## 8 第六批：互动组件（2026-12-01）

| 教程能力 | Groma 落点 | 边界 |
| --- | --- | --- |
| Change to 动作 | 右栏原型「动作」下拉新增「切换变体」；目标下拉在实例内时列出同变体集其它变体 | 目标必须是同一变体集 |
| 变体交互随实例带入 | 实例根 `prototype` 切变体后保留（命令层补 prototype 继承） | 单层实例；嵌套父级变体切换留后续 |
| hover / click / press | 沿用既有三触发方式 | 同触发方式的优先级规则未做 |
| 演示自动切换 | 播放器维护本次演示的变体状态，`switch-variant` 重物化实例子树并重绘画面与热区 | 瞬时切换，不接 Smart Animate |
| 状态记忆 | 演示期间记住实例当前变体，翻页回来仍在；换工程或改文档清空 | 未做跨实例共享与 Reset 开关 |

验收：`互动组件验收.groma`（`tools/make-interactive-fixture.mjs`）+ `tools/cdp-interactive-audit.mjs`：热区标题含「切换到 状态=悬停」，指针移入后 `.proto-frame[data-variant-swap]` 出现 `btn-inst:btn-hover`，画面从黄底“悬停切换”变黑底“已悬停”。单测 `src/core/interactive.test.ts`。

同批 UI 修整：删掉选中框顶部天线式旋转手柄与牵引虚线，旋转改为 Figma 式框外四角（6–26px 环带 + 弯曲双箭头光标）；八个缩放手柄统一 8×8 白底墨边方块；裁剪框手柄同步改白底墨边。
