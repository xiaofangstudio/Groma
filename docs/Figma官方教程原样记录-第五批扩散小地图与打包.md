# Figma 官方教程原样记录 · 第五批（投影扩散 / 画布小地图 / ZIP 打包导出）

> 记录日期：2026-12-04
> 对照对象：Figma 免费版（Starter，桌面端）
> 对应实现：`src/core/effects.ts`（`effectSpread` / `effectsPadding`）、`src/render/draw.ts`（阴影 alpha 形态学、`drawMinimapBase` / `drawMinimapViewport`）、`src/render/minimap.ts`、`src/render/svg.ts`、`src/core/css.ts`、`src/core/scale.ts`、`src/io/tokens.ts`、`src/ui/Minimap.tsx`、`src/ui/ExportDialog.tsx`、`src/io/project.ts`、`src-tauri/src/zip.rs`、`src-tauri/src/main.rs`（`groma_export_zip`）
> 配图目录：`docs/tutorial-assets/figma-2026-12-04-batch5/`

这一批三件事：把投影/内阴影的**扩散**（Figma 的 `Spread`）做实，补 Figma 画布右下角的**小地图**，再把「批量导出」从一串散文件变成**一个 ZIP**。

---

## 1. 投影扩散 / 内阴影扩散（Spread）

**Figma 位置**：右侧 Design 面板 `Effects` 段，`Drop shadow` 与 `Inner shadow` 的卡片里都有 `Spread` 数值（在 Blur 右侧）。

**官方行为要点**

- 正扩散让阴影**整体变大**（形状外扩），负扩散让阴影**变小**（形状内收）。
- 扩散作用在阴影的轮廓上，不是把颜色变深；扩散完再模糊，所以边缘仍旧是软的。
- 内阴影的扩散是向内推进，形状越小阴影带越宽。
- 扩散与偏移、模糊一起参与阴影的包围范围，超出图层边界也要画出来。

**Groma 实现**

- 数据：`Effect` 的 `drop-shadow` / `inner-shadow` 增加 `spread?: number`，范围 **-256–256**，缺省 0；schema 明确拒绝越界，旧工程没有该字段按 0 处理。
- 画布：投影着色前，先对阴影剪影的 alpha 通道做**可分离最大/最小滤波**（复用蒙版的 `applyMaskMorphology`，单调队列 O(n)），正数膨胀、负数腐蚀，半径按当前缩放换算；内阴影则对「挖洞用的图层剪影」做同样处理，洞缩小即阴影向内变宽。
- 轨道：`effectsPadding` 把 `|spread|` 加进离屏画布的留白，扩散再大也不会被裁掉边。
- SVG：扩散为 0 仍输出单个 `feDropShadow`；非 0 改为 `feMorphology(dilate|erode) → feGaussianBlur → feOffset → feFlood → feComposite(in)` 五段链路，最后与原文 `feMerge`。
- CSS / 令牌：`box-shadow` 与效果令牌补第 4 个长度（扩散），例如 `0 12px 24px 26px rgba(34,28,0,.34)`；缩放工具按比例缩放 spread；`HTML` 的 `drop-shadow()` 没有扩散参数，按边界忽略。
- 右栏：模糊右侧新增「扩散」数值框（-256–256），支持表达式与 Shift 步进 10。

![投影扩散 26](tutorial-assets/figma-2026-12-04-batch5/01-groma-shadow-spread.png)

**本次实测**：同一块浅色板上三张 160×90 白卡，偏移 Y 12、模糊 24 固定，扩散分别是 **0 / 26 / -14**。扩散 26 的卡片阴影明显外扩成一圈更大的暗晕，-14 的阴影贴着卡片内收；三个值在右栏「扩散」里逐一对上。

![负扩散 -14](tutorial-assets/figma-2026-12-04-batch5/02-groma-shadow-inset.png)

![内阴影扩散 12](tutorial-assets/figma-2026-12-04-batch5/03-groma-inner-shadow-spread.png)

**内阴影实测**：220×120 的黄色卡片，内阴影 Y 6、模糊 14、扩散 12，卡片左上一圈深色内带比不加扩散时更宽，卡片外轮廓没有任何阴影。

**边界**：扩散是方形核，圆角会跟着半径涨；-256 以内有效，超过按端点夹住；不区分「只扩某一侧」；CSS 的 `filter: drop-shadow()` 无扩散参数，HTML 导出会少这一项，需要精确请用 CSS 导出。

---

## 2. 画布小地图（Minimap）

