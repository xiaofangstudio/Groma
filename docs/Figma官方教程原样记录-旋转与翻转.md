# Figma 官方教程原样记录：对齐、旋转、位置与尺寸

- 原文页：`https://help.figma.com/hc/en-us/articles/360039956914-Adjust-alignment-rotation-position-and-dimensions`
- 取文接口：`https://help.figma.com/api/v2/help_center/articles/360039956914.json`（`updated_at` 2026-11-30T13:33:29Z）
- 抓取时间：2026-12-01
- 配图目录：`docs/tutorial-assets/figma-2026-12-01-flip/`
- 本批只搬「旋转」与「翻转」两节，其余章节（对齐、位置、尺寸、锁定比例、图层顺序、公式/拖动取数）此前已在能力矩阵里落地或已单独记录，不重复抄录。

## Rotation（原文要点）

> Every layer you add to the canvas will have a default rotation of `0°`. You can rotate your selection `180°` in each direction:
>
> - A **positive** angle goes counterclockwise towards `180°`
> - A **negative** angle goes clockwise towards `-180°`

> Once you pass `180` in either direction, Figma will count down towards `0°` in that direction. For example: going `15°` past `180°` will give you an angle of `-165°`.

> Figma uses the rotate CSS transform property to apply rotation to a layer or selection. The CSS transform property uses the opposite directions for determining the angle of rotation, which means you'll see the opposite angle in Dev Mode.
>
> For example: if you rotate a layer `90°` in the **Design** panel, Figma will translate this to `transform: rotate(-90deg)`.

右栏入口：

> Find the rotation field at the top of the **Design** panel in the right sidebar.
>
> 1. Select the layer you want to rotate.
> 2. In the right sidebar, use the angle field to enter your desired rotation.

画布入口：

> 1. Hover just outside one of the layer's bounds until the quarter-circle arrow cursor appears.
> 2. Click and drag to rotate your selection:
>    - Drag clockwise to create a negative angle (towards `-180°`).
>    - Drag counterclockwise to create a positive angle (towards `180°`)
> 3. Hold down `Shift` to snap rotation values to increments of 15.

> Note: Figma won't rotate any effects you've applied to a layer or selection.

> When rotating objects, Figma uses the horizontal and vertical center of the current selection as the point of rotation by default. You can change an object's rotation origin so that it will rotate around a different point.
>
> 1. Select the object you want to rotate.
> 2. Use the keyboard shortcut to reveal the rotation origin target: Mac `Option R` / Windows `Alt R`.
> 3. Click and drag the target to move the rotation origin.

配图：

![旋转角度方向（正角逆时针、负角顺时针）](tutorial-assets/figma-2026-12-01-flip/figma-38-rotation-field.jpg)

![把旋转原点拖到别处](tutorial-assets/figma-2026-12-01-flip/figma-40-rotation-origin.jpg)

## Flip layers（原文要点）

> Another way to replicate rotating layers is to use the **Flip horizontal** and **Flip vertical** transformations.
>
> Use the right-click menu to apply a flip transformation, or the keyboard shortcuts:
>
> - **Flip horizontal:** `Shift H`
> - **Flip vertical:** `Shift V`

> Note: Figma uses the matrix CSS transform property for flip transformations. You can view the CSS values of the transformation in the Dev Mode.
>
> Once you have applied a flip transformation to a selection, Figma will continue to use the matrix transformation CSS property, even if you later apply rotation to your selection.

配图：

![右键菜单里的 Flip horizontal / Flip vertical](tutorial-assets/figma-2026-12-01-flip/figma-39-flip-layers.jpg)

## 本批落地与差异

