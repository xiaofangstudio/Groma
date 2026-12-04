# Figma 官方教程原样记录 · 第四批（蒙版羽化 / 蒙版扩展 / 图案填充）

> 记录日期：2026-12-04
> 对照对象：Figma 免费版（Starter，桌面端）
> 对应实现：`src/render/draw.ts`（蒙版管线）、`src/render/alphaMorphology.ts`、`src/core/pattern.ts`、`src/render/svg.ts`、`src/core/paint.ts`、`src/core/css.ts`、`src/io/tokens.ts`、`src/render/html.ts`、`src/ui/RightPanel.tsx`、`src/styles/app.css`
> 配图目录：`docs/tutorial-assets/figma-2026-12-04-batch4/`

这一批三件事：把蒙版的**边缘**做实（羽化、扩展/内收），再把填充类型从三种扩到四种（新增图案）。羽化与扩展直接对照 Figma 蒙版面板；图案填充不是 Figma 原生能力（原生要靠插件），这里按同类设计工具的填充面板结构做，属于补齐填充器而不是抄官方。

---

## 1. 蒙版羽化（Mask feather）

**Figma 位置**：图层被打上蒙版后（图层面板显示蒙版图标），右侧 Design 面板的 `Mask` 段出现 `Feather` 数值，拖动或输入像素值即可柔化蒙版边缘。

**官方行为要点**

- 羽化只改**蒙版边缘的过渡**，蒙版形状以内的内容不受影响，也不会降低内容自身的不透明度。
- 羽化值是像素单位，跟着缩放一起显示；形状越复杂边缘一样变软。
- 羽化不改变蒙版的裁切范围，只是让边界从「硬切」变成「渐隐」。

**Groma 实现**

- 蒙版渲染分两条路：几何蒙版走 `clipToMask`（`Path2D` 硬裁），只要带羽化或扩展就改走**像素蒙版**——把蒙版图层自己画到离屏 canvas，再把上方兄弟画进另一张离屏层，用 `destination-in` 合成。
- 离屏层的坐标与蒙版完全同源：空填充的蒙版会先补一块 `#000000` 纯色填充，再走同一条 `drawNode` 管线；轮廓不再单独用 `Path2D` 映射，避免主画布 `dpr` + 标尺位移被重复施加一次。
- 羽化用画布 `filter: blur(sigma)`，`sigma = feather × 0.5 × 当前缩放`；SVG 导出同一口径：`<feGaussianBlur stdDeviation="feather/2">`，且几何蒙版在羽化时改走 `<mask mask-type="alpha">`，不再输出 `clip-path`。
- 右栏「蒙版」段新增 `羽化` 数值框（0–512），提示行同步追加参数：`已作为蒙版，裁切上方 1 个图层 · 羽化 14`。

![蒙版羽化](tutorial-assets/figma-2026-12-04-batch4/01-groma-mask-feather.png)

**本次实测**：160×160、圆角 80（即圆形）的蒙版，羽化 14，盖住 220×200 的线性渐变（`#F2B705 → #E85D5D`）。画布上是圆形渐变边缘自然淡出，蒙版外的内容被裁干净；右栏 `羽化 14 / 扩展 0`，提示行带「羽化 14」。

**边界**：羽化上限 512；羽化作用在容器级离屏层，所以同一容器里蒙版上方所有兄弟都按这个 alpha 裁；不做 Figma 的「蒙版自身描边也参与羽化」；亚像素（< 1px）细节羽化后会先消失。

---

## 2. 蒙版扩展 / 内收（Mask expand）

**Figma 位置**：同一个 `Mask` 段里，Figma 官方给的是 `Feather`；要把蒙版范围做大/做小，官方做法是缩放蒙版形状本身。Groma 在这段里直接给了 `扩展` 参数：正数外扩、负数内收，单位像素。

**行为要点**

- 扩展只改蒙版的**边界位置**，不改形状中心的透明度。
- 正扩大、负收小，绝对值跟缩放走；收得比形状半径还大时内容会被裁没。
- 扩展之后再羽化，等于「先把边界推出去，再把边界揉软」。

**Groma 实现**