**Figma 位置**：画布右下角的小缩略图，显示整页画板分布与当前视口框；点击或拖动可把视口移过去。Figma 自己的开关在视图菜单里，没有默认快捷键。

**官方行为要点**

- 小地图按整页内容自适应，画板越大缩得越小；视口框随缩放变化，缩到极小时仍保留可见边框。
- 点击小地图任意位置，视口中心跳到那个世界点；拖动时连续跟随。
- 小地图是辅助导航，不显示图层名、边框和选中态。

**Groma 实现**

- `src/render/minimap.ts` 纯几何：`minimapFit`（内容居中、四周留 8px、最大放大 10×）、`visibleWorldRect`（屏幕视口反算世界矩形）、`minimapViewportRect`（宽高至少 3px）、`minimapToWorld`（点击反算）、`centerViewportAt`（把世界点放视口中心、缩放不变）。
- 绘制两层：`drawMinimapBase` 只画整页内容（`maxDepth = 2`、`minPixelSize = 0.4`、`hideChrome` 隐藏画板名与边框），`drawMinimapViewport` 只画外部压暗与品牌黄视口框。组件用 `doc` 身份缓存底图，平移/缩放时只重贴底图再画框，不重画整页。
- 尺寸 152×100 CSS（2× 像素缓存），右下角 12/10 内缩；右下角有悬停才出现的 `×`。
- 开关：`Shift+M` 切换，状态存 `localStorage['groma:minimap']`；输入框内不抢键。内容包围盒比视口大不到 **1.5 倍**时自动收起（没有导航价值），快捷键只管用户自己的开关心愿。
- 层级：`z-index: 19`，低于弹窗（20）与布尔条（30），弹窗打开时小地图被压暗而不是盖在对话框上。

![小地图](tutorial-assets/figma-2026-12-04-batch5/04-groma-minimap.png)

**本次实测**：页面 6 个画板（阴影板 720×520 + 画板 A–E 各 300×400，横向铺到 x≈2500），57% 缩放下小地图左侧压暗、右侧黄框框住当前视口；在小地图 86% 宽度处点击后，主画布像素指纹从 `878403781` 变为 `644813340`，视口确实跳到画板 D/E；`Shift+M` 隐藏后 `.minimap-canvas` 消失，再按一次恢复。

**边界**：只覆盖当前页，不跨页；只有快捷键和角标关闭，没有菜单项与工具栏按钮；内容小于视口 1.5 倍时自动隐藏；底图仍有 2 层深度上限，极密的子层在小地图里会合并成色块。

---

## 3. ZIP 打包导出

**Figma 位置**：`Export` 对话框里多选画板时，Figma 直接给一个 `.zip` 下载（内含各画板 PNG 与 `preview.html`）。

**官方行为要点**

- 一次导出多个画板时打成一个压缩包，解压后文件名来自画板名与倍率，重名自动编号。
- 包内附一个预览页，能把所有图片平铺出来核对。
- 单文件导出不打包。

**Groma 实现**

- Rust 侧新增 `groma_export_zip`：把前端传来的 `{name, extension, payload}` 列表解码（PNG/JPG/PDF 走 dataURL，SVG/HTML/CSS/JSON 走文本），逐个 sanitize 文件名、同名加 `-2`，写入工程 `exports/<页面>-<格式>-<倍率>x-<N>个.zip`。
- ZIP 写入器 `src-tauri/src/zip.rs` **纯 std、零依赖**：store（不压缩）+ CRC32 + UTF-8 文件名标志位，固定 DOS 时间戳让同一批导出逐字节可复现；上限 1000 个文件 / 512MB。
- 不用第三方 `zip` crate：PNG/PDF 本身已压缩，SVG/HTML/CSS 是小文本，store 足够，也避免为打包新增依赖链。
- 前端 `exportZip(...)` 走 `invoke`；`ExportDialog` 在「本页全部」且文件数 > 1 时出现「打包为 ZIP」开关，摘要行改成「打包 ZIP · 含预览.html」，按钮文案变「打包 N 个」。
- 预览页由 `buildPreviewHtml` 生成：纸张底色、卡片网格、图片按原比例 `object-fit: contain`，图片路径用 `encodeURIComponent` 处理中文与空格；PDF/HTML 等非图片格式显示大写格式块。

![打包开关](tutorial-assets/figma-2026-12-04-batch5/05-groma-zip-dialog.png)