| 教程点 | Groma 现状 | 差异 |
| --- | --- | --- |
| 右栏「旋转」字段（Design 面板顶部） | 已有，`旋转` 字段位于对齐与变换区，可输入角度 | 无 |
| 画布框外拖手旋转 | 已有，框外 6–26px 环带 + 弯曲双箭头光标 | 无 |
| 拖动时按 `Shift` 吸附 | 已实现，`snapRotationDegrees()`：不按取整度、按 `Shift` 取 10° 档 | **按用户要求用 10°，官方是 15°** |
| 拖动时默认精度 | 已改为**整度**（此前保留 1 位小数，0.01° 级） | 用户实测反馈「太精细」，主动偏离官方（官方不限精度） |
| 跨 ±180° 回绕到 0° | `snapRotationDegrees` 统一 `((x % 360) + 360) % 360`，字段显示 0–359 | 官方是 -180…180 双向计数；显示区间不同，几何等价 |
| 翻转：右键菜单 | 已有「水平翻转」「垂直翻转」两项 | 无 |
| 翻转：`Shift H` / `Shift V` | 已有 | 无 |
| 翻转与旋转叠加 | 已支持：`flipX/flipY` 与 `rotation` 同时生效，先转后镜像（镜像绕自身中心） | Figma 用 matrix 合成，视觉等价 |
| 翻转带动子层 | 已支持，画板/容器翻转时子层在同一 `ctx.save()` 内一起镜像 | 无 |
| 导出携带翻转 | Canvas / SVG / HTML / CSS 四处均已带 `scale(-1,1)` / `scaleX(-1)` | 无 |
| 旋转原点（`Alt R` 后拖目标点） | **未做** | 需要旋转中心进模型并改命中/布尔/导出四处，留后续批次 |
| 效果不随图层旋转 | 已有：效果滤镜作用在节点绘制结果上，旋转不改变滤镜几何 | 无 |

## 验收记录（真实 EXE）

工程 `C:\Users\ASUS\Documents\Groma\翻转验收.groma`，审计脚本 `tools/cdp-flip-audit.mjs`：

- 翻转：选中「字母 F」，按 `Shift H`；画板该区域深色墨量由「左 2700 / 右 0」变为「左 0 / 右 2700」，镜像成立。截图 `shots/flip-before.png`、`shots/flip-after.png`。
- 整数度：拖左上角外侧环带约 +27°，右栏 `旋转 = 27`（整数）。截图 `shots/rotate-integer.png`。
- 十度档：`Ctrl+Z` 回 0° 后，按住 `Shift` 拖同一处约 +37°，右栏 `旋转 = 40`（10 的倍数）。截图 `shots/rotate-shift.png`。
- 单测：`src/core/geometry.test.ts` 新增「拖手旋转吸附」2 项（整数取整 + 负角回绕、Shift 10° 档 364→0 / 725→10），`src/state/editor.test.ts` 新增「翻转图层」2 项（单层两翻、多选垂直翻转 + 撤销）。

## Equations（原文要点）

> Some fields in Figma accept equations, this includes the position, dimension, and rotation fields.
>
> You can use equations to resize layers by **adding** `+`, **subtracting** `-`, **multiplying** `*`, or **dividing** `/` the existing value. You can also use brackets `(` `)` within the field for more complex equations, or `^` for creating exponents.
>
> - `+ 10` to add 10 to the current value
> - `- 20` to remove 20 to the current value
> - `*2` to multiple the current value by 2
> - `/4` to divide the current value by 4
> - `^2` to create an exponent of the current value to the power of 2
> - `(𝑥/2)+6` to divide the current value in two and add 6 (𝑥=current value)
> - `Mixed+100` to add 100 to two or more selected objects with different values

> Equations can also be applied to a mixed selection of values. When an equation is entered into the position, dimension or rotation fields, the change will apply to all selected layers.

> Note: You'll need to edit the field and add the equation to the existing number. If you only select the field and add the equation, Figma will replace the existing number instead.

### 本批落地

