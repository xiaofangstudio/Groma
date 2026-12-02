# Figma 官方教程原样记录：缩放工具（Scale tool）

- 原文页：`https://help.figma.com/hc/en-us/articles/360040451453-Resize-layers-with-the-scale-tool`
- 抓取时间：2026-12-02
- 配图：`docs/tutorial-assets/figma-2026-12-02-scale/figma-46-scale-menu.jpg`、`figma-47-scale-panel.jpg`

## 原文要点

> Users with edit access to a Figma design file can resize objects with the scale tool.
>
> Use the scale tool to proportionally resize layers and objects. This tool preserves aspect ratios and ignores constraints of any nested layers in order to scale them proportionally. Any blurs or strokes will scale as well.
>
> You can scale any object, with the exception of locked layers and layers nested inside a component instance.
>
> To resize an object using the scale tool:
>
> 1. Activate the scale tool by pressing K, or by clicking in the toolbar and selecting Scale.
> 2. Select an object.
> 3. Scale the object by doing one of the following:
>    - Click and drag: Hover over the object's bounding box to make the cursor appear. Then, click-and-drag to resize.
>    - Scale multiplier: Use the scale multiplier, in the Scale panel of the right sidebar. Open the dropdown to select a multiplier, or type a multiplier in the text field and press Enter / Return to apply.
>    - Dimensions fields: Use either the width or height fields, in the Scale panel of the right sidebar. Type a number in either field and press Enter / Return to apply. The other dimension field will automatically update.
>
> Set scale direction
>
> The anchor box in the scale panel allows you to set which direction an object scales when using the scale multiplier or dimension fields.
>
> You use the anchor box to set the object's anchor point, which tells Figma which side of the object to stay put. Once you scale your object, it scales in the opposite direction of the anchor point.
>
> For example, if the anchor point is set to center, the object's center stays put and resizes in all directions. If you set the anchor point to the top-left, an object will resize down and to the right.
>
> To change an object's scale direction:
>
> 1. Activate the scale tool K.
> 2. Select the object.
> 3. Click on one of the anchor points in the anchor box.
> 4. Use the scale multiplier or dimension fields to scale the object.

## Groma 落地

- 算法：新增 `src/core/scale.ts`。`scaleSelectionPatches()` 只取选区顶层节点（父子同选不重复缩），根节点按世界锚点换算到父级局部坐标后缩放位置，子树按父级局部坐标整体乘倍数并递归；`stylePatch()` 同步缩放宽度、高度、圆角（含四角独立）、描边粗细与虚线、效果偏移与模糊、字号/字距/行高/段距/首行缩进/列表间距，以及自动布局的间距、四边内边距、独立列宽、Min/Max 宽高。
- 约束与例外：完全忽略嵌套层约束（与官方一致）；锁定层跳过；遇到组件实例（`componentOf`）只缩实例本体，不再进入内部图层。
- 工具与入口：`Tool` 联合类型新增 `scale`；按 `K` 切缩放工具，`Shift+K` 仍是切片工具；顶栏「移动、抓手与缩放」组新增「缩放工具 K」，按钮图标随当前工具切换。
- 画布：`src/ui/CanvasView.tsx` 在缩放工具下画品牌黄虚线包围盒、四角 8px 白底墨边手柄、底部 `W × H` 尺寸标签；拖角沿对角线投影换算倍数（夹取 0.01–100），锚点取对角固定；拖拽时显示虚线预览框与 `×倍数` 标签；光标按角切 `nwse-resize` / `nesw-resize`。
- 右栏：新增 `ScaleInspector`（`src/ui/RightPanel.tsx`），缩放工具下选中即显示：3×3 方向锚点、`0.5× / 1× / 2×` 预设、倍数输入（回车或失焦结算）、W/H 字段（另一维按原比例自动跟随）；所有入口共用同一锚点。
- 历史：`editor.scaleSelection(factor, anchor?)` 走 `patchItems` + `liveSyncMasters`，有同步组件时记文档历史，否则单条 batch 历史，一次撤销。

## 验收

真实 EXE（`tools/cdp-scale-audit.mjs`，工程 `缩放验收.groma`，由 `tools/make-scale-fixture.mjs` 生成：画板 400×300，内含 200×120 圆角 24 的卡片与字号 20 的标题）：

1. 选中画板按 `K`：右栏出现「缩放」面板，画布出现虚线框、四角手柄与 `400 × 300` 标签；
2. 从右下角拖到 2×：画板变 800×600，右栏 W/H 同步 800/600；
3. 选中圆角卡：圆角 48（24×2），描边视觉同步变粗；
4. 选中标题：字号 40（20×2），W/H 480×96；
5. 方向锚点选「左上」再按 `0.5×`：卡片 X/Y 保持 80/80，尺寸 200×120，圆角 24，证明锚点固定在左上；撤销后恢复。

截图 `shots/scale-before.png`、`shots/scale-after.png`、`shots/scale-card.png`、`shots/scale-anchor.png`、`shots/scale-text.png`。

## 差异

| 项 | Figma | Groma |
| --- | --- | --- |
| 快捷键 | `K` | `K`；`Shift+K` 保留切片 |
| 拖拽缩放 | 悬停包围盒后拖动 | 四角手柄拖动，锚点自动取对角 |
| 倍数 | 下拉或输入回车 | 预设 0.5/1/2× + 输入回车/失焦 |
| W/H 字段 | 输入一维，另一维自动跟随 | 同，按选区实际包围盒换算 |
| 锚点 | 右栏 3×3 锚点盒 | 同，3×3 锚点盒 |
| 文字/描边/模糊 | 一起缩 | 字号、字距、行高、段距、描边、虚线、效果偏移与模糊一起缩 |
| 约束 | 忽略嵌套约束 | 同 |
| 锁定层 / 实例内层 | 不可缩 | 锁定层跳过；实例本体可缩，内部图层不动 |

## 边界

- 缩放不改旋转角与翻转状态；旋转层的包围盒按未旋转矩形换算，与 Figma 的旋转包围盒行为存在差异。
- 自动布局按缩放后的尺寸/间距走原有布局规则，不额外做 Figma 的逐层约束重排。
- 组件实例只缩外框，内部图层不随倍数变化；若需要内部一起缩，需先分离实例（后续再接）。
