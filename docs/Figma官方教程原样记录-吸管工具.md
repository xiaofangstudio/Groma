# Figma 官方教程原样记录：吸管工具（Eyedropper）

- 原文页：`https://help.figma.com/hc/en-us/articles/27643269375767-Sample-colors-with-the-eyedropper-tool`
- 抓取时间：2026-12-02
- 配图：`docs/tutorial-assets/figma-2026-12-02-eyedropper/figma-48-eyedropper-picker.jpg`、`figma-49-eyedropper-hud.jpg`、`figma-50-eyedropper-style.jpg`

## 原文要点

> All plans. Requires edit access to the file.
>
> Use the eyedropper tool to apply colors to layers by sampling colors from any layer, image, or background image of a page. You can even sample, apply, and create color variables and color styles using the eyedropper.
>
> ### Toggle eyedropper for color fill property
>
> 1. Select the layer you wish to edit.
> 2. Select the eyedropper tool by using the keyboard shortcut:
>    - Mac: Control C or I
>    - Windows: I
>
> ### Sample and apply a color
>
> 1. Select the layer you want to edit.
> 2. Toggle the eyedropper tool, then hover over a layer to view information about the color's appearance, color, and value.
> 3. Click on the color to apply it to the selected layer.
>
> Sampling colors outside the canvas is currently only supported … on macOS. It is not currently supported on the Figma Desktop app for Windows or Figma on a browser.
>
> ### Color variable or style
>
> 1. Select the layer you want to edit.
> 2. Toggle the eyedropper tool, then hover over a pixel containing a color variable or color style.
> 3. While holding Shift, click on the layer to apply the variable or style to the selected layer.
>
> ### Switch between color models
>
> While sampling a color with the eyedropper tool, you can press Tab on your keyboard to switch to view the color values in a different color model. You can switch between Hex, RGB, HSL, and HSB.
>
> ### Copy a color to the clipboard
>
> 1. Deselect everything on the canvas by pressing Esc on your keyboard.
> 2. Toggle the eyedropper tool.
> 3. Click anywhere to copy the color information to your clipboard.

## Groma 落地

- 工具：`Tool` 新增 `eyedropper`，按 `I` 切换、再按 `I` 或 `Esc` 退回移动工具；顶栏「文字 / 钢笔」后新增吸管按钮（快捷键标签 I）。
- 取样：直接读主画布像素，画板底色、图片、图形与背景都能取；按设备像素比换算，越界或画布被污染时返回空，不写坏颜色。
- 预览：悬停时在光标右下显示浮层，含色块、十六进制值与提示；有选中层显示「点击应用」，空选显示「点击复制」。
- 应用：点击后调用 `editor.applySampledColor()`，只对锁定的跳过；文字、矩形、画板等有纯色填充时替换该层纯色；只有描边时改描边颜色；既无填充也无描边时在顶部补一层纯色。一次点击记一条 batch 历史，可撤销。
- 空选复制：没有选中层时点击画布，把十六进制值写入剪贴板，浮层提示「已复制」。
- UI：浮层为纸感白底、墨色细边、色块 + 等宽十六进制 + 浅灰提示，不挡画布点击。

## 验收

真实 EXE（`tools/cdp-eyedropper-audit.mjs`，工程 `吸管验收.groma`，由 `tools/make-eyedropper-fixture.mjs` 生成：画板内绿色来源块 `#27AE60`、灰色目标卡 `#D9D9D9`、深色标题 `#221C00`）：

1. 选中目标卡，按 `I`，移到来源块：浮层显示 `#27AE60`；
2. 点击来源块：目标卡填充由 `#D9D9D9` 变 `#27AE60`，右栏填充值同步；
3. 选中文字，再点来源块：文字颜色由 `#221C00` 变 `#27AE60`；
4. 全程工具保持吸管态，画布选中与其它图层不受影响。

截图 `shots/eye-hover.png`、`shots/eye-after.png`、`shots/eye-text.png`。

## 差异

| 项 | Figma | Groma |
| --- | --- | --- |
| 快捷键 | Windows `I`，Mac `Control C` / `I` | `I` 切换，`Esc` 退出 |
| 入口 | 工具栏 / 颜色选择器 | 顶栏吸管按钮 + `I` |
| 预览 | 悬浮卡显示颜色、模型与变量名 | 色块 + HEX + 操作提示 |
| 取样范围 | 当前页任意图层、图片、背景；macOS 可全屏取样 | 当前画布任意像素，含图片与背景；不支持画布外 |
| 应用目标 | 当前填充 / 描边 / 效果等属性 | 纯色填充优先，其次描边，没有则补填充 |
| 空选点击 | 复制颜色到剪贴板 | 同，提示「已复制」 |
| 颜色模型 | Tab 切 Hex / RGB / HSL / HSB | 仅 Hex |
| 样式 / 变量 | Shift 点击套用，Ctrl+Shift+Enter 新建 | 未接样式与变量 |

## 边界

- 不读取颜色样式或变量，Shift 套用与「新建样式 / 变量」弹窗未做。
- 不切换 Hex / RGB / HSL / HSB，浮层固定显示 Hex。
- 渐变填充不会被改成取样色；若图层只有渐变，会补一层纯色在顶部（可用撤销回退）。
- 只取应用内画布像素，不支持 Figma macOS 那种跨应用全屏取样。
