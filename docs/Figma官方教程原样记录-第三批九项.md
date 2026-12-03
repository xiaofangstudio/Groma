# Figma 官方教程原样记录 · 第三批九项（选区颜色 / 查找替换 / 实例治理 / 复制为图片）

> 记录日期：2026-12-04
> 对照对象：Figma 免费版（Starter）桌面端与网页端
> 对应实现：Groma `src/core/selectionColors.ts`、`src/core/findReplace.ts`、`src/ui/FindReplaceDialog.tsx`、`src/ui/copyExport.ts`、`src/ui/RightPanel.tsx`、`src/ui/LeftPanel.tsx`、`src/ui/QuickActions.tsx`、`src/ui/clipboard.ts`
> 配图目录：`docs/tutorial-assets/figma-2026-12-04-batch3/`

Figma 的帮助入口统一在 [Figma Help Center](https://help.figma.com)，本文按「界面在哪 → 官方行为 → Groma 怎么实现 → 本次实测」记，不转述官方原文之外的推断。

---

## 1. 选区颜色（Selection colors）

**Figma 位置**：多选两个以上图层后，右侧 Design 面板出现 `Selection colors` 区块，列出选区子树里用到的填充/描边颜色和引用次数；点色块可改这一种颜色，选中范围内所有用它的图层一起变。

**官方行为要点**

- 只统计**选区范围内**（含容器里的子层）出现的颜色。
- 颜色按引用次数排序，多次使用的排前面。
- 点某个色块后改色，等于「在选区里把这种颜色全部换掉」，不是只改当前图层。

**Groma 实现**

- `src/core/selectionColors.ts` 的 `collectSelectionColors(doc, ids)` 深度遍历选中子树，统计三类来源：纯色填充、渐变 stop、描边；`visible === false` 的填充不计数；统一转小写 `#rrggbb`；按 `count` 降序、同次数按色值排序。
- 右栏多选时插入「选区颜色」段（`SelectionColorsSection`）：色块按钮 `.sel-color-chip`、HEX、`×次数`、底部汇总「填充 N · 渐变 N · 描边 N」。
- 点色块进入就地编辑：`.sel-color-input` 输入新 HEX（接受 `#RRGGBB`，可省略 `#`），`应用` 或 Enter 提交，Esc 取消。
- 提交走 `editor.replaceSelectionColor(from, to)` → `replaceColorInSubtree()`：填充、渐变 stop、渐变自身主色、描边一起换，返回改动层数并提示「已替换 N 个图层」；`patchItems` + `liveSyncMasters`，组件实例改色会同步回主组件，一步撤销。

**本次实测**：选中「色调乙 / 色调丙 / 色调丁」后右栏出现 3 种颜色，`#F2B705 ×4`（两层纯色填充 + 一层描边 + 一层渐变 stop），隐藏填充的「色调隐」不计入；点色块改成 `#00A06A` 后提示「已替换 4 个图层」，画布里橙色块、绿色描边、渐变起点一起变绿。

![选区颜色](tutorial-assets/figma-2026-12-04-batch3/02-groma-selection-colors.png)

![批量改色](tutorial-assets/figma-2026-12-04-batch3/03-groma-color-replace.png)

**边界**：只认 `#rrggbb`，不做色板/样式/变量替换；图片填充不参与；混合色（带透明度的 paint 本身）只换颜色不换透明度；不做 Figma 的「只列当前选中层自身颜色」。

---

## 2. 查找文本（Find）

**Figma 位置**：`Edit → Find and replace`（或 `Ctrl/Cmd + F` 唤出查找条），在当前页或选中范围内按文字查，列出命中的文本图层与次数。

**官方行为要点**

- 命中以**文本图层**为单位列出，一个图层里出现多次会显示次数。
- 支持区分大小写。
- 可以限定「只在所选图层里找」。

**Groma 实现**

- `Ctrl+Shift+F`、右键「查找与替换文本…」、快速操作 `find-replace` 三处入口，都会打开 `FindReplaceDialog`。
- `src/core/findReplace.ts` 的 `countOccurrences()` 用不重叠匹配计数；`findText(doc, ids, find, caseSensitive)` 返回 `{hits, total, layers}`。
- 弹窗顶部实时显示「命中 N 处 · N 个文本图层」，下面最多列 6 行命中图层（名称 + `×次数`），超出提示「…还有 N 个图层」。
- 两个开关：`区分大小写`、`只替换所选图层`（没选层时禁用）。

![查找替换弹窗](tutorial-assets/figma-2026-12-04-batch3/09-groma-find-dialog.png)

**本次实测**：工程里 3 个「同款标题」完全相同、1 个「同款标题·说明」包含该词，查找「同款标题」得到 **4 行 / 4 处**。

**边界**：纯文本匹配，不做正则、不做跨页查找（只查当前页或选中子树）。

---

## 3. 替换文本（Replace / Replace all）

**Figma 位置**：同一个 `Find and replace` 弹窗里，`Replace` 一次替换当前命中，`Replace all` 替换全部。

**官方行为要点**

- 单个替换只消耗一处，不会把同层后续命中一起改掉。
- 全部替换按图层顺序推进，一次撤销可整体回退。
- 替换为空字符串等于删除匹配文字。

**Groma 实现**

- `replaceText(doc, ids, find, replacement, caseSensitive, limit)`：`limit = 0` 表示全部，`limit = 1` 表示一处；预算按图层顺序消耗，不会越界多改。
- `editor.replaceText()` 用「替换前后命中数差值」算真实替换处数，写入 `patchItems` 一条 batch 历史，`liveSyncMasters` 让实例文本同步回主组件。
- 弹窗底部 `替换一处` / `全部替换`，两个按钮在 `find` 为空或命中为 0 时禁用；成功后提示「已替换 N 处」。

**本次实测**：`全部替换`「同款标题」→「新版标题」提示「已替换 4 处」，回到画布选中「同文标题」，右栏文本字段即为「新版标题」。

![替换结果](tutorial-assets/figma-2026-12-04-batch3/10-groma-find-replaced.png)

**边界**：替换不做大小写保持（`Apple` → `apple` 会照写）；不支持带样式的富文本片段替换；不支持只替换某一处后再「查找下一个」逐条跳。

---

## 4. 选中所有相同文本（Select all with same text）

**Figma 位置**：选中一个文本图层 → 右键 `Select all with same text`；等价于在 Actions 面板搜同名命令。

**官方行为要点**：按**文字内容完全一致**收集同页文本层，不是按字体或样式。

**Groma 实现**

- `editor.selectAllWithSameText()`：以当前选区里第一个文本层为基准，在**当前页**筛 `type === 'text' && text === base.text`，`selectMany()` 一次选中。
- 入口：左栏图层右键「选择所有相同文本」（非文本层时置灰）、快速操作 `select-same-text`。

![相同文本选中](tutorial-assets/figma-2026-12-04-batch3/06-groma-same-text.png)

**本次实测**：选中「同文标题」执行后，画板内两个「同款标题」加上画板外的「外二」共 **3 层**一起选中（跨画板也收，符合「当前页」语义）。

**边界**：严格全等，不做忽略空白/换行归一；不比较字体，和已交付的「相同字体」是两条独立命令。

---

## 5. 选中所有实例（Select all instances）

**Figma 位置**：选中组件主件或任意实例 → 右键 `Select all instances`。

**官方行为要点**：以主组件为单位收集同页实例，主件本身不在结果里。

**Groma 实现**

- `editor.selectAllInstances()`：从所选层收集主组件 id（实例取 `componentOf`，主件取自身 `isComponent`），再在当前页筛 `componentOf ∈ masters`。
- 入口：左栏右键「选择所有实例」（非组件/实例时置灰）、快速操作 `select-all-instances`。

**本次实测**：选中「主卡」执行后，只选中「甲卡」「乙卡」两张实例，右栏「已选择 2 个图层」，顺便还能看到这两张实例的颜色统计。

![选中所有实例](tutorial-assets/figma-2026-12-04-batch3/07-groma-all-instances.png)

**边界**：只处理当前页的平铺实例，嵌套实例（实例里再套实例）不递归展开；不跨页收集。

---

## 6. 重置全部实例覆盖（Reset all overrides）

**Figma 位置**：选中实例 → 右键 `Reset all overrides`（或在组件属性面板里逐项重置）。

**官方行为要点**：清掉实例上所有被改过的属性，回到主组件的当前状态。

**Groma 实现**

- `editor.resetAllOverrides()`：对顶层选中、未锁定、且 `instanceOverrides` 非空的实例，逐条 patch 清空覆盖表，再 `sync-instance` 重建子层。
- 整批操作压成**一条 doc 级历史**：按一次撤销就全部回到改之前，不会出现「撤一步只撤了一半实例」。
- 入口：左栏右键「重置全部实例覆盖」（该实例没有覆盖时置灰）、快速操作 `reset-all-overrides`。

![重置覆盖](tutorial-assets/figma-2026-12-04-batch3/08-groma-reset-overrides.png)

**本次实测**：「甲卡」被改过底色（红），执行重置后子层回到主组件蓝，重新打开右键菜单该项变为不可点。

**边界**：只处理整张实例的覆盖表，不支持 Figma 的「单个属性重置」菜单；覆盖路径为空的实例不处理。

---

## 7. 复制为 SVG（Copy as SVG）

**Figma 位置**：选中图层 → 右键 `Copy as SVG`（`Copy as PNG` 在相邻位置）。

**官方行为要点**：把选中对象按当前渲染结果导出成矢量文本进剪贴板，可直接粘到别的软件。

**Groma 实现**

- `src/ui/copyExport.ts` 的 `copySelectionSvg()`：画板/区块用 `renderFrameSvg`，其余用 `renderNodeSvg`（透明背景、1×），把 SVG 文本写进剪贴板。
- 入口：左栏图层右键「复制为 SVG」、画布右键「复制为 SVG」、快速操作 `copy-as-svg`。
- 复制成功在画布右下角提示「已复制 SVG · 图层名」，失败提示「剪贴板不可用」。

**桌面剪贴板**：WebView2 的 `navigator.clipboard.writeText` 在 Tauri 里会报 `Write permission denied`，因此桌面端改走 `tauri-plugin-clipboard-manager`（`writeText`），浏览器里才走 Clipboard API；`clipboard.ts` 对每次写加 1.2–1.8s 超时，避免权限挂起时界面没反馈。

![复制为 SVG](tutorial-assets/figma-2026-12-04-batch3/04-groma-copy-svg.png)

**本次实测**：选中「色调甲」右键复制，右下角提示「已复制 SVG · 色调甲」。

**边界**：只支持单选（Figma 多选可整组复制，这里先按单层）；SVG 不带字体嵌入，文字仍按 font-family 声明；不复制 Figma 的「Copy as CSS / Copy as JSX」。

---

## 8. 复制为 PNG（Copy as PNG）

**Figma 位置**：右键 `Copy as PNG`。

**官方行为要点**：按当前显示尺寸导出位图（含透明背景）进剪贴板。

**Groma 实现**

- `copySelectionPng()`：画板/区块走 `renderFramePng(…, 2, true)`，其余走 `renderNodePng(…, 2, true)`，即 **2× 透明 PNG**。
- 桌面端不能直接写 PNG 字节：插件的 `writeImage(Uint8Array)` 把字节当**裸 RGBA** 处理，`Image.fromBytes` 又依赖 Rust 侧 PNG 解码 feature。现在的做法是 dataURL → `createImageBitmap` → canvas 取 `ImageData` → `Image.new(rgba, w, h)` → `writeImage`。
- 成功提示「已复制 PNG 2x · 图层名」。

![复制为 PNG](tutorial-assets/figma-2026-12-04-batch3/05-groma-copy-png.png)

**本次实测**：提示「已复制 PNG 2x · 色调甲」，粘到聊天窗口即为透明底黄色方块。

**边界**：固定 2×，不弹倍率选择；只支持单选；切图（slice）暂未接入这两个复制入口。

---

## 9. 图层右键菜单的可用性修复

**问题**：这批加了 6 个菜单项后，左栏右键菜单在 940px 高的窗口里会从底部溢出，最后几项点不到，截图也拍不全。

**修法**：`.page-menu.layer-menu` 限宽 194px、`max-height: calc(100vh - 28px)`、`overflow-y: auto`，菜单内部滚动；画布右键菜单沿用既有的 `max-height: 408px`。

![图层右键菜单](tutorial-assets/figma-2026-12-04-batch3/01-groma-layer-menu.png)

---

## 速查表

| 能力 | Figma | Groma 入口 | 快捷键 |
| --- | --- | --- | --- |
| 选区颜色 | 多选后右侧 `Selection colors` | 右栏「选区颜色」 | — |
| 批量改色 | 点色块改色 | 点色块 → 输入 HEX → 应用 | Enter 提交 / Esc 取消 |
| 查找文本 | `Edit → Find and replace` | 查找替换弹窗 | `Ctrl+Shift+F` |
| 替换一处 / 全部 | 弹窗两个按钮 | `替换一处` / `全部替换` | Enter 全部 |
| 相同文本 | 右键 `Select all with same text` | 左栏右键 / 快速操作 | — |
| 所有实例 | 右键 `Select all instances` | 左栏右键 / 快速操作 | — |
| 重置覆盖 | 右键 `Reset all overrides` | 左栏右键 / 快速操作 | — |
| 复制为 SVG | 右键 `Copy as SVG` | 左栏与画布右键 / 快速操作 | — |
| 复制为 PNG | 右键 `Copy as PNG` | 左栏与画布右键 / 快速操作 | — |

---

## 回归结果

- `npx tsc --noEmit` 通过。
- `npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2`：**60 文件 / 431 项全绿**，其中 `src/state/tutorialBatch3.test.ts` 10 项覆盖颜色统计/渐变替换/查找计数/limit/同文本/实例/覆盖重置。
- 真实 EXE 验收脚本 `tools/cdp-tutorial-batch3-audit.mjs`（工程 `第三批验收.groma`，由 `tools/make-tutorial-batch3-fixture.mjs` 生成）全过：
  - 右键菜单新增 6 项齐全，非文本层「选择所有相同文本」置灰；
  - 选区颜色 `#F2B705 ×4`，汇总「填充 3 · 渐变 2 · 描边 1」；
  - 批量改色提示「已替换 4 个图层」，右栏出现 `#00A06A ×4`；
  - `已复制 SVG · 色调甲`、`已复制 PNG 2x · 色调甲`；
  - 相同文本 3 层、所有实例 2 层、重置后该项置灰；
  - 查找 4 行，全部替换「已替换 4 处」，文本变「新版标题」。
- 构建：`groma.exe` 3,818,496 B（2026-12-04 07:52:06）；安装包 `Groma_0.1.0_x64-setup.exe` 1,547,068 B；前端 `index-0aUjcPAD.js` 858,409 B、`index-D_v-g8CA.css` 114,799 B。

![本轮结束态](tutorial-assets/figma-2026-12-04-batch3/11-groma-final.png)
