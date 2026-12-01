# Figma 官方教程原样记录：演示视图（Present）与内联预览（Preview）

来源：Figma Learn · Help Center · `https://help.figma.com/hc/en-us/articles/360040318013-Play-your-prototypes`
抓取：2026-12-01（Asia/Shanghai）｜ 配图目录：`docs/tutorial-assets/figma-2026-12-01-preview/`

## 一、教程原文（逐条）

### Play your prototypes

> Prototypes replicate how users might interact with your designs, allowing you to see and test how they work before moving to development. In Figma, build prototypes directly on the canvas. Then, play them to see prototype interactions and animations in action.

> Before playing a prototype, prepare the design so that the prototype plays as desired.
> Then, choose how you'd like to play the prototype:
> - **Preview**：Play the prototype directly in the editor, with an inline preview. See how the prototype works as you build it—all in the same tab.
> - **Present**：Play the prototype in presentation view, in a separate tab. Share the prototype with others or see how it looks on a specific device.

![Preview 与 Present 入口](tutorial-assets/figma-2026-12-01-preview/figma-20-preview-present-menu.jpg)

### Prepare prototypes for play

> The way frames and connections are set up on the canvas impacts how prototypes are played:
> - The design must be within a frame in order to **Preview** or **Present**.
> - If there are prototyping connections, Figma will only display those frames with connections while playing the prototype. Click through each screen or interact with any hotspots.
> - If there are no prototyping connections, you can navigate through frames from the current page.
> - Set up a flow starting point to determine where the user's journey should start. You can set up multiple flow starting points.
> - For presentation view, set the prototype's device type, starting point, and background color in the prototype settings.

### Preview a prototype

> Use inline preview to play your prototype directly on the canvas alongside your design. With inline preview, any design changes are immediately reflected in the preview so you can see changes in real time. When you click another frame on the canvas, the preview jumps to that frame.

![画布内联预览](tutorial-assets/figma-2026-12-01-preview/figma-21-inline-preview.jpg)

> To open inline preview, do one of the following:
> - Click **Preview** in the top toolbar
> - Clicking the preview icon on any flow starting point
> - Use ⇧ Shift Space on your keyboard
>
> From inline preview, you can:
> - Use the left and right arrows to navigate back or forward through the prototype.
> - Restart the prototype from the last selected frame on the canvas. You can also press R to restart.
> - Open the overflow menu to choose from different scaling options for your prototype.
> - Open the prototype in presentation view in a new tab.
> - Click the X to close the inline preview.
> - Resize the preview by clicking and dragging the edge of the preview window. Hold ⇧ Shift to scale it proportionally.

![内联预览工具条](tutorial-assets/figma-2026-12-01-preview/figma-22-inline-toolbar.jpg)

### Overflow menu options

> The overflow menu for the inline viewer contains different scaling and view options for your prototype. The options available will vary depending on whether you have a prototype device selected. Some of these options overlap.

![内联预览溢出菜单](tutorial-assets/figma-2026-12-01-preview/figma-23-inline-overflow.jpg)

> **Fit width**：Scale the prototype so it fills the width of the display. Available only if the prototype device is set to No device or Presentation on the page.
>
> **Responsive**：The contents of the prototype will resize and re-layout as the prototype viewer resizes according to the constraints and auto layout properties applied to the design.
>
> **Follow prototype**：The selected frame on canvas updates to mirror the current frame in inline preview.
>
> **Resize window/device to 100%**：Resizes the viewer or device to 100% of the frame size.
>
> **Respect aspect ratio**：The inline viewer window resizes to match the aspect ratio of the current frame. Available only when a prototype device is set to No device.
>
> **Show device frame**：Show or hide the physical device frame. Available only when a prototype device frame is selected.

### Present a prototype

> Use presentation view to play your prototypes in a new tab. You can interact with hotspots or enter keyboard shortcuts within your prototype.
>
> To open a prototype in presentation view on desktop, click **Present** in the toolbar, or use keyboard shortcut:
> - Mac：⌘ Command ⌥ Option return
> - Windows：Control Alt enter
>
> Figma will present the device against the **Background Color** you selected.

### Presentation view layout

![演示视图：左侧流程栏](tutorial-assets/figma-2026-12-01-preview/figma-24-presentation-sidebar.jpg)

> From the left side of the toolbar, you can:
> - Click the Figma logo to go to the file browser
> - Click to show and hide the left sidebar, where you can select flows and view their descriptions.
> - Click to enter comment mode and add comments to the prototype.

