# Figma 官方教程原样记录：滚动 / 自动布局绝对定位 / 文本换行

> 记录日期：2026-11-30 ｜ 来源：Figma Learn 官方 Help Center。按教程原有顺序逐条落档，界面原文保留英文，中文只做操作解释；配图全部下载到 `docs/tutorial-assets/figma-2026-11-30/`，不依赖外链。
>
> 对应 Groma 实现：`src/core/types.ts`、`schema.ts`、`autoLayout.ts`、`textLayout.ts`、`src/render/draw.ts`、`src/ui/PrototypePlayer.tsx`、`src/ui/RightPanel.tsx`。

## 一、教程 A：Prototype scroll and overflow behavior

来源：https://help.figma.com/hc/en-us/articles/360039818734-Prototype-scroll-and-overflow-behavior

### A1 教程给出的适用场景

- Scroll up and down a long page of content：上下滚动长页面。
- Scroll left and right to view different elements in a slider：左右滚动查看轮播内容。
- Pan or scroll in any direction, like in an interactive map：像地图一样任意方向平移。
- Fix objects like navigation bars and menus to one position on the page while scrolling：滚动时把导航栏、菜单固定在原位。
- Create “sticky objects” that stay in place at the top of the frame once you scroll past them：滚过之后吸附在画板顶部的 Sticky 对象。

### A2 三步总流程

1. **Prepare frames for scrolling**：让内容超出画板边界。
2. **Apply scroll overflow to frame**：给画板设置 `Vertical / Horizontal / Both directions / No scrolling`。
3. **Apply scroll position to the objects within frame**：给画板内对象设置 `Scroll with parent / Fixed / Sticky`。
4. 多画板跳转时，再决定 **Preserve scroll position** 还是 **Reset scroll position**。

### A3 准备滚动：内容必须超出画板

教程步骤：

1. 选中要滚动的画板。
2. 打开右侧 **Design** 面板。
3. 悬停到画板边缘，出现缩放光标。
4. 拖动包围盒改画板尺寸，让内容伸出画板。

按住修饰键可临时忽略约束与自动布局缩放：Mac 为 `⌘ Command`，Windows 为 `Ctrl`。改完后到左侧 **Layers** 检查子对象仍嵌在父画板下。

配图：画板内红色块 + 多块黄色卡片，右侧是 393×711 画板与 Layers 层级。

![画板内容超出边界](./tutorial-assets/figma-2026-11-30/figma-01-frame-content.jpg)

### A4 Clip content：裁掉画板外内容

教程步骤：

1. 选中画板。
2. 打开右侧 **Design** 面板。
3. 在 **Layout** 区勾选 **Clip content**。

配图：画板 393×711，右侧 Layout 区勾选 Clip content。

![Clip content 开关](./tutorial-assets/figma-2026-11-30/figma-02-clip-content.jpg)

### A5 给画板设置 Scroll overflow

教程明确：overflow 只能应用于 frame，包括顶层画板和嵌套在其他画板/图层内的画板。

1. 选中画板。
2. 打开右侧 **Prototype** 面板。
3. 在 **Scroll behavior** 区打开 **Overflow** 下拉。
4. 选择：
   - `No scrolling`
   - `Horizontal`
   - `Vertical`
   - `Both directions`

配图：右侧 Prototype 面板的 Overflow 下拉，当前为 `Vertical`。

![Overflow 下拉](./tutorial-assets/figma-2026-11-30/figma-03-overflow.jpg)

若出现提示 “For scrolling to work on this frame, the content needs to be bigger than the frame”，说明内容还没有超出画板，需要回到 A3。

### A6 四个 Overflow 选项的原文定义

- **Vertical**：上下滑动，模拟长网页或 App 长内容。
- **Horizontal**：左右滑动并保持纵向位置，适合商品、图库、资料库的横向列表。
- **No scrolling**：任何方向都不能滚，超出画板的内容不可见。
- **Both directions**：横纵都能滚，适合地图或放大图片。

配图：纵向滚动的旅行详情页。

![Vertical 纵向滚动](./tutorial-assets/figma-2026-11-30/figma-04-vertical.jpg)

配图：横向滚动的分类卡片列表。

![Horizontal 横向滚动](./tutorial-assets/figma-2026-11-30/figma-05-horizontal.jpg)

配图：Both directions 的详情页。

![Both directions 双向滚动](./tutorial-assets/figma-2026-11-30/figma-06-both.jpg)

### A7 给画板内对象设置 Scroll position

教程步骤：

1. 选中对象、分组或组件；它必须位于已经设置 overflow 的画板内。
2. 打开右侧 **Prototype** 面板。
3. 在 **Scroll behavior** 区打开 **Position** 下拉。
4. 选择 `Scroll with parent / Fixed / Sticky`。每个图层只能设置一种。

配图：右侧 Prototype 面板的 Position 下拉，当前为 `Scroll with parent`。

![Position 下拉](./tutorial-assets/figma-2026-11-30/figma-07-position.jpg)

