# Figma 官方教程原样记录：第二批十一项（选择 / 替换 / 排序 / 改名）

记录日期：2026-12-02
对应构建：`groma.exe` 3,476,480 B · 22:28:35；安装包 1,411,800 B；JS `index-s64wHQEx.js` 839,823 B；CSS `index-ClZjt4Eg.css` 112,375 B
验收工程：`C:\Users\ASUS\Documents\Groma\第二批验收.groma`
自动化审计：`tools/cdp-tutorial-batch2-audit.mjs`（真实 EXE，26 项快速操作，10 项断言全过）

本批按 Figma 免费版已有入口逐项复刻，不新增平台限制，也不把未做的部分写成已完成。下面每一节先记 Figma 的原始入口与规则，再记 Groma 对应实现、快捷键和真实窗口证据。

---

## 1. 粘贴并替换（Paste to replace）

**Figma 原文入口**
- 官方文章：Copy and paste objects
- 链接：https://help.figma.com/hc/en-us/articles/4409078832791-Copy-and-paste-objects
- Windows 快捷键：`Ctrl + Shift + R`
- 原文规则：复制对象后，选中要被替换的对象执行粘贴并替换；新对象落在被替换对象的位置，并继承其 constraints（约束），整次替换可一步撤销。

![Figma Paste to replace 示意](tutorial-assets/figma-2026-12-02-batch2/01-paste-replace.jpg)

**Groma 实现**
- 入口：快速操作「粘贴并替换」；图层右键「粘贴并替换」；`Ctrl + Shift + R`
- 行为：删除所选子树，按剪贴板条目克隆到原父级、原索引；克隆根节点 `x / y` 取被替换对象坐标，原对象有 `constraints` 时一并继承；替换完成后选中新根节点。
- 多选：按原索引升序处理，多个目标依次替换；整批写入一条 `kind: 'doc'` 历史，一次撤销。
- 代码：`editor.pasteToReplace()`。

![Groma 粘贴并替换：目标块原位变成源块，X160 Y20 未漂移](tutorial-assets/figma-2026-12-02-batch2/12-groma-paste-replace.png)

**验收**
- 复制「源块」，选中「目标块」（X160 / Y20），执行 `Ctrl+Shift+R`。
- 结果：选中层名变为「源块」，X 仍为 160、Y 仍为 20；画面中蓝色目标块被黄色源块替换。

---

## 2. 选择所有相同描边（Select all with same stroke）

**Figma 原文入口**
- 官方文章：Select layers and objects
- 链接：https://help.figma.com/hc/en-us/articles/360040449873-Select-layers-and-objects#h_01HR880DTR7BD91C5SJPGE1KW7
- 原文规则：`Edit > Select all with same` 子菜单可按 fill、stroke、effect、text、font 等属性批量选中同页对象。

![Figma Select all with same 菜单](tutorial-assets/figma-2026-12-02-batch2/03-same-menu.jpg)

**Groma 实现**
- 入口：快速操作「选择所有相同描边」；图层右键同名项
- 匹配键：`JSON.stringify(node.strokes)` 完全一致，且描边栈非空；范围是当前页全部图层。
- 代码：`editor.selectAllWithSameStroke()`。

![Groma 相同描边：描边甲 / 描边乙 两层被选中](tutorial-assets/figma-2026-12-02-batch2/06-groma-same-stroke.png)

---

## 3. 选择所有相同效果（Select all with same effect）

**Figma 原文入口**
- 同第 2 节 Select layers and objects 的 `Select all with same > Effect`。

**Groma 实现**
- 入口：快速操作「选择所有相同效果」
- 匹配键：`JSON.stringify(node.effects)` 完全一致，且效果栈非空；阴影位移、模糊、颜色、透明度、可见性任一不同都不算相同。
- 代码：`editor.selectAllWithSameEffect()`。

**验收**
- 选中「效果甲」（drop shadow，blur 12），执行后「效果甲 / 效果乙」共 2 层选中，「效果丙」（blur 4）不入选。

