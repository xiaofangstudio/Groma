# Figma 官方教程原样记录 · 十项批量（2026-12-02）

> 口径：10 个教程主题、10 个独立来源，逐条摘录原文要点，再写明 Groma 的落地入口与真实 EXE 验收结果。配图在 `docs/tutorial-assets/figma-2026-12-02-batch/`；04、05、10 没有拿到官方图，用 Groma 真实截图占位，不冒充 Figma 原图。

## 01 复制粘贴与「粘贴到原位」

- 来源：Figma Learn《Copy and paste objects》
- https://help.figma.com/hc/en-us/articles/4409078832791-Copy-and-paste-objects
- 原文要点：粘贴时会尽量保持对象相对于目标 frame 的 x/y 位置；如果目标 frame 放不下，就居中放在目标 frame 里。
- Groma 落地：`Ctrl+V` 普通粘贴，仍按 `12 × (pasteSeq + 1)` 递增偏移；`Ctrl+Shift+V` 原位粘贴，偏移为 0。快速操作面板第一项、图层右键均有入口。
- 真实 EXE：复制 `300,120` 的金色 A，原位粘贴后仍为 `300,120`。
- 边界：不做 Figma 的「目标 frame 放不下自动居中」推断，原位粘贴严格用原坐标。

![粘贴到原位](tutorial-assets/figma-2026-12-02-batch/01-paste.jpg)

## 02 旋转 90°

- 来源：Figma Learn《Adjust alignment, rotation, position, and dimensions》
- https://help.figma.com/hc/en-us/articles/360039956914-Adjust-alignment-rotation-position-and-dimensions
- 原文要点：旋转围绕选区的水平/垂直中心进行；正角度逆时针、负角度顺时针，可到 ±180°。
- Groma 落地：`Shift+R` 顺时针 −90°，`Alt+Shift+R` 逆时针 +90°；绕节点自身中心旋转，角度归一到 −180…180；一次旋转一条撤销记录。快速操作、图层右键同步。
- 真实 EXE：金色 A 旋转后角度字段为 `-90`。
- 边界：只做 90° 步进，不做任意角度输入（画布拖手仍可任意转）。

![旋转方向](tutorial-assets/figma-2026-12-02-batch/02-rotate.jpg)

## 03 数字键设不透明度

- 来源：Envato Tuts+《Essential Figma shortcuts》
- https://webdesign.tutsplus.com/tutorials/essential-figma-shortcuts--cms-35478
- 原文要点：`1`–`9` 直接设 10%–90%，`0` 设 100%；快速连按两位数字可得到精确值（如 `34` = 34%）。
- Groma 落地：选中图层后按 `1`–`9` / `0`；700ms 内连按两位组合成百分数，`0` 单按 100%、`00` 得 0%。右栏不透明度字段同步。
- 真实 EXE：金色 A 按 `5` 后不透明度 `50`。
- 边界：只作用于整层不透明度，不改单条填充的 alpha。

![不透明度 90%](tutorial-assets/figma-2026-12-02-batch/03-opacity.jpg)

## 04 Alt+眼睛：隐藏其他图层

- 来源：Figma Learn《Toggle visibility to hide layers》
- https://help.figma.com/hc/en-us/articles/360041112614-Toggle-visibility-to-hide-layers
- 原文要点：可在图层面板或右栏切换图层显隐；隐藏后的图层在画布上不可选，但仍能在图层树里选中。
- Groma 落地：图层面板眼睛按钮正常点击切换自身显隐；按住 `Alt` 点击则只保留当前层可见，隐藏同父级其余兄弟层，整批合并为一步撤销。按钮标题写明「Alt+点击隐藏其他」。
- 真实 EXE：`Alt+眼睛` 后 8 个兄弟层隐藏，只留墨色卡。
- 边界：只处理同父级兄弟，不影响其他画板/分组；隐藏层仍可在图层树选中（与官方一致）。

![隐藏其他图层](tutorial-assets/figma-2026-12-02-batch/04-visibility.png)

## 05 Alt+锁：锁定其他图层

- 来源：Figma Learn《Lock and unlock layers》
- https://help.figma.com/hc/en-us/articles/360041596573
- 原文要点：锁定后图层在画布上不能交互或移动，但仍可在图层树中选中；锁定父级会连带锁定子级。
- Groma 落地：锁按钮正常点击切换自身锁定；按住 `Alt` 点击锁定同父级其余兄弟层，当前层保持可编辑，整批一步撤销。
- 真实 EXE：`Alt+锁` 后 8 个兄弟层锁定，金色 A 未锁。
- 边界：只处理同父级兄弟；子级继承锁定状态沿用现有渲染逻辑，不额外写标记。

![锁定其他图层](tutorial-assets/figma-2026-12-02-batch/05-lock.png)

## 06 选择所有相同填充

- 来源：Figma Learn《Use the actions menu in Figma Design》
- https://help.figma.com/hc/en-us/articles/23570416033943-Use-the-actions-menu-in-Figma-Design
- 原文要点：Actions 里提供 `Select all with same fill / stroke / effect / properties`，按匹配属性批量选中图层；旧入口在 `Edit > Select all with same`。
- Groma 落地：`selectAllWithSameFill()` 用 `JSON.stringify(fills)` 精确匹配当前页所有图层；快速操作与图层右键均有「选择所有相同填充」。
- 真实 EXE：选中金色 A 后执行，命中金色 A/B 共 2 层。
- 边界：只按填充栈精确匹配，不做容差、不匹配描边/效果/字体；范围限当前页。