### A8 Scroll with parent

对象随画板一起上下移动，用于长页面正文。

配图：手机内全部卡片都是 `Scroll with parent`。

![全部 Scroll with parent](./tutorial-assets/figma-2026-11-30/figma-08-scroll-parent.jpg)

### A9 Fixed

Fixed 对象在滚动时不动，可把状态栏固定到设备顶部，或把菜单固定到画板底部。

教程明确限制：**自动布局画板内的对象不能设为 Fixed，除非该对象已经应用 absolute position（现名 Ignore auto layout）**。

配图：顶部与底部 Fixed，中间卡片 Scroll with parent。

![Fixed 顶栏与底栏](./tutorial-assets/figma-2026-11-30/figma-09-fixed.jpg)

教程补充：

- 设成 Fixed 后，Figma 会把它移到画板内其他图层上方，并在左侧 Layers 标记为 **Fixed**；滚动对象不能盖在 Fixed 层上方。
- Layers 面板会分成 **FIXED** 与 **SCROLLS** 两组。

配图：Layers 中的 `FIXED / header` 与 `SCROLLS / object 6…`。

![Layers 的 FIXED 分组](./tutorial-assets/figma-2026-11-30/figma-10-fixed-layers.jpg)

### A10 Sticky

Sticky 只能用于具备纵向滚动的画板内。对象一开始随内容滚动，顶边到达父画板顶边后停住；往回滚时重新脱离并下移。

配图：中间黄色卡片标为 `Sticky`，随滚动吸顶。

![Sticky 吸顶](./tutorial-assets/figma-2026-11-30/figma-11-sticky.jpg)

嵌套限制：Sticky 对象若嵌在另一个图层内，只在**直接父层**范围内吸顶；直接父层滚出视口时，它跟着父层继续滚出。

配图：Secondary frame 内的 Sticky 受黄色父层边界限制。

![嵌套 Sticky 受父层限制](./tutorial-assets/figma-2026-11-30/figma-12-sticky-nested.jpg)

叠放顺序：Sticky 下方的图层从它后面滚过，上方的图层从它前面滚过；要改叠放顺序就改 Layers 顺序。自动布局画板默认 `Last on top`，可在自动布局设置里改为 `First on top`。

### A11 Preserve / Reset scroll position

- **Preserve scroll position**：跨画板跳转时保留用户当前滚动位置。
- **Reset scroll position**：跳转时回到顶部。

教程把这件事归入 prototype state management：滚动位置、交互组件、视频状态都可以被保留。

## 二、教程 B：Explore auto layout properties — Ignore auto layout

来源：https://help.figma.com/hc/en-us/articles/360040451373-Explore-auto-layout-properties

教程原文要点（Ignore auto layout 小节）：

- 该功能旧名是 **absolute position**，改名后行为不变。
- 开启后对象**退出自动布局流**，但仍留在自动布局画板里；它和周围兄弟互不影响，缩放、移动时也不互相挤开。
- 类似 CSS 的 absolute position，可以相对父容器精确放置。
- 这类对象按普通画板内对象处理，因此**可以应用约束**；其他自动布局设置（缩放、布局选项）对它不可用。
- 两种开启方式：
  1. 选中自动布局画板的子层，在右侧面板点 **Ignore auto layout**。
  2. 按住 `⌃ Control` 把对象拖进自动布局画板。
- 约束补充：自动布局子层通常不能加约束，唯一例外就是忽略自动布局流之后。

配图：教程该节没有单独截图；对应操作在自动布局设置面板内，Groma 落在子层检查器的“布局尺寸”段。

## 三、教程 C：Explore text properties — Truncate / Max lines / Wrap style

来源：https://help.figma.com/hc/en-us/articles/360039956634-Explore-text-properties

### C1 入口

1. 选中文本层。
2. 右侧 **Typography** 区。
3. 点右上角设置图标打开 **Type settings**。
4. 在 **Details** 标签页里找到 Truncate text、Max lines、Wrap style。

配图：Typography 区，右上角四点图标就是 Type settings 入口。

![Typography 与 Type settings 入口](./tutorial-assets/figma-2026-11-30/figma-13-text-settings.jpg)

配图：Type settings 的 Basics / Details / Variable 三个标签，Details 内含缩进、大小写、数字等设置。

![Type settings 三标签](./tutorial-assets/figma-2026-11-30/figma-15-type-settings.jpg)

### C2 Truncate text

教程原文：Truncate text 隐藏超出文本框的内容，并在末尾加省略号 `...` 表示还有被隐藏的文本。

### C3 Max lines

- Max lines 决定截断前最多显示几行。
- 只有开启 **Truncate text** 后才可用。
- 条件：文本 resizing 为 **auto height** 或 **auto width**；若文本在自动布局内，纵向 resizing 需为 **hug contents**。
- 自动布局文章补充：图层不能同时拥有 max height 和固定 max lines；加 max height 会把 max lines 设为 Auto，设置固定 max lines 会移除 max height。

