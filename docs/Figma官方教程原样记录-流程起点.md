# Figma 官方教程原样记录：流程起点（Flow starting point）

- 原文页：`https://help.figma.com/hc/en-us/articles/360039823894-Create-and-manage-prototype-flows`
- 抓取时间：2026-12-02
- 配图：`docs/tutorial-assets/figma-2026-12-02-flow/figma-43-flow-start-sidebar.jpg`、`figma-44-flow-badge.jpg`

## 原文要点

> ### Flow starting points
>
> A flow starting point is where the flow begins. Flow starting points are set on top-level frames.
>
> When you add a connection between two frames with no existing connections, Figma will create a starting point on the top-level frame where the connection started. Flow starting points are shown on the canvas with a blue preview icon and the flow name.
>
> A frame can only have one flow starting point.
>
> You can also manually create a flow starting point.
>
> 1. Select the starting frame.
> 2. Select the Prototype tab from the right sidebar.
> 3. Click the plus sign in the Flow starting point section.
>
> To see all flow starting points on the current page:
>
> 1. Deselect any objects by clicking an empty part of the canvas.
> 2. Select the Prototype tab from the right sidebar.
> 3. From the Flows section, view a list of all flow starting points.
> 4. Hover over a flow name and click Select frame to navigate to the frame where the starting point is located.

## Groma 落地

- 数据：顶层画板新增 `flowStart?: boolean` 与 `flowDescription?: string`，写入 `SceneNode` 并进 schema 校验；描述只能依附已勾选的起点，取消勾选时一并清除。
- 入口：选中顶层画板 → 右栏「原型」区 → 勾选「流程起点」，下方出现「流程描述（可选）」输入框，Enter 或失焦保存（`src/ui/RightPanel.tsx`、`src/state/editor.ts` 的 `setFlowStart`）。
- 画布标识：勾选后画板标签左侧出现品牌黄播放三角 + 画板名，对应 Figma 的蓝色预览图标与流程名（`src/render/draw.ts`）。
- 演示：`presentationFlows()` 优先取显式起点，按文档顺序列出全部流程并带出描述；没有显式起点时保留原来的「有连线且不被指向」自动推断，再退回当前页首屏（`src/core/presentation.ts`）。
- 修复：演示侧栏切换流程后，顶部流程名、描述、勾选态改为跟随当前画板所在流程，不再固定在打开演示时选中的起点（`src/ui/PrototypePlayer.tsx`）。

## 验收

真实 EXE（`tools/cdp-flow-audit.mjs`，工程 `演示视图验收.groma`）：

1. 选中「欢迎页」勾选流程起点、描述填「注册主流程」；
2. 选中「列表页」勾选、描述填「浏览流程」；
3. 画布两块画板标签前均出现黄色播放三角；
4. 打开演示，侧栏列出「欢迎页 / 列表页」，选中欢迎页描述为「注册主流程」，切到列表页描述为「浏览流程」。

截图 `shots/flow-start.png`、`shots/flow-canvas.png`、`shots/flow-present.png`、`shots/flow-present-list.png`。

## 差异

| 项 | Figma | Groma |
| --- | --- | --- |
| 创建方式 | 首次连线自动创建，或在原型面板点加号 | 原型区勾选「流程起点」；未勾选时按连线自动推断 |
| 起点数量 | 一个顶层画板一个起点 | 同 |
| 流程名 | 默认画板名，可改 | 取画板名 |
| 流程描述 | 支持 | 支持，随工程保存 |
| 画布标识 | 蓝色预览图标 + 流程名 | 品牌黄播放三角 + 画板名 |
| 流程列表 | 空选后在原型面板查看 | 演示视图侧栏列出全部流程，可点击切换 |