---

## 4. 选择所有相同字体（Select all with same font）

**Figma 原文入口**
- 同第 2 节 Select layers and objects 的 `Select all with same > Font`。

**Groma 实现**
- 入口：快速操作「选择所有相同字体」；图层右键同名项
- 匹配键：`[fontFamily, fontWeight ?? 400, italic]`；只比较字体三要素，不比较字号、字色和文本内容；仅文本图层参与。
- 代码：`editor.selectAllWithSameFont()`。

![Groma 相同字体：标题甲 / 标题乙 被选中，正文丙不入选](tutorial-assets/figma-2026-12-02-batch2/07-groma-same-font.png)

---

## 5. 选择匹配图层（Select matching layers）

**Figma 原文入口**
- 官方文章：Use the actions menu in Figma Design
- 链接：https://help.figma.com/hc/en-us/articles/23570416033943-Use-the-actions-menu-in-Figma-Design
- 原文规则：Actions 面板可搜索并执行「Select matching layers」，按同名同类型选中图层，适合批量统一尺寸或样式。

![Figma Actions 面板](tutorial-assets/figma-2026-12-02-batch2/04-actions.jpg)

**Groma 实现**
- 入口：快速操作「选择匹配图层」
- 匹配键：`node.type + node.name` 完全相同；范围当前页。
- 代码：`editor.selectMatchingLayers()`。

**验收**
- 选中第一个「匹配卡」，执行后两个同名同类型矩形共 2 层选中。

---

## 6. 反选图层（Inverse selection）

**Figma 原文入口**
- 官方文章：Select layers and objects
- Windows 快捷键：`Ctrl + Shift + A`
- 原文规则：反选当前页所有未选中的顶层图层。

**Groma 实现**
- 入口：`Ctrl + Shift + A`；快速操作「反选图层」
- 行为：只处理当前页根节点的直接子层；跳过已锁定层；不进入画板内部。
- 冲突处理：无 Shift 的 `Ctrl + A` 仍是全选。
- 代码：`editor.selectInverse()`。

![Groma 反选：选中验收板后，外一 / 外二 / 外三 被选中](tutorial-assets/figma-2026-12-02-batch2/08-groma-inverse.png)

---

## 7. 选择所有兄弟层（Select siblings）

**Figma 原文入口**
- 官方文章：Select layers and objects
- 原文规则：可选中与当前图层同父级的全部图层；父级可以是画板、分组或 Section。

**Groma 实现**
- 入口：快速操作「选择所有兄弟层」
- 行为：收集所选层父级的全部直接子层；多选跨多个父级时合并结果并去重；锁定层也会进入选择集，但后续移动仍受锁定保护。
- 代码：`editor.selectAllSiblings()`。

![Groma 兄弟层：小组内子块甲 / 乙 / 丙 共 3 层选中](tutorial-assets/figma-2026-12-02-batch2/09-groma-siblings.png)

---

## 8. 选择父级（Select parent）

**Figma 原文入口**
- 官方文章：Select layers and objects
- 快捷键：`Shift + Enter`
- 原文规则：从当前图层跳到它所在的画板、分组或 Section；已在顶层时忽略。

**Groma 实现**
- 入口：`Shift + Enter`；快速操作「选择父级图层」
- 行为：取所选层 `parentId` 对应的父级；父级是页面根节点时忽略；多选跨多个父级时选中这些父级并去重。
- 代码：`editor.selectParentLayer()`。

**验收**
- 选中「子块甲」，按 `Shift+Enter`，选择集变为「小组」。

---

## 9. Tab / Shift+Tab 切换兄弟层（Next / previous sibling）

**Figma 原文入口**
- 官方文章：Select layers and objects
- 快捷键：`Tab` 下一个兄弟层，`Shift + Tab` 上一个兄弟层
- 原文规则：按图层列表顺序在兄弟层之间循环。