### C4 Wrap style

教程原文三档：

- **Auto**：每行尽量塞满再换行，行长度可能不均，最后一行可能很短。默认值。
- **Balance**：尽可能把文本均匀分配到每一行，让各行长度接近。适合标题、按钮、徽章、Tooltip 等短文本；不建议超过六行。
- **Pretty**：保持每行较满，但调整最后四行，避免最后一行只剩一个孤词。适合正文、描述等长文本。

作用层级：

- **Text layer**：整层文本。
- **Paragraph**：双击进入文本，把光标放某段或跨段选择后设置。
- **Text style**：所有使用该文本样式的图层。

限制：Wrap style 只影响会折成多行的文本；单行文本、以及 resizing 为 **Auto width** 的文本不生效（Auto width 只在按 Enter/Return 时换行）。

Dev Mode 映射：Balance 输出 `text-wrap: balance;`，Pretty 输出 `text-wrap: pretty;`，Auto 不加属性。

配图：标题与正文截断示例，底部有 `Read more →`。

![文本截断示例](./tutorial-assets/figma-2026-11-30/figma-14-truncate.jpg)

## 四、Groma 落点对照

| 教程能力 | Groma 数据/入口 | 当前行为 | 边界 |
| --- | --- | --- | --- |
| 画板滚动 | 画板右栏“滚动”下拉，字段 `scrollOverflow` | 无 / 垂直 / 水平 / 双向；演示时按方向夹取滚轮 | 只对 Frame 生效 |
| 裁剪超出 | 画板右栏“裁剪超出画板” | 控制画板内容裁剪 | 跟滚动开关分开 |
| Scroll with parent | 子层右栏“滚动位置”默认项 | 跟底图一起位移 | 无 |
| Fixed | 子层“滚动位置 = 固定” | 从底图剔除后单独贴回，始终停在原位 | 自动布局内必须先勾“忽略自动布局”，否则禁用并提示 |
| Sticky | 子层“滚动位置 = 吸顶” | 先随滚动，到顶停住；支持嵌套在分组内，按直接父层上下界停靠/离开 | 只支持纵向滚动；水平滚动时禁用 |
| 固定层置顶 | 播放器覆盖层顺序 | Fixed 覆盖层排在所有滚动内容之后 | 与 Figma“滚动对象不能盖 Fixed”一致 |
| 保持滚动位置 | 原型连接右栏“保持滚动位置” | 记录每个画板上次滚动位置，跳转/返回时按开关恢复；关闭则回顶 | 只记录本次演示会话 |
| Ignore auto layout | 自动布局子层“忽略自动布局（绝对定位）” | 退出流式排版、保留自身 x/y；父级 Hug 不计它；画布可手动拖 | 约束仍沿用普通子层逻辑 |
| Truncate text | 文本右栏“截断文本” | 超出 maxLines 截断并补 `…` | 需固定宽度才会按宽折行 |
| Max lines | 文本右栏“最多行” | 1–100 的整数 | 未开截断时仅保存不生效 |
| Wrap style | 文本右栏“换行” | 自动 / 均衡 / 末行避孤 | 单行和 Auto width 不换行；均衡只做同分行数内收窄 |

## 五、真实窗口验收

工程：`C:\Users\ASUS\Documents\Groma\教程三组验收.groma`

- 绝对定位：选中 `绝对定位徽标`，右栏“忽略自动布局”勾选，X=236、Y=18，画布位置不参与流。
- 文本：`截断标题` 固定宽 240、17px、最多 2 行，右栏显示“换行 = 均衡”“截断文本 = 开”“最多行 = 2”，画面在第二行末补省略号；正文“均衡换行正文”三行长度接近。
- 滚动：390×700 画板，内容高 980；演示后滚轮下滚 700，Sticky 条吸到顶边，底部 Fixed 导航保持原位，内容继续从下方经过。

截图：

- `shots/tutorial3-absolute.png`
- `shots/tutorial3-text.png`
- `shots/tutorial3-scroll-settings.png`、`shots/tutorial3-sticky-setting.png`
- `shots/tutorial3-scroll-before.png`
- `shots/tutorial3-scroll-after.png`

## 六、尚未照搬的部分

- Figma 的 Layers 面板会把 Fixed/Scrolls 分组显示；Groma 图层树暂不另起分组，只在检查器标注滚动位置。
- Figma 的 Sticky 叠放顺序由 Layers 面板直接控制，上方图层可从 Sticky 前面滚过；Groma 的 Sticky 覆盖层统一在滚动内容之上，尚未复刻夹层叠放。
- Figma 的 max lines 与 max height 互斥联动；Groma 只做 max lines，尚未接 max height。
- Figma 的 Wrap style 可下沉到段落和文本样式；Groma 先做整层级。
- Figma 的 Preserve scroll 是跨画板状态管理的一部分；Groma 只覆盖滚动位置，不含交互组件/视频状态。

