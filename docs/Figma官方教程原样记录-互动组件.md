# Figma 官方教程原样记录：互动组件（Interactive components）

> 抓取日期：2026-12-01 ｜ 原文：<https://help.figma.com/hc/en-us/articles/360061175334-Create-interactive-components-with-variants>（另有旁证 `.../360056440594-Create-and-use-variants`、`.../360040035874-Prototype-actions`）。
> 配图原样落盘：`docs/tutorial-assets/figma-2026-12-01-interactive/`（figma-33…37，共 5 张）。

## 1 可用范围（原文）

- Supported on any team or plan.
- Anyone with can edit access can create interactive components.
- Anyone with can edit access to the file can publish components to a library.

## 2 概念（原文要点）

> Interactive components allow you to create prototype interactions between variants in a component set. Any time you add an instance to your designs, those interactions are set up and ready to go.

- 自动在变体之间切换，比如按钮从 hover 到 pressed 状态。
- 在组件层面设默认交互，减少搭原型时的猜。
- 减少搭勾选框、开关一类输入控件所需的画板与连线数量。

原文对比：没有互动组件时，五个勾选框要复制 32 个画板、连 160 条线；有互动组件后只放一个实例，变体交互随组件带入。

![没有互动组件时的连线](tutorial-assets/figma-2026-12-01-interactive/figma-33-before-variant-interactions.jpg)

![有互动组件时只有一个实例](tutorial-assets/figma-2026-12-01-interactive/figma-34-with-variant-interactions.jpg)

## 3 创建变体交互（原文步骤）

1. Navigate to the **Prototype** tab of the right sidebar.
2. 从画板选框上的连接点拖到目标变体；或在 Prototype 面板的 **Interactions** 区点连接点，把动作设为 **Change to**，再在下拉里选目标变体。
3. 连好后在 Interaction 面板调触发方式与动作。

> Interactive components introduces a new prototype action: **Change to**.

![Change to 动作](tutorial-assets/figma-2026-12-01-interactive/figma-35-change-to-action.jpg)

嵌套实例也能用 Change to 改外层组件的变体：下图里 Expandable 变体集内嵌了一个实例，交互放在嵌套实例上，把父组件从 Collapsed 切到 Expanded。

![嵌套实例的 Change to](tutorial-assets/figma-2026-12-01-interactive/figma-36-nested-instance-change-to.jpg)

## 4 使用与叠加（原文要点）

- 像普通组件一样放实例，实例自带交互。
- 提示：会沿用既有覆盖规则保留默认变体的覆盖（例如按钮文案、图标替换）。
- 其它变体上的覆盖，在演示视图里不会体现。
- 可以叠加普通交互：同一种触发方式时，原型交互优先、变体交互被忽略；不同触发方式时两者都播（hover 切变体 + click 跳转可以共存）。
- Prototype 面板里 **Interactions** 与 **Variant interactions** 分区展示。

![Interactions 与 Variant interactions 分区](tutorial-assets/figma-2026-12-01-interactive/figma-37-interactions-panel.jpg)

## 5 状态管理（原文要点）

- **State memorization**：记住上次切到的变体；离开再回到该画板仍是那个状态。
- **State sharing**：同款互动组件之间共享已交互过的状态。
- 不想要跨画板状态，可在 Interaction details 里关掉 **Reset component state**。
- 也可与 variables 一起用（原文只留入口，未展开）。

## 6 落进 Groma 的映射

| 教程能力 | Groma 落点 | 边界 |
| --- | --- | --- |
| Change to 动作 | 原型动作下拉新增「切换变体」；选中层在变体实例里时，目标下拉列出同变体集的其它变体 | 目标必须是同一变体集里的变体 |
| 变体交互随实例带入 | 实例根上的 `prototype` 在切变体后保留（命令层补 `prototype` 继承） | 只做单层实例；嵌套实例的父级变体切换留到后续 |
| hover / click / press 触发 | 沿用既有三种触发；hover 在指针进入热区时触发 | 同触发方式的优先级规则未做（Groma 每个热区只挂一条连接） |
| 演示时自动切换 | 播放器维护本次演示的变体状态，`switch-variant` 重物化实例子树后重绘画面与热区 | 切换是瞬时；不接 Smart Animate 逐层补间 |
| 状态记忆 | 演示期间记住实例当前变体，翻页回来仍在；换工程或改文档即清空 | 未做「同款组件跨实例共享状态」与 Reset 开关 |
| 分隔 Interactions / Variant interactions | 右栏原型区提示「互动组件：演示时按触发方式把当前实例切到目标变体」 | 未做独立分区标题 |

## 7 验收

- 工程：`C:\Users\ASUS\Documents\Groma\互动组件验收.groma`（`tools/make-interactive-fixture.mjs` 生成；变体集 状态=默认/状态=悬停，主页放实例，默认变体自带 hover → 切换变体）。
- 审计：`tools/cdp-interactive-audit.mjs`。检查演示视图热区标题含「切换到 状态=悬停」，指针移入后 `.proto-frame[data-variant-swap]` 出现 `btn-inst:btn-hover`，画面由黄底“悬停切换”变成黑底“已悬停”。
- 单测：`src/core/interactive.test.ts`（工程校验通过 + 热区生成、`switch-variant` 换变体后 `componentOf` 与 `prototype` 都在）。

## 8 本批同时修掉的手柄问题

- 去掉选中框顶部“天线式”圆形旋转手柄和虚线牵引线（它贴着顶边、观感像和框平行）。
- 旋转改为 Figma 式：框外四角 6–26px 环带内命中旋转，光标换成弯曲双箭头；不额外画常驻手柄。
- 八个缩放手柄统一 8×8 白底墨边方块；左上圆角手柄改墨环；裁剪框手柄同样改为白底墨边，和选框一致。