![演示视图：右侧工具条](tutorial-assets/figma-2026-12-01-preview/figma-25-presentation-toolbar.jpg)

> From the right side of the toolbar, you can:
> - Click the arrow next to your avatar and choose to spotlight yourself or follow a presenter
> - Share the prototype
> - Open the options menu to select different settings for the prototype.
> - Click to enter fullscreen mode.

![演示视图：底部翻页、设备与重新开始](tutorial-assets/figma-2026-12-01-preview/figma-26-presentation-bottom.jpg)

> From the bottom of the presentation view, you can:
> - Use the left and right arrows to move between screens.
> - Use the device switcher to switch to a similar device and access other scaling options. Available if a device frame is selected for the page.
> - Click **Restart** or press R to return to the starting point of the current flow. If there are no flows, it will return to the first frame on the canvas.

### Options menu

![演示选项菜单与高级设置](tutorial-assets/figma-2026-12-01-preview/figma-27-options-menu.jpg)

> Click to open the options menu for additional settings.
>
> The following options are always available:
> - **Enable Figma shortcuts**：C to open comments；F to enter fullscreen；when enabled, users can navigate with arrow keys.
> - **Show hints on click**：Hotspot hints help guide users through a prototype. When a user clicks outside of a hotspot, Figma highlights any clickable areas with a blue bounding box.
> - **Make available offline**：Preload your prototypes so you can present them while offline.
> - **Accessibility settings**：Help those with disabilities access and interact with a prototype.
> - **Hide UI**：Hide the toolbar and footer, hide the flows sidebar, update the URL with `&hide-ui=1`, remind you how to restore.
>
> The options menu also contains content and device scaling options to determine how your prototype or device frame displays and resizes.

> Without a device frame：
> - **Actual size (100%)**：Display the prototype based on the full size of the design frame.
> - **Responsive**：Contents resize and re-layout as the viewer resizes according to constraints and auto layout.
> - **Fit width**：Scales the prototype so it fills the width of the display.
> - **Fit width and height**：Shrinks the prototype so that both fit within the viewer window. It will not scale up the prototype.
> - **Fill screen**：Scales horizontally and vertically so that it fills the entire display. It will not overflow any content of the design.
>
> | 条件 | 默认缩放 | 其他推荐/缩放 |
> | --- | --- | --- |
> | First frame wider than 1024px | Actual size (100%) | Responsive |
> | First frame narrower than 1024px | Actual size (100%) | Fit width and height |
> | All frames 16:9, or device type = Presentation | Fill screen | Actual size (100%) |
> | Device type = Custom | Fit width and height | Fill screen、Actual size (100%) |
>
> With device frame：
> - **Responsive**：resize and re-layout per constraints and auto layout.
> - **Fixed size**：Shows the design at 100% within the device.
>
> Device switcher（底部）：
> - **Fit device on screen**
> - **Zoom device to fill screen**
> - **Show device at 100%**
> - **Show device frame**

![设备切换与设备缩放](tutorial-assets/figma-2026-12-01-preview/figma-28-device-switcher.jpg)

### Frame ordering and navigation

> When playing your prototype, you can press →, Space, or N to navigate to the next frame, and ← to navigate to the previous frame. This setting is enabled by default.
>
> The next and previous frames are determined by the frames's position on the canvas or by the prototyping connections you've created.
>
> **Prototypes with a flow starting point**：Figma will create a "history" of frames you've visited. ← goes to the previous frame; → navigates to the next frame or an adjacent frame you haven't visited.
>
> **Prototypes without a flow starting point**：Figma orders frames based on their co-ordinates on the canvas. First, by their x co-ordinate from left to right, then by their y co-ordinate from top to bottom.

## 二、配图里比正文多出来的选项