- 新增 `src/core/numeric.ts` 的 `evalEquation(raw, base)`：递归下降解析 `+ - * / ^ ( )`、`x`（当前值）与 `Mixed`（大小写不敏感）；以运算符开头按「在当前值上算」处理（`+10` → `x+10`、`*2` → `x*2`、`^2` → `x^2`）；算不完整、除以 0、含未知字符一律返回 `null`，退回普通数字解析，不会把字段写坏。
- 右栏 `NumField` 的提交路径接入：`equation ?? Number(...)`，仍走 `min/max` 夹取。X / Y / W / H / 旋转、内边距、间距、最小/最大尺寸等所有用 `NumField` 的字段一次生效。
- 输入体验：算式在失焦或回车时结算，边输边算只对普通数字生效——避免 `+10` 刚输一个 `+` 就被当成绝对 0 或把当前值改小。
- 字段悬浮提示补上「可输算式 +10 / *2 / ^2 / (x/2)+6」。
- 单测 `src/core/numeric.test.ts` 4 项（四则、幂与括号、Mixed、非法算式/普通数字返回 null）。
- 真实 EXE `翻转验收.groma`：X 120 → 输 `+10` 得 130；旋转 0 → 输 `27` 得 27 → 输 `*2` 得 54；W 300 → 输 `(x/2)+6` 得 156；Y 380 → 输 `mixed+100` 得 480。截图 `shots/equation-check.png`。
- 边界：多选且数值不一致时，字段显示为单个值的语义（尚未做 `Mixed` 占位显示），算式只按当前展示值算；跨多选批量加减需要后续把 `Mixed` 状态带进 `NumField`。

## Change the rotation origin（2026-12-02 补完）

> When rotating objects, Figma uses the horizontal and vertical center of the current selection as the point of rotation by default. You can change an object’s rotation origin so that it will rotate around a different point.
>
> 1. Select the object you want to rotate.
> 2. Use the keyboard shortcut to reveal the rotation origin target: **Mac:** `Option R` / **Windows:** `Alt R`
> 3. Click and drag the target to move the rotation origin.

官方配图：`docs/tutorial-assets/figma-2026-12-01-flip/figma-40-rotation-origin.jpg`（目标点画在图层内，拖到哪就以哪为轴）。

### Groma 落地

- 数据：`SceneNode.rotationOrigin?: { x: number; y: number }`，存相对自身包围盒的比例（0–1），缺省 `0.5/0.5`；`schema` 拒绝越界与非数字。
- 几何：`core/geometry.ts` 的 `rotationPivot(node)` 统一取轴并夹到 0–1；画布命中、选中框、旋转拖手全部改绕该点。
- 渲染：Canvas（`draw.ts` 的 `frameAabb` / `applyNodeRotation` / path 分支 / 选中框手柄）、SVG（path transform 与外层 `<g rotate>`）、HTML 导出（`transform-origin` 百分比）、CSS 导出（`transform-origin`）、布尔运算（`rotateRingAroundCenter`）全部跟随 `rotationOrigin`。
- 交互：选中单个图层后按 `Alt+R` 显示目标点，拖动即改原点；再按一次收起。原点可贴到任意 0–1 位置，旋转后 X/Y 仍按未旋转包围盒显示（与 Figma 的 Note 一致）。
- 验收：`tools/cdp-pivot-audit.mjs` 在真实 EXE 里拖手转 30° → `Alt+R` → 把目标点拖到左下方 → 画面绕新轴重新落位（灰色墨迹质心 648.8,1061.5 → 770.4,1116.2），标记同步移动，再按 `Alt+R` 收起。截图 `shots/pivot-marker.png`。

### 差异

| 项 | Figma | Groma |
| --- | --- | --- |
| 快捷键 | `Option/Alt + R` | 同 |
| 目标点样式 | 十字准星 + 圆点 | 同 |
| 旋转吸附 | Shift 15° | Shift 10°（既有约定） |
| 导出 | Dev Mode 看 transform | HTML/CSS/SVG 直接写 `transform-origin` |
