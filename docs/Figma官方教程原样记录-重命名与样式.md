# Figma 官方教程原样记录：批量重命名与复制样式

- 原文页
  - 批量重命名：`https://help.figma.com/hc/en-us/articles/360039958934-Rename-Layers`
  - 复制/粘贴属性：`https://help.figma.com/hc/en-us/articles/4412765442967-Copy-and-paste-properties-between-layers`
- 抓取时间：2026-12-01
- 配图目录：`docs/tutorial-assets/figma-2026-12-01-rename/`

## Rename layers（原文要点）

> Establishing a clear naming structure or hierarchy makes managing layers in your files much easier. The Rename layers function will allow you to quickly rename multiple layers at once.

> Select the layers you want to rename from the canvas, or in the layers panel. To toggle the Rename Layers Modal you can then do one of the following:
>
> - Right-click on the layers in the panel and choose Rename.
> - Use the keyboard shortcuts: Mac `Command ⌘ - R` / Windows `Ctrl + R`

> The Rename Layers Modal will open above the canvas:

> Tip! You can rename a single frame or flow starting point right from the canvas by double-clicking its current name.

> ### Example 1: Rename every layer to the exact same name

弹窗里有：Preview 列表、`Match (optional)` 输入、`Rename to` 输入、「Current name」「Number ↑」「Number ↓」三个插入按钮、`Start ascending from` 起始序号、底部 Cancel / Rename。

![Rename 弹窗](tutorial-assets/figma-2026-12-01-rename/figma-41-rename-modal.jpg)

## Copy and paste properties（原文要点）

> ## Copy and paste single properties
>
> You can copy and paste individual fill, stroke, and effects properties between layers.
>
> - Select a layer on the canvas.
> - Click to highlight the property on the right sidebar.
> - Press `⌘Command C` / `Ctrl C` to copy the property.
> - Select another layer on the canvas.
> - Press `⌘Command V` / `Ctrl V` to paste the property.

> ## Copy and paste all properties
>
> Use Copy properties and Paste properties to copy all properties of an object. When you paste all properties, Figma will apply any properties that are supported by that layer.
>
> - Right-click on the layer in the canvas.
> - Select Copy/Paste as > Copy properties.
> - Right-click on the layer to which you want to add the properties.
> - Select Copy/Paste as > Paste properties.
>
> Tip: Use keyboard shortcuts to copy and paste properties between layers. Windows: Copy properties `Ctrl Alt C` / Paste properties `Ctrl Alt V`.

![复制单个属性的入口（右栏高亮属性）](tutorial-assets/figma-2026-12-01-rename/figma-42-copy-properties.jpg)

## 本批落地与差异

| 教程点 | Groma 现状 | 差异 |
| --- | --- | --- |
| `Ctrl + R` 打开 Rename 弹窗 | 已实现（`EditorShell` mod 分支 → `RenameDialog`） | 无 |
| 右键菜单 Rename | 已实现：画布右键「重命名图层」 | 无 |
| 预览列表 | 已实现：显示「原名 → 新名」前 7 行，超出提示还剩几个 | 无 |
| `Rename to` 输入 | 已实现 | 无 |
| Current name 按钮 | 已实现：插入 `{name}` | Figma 是按钮插值，语义一致 |
| Number ↑ / ↓ | 已实现：`{n}` 升序、`{N}` 降序 | 占位符形式不同（Figma 直接显示数字片段），行为一致 |
| Start ascending from | 已实现：0–9999 的「起始」输入 | 无 |
| 同名校验 / Match 正则 | **未做** | Figma 的 `Match (optional)` 用正则筛层名，本轮不做 |
| 双击画板名就地改名 | **未做** | 画布内联编辑留后续 |
| `Ctrl Alt C / V` 复制粘贴全部属性 | 已实现：填充、描边（含粗细/虚线/端点/对齐）、效果、混合模式、不透明度、圆角 | 无 |
| 右键 Copy/Paste as | 已实现两条菜单：复制样式 / 粘贴样式 | 未做二级菜单与「单个属性」复制 |
| 单个属性复制（右栏高亮某项后 Ctrl+C） | **未做** | 需要右栏属性级焦点，留后续 |
| 文字属性随样式复制 | **未做**：粘贴样式只覆盖外观字段，不动文字排版 | Figma 会把字体字号等也带上 |

