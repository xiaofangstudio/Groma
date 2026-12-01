# Figma 官方教程原样记录：Type settings 全量选项

> 记录日期：2026-12-01 ｜ 来源：Figma Learn 官方 Help Center，文章 `Explore text properties`。
> 原文英文逐条保留，中文只做操作解释；四张官方配图下载到 `docs/tutorial-assets/figma-2026-12-01/`，不依赖外链。
> 本轮原则：**不止抄文章正文点到的那一个功能，配图里 Typography / Basics / Details 面板上出现的每个选项都算教程内容**，能落地的全部落进 Groma，落不了的写清原因。

来源：https://help.figma.com/hc/en-us/articles/360039956634-Explore-text-properties

## 一、教程原文：Typography 区

> "You'll find the most common text properties in the **Typography** section of the right sidebar."

1. Select to create and apply text styles.（文本样式入口）
2. Select the font name to browse a list of web fonts, fonts installed on your computer, and shared fonts to find a typeface or font family.（字体族）
3. Select a font weight or style.（字重 / 字型）
4. Adjust the font size of your text.（字号）
5. Use line height to adjust the vertical distance between lines of text.（行高）
6. Use letter spacing to adjust the horizontal distance between letters.（字距）
7. Adjust the horizontal alignment of text within the text box.（水平对齐）
8. Adjust the vertical alignment of text within the text box.（垂直对齐）
9. Click to open the type settings panel and explore more text properties.（右上角四点 → Type settings）

![Typography 区：字体、字重、字号、行高、字距、水平/垂直对齐与 Type settings 入口](./tutorial-assets/figma-2026-12-01/figma-16-typography.jpg)

面板上的可见细节：`Line height` 前是 `A̲` 图标、`Letter spacing` 前是 `|A|`；对齐区分**两组各三个**——横向 左/中/右，纵向 上/中/下；最右是 Type settings 图标。

## 二、教程原文：Type settings

> "The **Type settings** menu gives you access to additional text properties and OpenType features."
> "Type settings are grouped under two tabs: **Basics** and **Details**. If the font you're using is a variable font, you'll also see a **Variable** tab."
> "You can use the **preview** at the top of the type settings panel to see how a particular property or OpenType feature looks."

### Basics 页（配图里逐项可见）

- Adjust the **horizontal alignment** of text.（对齐，含两端对齐）
- Apply **decoration** to text, like strikethrough and underline.（删除线 / 下划线，配图里还有第三项 + 箭头展开）
- Adjust the **letter case**. Choose from uppercase, lowercase, capitalize, and small caps.（四档）
- Toggle **vertical trim**.（垂直裁剪，配图是 `Ag` / `Ag` 两个状态的图标）
- Create **numbered or bulleted lists**.（列表样式，配图三档：无 / 编号 / 项目符号）
- Change the **spacing between paragraphs** of text.（段距）
- Toggle **Truncate text** to hide any content that goes beyond the maximum number of lines.（截断）
- Set the **maximum number of lines** to determine when your text will be truncated.（最多行）
- Select a **Wrap style** to control where lines break when text wraps to more than one line.（换行策略）

![Type settings · Basics：Alignment / Decoration / Case / Vertical trim / List style / Paragraph spacing / Truncate / Max lines / Wrap style](./tutorial-assets/figma-2026-12-01/figma-17-type-basics.jpg)

### Details 页（配图里逐项可见）

- Adjust **Indentation** settings:
  - Adjust **paragraph indentation** to offset the first line of text in a paragraph.
  - Toggle **hanging quotes**（教程正文写作 hanging punctuation）
  - Toggle **hanging lists**
- Use **Letter case** to transform text into another case, this is a non-destructive action. Choose from uppercase, lowercase, capitalize, and small caps. If available, you can also toggle **case-sensitive forms** and **capital spacing**.
- Adjust properties related to **Numbers**, such as **style**, **position (superscript and subscript)**, **fractions**, and more.
- Adjust any **OpenType** features. These can vary between fonts. For example: in the Inter font, you can adjust Letter forms, Stylistic sets, Character variants, Horizontal spacing, and present numbers as fractional denominators and numerators.
- Click to close the type settings panel.

![Type settings · Details：Indentation（Hanging punctuation / Hanging lists / Paragraph indent）、Letter case（Case / Case-sensitive forms / Capital spacing）、Numbers](./tutorial-assets/figma-2026-12-01/figma-18-type-details.jpg)

### Variable 页

> "A variable font is a font that provides a range of dynamic font variations for a typeface in a single file."

- Weight（配图 400，滑杆）
- Slant（配图 100，滑杆）

![Type settings · Variable：Weight 与 Slant 滑杆](./tutorial-assets/figma-2026-12-01/figma-19-type-variable.jpg)

## 三、配图里“顺带”出现、正文没单独点名的选项

这正是本轮重点：只看文章会漏掉这些，必须按图抄。