- `src/render/alphaMorphology.ts`：对蒙版 alpha 通道做**可分离的最大/最小值滤波**（单调队列滑窗，O(n)），半径 `|扩展| × 当前缩放`，正数取 max（膨胀）、负数取 min（腐蚀）。
- 只处理「不透明外接框外扩半径」这一小块，先 `getImageData` 局部读写，避免整张大画布反复搬像素。
- 与羽化的顺序固定为「先扩展、后羽化」；SVG 导出对应 `<filter>` 里的 `<feMorphology operator="dilate|erode" radius="…">` + `<feGaussianBlur>`。
- 右栏 `扩展` 数值框范围 -512–512，提示行同样追加「· 扩展 22 / -18」。

![蒙版扩展](tutorial-assets/figma-2026-12-04-batch4/02-groma-mask-expand.png)

![蒙版内收](tutorial-assets/figma-2026-12-04-batch4/03-groma-mask-inset.png)

**本次实测**：120×120、圆角 24 的蒙版外扩 22，蓝色色块由 120 边长扩到约 164，圆角跟着长大；140×140、圆角 18 的蒙版内收 -18，绿色色块收到约 104，居中且四边等距。

**边界**：用方形核，圆角会随半径一起变大/变小（不是等比缩圆角）；极细描边、小于 1px 的镂空先被收掉；不支持 Figma 那种「只扩某一侧」。

---

## 3. 图案填充（Pattern fill）

**Figma 位置**：填充面板的填充类型只有纯色 / 线性 / 径向 / 图片，图案要装插件（如 pattern 类插件）才能出。所以这一项按同类工具（Sketch / Illustrator 的图案填充）面板结构做：类型切到「图案」后出图案种类、单元、粗细、角度与前景/底色。

**Groma 实现**

- `src/core/pattern.ts` 是图案模型：`patternKind`（条纹 / 圆点 / 网格 / 棋盘 / 斜纹）、`patternSize`（单元 4–512）、`patternGap`（粗细 0.5–period）、`patternAngle`、`color`（前景）、`background`（底色）。
- 画布：`patternTileCanvas` 生成一个可无缝平铺的单元，`createPattern('repeat')` 铺满形状，有角度时用 `DOMMatrix` 旋转；条纹/圆点在四角补点，保证接缝无痕。
- SVG：`<pattern patternUnits="userSpaceOnUse" width/height>` + 底色 `<rect>` + 按种类生成的 `circle / rect / line`，角度走 `patternTransform="rotate(a)"`。
- CSS / HTML / tokens 导出：CSS 用 `background-image` + `background-size` + `background-repeat: repeat`（圆点 `radial-gradient`、网格双 `linear-gradient`、棋盘 `conic-gradient`、条纹/斜纹 `repeating-linear-gradient`）；令牌导出取前景色。
- 颜色治理：图案的**前景色与底色都计入选区颜色统计**，批量改色时两者一起换，`countLayersWithColor` 也两者都命中。
- 右栏填充类型 4 个按钮（纯色 / 线性 / 径向 / 图案），图案块里 5 个种类按钮 + `单元 / 粗细 / 角度` 三个数值框 + 前景色 / 底色两个取色器；填充行摘要显示「圆点 26px」。

![图案填充](tutorial-assets/figma-2026-12-04-batch4/04-groma-pattern-dots.png)

**本次实测**：同一块板子里四个图案矩形——圆点 26px `#F2B705` on `#221C00`、网格 28 `#221C00` on `#F7F5EE`、斜纹 24 `#4B8BF5` on `#FFFFFF`、棋盘 32 / 12° `#8E7CC3` on `#FFFFFF`，画布与面板一致；切到「网格」后填充行变「网格 26px」；单元 26 → 40 后方格变稀疏。

![切网格](tutorial-assets/figma-2026-12-04-batch4/05-groma-pattern-grid.png)

![改单元](tutorial-assets/figma-2026-12-04-batch4/06-groma-pattern-size.png)

**边界**：只有 5 种内置图案，不做自定义贴图图案（要贴图请走「图片填充」）；角度只作用于单元本身，不做全局旋转；图案不参与「相同填充」精确匹配之外的近似比较；导出 PDF 时按形状填充色近似，不拆图案。

---

## 4. 本轮被真实 EXE 打回来的三个问题

这三个都是「代码能编、窗口里不对」，记下来避免复发。