## 验收记录（真实 EXE）

工程 `C:\Users\ASUS\Documents\Groma\翻转验收.groma`：

- 批量改名：选中「待旋转矩形 / 缺角矩形 / 字母 F」三个子层，`Ctrl+R` 打开弹窗（截图 `shots/rename-dialog.png`），预览从「原名 → 原名」变「原名 → 图标 1/2/3」；回车应用后图层名变为 `图标 1`、`图标 2`、`图标 3`，弹窗自动关闭（截图 `shots/rename-after.png`，脚本 `tools/cdp-rename-audit.mjs`）。
- 复制样式：选中黄色 `#F2B705` 的「缺角矩形」→ `Ctrl+Alt+C`；选中灰色 `#8E8E8E` 的「待旋转矩形」→ `Ctrl+Alt+V`，填充变为 `#F2B705`，左上圆角一并带过来（截图 `shots/style-paste.png`，脚本 `tools/cdp-style-audit.mjs`）。
- 单测：`src/core/rename.test.ts` 4 项（当前名称 + 升序、降序、无占位符同名、空模板返回 null）；`src/core/style.test.ts` 3 项（只取外观、不带几何、空节点返回 null）。

## Match（可选）、画板双击改名、单属性复制（2026-12-02 补完）

> **Tip!** You can rename a single frame or flow starting point right from the canvas by double-clicking its current name.

### 1. Match (optional)

Figma 的 Rename layers 弹窗在 Preview 和 Rename to 之间有 `Match (optional)` 输入，用正则只改匹配的图层。

Groma：`core/rename.ts` 新增 `matchLayerName(name, pattern)`（空模式全放行，大小写不敏感，非法正则视为不匹配）；`RenameDialog` 加「匹配（可选）」输入，预览和标题计数都按匹配结果走；`editor.renameSelectedLayers(template, start, match)` 在选区里再筛一次。验收：`cdp-rename-audit` 同款工程里输入 `^图标` 只改图标层。

### 2. 画板名双击就地改名

Groma：画布上双击画板左上角那行 12px 名称，原位出现输入框（`.canvas-board-rename`），Enter/失焦提交、Esc 取消，写入走 `editor.renameNode`，可一步撤销；图层树同步更新。验收：真实 EXE 双击「翻转板」→ 改「画板改名验收」，图层树与画布标签同时变化（`shots/board-rename.png`）。

### 3. 单个属性复制

> To copy and paste properties: Select the layer with the properties you want to copy. In the right sidebar, click on a property to select it. Use the keyboard shortcut to copy: Mac `Command C` / Windows `Ctrl C`. Select the layer you want to paste the properties to, then paste.

Groma：右栏「填充 / 描边 / 图层混合」标题可聚焦（点击后品牌黄高亮），聚焦时 `Ctrl+C` 只复制这一条属性（`editor.copyProperty(key)`），`Ctrl+V` 贴到当前选中的全部图层（`editor.pasteProperty()`），不夹杂其它外观。验收：`cdp-pivot-audit` 里把「缺角矩形」的填充复制给「待旋转矩形」，颜色 `#8E8E8E → #F2B705`（`shots/property-copy.png`）。

### 差异

| 项 | Figma | Groma |
| --- | --- | --- |
| Match | 正则 | 同（非法正则不匹配） |
| 画板改名 | 双击名称 | 同 |
| 单属性范围 | 单条 paint / 单条 effect | 以「填充栈 / 描边栈 / 混合模式」整条为单位 |
| 粘贴目标 | 当前选中层 | 同（多选逐个贴） |