| 面板位置 | 选项原文 | 说明 |
| --- | --- | --- |
| Basics · Alignment | 四个横排图标 | 前三个是左/中/右，**第四个是两端对齐** |
| Basics · Decoration | `—` / `U` / `S` + `›` | 无装饰 / 下划线 / 删除线，`›` 表示还有更多装饰 |
| Basics · Case | `—` `AG` `ag` `Ag` `Ac` | 原始 / 全大写 / 全小写 / 首字母大写 / 小型大写 |
| Basics · Vertical trim | `Ag` 两态 | 去掉字体上下留白 |
| Basics · List style | `—` / 编号 / 项目符号 | 三档 |
| Details · Indentation | Hanging punctuation / Hanging lists / Paragraph indent | 悬挂标点、悬挂列表、首行缩进 |
| Details · Letter case | Case + Case-sensitive forms + Capital spacing | 大小写之外还有两个字体特性开关 |
| Details · Numbers | style / position / fractions | 数字样式、上下标、分数 |

## 四、Groma 落点对照

| 选项 | 状态 | 落点 |
| --- | --- | --- |
| 水平对齐 + 两端对齐 | 已做 | `SceneNode.align` 增加 `justify`；Canvas 按空格或逐字分配剩余宽度，SVG 用 `textLength + lengthAdjust`，HTML 用 `text-align:justify` |
| 垂直对齐 上/中/下 | 已做 | `verticalAlign`，三套渲染器都按 `(h - 文本总高)` 计算基线 |
| 下划线 / 删除线 | 已做 | `textDecoration`，Canvas 逐行画线，SVG `text-decoration`，HTML 同名 CSS |
| 字母大小写四档 + 小型大写 | 已做（小型大写按 0.85 倍大写近似） | `letterCase`，`applyLetterCase()` 在排版前转换，源文本不改 |
| 悬挂标点 | 已做 | `hangingPunctuation`，行首标点左移一个字符宽，裁剪区向左扩 |
| 悬挂列表 | 已做 | `hangingLists`，序号/项目符号画在文本框左侧外，裁剪区按前缀宽度外扩 |
| 首行缩进 | 已做 | `paragraphIndent`，只收窄每段第一行的可用宽度，后续行不受影响 |
| 列表间距 | 已做 | `listSpacing`，仅列表样式生效，计入 Auto height |
| 垂直裁剪 | 已做（按字号比例近似） | `verticalTrim`，文本上移半个裁剪量，Auto height 同步收紧 |
| 列表样式三档 | 已做 | `listStyle: none / bullet / number`，序号按**段落**编号，折行不重复编号 |
| Truncate / Max lines / Wrap style | 上一批已做 | `truncateText` / `maxLines` / `wrapStyle` |
| 段距 | 已做 | `paragraphSpacing` |
| Case-sensitive forms / Capital spacing | 未做 | 需要字体级 OpenType 特性，Canvas 2D 无对应开关，做了也只能是假开关 |
| Numbers（style / position / fractions / slashed zero） | 未做 | 同上，属 OpenType 数字特性；Groma 当前无文本选区模型，无法只作用选中数字 |
| OpenType（Letter forms / Stylistic sets …） | 未做 | 随字体不同而变，需要字体特性探测 |
| Variable（Weight / Slant 滑杆） | 未做 | 需要可变字体轴读取与渲染管线支持 |

## 五、真实窗口验收（2026-12-01）

工程：`C:\Users\ASUS\Documents\Groma\教程三组验收.groma`，新增画板「文本面板全部选项」，脚本 `tools/cdp-tutorial3-audit.mjs` 追加断言：

- 悬挂列表样例：`悬挂标点`、`悬挂列表` 两个开关为开；首行缩进 = 24；列表间距 = 10；段距 = 6。
- 大写标题：大小写 = upper；下划线按钮 `aria-pressed=true`；画布文字全大写且有下划线。
- 两端对齐正文：两端对齐按钮 `aria-pressed=true`，首行撑满、末行自然收尾。
- 垂直居中样例：垂直居中按钮 `aria-pressed=true`；垂直裁剪为开；文字落在 96 高文本框的垂直中线上。

截图：`shots/tutorial3-type-indent.png`、`tutorial3-type-case.png`、`tutorial3-type-vertical.png`、`tutorial3-final.png`。

## 六、实现边界

- 列表编号改为**按段落**计数后，折行不再生成新编号；这与 Figma 的列表行为一致，也顺带修掉了旧实现“每行都加序号”的偏差。
- 悬挂标点/悬挂列表会把字画到文本框外，因此两条渲染路径都把裁剪区向左扩（Canvas 扩 `fontSize + 前缀宽`，SVG 不裁剪），否则悬挂内容会被切掉。
- HTML 导出是近似保真：悬挂列表仍按行内前缀输出，不做负边距悬挂。