1. **空填充蒙版把内容全裁没了**：像素蒙版路径原来直接 `drawNode` 蒙版图层，蒙版没有填充就得到一片空 alpha，羽化/扩展后整块内容消失。改成「蒙版没有可见填充时，先补一块纯色填充再走同一条管线」。
2. **羽化蒙版错位**：轮廓一开始用 `Path2D` + 主画布变换填充，和 `drawNode` 的坐标口径差了一层（`dpr` 与标尺位移被重复乘），蒙版画布上出现两个错开的圆。现在轮廓统一走 `drawNode`，不再单独构造路径。
3. **扩展的腐蚀过狠、边缘发灰**：原来用「16 方向偏移副本做 `destination-in` 交集」，半径 18 实际收掉近 40，边缘还被反复相乘弄成半透明。改成 alpha 通道可分离 max/min 滤波，`alphaMorphology.test.ts` 用 20×20 / 30×12 两块蒙版钉住「外扩 2 → 12×12、内收 2 → 4×4」这类几何结果。
4. 顺带修：羽化 sigma 原按 `devicePixelRatio` 放大，而蒙版离屏画布是 CSS 尺寸，软化半径被翻了近一倍——改成按当前缩放取 `feather × 0.5`，和 SVG 导出对齐。

---

## 速查表

| 能力 | Figma | Groma 入口 | 说明 |
| --- | --- | --- | --- |
| 蒙版羽化 | `Mask` 段 `Feather` | 右栏「蒙版 → 羽化」0–512 | 只软边缘，不改形状 |
| 蒙版扩展 | 无同名参数（缩放蒙版形状） | 右栏「蒙版 → 扩展」-512–512 | 正扩大、负收小 |
| 蒙版类型 | Alpha / Luminance | 右栏三按钮：轮廓 / Alpha / 亮度 | 羽化或扩展后自动走像素蒙版 |
| 图案填充 | 原生没有，靠插件 | 填充类型第 4 项「图案」 | 5 种：条纹 / 圆点 / 网格 / 棋盘 / 斜纹 |
| 图案参数 | 插件自定 | 单元 / 粗细 / 角度 + 前景 / 底色 | 单元 4–512，粗细 0.5–period |
| 导出 | SVG / PNG / CSS | 四种填充类型都覆盖 SVG、CSS、HTML、tokens | 图案输出 `<pattern>` |

---

## 回归结果

- `npx tsc --noEmit` 通过。
- `npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2`：**62 文件 / 443 项全绿**。本批新增：`src/render/svg.test.ts` 5 项（羽化的 `feGaussianBlur` + `mask-type="alpha"`、扩展的 `feMorphology operator="erode" radius="8"`、无软化仍 `clipPath`、圆点与条纹的 `<pattern>` 结构）、`src/core/schema.test.ts` 2 组（`maskFeather/maskExpand` 范围与负数拒绝、图案种类与单元范围）、`src/render/alphaMorphology.test.ts` 3 项（膨胀/收缩几何、空蒙版、非方形四边等距）、`src/state/tutorialBatch4.test.ts` 3 项（种类兜底、颜色统计、CSS/SVG 输出）。
- 真实 EXE 验收脚本 `tools/cdp-tutorial-batch4-audit.mjs`（工程 `第四批验收.groma`，由 `tools/make-tutorial-batch4-fixture.mjs` 生成）全过：
  - 羽化蒙版 `羽化 14 / 扩展 0`，提示行含「羽化」；
  - 扩边蒙版 `扩展 22`、收边蒙版 `扩展 -18`，蒙版类型三按钮 `轮廓 / Alpha / 亮度`；
  - 图案填充四个类型按钮、五个种类按钮，填充行「圆点 26px」、`单元 26`；
  - 切「网格」→ 行摘要「网格 26px」；单元改 40 → 字段 40，画布方格变稀疏；
  - 两次 `Ctrl+Z` 回到圆点 26px，整板状态正常。
- 构建：`groma.exe` 3,820,544 B（2026-12-04 12:46:54）；安装包 `Groma_0.1.0_x64-setup.exe` 1,548,899 B；前端 `index-BdlPbZ7c.js` 868,524 B、`index-Cferafpn.css` 115,006 B。

![本轮结束态](tutorial-assets/figma-2026-12-04-batch4/07-groma-final.png)
