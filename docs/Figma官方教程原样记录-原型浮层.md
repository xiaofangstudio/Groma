# Figma 官方教程原样记录：原型浮层（Overlays）

来源：Figma Learn · Help Center · `https://help.figma.com/hc/en-us/articles/360039818254-Create-overlays-in-your-prototypes`
旁证：`https://help.figma.com/hc/en-us/articles/360040035874-Prototype-actions`、`.../360040314193-Guide-to-prototyping-in-Figma`
抓取：2026-12-01（Asia/Shanghai）｜ 配图目录：`docs/tutorial-assets/figma-2026-12-01-overlay/`

## 一、教程原文（逐条）

> Prototypes often require transitions between screens in a design. For some interactions, you may want to keep the user on the same screen, but show additional information.
>
> Overlays allow you to show new content or information above the current screen in a prototype. Use overlays to prototype:
> - Alerts or confirmations
> - Interactive hamburger menus
> - Tooltips and additional information
> - On-screen keyboards

### Overlay actions

> In a prototype connection, an action usually takes the user from **A** to **B**. When the action is an overlay, Figma shows the overlay above the current screen.
>
> Figma usually applies interaction settings to just that the connection. When you create an overlay, Figma applies those settings to the overlay itself, not the connection. This allows you to apply those settings once and reuse that overlay across your prototype.
>
> **Tip!** You can create interactions between overlays using the **Swap overlay** action.

### Create an overlay

> You create an overlay when you define the interaction of a connection. Overlays can be triggered from any object, layer, group or frame. The overlay must be inside a frame.
>
> 1. Click the **Prototype** tab in the right sidebar.
> 2. Hover over the object you want to start the overlay from. Click on the prototype node and drag a connection to the frame you want to become the overlay.
> 3. Now you can customize the interaction. There are three aspects of the interaction, the trigger, action and destination.
>    1. Select what kind of interaction will trigger the animation.
>    2. Select **Open overlay** from the actions.
>    3. Figma determines the **Destination** based on where the connection ends.

![从对象拉线到浮层画板](tutorial-assets/figma-2026-12-01-overlay/figma-29-overlay-connections.jpg)

![Interaction details：触发 + 动作 + 目标](tutorial-assets/figma-2026-12-01-overlay/figma-30-interaction-details.jpg)

> There are a few aspects of an overlay that you can customize:
> 1. **Position**：The location of the overlay relative to the original frame. Choose from seven default options or set a position manually.
> 2. **Close when clicking outside**：Check this setting to dismiss the overlay when a user clicks outside the overlay's dimensions.
> 3. **Add background behind overlay**：Check this setting to add a background color behind the overlay and in front of the current frame. Set both the color and the opacity.
> 4. In the Animation section, customize how the overlay will appear. Select the transition and any additional settings, including direction, easing, and duration.

![浮层面板：位置、点击外部关闭、背后遮罩](tutorial-assets/figma-2026-12-01-overlay/figma-31-overlay-settings.jpg)

![浮层动画：转场、方向、缓动、时长](tutorial-assets/figma-2026-12-01-overlay/figma-32-overlay-animation.jpg)

> **Tip!** Add GIFs to your overlays to simulate more advanced animations. GIFs show up as static images in the Editor, but playback as GIFs in Presentation View.

### Swap between overlays

> When working with overlays, you can choose the **Swap overlay** action. This allows you to keep the existing settings while you swap one overlay for another.
>
> Let me now use the **Swap overlay** action. 1. The user clicks on the help icon, which opens the first overlay. 2. They select the `Get Help` option from the menu. 3. We replace the `Help menu` overlay with a `Chat window` overlay.
>
> Note: Figma doesn't record **Swap overlay** actions in a prototype's history. When you create a **Back** action from a **Swap overlay** transition, Figma will take you back to the previous screen, not the previous overlay.
>
> 1. Select the first overlay in the canvas.
> 2. Open the **Prototype** tab in the right sidebar.
> 3. In the **Trigger** field, choose the type of interaction you want to use as the trigger.
> 4. In the **Action** field, select **Swap overlay**.
> 5. In the **Destination** field, select the overlay you'd want to swap to.
> 6. Customize the **Animation** with transition, direction, easing, and duration settings.
> 7. Preview your overlay in Presentation view.
>
> Note: You can't set a different position for the new overlay. Figma places the new overlay in the same position as the original overlay.

### Edit or delete an overlay