![选择相同填充](tutorial-assets/figma-2026-12-02-batch/06-select-same.jpg)

## 07 对齐到像素网格

- 来源：Figma Learn《Adjust your zoom and view options》
- https://help.figma.com/hc/en-us/articles/360041065034-Adjust-your-zoom-and-view-options
- 原文要点：像素网格在 400% 以上缩放可见；`Snap to pixel grid` 可用 `Ctrl+Shift+'` 开关，让图层边缘落在整像素上。
- Groma 落地：`alignSelectionToPixelGrid()` 把所选层 X/Y/W/H 四舍五入，W/H 最少 1；快速操作与图层右键均有入口。像素网格显示沿用状态栏「像素」开关（≥600% 显示 1px 网格、每 8px 加重）。
- 真实 EXE：小数卡 `40.4 / 120.6 / 80.5 / 60.2` → `40 / 121 / 81 / 60`。
- 边界：这是一次性对齐命令，不是 Figma 的持续吸附开关；旋转、圆角不参与取整。

![像素网格](tutorial-assets/figma-2026-12-02-batch/07-pixel-grid.jpg)

## 08 Tidy up 整理所选图层

- 来源：Figma Learn《Arrange layers with Smart selection》
- https://help.figma.com/hc/en-us/articles/360040450233-Arrange-layers-with-Smart-selection
- 原文要点：Tidy up 可把图层按一维行/列或二维网格整理；一维选择只调整重叠轴上的间距，并用选区里最常见的间距作为 `Space between`。
- Groma 落地：`tidySelected()` 只处理同父级多选；按主方向排成一行/一列；有重复间距取最常见值，只有唯一间距时回落 16px；自动布局父级直接拒绝并给原因。快速操作、图层右键可用。
- 真实 EXE：三块整理后 B=`96`、C=`172`，间距 76。
- 边界：只做一维整理，不做二维网格；不写回自动布局，只改 X/Y。

![Tidy up](tutorial-assets/figma-2026-12-02-batch/08-tidy.jpg)

## 09 快速操作命令面板

- 来源：Figma Learn《Use shortcuts and quick actions》
- https://help.figma.com/hc/en-us/articles/360040328653-Use-shortcuts-and-quick-actions
- 原文要点：`Ctrl+/` 或 `Ctrl+P` 打开快速操作，输入关键词搜索，`↑`/`↓` 选择，`Enter` 执行，`Esc` 关闭。
- Groma 落地：`Ctrl+/` 打开 580px 纸感浅色面板，搜索框 + 15 项操作 + 禁用原因 + 键位提示；顶栏搜索图标也可打开。↑↓ 移动、Enter 执行、Esc 关闭。
- 真实 EXE：面板 15 项；选中金色 A 时旋转、透明度、隐藏/锁定其他、相同填充、像素网格、整理、选择子层等命令均为可用态，只有需要多选的「整理」保持禁用。
- 边界：命令集是固定 15 项，不接插件/自定义命令；不做 Figma AI 动作。

![快速操作面板](tutorial-assets/figma-2026-12-02-batch/09-quick-actions.jpg)

## 10 选择容器内所有直接子层

- 来源：Figma Learn《Select layers and objects》
- https://help.figma.com/hc/en-us/articles/360040449873-Select-layers-and-objects
- 原文要点：单击组/画板默认选父级；双击或 `Enter` 向下一层；`Select child` 用 `Enter`、`Select parent` 用 `Shift+Enter`；`Ctrl+A` 选画布全部。
- Groma 落地：`selectChildrenOfSelection()` 在单选容器（画板/分组/区块）时选中其全部直接子层，不改世界坐标、不递归孙子层；快速操作与图层右键均有入口。
- 真实 EXE：选中「批量板」后执行，选中 9 个直接子层。
- 边界：只做「直接子层」一步，不做逐层 Enter 下钻，也不把子层递归展开。

![选择图层](tutorial-assets/figma-2026-12-02-batch/10-select-layers.png)

## 验收与产物

- 测试：`npx vitest run --exclude src/bench/foundation.bench.test.ts`，58 文件 / 411 tests 全绿；`tsc --noEmit` 在 `npx tauri build` 内通过。
- 真实 EXE 审计：`quickCount 15`、`opacity50 50`、`rotation -90`、`sameSelected 2`、像素 `40.4/120.6/80.5/60.2 → 40/121/81/60`、`tidyB 96 / tidyC 172`、原位粘贴 `300,120 → 300,120`、`childSelected 9`、隐藏 8 层、锁定 8 层。
- 产物：`src-tauri/target/release/groma.exe` 3,474,432 B（2026-12-02 20:29:28）；安装包 `Groma_0.1.0_x64-setup.exe` 1,409,672 B；JS `index-ClP3c7hM.js` 830,803 B；CSS `index-bdi-_2-Y.css` 112,187 B。
- 截图：`shots/batch-quick.png`（快速操作可用态）、`batch-rotate.png`、`batch-pixel.png`、`batch-tidy.png`、`batch-hide-others.png`、`batch-lock-others.png`、`batch-children.png`、`batch-final.png`。