**Groma 实现**
- 入口：`Tab` / `Shift + Tab`；快速操作「选择下一个兄弟层」「选择上一个兄弟层」
- 顺序：图层面板按 `children` 反向显示，所以「下一个」对应 `children` 索引 `-1`，「上一个」对应 `+1`，首尾循环。
- 限制：只对单选生效；父级至少两个子层；目标层锁定时不切换。
- 代码：`editor.selectSibling('next' | 'previous')`。

**验收**
- 选中「子块乙」按 `Tab` → 「子块甲」；再按 `Shift+Tab` → 「子块乙」。

---

## 10. 反转图层顺序（Reverse layer order）

**Figma 原文入口**
- 官方文章：Adjust alignment, rotation, position, and dimensions
- 链接：https://help.figma.com/hc/en-us/articles/360039956914-Adjust-alignment-rotation-position-and-dimensions
- 原文规则：在同级多选时反转所选图层的堆叠顺序，图层坐标不随之改变。

**Groma 实现**
- 入口：快速操作「反转图层顺序」；图层右键同名项
- 行为：按父级分组，只反转所选图层在 `children` 中占用的槽位，未选层不动；坐标不变；写入 `structure` 历史。
- 代码：`editor.reverseSelectedOrder()`。

![Groma 反转顺序：顺序甲 / 顺序乙 槽位互换，面板显示顺序丙、顺序甲、顺序乙](tutorial-assets/figma-2026-12-02-batch2/10-groma-order.png)

---

## 11. 图层名双击就地改名（Inline rename）

**Figma 原文入口**
- Figma 图层面板双击图层名进入行内输入；`Enter` 或失焦提交，`Esc` 取消。

**Groma 实现**
- 入口：图层面板双击 `.layer-name`
- 行为：原位置换成输入框并全选文本；`Enter` 提交、失焦提交、`Esc` 还原并退出；空名不提交；走现有 `editor.renameNode()`，可撤销。
- 样式：`.layer-name-input` 白底、品牌黄描边、20px 高、3px 圆角。
- 代码：`LayerName` 组件。

![Groma 双击改名：描边甲改为描边甲改，右栏标题同步](tutorial-assets/figma-2026-12-02-batch2/11-groma-rename.png)

---

## 快速操作面板与快捷键汇总

![Groma 快速操作面板：26 项，第二批命令已并入](tutorial-assets/figma-2026-12-02-batch2/05-groma-quick.png)

| 能力 | Groma 入口 | 快捷键 |
| --- | --- | --- |
| 粘贴并替换 | 快速操作 / 图层右键 | `Ctrl+Shift+R` |
| 相同描边 | 快速操作 / 图层右键 | — |
| 相同效果 | 快速操作 | — |
| 相同字体 | 快速操作 / 图层右键 | — |
| 匹配图层 | 快速操作 | — |
| 反选 | 快速操作 | `Ctrl+Shift+A` |
| 选择兄弟层 | 快速操作 | — |
| 选择父级 | 快速操作 | `Shift+Enter` |
| 下一个 / 上一个兄弟层 | 快速操作 | `Tab` / `Shift+Tab` |
| 反转图层顺序 | 快速操作 / 图层右键 | — |
| 图层改名 | 图层面板双击 | `Enter` 提交 / `Esc` 取消 |

---

## 回归与真实窗口结果

- `npx tsc --noEmit`：通过。
- `npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2`：59 个测试文件、421 项测试全过，10.27s。
- 真实 EXE 审计：`{"ok":true,...}`，覆盖 26 项快速操作、相同描边 2 层、相同效果 2 层、相同字体 2 层、匹配图层 2 层、反选 3 层、兄弟层 3 层、父级「小组」、Tab 前后切换、顺序反转、改名、粘贴替换坐标不漂移。
- 审计截图：`shots/batch2-quick.png`、`batch2-same-stroke.png`、`batch2-same-font.png`、`batch2-inverse.png`、`batch2-siblings.png`、`batch2-order.png`、`batch2-rename.png`、`batch2-paste-replace.png`、`batch2-final.png`。