> Unlike other actions, overlay settings are applied to the overlay and not the connection. This means you can update the overlay's settings in one place.
>
> You can only edit or remove an overlay in **Prototype** mode.
>
> 1. Identify an overlay using the blue icon. This will appear next to the frame in the canvas.
> 2. Click the icon to view overlay's settings in the right sidebar.
> 3. Make any changes to the overlay, as required.
>
> Delete Overlay: drag the connection to an empty part of the canvas / select the overlay and press Delete / remove all connections / use Swap overlay.

### Prototype actions（同批旁证）

> - **Navigate to**：跳转到另一个画板。
> - **Back**：回到上一屏。
> - **Open overlay**：在当前画板之上打开目标画板，可做弹窗、提示、菜单。
> - **Close overlay**：关闭盖在当前画板上的浮层。
> - **Swap overlay**：用另一个画板替换当前浮层，沿用原浮层设置；从普通画板触发时行为类似 Navigate to。
> - **Open link**：打开外部链接。

## 二、图里比正文多出来的选项

| 配图位置 | 图上出现、正文没逐条写的项 | Groma 落点 |
| --- | --- | --- |
| figma-30 | Interaction details 表头 + 关闭 ×；触发 `On Drag` 展开箭头；动作 `Navigate to` + 目标 `Profile/Photos` | 右栏新增「动作」下拉（导航到/打开浮层/交换浮层/关闭浮层/返回）；触发沿用点击/悬停/按下 |
| figma-31 | `Centered ⌄` 右侧三个对齐图标（居中/贴边/贴底） | 位置下拉八项（七预设 + 手动），不用图标切换 |
| figma-31 | 两个勾选框：Close when clicking outside / Add background behind overlay；勾选后才出现颜色与透明度 | 「点击浮层外部关闭」勾选；「背后遮罩」三档（无/变暗/模糊）+ 强度百分比 |
| figma-32 | Animation 行：`Push ⌄` + 四向箭头；缓动 `Ease in & Out` + 时长 `300ms`；`Smart Animate Matching Layers` 勾选；底部预览缩略图 | 转场沿用既有的瞬时/溶解/滑动/智能动画 + 时长；浮层出现用 180ms 淡入上移 |
| figma-29 | 画布上的浮层角标（蓝色浮层图标）与连接线；`4×16` 尺寸标签 | 画布暂不画画板角标，连接线沿用既有的原型连线 |
| Swap 小节 | 交换后新浮层不能改位置，沿用原浮层 | 交换时保留位置与遮罩 |

## 三、Groma 落点

- 数据：`PrototypeLink.action`（navigate / back / open-overlay / swap-overlay / close-overlay）；`SceneNode.overlay`（position、offsetX/offsetY、closeOnClickOutside、background、backgroundOpacity）挂在**浮层画板本身**，与 Figma「设置落在 overlay 上，不在连接上」一致。
- 播放器：浮层栈，`open-overlay` 入栈、`swap-overlay` 换栈顶、`close-overlay` 清空、`back` 清空并回上一屏；浮层按画板原尺寸绘制在基准画板的定位盒里，遮罩支持变暗与模糊；点击外部与 Esc 都可关闭栈顶。
- 检查器：任何连接先选「动作」，再选目标；选中被「打开/交换浮层」指向的画板时，原型段出现「浮层」组——位置、手动 X/Y、背后遮罩、强度、点击外部关闭。
- 浮层里的热区照常可点：浮层画板自己的连接在浮层坐标系里计算。
- 边界：浮层动画只做淡入上移，不接 Push/Move in/Smart Animate 的逐层补间；浮层不能拖动；画布不画浮层角标；`Back` 的动作只回上一屏，不维护浮层历史。

## 四、真实窗口验收

工程：`浮层验收.groma`（`tools/make-overlay-fixture.mjs`，主页 → 菜单浮层 → 删除确认浮层）。

- 打开浮层：浮层 300×220 居中（left 0.115 / top 0.359 / 宽 0.769 / 高 0.282 的相对比例），遮罩不透明度 0.45。
- 交换浮层：换成 300×180 的确认浮层，仍在同一位置（0.385 / 0.231），遮罩变为 `blur(6px)`、强度 0.2。
- 关闭浮层：「关闭浮层」动作后浮层数量 0。
- 点击外部关闭：再开 1 层，点遮罩后 0。
- Esc：只关浮层、不退出演示（`overlays 0 / present true`）。
- 检查器：选中菜单浮层后出现「浮层」组，动作 `navigate`、位置 `center`、遮罩 `dim`、遮罩强度与「点击浮层外部关闭」齐备。
- 截图：`shots/overlay-menu.png`、`shots/overlay-swap.png`、`shots/overlay-inspector.png`、`shots/overlay-final.png`。