**本次实测**：`第五批验收.groma` 本页 6 个画板、PNG 2×，打开「本页全部 · 6」+「打包为 ZIP」后导出，提示「已打包 6 个文件 · …\exports\页面 1-png-2x-6个.zip」。用 `Expand-Archive` 解开得到 7 个条目：`阴影板@2x.png`、`画板A@2x.png`…`画板E@2x.png`、`预览.html`，ZIP 219,975 B；预览页里的 `<img src>` 为 `%E9%98%B4%E5%BD%B1%E9%9D%BF%402x.png` 这类编码路径。

![打包提示](tutorial-assets/figma-2026-12-04-batch5/06-groma-zip-toast.png)

**边界**：store 模式不压缩，纯文本多的包会比 zip 的 deflate 大一些；包内是平铺，不建子目录；不打包工程源文件，只有导出产物；单画板导出仍写单个文件，不强制套 ZIP。

---

## 4. 本轮被真实 EXE 打回来的三个问题

1. **小地图盖住导出弹窗**：小地图原本 `z-index: 26`，而 `.modal-backdrop` 是 20，弹窗右下角被小地图压住，`打包为 ZIP` 的说明文字看不见。改成 19 并把尺寸收到 152×100 后，弹窗完整浮在上面。
2. **小地图里全是画板名**：`drawNode` 默认给画板画名称与边框，缩到 10× 后「阴影板 画板画板画板…」挤成一片。给小地图的绘制选项加 `hideChrome: true` + `interactive: true`，只留内容。
3. **57% 下看不清扩散**：第一次审计在 17% 总览拍图，三个阴影几乎一样。审计脚本改成先选中阴影板按 `Shift+2` 缩放到选区，再逐张拍，才能看出 0 / 26 / -14 的差别。

---

## 速查表

| 能力 | Figma | Groma 入口 | 说明 |
| --- | --- | --- | --- |
| 投影扩散 | `Effects → Drop shadow → Spread` | 右栏「效果 → 投影 → 扩散」 | -256–256，正外扩负内收 |
| 内阴影扩散 | `Effects → Inner shadow → Spread` | 右栏「效果 → 内阴影 → 扩散」 | 洞缩小，阴影向内变宽 |
| 阴影导出 | SVG 滤镜 / CSS box-shadow | SVG `feMorphology` 链路、CSS 第 4 长度、令牌同步 | HTML `drop-shadow()` 无扩散，按边界忽略 |
| 小地图 | 画布右下角，视图菜单开关 | 右下角缩略图 + `Shift+M` | 点击/拖动跳视口，152×100，小于视口 1.5 倍自动收起 |
| 打包导出 | 多选导出直接给 `.zip` + `preview.html` | 导出弹窗「打包为 ZIP」 | store ZIP，零依赖，含 `预览.html` |
| 包内命名 | 画板名 + 倍率，重名编号 | `<画板>@2x.png`、`<画板>@2x-2.png` | UTF-8 文件名，Windows 解压正常 |

---

## 回归结果

- `npx tsc --noEmit` 通过；`cargo check --release` 通过。
- `npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2`：**63 文件 / 449 项全绿**。本批新增：`src/render/minimap.test.ts` 4 项（内容居中与 10× 上限、视口世界矩形反比、视口框最小 3px、像素↔世界互逆与居中跳转）、`src/core/effects.test.ts` +1 项（扩散进轨道留白、缺省 0、±256 夹取）、`src/render/svg.test.ts` +1 项（有扩散走 `feMorphology` + `feComposite`，无扩散仍 `feDropShadow`）、`src/core/schema.test.ts` +3 个断言（±300 / -260 拒绝、-12 接受）。
- 真实 EXE 审计 `tools/cdp-tutorial-batch5-audit.mjs`（工程 `第五批验收.groma`，由 `tools/make-tutorial-batch5-fixture.mjs` 生成）：
  - 投影扩散 `0 / 26 / -14`、模糊 24、内阴影扩散 12 全部对上；
  - 小地图存在、点击后画布指纹变化（`878403781 → 644813340`）、`Shift+M` 隐藏与恢复；
  - ZIP 导出提示 `已打包 6 个文件`，路径以 `.zip` 结尾；包内 7 条目与 `预览.html` 经 `Expand-Archive` 校验。
- 构建：`groma.exe` 3,834,880 B（2026-12-04 13:21:51）；安装包 `Groma_0.1.0_x64-setup.exe` 1,556,335 B；前端 `index-BKOecw0K.js` 876,971 B、`index-DJ9wf_Sy.css` 115,959 B。