| 配图位置 | 图上出现、正文没逐条写的项 | Groma 落点 |
| --- | --- | --- |
| figma-20 | Present 快捷键显示为 `⌥⌘↵`、Preview 显示为 `⇧Space`，Preview 带勾 | 顶栏「演示」拆分按钮，菜单里各自标快捷键 |
| figma-22 | 工具条顺序：‹ › ↺ ｜ 缩放、打开演示、关闭 | 内联预览工具条同序 |
| figma-23 | 缩放菜单分隔线后还有 Follow prototype / Resize window to 100% / Reset aspect ratio | 内联溢出菜单三项全做 |
| figma-25 | 顶栏右到左：头像箭头、Share、选项、全屏 | 分享/批注按钮保留但禁用并注明原因 |
| figma-26 | 底部左侧箭头 + `10 / 17` 计数 + 设备名下拉，右侧 Restart + R | 计数、设备切换、Restart 全做 |
| figma-27 | 「Recommended / Other scaling options」分组标题、Responsive 右侧 `Z`、Advanced settings 子菜单、Hide UI 右侧 `⌘\` | 分组标题、Z、子菜单、Ctrl+\ 全做 |
| figma-28 | 设备列表带分辨率（MacBook Air 1280×832、MacBook Pro 14" 1512×982、16" 1728×1117、TV 1280×720）、设备缩放三项带勾、Show device frame | 设备列表按官方分辨率，缩放三项 + 设备框开关 |
| figma-24 | 流程项带勾、下方灰字 `No description` | 流程列表 + 「无描述」 |

## 三、Groma 落点

- 入口：顶栏「演示」主按钮直接进演示视图；右侧 `⌄` 菜单给「演示（Ctrl+Alt+Enter）」「预览（Shift+Space）」，与配图一致。
- 演示视图：深色外壳，顶栏（返回、流程侧栏、批注占位、流程名、分享占位、选项、全屏），左侧流程栏（入口画板判定 + 勾选 + 无描述），底部（上一屏 / `n / 总数` / 下一屏 / 设备下拉 / 重新开始 R）。
- 选项菜单：推荐组（实际尺寸 100%、响应式 Z）、其他缩放组（适应宽度、适应宽高、填满屏幕）、高级设置子菜单（启用快捷键、点击时显示提示、辅助功能占位、离线可用占位）、隐藏界面（Ctrl+\）。
- 设备：无设备 / iPhone 15 Pro / Pixel 8 / iPad Pro 11" / MacBook Air / MacBook Pro 14" / MacBook Pro 16" / TV；底部缩放三档（适应屏幕、放大到填满、设备 100%）+ 显示设备框。设备屏按设备分辨率成框，设计等比缩进屏内居中。
- 快捷键：← →、Space、N、R、Z（有设备框时轮换设备缩放，否则轮换内容缩放）、F 全屏、Ctrl+\ 隐藏界面、Esc 逐级退出。
- 点击提示：开启后点击热区外，所有热区叠一层蓝色描边并脉冲 900ms。
- 内联预览：`Shift+Space` 打开画布浮层，工具条 ‹ › ↺ ｜ 缩放菜单、打开演示、关闭；浮层可拖动边缘缩放；溢出菜单含适应宽度、响应式、跟随原型（画布选择跟随当前屏）、窗口缩到 100%、重置宽高比。
- 流程判定：顶层画板中「内部有连线、自己不被任何连线指向」的画板作为流程入口；没有入口时退回画布顺序第一屏；翻页顺序按 x 再 y。

## 四、真实窗口验收

工程：`演示视图验收.groma`（`tools/make-present-fixture.mjs` 生成，3 屏：欢迎页 → 列表页（纵向滚动 + 固定底栏）→ 详情页）。

- 演示视图打开：流程列表 `["欢迎页"]`、计数 `1 / 3`、舞台 390×780、设备「自定义设备」。
- 选项菜单 7 项齐全；高级设置 4 项齐全；设备菜单 12 项齐全（含 4 档设备与 3 档缩放 + 设备框）。
- Z 切换缩放后舞台宽度变化；→ 后计数为 `2 / 3`；R 回到 `1 / 3`。
- Ctrl+\ 隐藏界面：顶栏消失、出现「Ctrl+\ 或 Esc 恢复工具栏」与右下「显示工具栏」；Esc 恢复。
- 点击时显示提示：点画板空白处后出现 1 个 `.proto-hotspot.is-hint`。
- 内联预览：`Shift+Space` 打开，浮层标题为当前画板名；溢出菜单 5 项齐全。
- 截图：`shots/present-view.png`、`present-options.png`、`present-advanced.png`、`present-device.png`、`present-device-mac.png`、`present-next.png`、`present-bare.png`、`present-hints.png`、`preview-inline.png`、`preview-more.png`、`present-final.png`。

## 五、边界（本轮明确不做）

- 分享原型、批注、Spotlight/Follow presenter、离线可用、辅助功能控制：都需要账号体系、多人会话或读屏桥接，Groma 暂无对应后端，界面保留按钮但禁用并在 `title` 里写明原因，不做假交互。
- Responsive 缩放：内容按位图渲染，开启后是「铺满可用区域」，不做按约束/自动布局的重排。
- 演示背景色、设备类型存在页面级原型设置里；本轮设备只在演示视图内切换，不写回工程。
- 流程描述：模型里没有描述字段，统一显示「无描述」。
