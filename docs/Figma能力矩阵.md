> P0 补充（2026-12-07 15:28）：补 E03「自定义预览尺寸按画板记忆」。自定义宽高不再只存活于当前弹层：加入后写入本机 `localStorage`，按画板 id 分开存；关闭重开、重启 EXE 都会恢复输入框数值、恢复「自定义」卡并重新按约束渲染；点「移除自定义」同时清掉该画板记录。存储值 240–4096、坏 JSON / 越界值自动忽略，隐私模式禁用存储时退回当前会话，不影响预览与复制 PNG。真实 EXE `响应式高度验收.groma`：加 620×920 后关闭再开，输入框仍为 620 / 920，卡片仍为五张且含「620 × 920 自定义」，五张图 complete=true。截图 `shots/final-responsive-persist.png`。边界：仍只保留一档自定义；记忆跟随画板 id，复制画板得到新 id 后不继承；清理浏览器数据会丢失。
>
> P0 修复（2026-12-07 15:24）：图片自定义预设双击重命名时，浏览器会先派发两次 click，原实现会连续应用两次同一预设、留下两条撤销记录。现在第二次 click（`detail > 1`）直接忽略，双击只应用一次再进入重命名；单击应用、Esc 取消、Enter 提交与一步撤销保持不变。`npm run gate` 再次 85 文件 / 611 tests 全绿，EXE 3,847 KB（15:24:31）；JS `index-Bf3S0qVA.js` 1,104.45 kB、CSS `index-CMLdADgj.css` 165.53 kB。
>
> P0 补充（2026-12-07 15:18）：补 F05「叶子层变量 Mode 覆盖」。变量模式段从画板 / 分组 / 实例扩到矩形、文本、图片等叶子层，Shape / Image 检查器都能看到，文案为「只影响本层」；叶子没有子层，覆盖只改自身绑定值，不改兄弟层或父组。真实 EXE `分组模式覆盖.groma`：右组整体深色，组内「品牌卡片 · dark」单独覆盖浅色，卡片变蓝 `#2563EB`、圆角 18，深色底与白色标题保持；选中卡片，右栏「变量模式 / 只影响本层 / 品牌主题 浅色」，填充仍绑定「品牌主题 / 品牌主色」。截图 `shots/final-leaf-mode.png`。边界：仍不支持一次给多个同级叶子批量复制覆盖；覆盖只影响静态画布与绑定物化，不改变原型运行时切 Mode；叶子锁定后只读。`npm run gate` **85 文件 / 611 tests 全绿**，EXE 3,847 KB（15:19:03）；JS `index-lim7acBD.js` 1,104.43 kB、CSS `index-CMLdADgj.css` 165.53 kB。
>
> P0 补测（2026-12-07 15:41）：把自定义预览尺寸的存储解析抽到 `parseCustomPreviewSize`，补 8 条断言覆盖合法值、字符串小数、空值、坏 JSON、缺字段、宽越界、高越界；`responsive.test` 4 tests。`npm run gate` **85 文件 / 612 tests 全绿**，EXE 3,847 KB（15:41:21）；JS `index-D2nTlCIZ.js` 1,105.17 kB、CSS `index-CMLdADgj.css` 165.53 kB。
>
> P0 补充（2026-12-07 15:40）：图片调整头部会显示当前命中的自定义预设名「预设 · 冷调胶片」，替换原来的「已调整 N 项」；参数一旦偏离该预设就退回计数，避免用户以为还挂着一个预设。
>
> P0 补充（2026-12-07 15:13）：补 C06「自定义预设排序」。预设 chip 在两条以上时显示 ↑ / ↓，首条不可上移、末条不可下移；点击交换相邻顺序并一步撤销，预设 id、名称、调整值都不变，计数仍按当前条数显示。真实 EXE `图片预设验收.groma`：两条预设「暖调胶片·改名 / 冷调胶片」，点第一条 ↓ 后顺序变为「冷调胶片 / 暖调胶片·改名」，首条 ↑ 禁用、末条 ↓ 禁用，底部「已保存」。截图 `shots/final-preset-sort.png`。`editor.test` 80 tests 全绿。边界：仍不支持跨工程预设库；排序只影响右栏 chip 展示顺序，不影响已应用到图层的调整值。
>
> P0 补充（2026-12-07 15:07）：补 G03「多分支上下移动排序」。每张分支卡头新增 ↑ / ↓，首条不可上移、末条不可下移，点击交换相邻分支并一步撤销；命中顺序仍是「从上到下首个满足」，所以上移等于提高优先级。真实 EXE `多分支原型验收.groma`：把原本「>100 → 会员内容」的分支下移后，分支 1 变为「>0 → 成长中内容」、分支 2 变为「>100 → 会员内容」，首条 ↑ 禁用、末条 ↓ 禁用。截图 `shots/final-proto-reorder.png`。边界：仍不支持拖拽排序、循环与表达式；移动只改顺序，不复制动作。
>
> P0 补充（2026-12-07 15:06）：补 E03「响应式预览复制 1× PNG」。每张响应式卡底部新增「复制 PNG」：点一次按该档宽高重新深拷贝画板、跑约束与自动布局、以 1× 渲染并写入系统剪贴板，成功显示「已复制」4 秒、失败显示「复制失败」；不复用卡片里的缩略图，避免拷到低清图。真实 EXE `响应式高度验收.groma`：五张卡 390×844 / 620×920 / 768×1024 / 800×600 原稿 / 1024×768，点第一张后按钮变「已复制」，其余仍为「复制 PNG」，五张预览图 complete=true。截图 `shots/final-responsive-copy.png`。边界：复制的是当前静态帧，不含滚动与交互；不直接落盘导出文件；关闭预览后不保留剪贴板历史，由系统剪贴板决定。`npm run gate` **85 文件 / 611 tests 全绿**，EXE 3,847 KB（15:09:13）；JS `index-Cg8OZzfM.js` 1,103.55 kB、CSS `index-Cgk9VuV_.css` 165.22 kB。
>
> P0 补充（2026-12-07 14:57）：补 C06「自定义预设重命名」。预设 chip 双击进入内联重命名，Enter 或「重命名」提交、Esc 取消；空名回落「我的预设」，与现有预设重名时自动追加 2/3…，名称仍限 40 字；重命名走一步撤销，不改预设 id 与调整值，已应用图片不受影响。真实 EXE `图片预设验收.groma`：双击「暖调胶片」改为「暖调胶片·改名」，chip 立即换名，计数 `1/50 · 只存调整值，不绑图片`，底部「已保存」；`scene.json` 中 id `image-preset-mxcvo7fh-1` 保持不变。截图 `shots/final-preset-rename.png`。`editor.test` 80 tests、`schema.test` 35 tests 全绿。边界：仍不支持拖拽排序与跨工程预设库；重命名不自动同步到其他工程的同名预设。
>
> P0 补充（2026-12-07 14:52）：补 E03「响应式自定义宽高」。预设三档之外，预览弹层新增「自定义尺寸」行：宽、高各自 240–4096，输入非法时「加一档」禁用，Enter 也可加入；自定义档与预设、原稿按 `宽 × 高` 去重排序，卡片头标「自定义」，可随时移除。仍然只改内存深拷贝，跑同一套约束与自动布局。真实 EXE `响应式高度验收.groma`：加入 620 × 920 后五张卡依次为 390×844 手机 / 620×920 自定义 / 768×1024 平板 / 800×600 原稿 / 1024×768 桌面，自定义卡底部按钮贴底、黄色内容随高度拉伸，五张图 `complete=true` 且 natural 宽 213/310/384/400/512。截图 `shots/final-responsive-custom.png`。边界：仍不模拟滚动/交互与文本重排；自定义只保留一档，15:28 起按画板记忆；预览不导出。`npm run gate` **85 文件 / 610 tests 全绿**，EXE 3,846 KB（14:51:14）；JS `index-BC3_9t0G.js` 1,101.29 kB、CSS `index-Cj6gwjLo.css` 164.58 kB。
>
> P0 补充（2026-12-07 14:51）：补 F05「分组 / 实例级变量 Mode 快捷覆盖」。变量覆盖 UI 从「只给画板」扩到分组与实例：`VariableModeOverrides` 按节点类型显示「只影响本组 / 只影响本实例 / 只影响本画板」，分组检查器新增「变量模式」段，实例继续走画板检查器但文案区分为本实例；继承仍是最近的画板、分组或实例覆盖优先。真实 EXE `分组模式覆盖.groma`：同一 920×420 画板内左组跟随全局浅色（蓝卡 `#2563EB`、圆角 18、标题「浅色主题」），右组 `variableModes.theme=dark`（深色底 `#1C1B19`、金卡 `#F2B705`、圆角 42、标题「深色主题」）；选中右组，右栏显示「变量模式 / 只影响本组 / 品牌主题 深色」，提示子层继承最近的画板、分组或实例。截图 `shots/final-group-mode.png`。边界：覆盖仍不落到普通矩形/文本等叶子层（UI 入口只在画板、分组、实例）；不支持批量复制覆盖到同级层，也不影响原型运行时切 Mode。
>
> P0 补充（2026-12-07 14:38）：补 E03「响应式宽高预览」。之前只改宽度，`responsiveDoc` 只接收一个宽，底部固定元素和上下拉伸约束验证不了；现在同时接收宽高，按 240–4096 收敛后走同一套 `applyConstraintsOnResize` + 自动布局，垂直 top/bottom/topBottom、水平 left/right/leftRight/scale 都会一起重排。右栏入口从「预览宽度」改为「预览宽高」，预览按 390 × 844 手机、768 × 1024 平板、1024 × 768 桌面和当前宽高生成四张卡，卡片头显示完整 W × H 与设备名，原稿卡保留「原稿」标记；只读内存副本，不改原稿。真实 EXE `响应式高度验收.groma`：800×600 画板，顶部导航左右拉伸贴上、中间内容上下拉伸、底部按钮贴底；四张卡为 390×844 / 768×1024 / 800×600 原稿 / 1024×768，底部按钮在各卡都贴底，中间黄色区域随高度变长变短。截图 `shots/final-responsive-height.png`。`npx tsc --noEmit` 通过；`responsive.test` 3 tests 全绿（新增改高度底部约束位移、高度越界收敛）；`npm run gate` **85 文件 / 610 tests 全绿**，EXE 3,846 KB（14:37:36）；JS `index-DaugGFu9.js` 1,100.08 kB、CSS `index-CuoSe_g9.css` 163.58 kB。边界：预设尺寸固定三档，不能自定义宽高；自动布局的 hug 高度仍可能覆盖目标高度；只渲染静态帧，不模拟滚动/交互；卡片图按最长边缩到 360/460 以内，不提供 1:1 像素查看。
>
> P0 补充（2026-12-07 14:29）：补 G03「多分支条件」。`PrototypeLink.conditionBranches` 保存有序分支（变量 / 运算符 / 值 / 目标画板，最多 8 条），演示时从上到下取首个满足项：有目标就跳到该画板，目标留空就继续执行连接原动作；全不满足走「否则」。多分支优先于原单条件，单条件字段保留，删光分支后自动回到原 if/else。右栏「条件」在无分支时仍是原来的「仅当」单条件，底部新增「+ 多分支条件」；有分支后改为分支卡片列表，可改变量/判断/值/跳转目标、删除，和「+ 再加一条分支」，并保留「否则」目标。schema 校验数组、最多 8 条、变量必填、运算符/条件值类型与目标字符串。真实 EXE `多分支原型验收.groma`：成长值 50，分支 1「大于 100 → 会员内容」不命中，分支 2「大于 0 → 成长中内容」命中；从「访客首页」1/4 点「打开会员内容」，演示落到「成长中内容」4/4，正文「当前成长值 50，命中第二分支（大于 0）」。截图 `shots/final-proto-branches.png`、`shots/final-proto-branch-demo.png`。`npx tsc --noEmit` 通过；`prototypeCondition.test` 12 tests、`schema.test` 35 tests 全绿；`npm run gate` **85 文件 / 609 tests 全绿**，EXE 3,846 KB（14:28:54）；JS `index-CAWdB1np.js` 1,099.62 kB、CSS `index-CuoSe_g9.css` 163.58 kB。边界：没有 loop / 表达式 / 每分支独立动作，分支只能跳画板或执行原动作；不支持拖拽排序与嵌套 else-if，顺序靠删后重加；分支目标不校验画板是否存在，失效目标和旧工程一样在演示时静默跳过。
>
> P0 补充（2026-12-07 14:16）：补 C06「图片调整自定义预设」，并修掉工程元数据旧字段导致保存失败。`GromaDoc.imagePresets` 存工程级预设（最多 50 条，`id/name/adjust`），`saveImagePreset` 把当前图片已调整的七项归一化后存成一步撤销，`deleteImagePreset` 同样可撤销；名称自动去首尾空格、截 40 字，空名回落「我的预设」，重名自动加 2/3…。右栏「图片调整」在六档固定预设下新增自定义 chip 行：点 chip 直接应用到任意图片，`×` 删除，`存为预设` 展开内联命名（Enter 保存 / Esc 取消），旁标「n/50 · 只存调整值，不绑图片」。schema 校验条数、id 唯一、名称长度、adjust 键与 -100–100 范围。真实 EXE `图片预设验收.groma`：左「暖调原图」已调 7 项，存为「暖调胶片」；选右「待应用图片」点 chip，七项变为 12/8/-6/24/4/-10/14，两张图画面一致，底部「已保存」。截图 `shots/final-image-preset.png`。顺带修 Rust `ProjectMeta`：兼容旧 `format_version/created_at/updated_at` 蛇形字段，且 `project.json` 损坏时不再阻断场景落盘，按目录名重建元数据；这正是验收时底部「保存失败」的根因（场景已写、元数据解析失败），不是并发写冲突。`npm run gate` **85 文件 / 604 tests 全绿**，`cargo test` **7 tests 全绿**，EXE 3,845 KB（14:15:16）；JS `index-FhhxQRFW.js` 1,094.09 kB、CSS `index-DAXOrH1s.css` 162.56 kB。边界：预设只存调整值，不绑图片/裁剪/替换；最多 50 条，不支持重命名与排序；跨工程共用需要手动迁移 scene 字段，暂未做预设库；预设应用走单步撤销，但不自动合并连续应用。
>
> P0 补充（2026-12-07 14:03）：补 F05「画板级变量 Mode 覆盖」。之前变量 Mode 只有工程级一个开关，切深色会把整页所有画板一起切掉，没法同屏对比浅色/深色；现在节点新增 `variableModes`（集合 id → Mode id），子层按「最近的画板覆盖」继承，没有覆盖时回退工程全局 Mode。`variableValue` 支持逐集合覆盖并沿 alias 链继续生效；`effectiveVariableModes` 从节点向上收集覆盖，离节点最近者优先；`materializeVariables` 逐节点按各自有效 Mode 刷新填充、描边、圆角、字号、间距、文本内容与可见性。画板右栏新增「变量模式」段，每个多 Mode 集合一行下拉：默认「跟随上级 · 当前名」，可直接选浅色/深色；覆盖只影响该画板子树，全局切换不会改动已覆盖画板。删除集合时同步清掉画板覆盖，schema 校验集合存在与 Mode 合法。真实 EXE `模式覆盖验收.groma`：左「浅色画板 · 跟随全局」蓝卡 `#2563EB`、圆角 18、标题「浅色主题」；右「深色画板 · 本板覆盖」画板底色 `#1C1B19`、金卡 `#F2B705`、圆角 42、标题「深色主题」，同一画布同屏不同 Mode；右栏「变量模式 / 品牌主题」选中「深色」，提示「子层继承最近的画板覆盖；全局切换模式不会改动已覆盖的画板」。截图 `shots/final-frame-mode-override.png`。`npx tsc --noEmit` 通过；`npx vitest run src/core/variables.test.ts src/core/schema.test.ts` **47 tests 全绿**（新增画板覆盖互不影响、子层最近覆盖优先、删集合清覆盖）；`npm run gate` **85 文件 / 601 tests 全绿**，EXE 3,844 KB（14:02:28）；JS `index-DTL5y9eL.js` 1,090.81 kB、CSS `index-e7IQmX9S.css` 161.38 kB。边界：覆盖只落在画板（UI 入口），组/实例暂不提供快捷入口；同一画板里不能按子层再切全局之外的集合默认值；覆盖不改变原型「设置变量模式」的运行时行为，演示仍按原型动作改工程 Mode；不提供批量把覆盖复制到其他画板。
>
> P0 补充（2026-12-07 13:55）：补 H02「CSS / SwiftUI / Compose 递归子树」。之前代码面板只输出当前选中图层一层，画板、分组里的子层全丢，复制出去还得手写；现在三种语言都按图层树递归展开。CSS 生成器拆出 `cssBlock`，根层保持原类名（相对父画板 `absolute`，顶层 `relative`），子层类名追加节点 id 尾巴避免同名冲突，逐层输出 `left/top/width/height`、圆角、填充、描边、效果与文本样式；SwiftUI 容器在 `ZStack(alignment: .topLeading)` 里递归插入子层，子层保留自身 `.offset`，容器末尾补 `.frame(width:height:alignment:)` 与 `.clipped()`；Compose 容器改为 `Box(...) { ... }` 并递归子层，无子层仍是单表达式。有描边无填充时补 `Color.clear` / 透明底座，避免 `.stroke` 悬空。真实 EXE `代码递归验收.groma`：680×420 画板内含标题文字和「产品卡片组」，组内三张图层；选中画板切 SwiftUI，代码区出现两层 `ZStack`、`// Groma · 产品卡片组` 与子层 `Text("组件结构直接对应代码")`，复制按钮同步「复制 SwiftUI」；切 CSS 出现 `.代码递归画板` 根规则与 `.标题文字-code-title`、`.产品卡片组-code-group` 子规则，子层 `position: absolute; left: 40px; top: 126px;`。截图 `shots/final-code-recursive.png`、`shots/final-code-css-recursive.png`。新增递归用例 2 例；`npm run gate` **85 文件 / 600 tests 全绿**，EXE 3,844 KB（13:52:04）；JS `index-DzmFiwUd.js` 1,088.27 kB、CSS `index-e7IQmX9S.css` 161.38 kB。边界：CSS 为扁平规则，不是嵌套 SCSS，父层需自行保证定位上下文；子层类名带 id 尾巴，和手写类名不能直接互换；SwiftUI 仍用绝对 offset 定位，不生成自动布局的 HStack/VStack；图片填充、渐变、图案与 Compose 投影仍未表达。
>
> P0 补充（2026-12-07 13:42）：补 F05「渐变色标绑定颜色变量」。`PaintStop` 增加可选稳定 `id`，节点新增 `gradientStopBindings`（键为色标 id、值为颜色变量 id），色标拖动改位置、重排填充都不会把变量串到别的色标。`materializeNodeVariables` 除整层 fill 外，会逐个刷新绑定色标颜色；`materializeVariables` 的集合过滤和 `stripVariableRefs` 删除清理都覆盖这类绑定；schema 校验绑定对象、变量存在且必须是颜色类型。右栏每个渐变色标下方新增「变量」下拉，列出所有颜色变量（集合 / 变量名），选中即写入稳定 id 并立刻物化当前 Mode 颜色，右侧显示「已绑定」，选「未绑定」即解除；填充层重排、色标增减不改绑定锚点。真实 EXE `渐变变量验收.groma`：640×240 品牌渐变卡片两个色标分别绑定「品牌主题 / 品牌主色」「品牌主题 / 强调色」；浅色 Mode 为 `#2563EB → #FFFFFF`，右栏两个下拉均显示变量与「已绑定」；切到深色 Mode 后画布立即变为 `#F2B705 → #FF6B6B`，下拉绑定保留，底部「已保存」。截图 `shots/final-gradient-vars.png`、`shots/final-gradient-dark.png`。`npx vitest run src/core/variables.test.ts src/core/schema.test.ts` **46 tests 全绿**（新增稳定色标 id 切 Mode / 删除变量清理一例）；`npm run gate` **85 文件 / 598 tests 全绿**，EXE 3,843 KB（13:42:17）；JS `index-HF93jHPo.js` 1,087.13 kB、CSS `index-e7IQmX9S.css` 161.38 kB。边界：只支持颜色变量，不支持色标透明度 / 位置绑定数值变量；手动改色标色值不会自动解绑，下一次切 Mode 仍会覆盖为变量值；一个色标只认一个变量。
>
> P0 补充（2026-12-07 13:35）：补 A06「自动保存崩溃恢复」。`write_atomic` 原来在 Windows 上先删旧 `scene.json` 再改名临时文件，崩溃/断电落在两步之间会直接留下“没有场景文件”的工程；现在先把旧文件复制成 `scene.json.bak`，删旧、改名成功后才清 bak。打开工程时 `recover_scene_if_needed` 先校验正式文件：正式文件可用则清掉残留 tmp；正式文件缺失或 JSON 损坏时，按 `scene.json.tmp` → `scene.json.bak` 的顺序找可用副本，坏的正式文件留成 `scene.json.corrupt` 方便排查，恢复后写 `recovery.json` 标记。新命令 `groma_consume_recovery` 让前端只提示一次，画布底部显示 6 秒「已从上次未完成保存恢复 · 数据没有丢」，不会每次打开都反复弹。真实 EXE：`崩溃恢复验收.groma` 故意只留 `scene.json.tmp`、没有正式场景文件，打开后顶栏工程名正常、蒙版内容完整，底部出现恢复提示；磁盘上临时文件被改名成 4442 B 的正式 `scene.json`，标记被消费。截图 `shots/final-crash-recovery.png`。`cargo test` **6 tests 全绿**（新增原子写入清理、缺正式文件优先 tmp、坏正式文件回退 bak 三例）；`npx tsc --noEmit` 通过。边界：恢复的是最近一次已经写完的临时文件，不做事务级 WAL；如果 tmp 与 bak 都损坏仍会报“没有场景文件”；恢复提示不阻断编辑，也不提供“放弃恢复、回到上一版”的二选一。
>
> P0 补充（2026-12-07 13:22）：补 C05「蒙版组、图片蒙版与文本蒙版」。`maskNeedsPixels` / `maskRenderType` 把图片、文本和有子层的蒙版组识别为 Alpha 像素蒙版，轮廓模式自动退化为 Alpha；Canvas 用离屏 `destination-in` 合成，SVG 输出 `mask-type="alpha"` 的真实 `<mask>`，不再因为没有矢量 path 就把蒙版忽略。schema 从只允许矩形、椭圆、钢笔路径扩到图片、文本、蒙版组：蒙版组必须有子层，其他类型仍禁止带子层。命中测试补图片 / 文本按世界包围盒、蒙版组递归任一子层命中，蒙版外的被裁切层仍不会误选。右栏把蒙版编辑器拆成 `MaskEditor`，形状、图片、分组三种检查器都能看到「用作蒙版 / 取消蒙版、羽化、扩展、轮廓 / Alpha / 亮度」；图片、文本、蒙版组禁用「轮廓」，默认 Alpha，提示「按 Alpha 像素裁切」。真实 EXE `蒙版组验收.groma`：左侧两个形状组成蒙版组，照片只显示矩形圆角与椭圆并集；右侧 320×320 透明圆环图片作蒙版，照片被裁成圆环，中心透出底色。分组右栏 Alpha 选中、轮廓禁用、提示「已作为蒙版，裁切上方 1 个图层 · 按 Alpha 像素裁切」；图片蒙版右栏同样显示 Alpha 与羽化 / 扩展。截图 `shots/final-mask-group.png`、`shots/final-mask-image.png`。`npx tsc --noEmit` 通过；`npx vitest run src/core/schema.test.ts src/core/mask.test.ts` **40 tests 全绿**；`npm run gate` **85 文件 / 597 tests 全绿**，EXE 3,930,112 B（13:21:06）；安装包 1,628,899 B；JS `index-eu58SFOc.js` 1,083,945 B、CSS `index-DIJb0NBW.css` 160,999 B。边界：蒙版组按成员实际绘制像素做 Alpha，不是严格矢量并集；文本蒙版按整段文字绘制结果裁切，不做字形布尔；图片蒙版不做通道选择、裁切焦点与独立羽化曲线；一个容器仍只认最上面一个蒙版。
>
> P0 补充（2026-12-07 13:03）：补「多选整体缩放」。新增 `src/core/selectionResize.ts`：`multiResizeEligible` 只在至少两个图层、全部未锁定未隐藏、未旋转、非自动布局子项且类型为矩形 / 椭圆 / 图片 / 路径 / 布尔 / 切片时放行，避免画板、组和文本被拉坏内部排布；`scaleSelectionRects` 按外接框从旧框到新框的比例同时缩放每个子项的位置与宽高，最小 1px。画布多选外接框现在画四角方块与四边胶囊共 8 个缩放手柄，拖角 / 拖边都可整体缩放；Shift 保持原宽高比，沿用 `snapResizeRect` / `snapResizeEdge` 吸附与 Smart Guides，整批走 `beginTransaction(ids)` 一步撤销。不满足条件的多选仍只画虚线外接框，不画会骗人的把手。真实 EXE `选择框验收.groma`：三张 140×70 卡片多选，外接框 480×100 上四角与四边手柄齐全，截图 `shots/final-multi-resize-handles.png`。`npx tsc --noEmit` 通过；`npx vitest run src/core/selectionResize.test.ts src/bench/render.bench.test.ts` 9 tests 全绿；`npm run gate` **85 文件 / 596 tests 全绿**，EXE 3,930,112 B（13:00:48）；JS `index-vXKhC0Vh.js` 1,082.75 kB、CSS `index-DIJb0NBW.css` 161.00 kB。边界：多选缩放只支持未旋转叶子形状，画板 / 组 / 文本 / 自动布局子项不出现手柄；旋转后多选整体缩放、跨父级等比约束和缩放时字体大小联动尚未实现。
>
> P0 打磨（2026-12-07 12:50）：重做画布选中线框与调节把手。选中框改成「3px 米白衬底 + 1.5px 品牌黄」双描边，白底、彩底、深底都能看清；四角改 7px 圆角方块，四边改 11×4 / 4×11 胶囊短条，白底琥珀描边加轻投影，角点和边点一眼可分。单层非锁定对象顶部新增旋转手柄：从选框上边中心引出 21px 短杆，接一颗带 ↻ 图标的圆钮，命中半径 10px，拖动走原旋转链路；四角外侧 6–26px 环带仍可旋转。**修掉锁定对象仍画把手的问题**：锁定后只保留黄色轮廓与尺寸徽标，不再画缩放、圆角、弧点和旋转钮，避免「看得到拖不动」；旋转后的尺寸徽标按旋转后的下边中点定位，不再飘在未旋转的外接框下。多选时每个图层各画一条 86% 黄框，外接框改为 6/4 虚线 + 米白衬底，并在下边中点补「480 × 100」尺寸徽标；该轮先不画多选手柄，下一轮 13:03 已补上多选整体缩放。真实 EXE `选择框验收.groma`：旋转 15° 的 150×90 卡片选中后四角方块、四边长条、顶部 ↻ 圆钮与随之旋转的「150 × 90」徽标齐全；三张 140×70 卡片多选后外接框 480×100，虚线、白衬底与尺寸徽标完整，截图由下一轮 `shots/final-multi-resize-handles.png` 替换。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 592 tests 全绿**；`npm run gate` **84 文件 / 593 tests 全绿**（渲染基准暴露并修掉无 `arc` 上下文的回退问题）。EXE 3,929,088 B（12:48:01）；安装包 1,628,145 B；JS `index-Bvy4J3DE.js` 1,079,339 B、CSS `index-DIJb0NBW.css` 160,999 B。边界：把手尺寸是屏幕固定像素，不随画布缩放变大；旋转钮固定在上边中心，不对四角分别给旋转图标；锁定对象仍可点选和查看尺寸。
>
> P0 补充（2026-12-07 07:26）：补 G02「画布原型连线」、H01「只读检查逐条文本属性」与 D05「HTML 导出混合模式」。**原型连线**：选中单个画板（或任意容器）时，递归收集其子树里指向同页画板的原型链接，在画布上用蓝色虚线曲线从热区连到目标画板左/上边缘，带箭头与触发标签（点击 / 悬停 / 延时 1.5s / 按键 A 等）；目标为空（返回 / 关闭浮层）、跨页或不是画板时不画；选中普通图层只画自身链接，多选不画。**只读检查**：文本图层在原有「文字」汇总行下补字体、字号、字重、行高、字距、段落对齐、大小写、列表、链接九行，每行仍点击复制；枚举值翻译成中文，没有大小写 / 列表时显示「默认 / 无」。**HTML 导出**：节点 `blendMode` 现在输出 `mix-blend-mode`，与 SVG / Canvas 对齐；`normal` 与 `pass-through` 不输出。真实 EXE `原型连线验收.groma`：选中「首页」画板，画布出现从「打开详情」按钮右边缘到「详情页」画板左边缘的蓝色虚线箭头，中点标签「点击」；只读检查选中副标题后读到「字体 Inter / 字号 14px / 字重 400 / 行高 1.3× / 字距 0px / 段落对齐 左对齐 / 大小写 默认 / 列表 无」。截图 `shots/final-prototype-links.png`、`shots/final-inspect-text.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 592 tests 全绿**（prototype.test +3 连线收集、标签与边界；html.test +1 混合模式输出）。EXE 3,929,088 B（07:22:53）；安装包 1,627,990 B；JS `index-eC1Mf2bE.js` 1,077,896 B、CSS `index-DIJb0NBW.css` 160,999 B。边界：连线只是查看层，不可拖拽改接、不显示跨页链接、不标注多段条件分支；热区与标签重叠时只画同一位置的多条线；只读检查的链接行仅在文本设置链接时出现；HTML 混合模式依赖浏览器支持，`plus-lighter` 等旧浏览器会退化。
>
> P0 补充（2026-12-06 19:52）：组件描述与发布说明输入框补实时字数。描述显示 `26/1000`，发布说明显示 `21/200`，上限与 schema 一致，长文本不会再无提示被截断。真实 EXE `CodeConnect验收.groma` 主组件右栏两处计数为 26/1000 与 21/200，截图 `shots/final-meta-counts.png`。`npx tsc --noEmit` 通过；全量 **83 文件 / 589 tests 全绿**。EXE 3,927,552 B（19:50:35）；安装包 1,626,927 B；JS `index-DotpRPia.js` 1,074,526 B、CSS `index-BOz64fti.css` 160,674 B。
>
> P0 修复（2026-12-06 19:47）：修「边输入边 Ctrl+S 丢最后一次编辑」。保存快捷键原先直接用闭包里的旧 `doc`，正在编辑的组件描述、发布说明、数值框等失焦提交字段还没写回就落盘，之后失焦才改内存，导致文件与界面不一致。现在 Ctrl+S 先让当前焦点元素 `blur()` 触发提交，再在下一拍读取最新 store 文档保存。真实 EXE `CodeConnect验收.groma`：选中 `cc-master`，在组件描述里输入「边输入边 Ctrl+S 验收：描述无需失焦即可落盘。」后不失焦直接 Ctrl+S，焦点变为 BODY、状态栏「已保存」，`scene.json` 的 `cc-master.componentDescription` 已是新文本。截图 `shots/final-save-while-typing.png`。`npx tsc --noEmit` 通过；全量 **83 文件 / 589 tests 全绿**。EXE 3,927,552 B（19:43:23）；安装包 1,626,757 B；JS `index-Bw5IkCf4.js` 1,074,305 B、CSS `index-D0p8wLsu.css` 160,470 B。
>
> P0 补充（2026-12-06 19:41）：补「组件描述可搜索、可见」。本工程组件库的搜索从「组件名 / 页面 / 变体标签」扩到「组件描述」，输入描述里的关键词即可定位主组件；列表行在名称与尺寸下直接显示一行描述（超出省略），tooltip 同时显示页面、组件名与完整描述；搜索框占位改为「搜索组件名、页面或描述」。真实 EXE `CodeConnect验收.groma` 搜索「表单提交」，命中唯一主组件 PrimaryButton，行内显示「主按钮组件：用于表单提交与落地页主行动；圆角 1…」，tooltip 为「页面 1 / PrimaryButton\n主按钮组件：用于表单提交与落地页主行动；圆角 12，主色 #2563EB，禁用态降低透明度。」。截图 `shots/final-component-desc-visible.png`。`npx tsc --noEmit` 通过；全量 **83 文件 / 589 tests 全绿**（variants.test 扩展：描述进入组件库模型）。EXE 3,927,552 B（19:39:20）；安装包 1,626,568 B；JS `index-D3__1F4e.js` 1,074,228 B、CSS `index-D0p8wLsu.css` 160,470 B。
>
> P0 补充（2026-12-06 19:32）：补多选「相对画板对齐」。右栏对齐区新增「相对选区 / 相对画板」切换，只当选中的 2 个以上图层位于同一父画板内时可用；开启后左、中、右、上、中、下六个对齐都贴共同画板的边，而不是贴选区外接框，整批一步撤销。真实 EXE `间距与跨页导出验收.groma`：三个矩形（80/90/70 宽，x 40/144/258，画板宽 520）选中后按钮由「相对选区」切到「相对画板」，点右对齐，落盘 x 变为 440/430/450，三者右边缘都等于画板右边 520；切换到不同父级或跨页面选择时按钮自动禁用并回到相对选区。截图 `shots/final-align-frame.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 589 tests 全绿**（align.test +1 相对画板左/底用例）。EXE 3,927,552 B（19:29:45）；安装包 1,626,254 B；JS `index-CS8907Lt.js` 1,074,033 B、CSS `index-BUmoMr4M.css` 160,326 B。
>
> P0 补充（2026-12-06 19:26）：补 H04「Storybook 导入」并修发布后实例无法保存的阻断 bug。Code Connect 编辑表单新增「从 Storybook 读取」，支持 CSF `.stories.tsx/.jsx/.ts/.js` 与静态 `.json`（≤2MB）：读 `title` / `component` 得组件名，读 `argTypes` 的 `control` / `type` 推断文本、布尔、数值、节点，自动排除 `action` 与 `onXxx` 事件属性；没有 `argTypes` 时退回 `args` 按值推断类型；解析结果复用源文件的同义词匹配与模板生成链路，填充框架、组件名、文件名与占位符模板。真实 EXE `CodeConnect验收.groma`：`PrimaryButton.stories.tsx` 里 `label` 为 text、`onClick` 为 action，读取后右栏提示「已读取 Storybook PrimaryButton.stories.tsx · 源属性 1 · 匹配 1」，组件名 PrimaryButton、路径 PrimaryButton.stories.tsx、模板 `<PrimaryButton label="{{标签}}" />`，点「保存映射」后无报错、`scene.json` 落盘同一映射。**同时修掉**：主组件发布后，`create-instance` 与 `sync-instance` 直接展开主组件，把 `libraryPublication` / `libraryVersions` 复制到实例，下一次保存被 schema 以「实例只有主组件能发布」整份拒绝；现在创建实例和同步实例都显式清空这两个字段，`sync-instance` 也会清掉旧实例上已被污染的字段。截图 `shots/final-storybook-import.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 588 tests 全绿**（codeConnectSource.test +2：CSF argTypes 与 JSON args；components.test +1：发布后实例字段清空与脏实例修复）。EXE 3,927,552 B（19:23:32）；安装包 1,626,103 B；JS `index-sCKj8uRS.js` 1,072,925 B、CSS `index-DGS18tvl.css` 159,822 B。边界：只读静态 CSF / JSON，不启动 Storybook、不执行 story、不解析 MDX 或动态生成的 argTypes；`action` 一律排除，不生成事件占位符；控制类型只映射到 text/boolean/number/node 四类，复杂 union 与自定义 control 退化为未知；不做自动同步或真实 Code Connect CLI。
>
> P0 补充（2026-12-06 19:16）：补 F03「组件描述」与「发布说明」。主组件右栏「组件」段新增多行「组件描述」（1000 字上限），失焦即写入 `componentDescription`，可一步撤销；实例只读展示主组件描述，不展示编辑框。发布到本机库时可填「发布说明」（200 字上限），说明同时写进 `libraryPublication.note` 与当前 `libraryVersions[0].note`，历史行在自动摘要下方显示手写说明；空白说明不落盘，回滚生成的版本不带旧说明，避免误读。左栏「发布全部 N」上方也新增批量发布说明输入框，整批共用一条说明并在成功后清空。真实 EXE `CodeConnect验收.groma`：主组件 PrimaryButton 写入「主按钮组件：用于表单提交与落地页主行动；圆角 12，主色 #2563EB，禁用态降低透明度。」，发布 v1 时填「补充组件描述与发布说明，验证实例只读展示。」，右栏读到「本机库 v1」「历史 1」且历史行同时显示「首次发布」与手写说明；切到实例后右栏出现同一段只读描述、没有编辑框；`scene.json` 落盘 `componentDescription`、`libraryPublication.note`、`libraryVersions[0].note` 三处一致。截图 `shots/final-component-meta.png`、`shots/final-component-description-instance.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 585 tests 全绿**（libraryHistory.test +1 验证说明去空格、空白不落盘）。EXE 3,926,528 B（19:11:04）；安装包 1,625,646 B；JS `index-DHlneffK.js` 1,069,873 B、CSS `index-Dr_CN3x2.css` 159,658 B。边界：描述只在本机工程与来源行展示，不导出到组件库清单或代码生成；发布说明只记文本，不做 Markdown、@提及或变更审阅；批量发布共用一条说明，不能逐个填写；回滚不继承旧说明。
>
> P0 补充（2026-12-06 19:06）：补 F04「批量导入本机样式」。资源库「本机样式」页签底部新增「导入全部 N」：按当前搜索 / 类目筛选结果整批导入，不再只能一条条点；`editor.importStyles` 给每条样式换新 id、同名同类型自动加「副本 / 副本 2」、按顺序追加到 `styleOrder` 末尾，整批只写一笔文档历史，一次撤销全部回退。按钮只在样式页签且筛选结果大于 1 时出现，旁边直接显示当前可导入数量。真实 EXE `CodeConnect验收.groma`：本机样式搜索「布局」筛出 9 条，页脚显示「导入全部 9」，点击后提示「已导入 9 个本机样式」，`scene.json` 的 `styles` 与 `styleOrder` 各新增 9 条，同名样式依次落成「布局/网格/八列 副本」「旧版栅格 副本 副本」，原工程零样式被完整保留；截图 `shots/final-style-import-all.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 584 tests 全绿**（editor.test +1 批量导入同名副本与一次撤销）。EXE 3,926,016 B（18:59:07）；安装包 1,625,141 B；JS `index-AvmADeYF.js` 1,068,100 B、CSS `index-CTvrM_-a.css` 158,548 B。边界：只导入当前筛选结果，不跨筛选累积；批量导入不保留来源链接，来源样式后续更新不会同步；同名只按同类型判重；不自动绑定任何图层。
>
> P0 补充（2026-12-06 19:02）：补 B05「指定间距分布」、A08「全部页面批量导出」、F03「组件库批量取消发布」。**指定间距**：`distributeGapDeltas` 按轴线排序后固定首个图层，后续每层贴到前一层边界之后 `gap` 处；支持 2 个及以上图层、允许负间距重叠，整批一笔撤销；多选右栏「对齐」下方新增「间距」数字框与「水平 / 垂直」两个按钮，默认 16px。**全部页面导出**：导出弹窗范围从「当前选中 / 本页全部」扩到第三个「全部页面 · N」，跨页收集画板、区块与切片；文件名自动带页面名前缀避免重名，ZIP 标题与预览页同步改成「全部页面」，设备边框 / JPG 质量 / 透明背景规则沿用原链路。**批量取消发布**：`publishedComponents` 只列已发布、非变体成员、非来源导入的独立主组件；左栏「本工程」底部新增「取消发布 N」，清掉 `libraryPublication` 与 `libraryVersions`，组件本体、实例与画布位置保留，整批一步撤销。真实 EXE `间距与跨页导出验收.groma`：三块 80/90/70 宽矩形按 24px 分布后 X 从 40/180/380 变 40/144/258，间距正好 24；导出切到「全部页面 · 2」，写 `间距页-间距实验.svg` 776 B 与 `导出页-第二页画板.svg` 607 B，提示「已导出 2 个文件」。`批量发布验收.groma`：两行 v1 点「取消发布 2」后变「未发布」、提示「已取消发布 2 个组件」、按钮回到「发布全部 2」，`scene.json` 两根 `libraryPublication` / `libraryVersions` 均已移除且 `isComponent` 保留。截图 `shots/final-align-gap.png`、`shots/final-export-document.png`、`shots/final-unpublish-after.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 583 tests 全绿**（align.test +2 指定间距；libraryBatch.test +1 已发布清单过滤；editor.test +1 取消发布保留实例并可撤销）。EXE 3,926,016 B（18:51:10）；安装包 1,624,773 B；JS `index-COBkhp5u.js` 1,067,297 B、CSS `index-CTvrM_-a.css` 158,548 B。边界：指定间距从最左 / 最上层起排，不锚定选区中心，可能超出原包围盒；全部页面导出按页面名平铺，不做分目录；取消发布会丢掉该组件的本机库版本历史，重新发布从 v1 开始，已导入到其他工程的副本不受影响。
>
> P0 补充（2026-12-06 16:47）：补 F03「组件库批量从来源更新」，并修掉样式导入后的来源状态误报。`sourceUpdateCandidates` 扫描当前工程里带 `librarySource` 的主组件，只挑来源工程版本号更高、且来源可读的主组件；`updateAllFromSources` 逐个 `refreshComponentFromDoc` 换成本机最新子树，并用 `syncInstancesOfMaster` 同步各自实例，整批合并成一笔文档历史。左栏资源库「本机库」页签底部新增「更新全部 N」，点击后按需读取来源工程，完成后提示「已更新 N 个来源组件」。同时 `comparableSubtree` 在比较来源状态前按 `librarySource.styleMap` 把本工程样式 id 还原成来源 id，导入带样式组件后不再立刻误报「内容有差异」，刷新后也保持「已是最新」。真实 EXE `组件样式接收.groma`：来源工程「组件样式来源」把按钮宽 240→300、文字改成「来源已更新」并发布 v1；接收工程打开「本机库」读到「更新全部 1」，点击后提示「已更新 1 个来源组件」，画布组件变 300×96、文字「来源已更新」，右栏「来源状态 已是最新」，`scene.json` 落盘 `w=300`、`librarySource.version=1`、`styleMap` 与原样式绑定保持不变。截图 `shots/final-source-update-all.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 579 tests 全绿**（libraryBatch.test +1 验证只更新来源新版本并同步实例；componentStyles.test +1 验证导入后来源状态为 same）。EXE 3,924,992 B（16:44:17）；安装包 1,623,994 B；JS `index-BW060kXW.js` 1,064,076 B、CSS `index-DxbtK3lx.css` 157,816 B。边界：只更新来源版本号更高的组件；来源版本号相同但内容有差异时按本地改动处理，不自动覆盖；来源被删或含图片/变量/嵌套实例等外部依赖时跳过；不处理变体集整体更新；批量更新不弹逐个确认，本地主组件改动会被来源新版覆盖。
>
> P0 补充（2026-12-06 16:41）：补 F03「组件库批量发布」。新增 `publishCandidates` 与 `publishAllToLibrary`：只挑当前工程里未发布、或相对上一版发布快照有变化的主组件，跳过变体成员与从本机库导入的组件；每个待发布组件各升一版，整批合并成一笔文档历史，一次撤销即可回退全部发布。左栏资源库「本工程」页签底部新增「发布全部 N」，N 为待发布数量；发布后逐个把 `libraryPublication.version` 写回，列表路径从「未发布」变「v1 / v2」，底部提示「已发布 N 个组件到本机库」，按钮消失；本地页签也开始显示操作提示，不再只在跨工程 / 样式页签显示。真实 EXE `批量发布验收.groma`：两个未发布主组件「主按钮 / 次按钮」，打开资源库读到「发布全部 2」，点击后两行都变「组件页 · 220×64 · v1」，提示「已发布 2 个组件到本机库」，`scene.json` 两个根都落盘 `libraryPublication.version=1` 且发布历史含首版快照。截图 `shots/final-batch-publish.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **83 文件 / 578 tests 全绿**（libraryBatch.test 3 例：首次全发与二次跳过、只发改动组件、跳过变体/导入组件；editor.test +1 验证批量发布只占一步撤销）。EXE 3,924,992 B（16:38:01）；安装包 1,623,920 B；JS `index-R2eZzeT3.js` 1,062,081 B、CSS `index-DxbtK3lx.css` 157,816 B。边界：只发布本工程独立主组件，不支持库级取消发布、选择部分组件发布、发布说明填写或变更日志批量审阅；判重按子树指纹，忽略根节点坐标、锁定与来源字段；变体集仍按成员逐个发布而非整集发布；不做在线团队库广播。
>
> P0 补充（2026-12-06 16:32）：补 F03/F04「组件导入自动带入命名样式」。`componentTransferIssues` 不再把所有 `styleRefs` 判成阻塞：样式本身不引用图层 / 变量 / 资产，可整条深拷贝，只有引用了工程里不存在的样式 id 才算「命名样式」问题。`importComponentFromDoc` 导入主组件前先收集子树引用到的样式，由 `ensureComponentStyles` 逐条 `cloneStyle` 进目标工程并追加 `styleOrder`；同名同类型样式自动改名「原名 · 来源工程」，不覆盖本地样式。导入子树与主组件根的 `styleRefs` 全部重映射到新 id，`librarySource.styleMap` 记录「来源样式 id → 本工程样式 id」；`refreshComponentFromDoc` 复用该映射，来源刷新不会反复造样式副本。真实 EXE：来源工程「组件样式来源」有主组件「带样式按钮」绑定填充样式「按钮主色」；接收工程「组件样式接收」在资源库「本机库」读到「带样式按钮 · 可导入」（不再标阻塞），点击导入后图层树出现主组件，右栏「填充」下拉选中「按钮主色」、状态「已绑定 · 1 个图层」，`scene.json` 落盘 `styles["import-style-brand"].name="按钮主色"`、`styleOrder=["import-style-brand"]`、根 `styleRefs.fill="import-style-brand"`、`librarySource.styleMap={"style-brand":"import-style-brand"}`。截图 `shots/final-component-style-import.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **82 文件 / 574 tests 全绿**（componentStyles.test 3 例：导入重映射、刷新复用、同名后缀）。EXE 3,924,480 B（16:29:17）；安装包 1,623,260 B；JS `index-CZO2iTrl.js` 1,060,710 B、CSS `index-D-SmJUUj.css` 157,748 B。边界：只搬组件子树直接引用的样式，不搬全工程样式库；样式值只复制一次，来源样式后续改值不会自动同步；同一组件重复导入会按当时样式表生成新的副本 id；图片资产、变量、嵌套实例、原型跳转仍按原规则阻塞。
>
> P0 补充（2026-12-06 16:24）：补 H04/K05「Code Connect 源文件解析」。Code Connect 编辑表单顶部新增「从源文件读取」，选 `.tsx/.jsx/.ts/.js/.vue/.swift/.html/.htm/.txt`（≤2MB）后由 `parseCodeConnectSource` 静态解析：React 读 `export default function` / `export function` / `export const` / `function`，从 `interface *Props` / `type *Props` 取字段类型并补函数解构参数；Vue 读 `defineProps<{...}>()` 与运行时 `defineProps({...})`、`defineOptions({ name })`；SwiftUI 读 `struct X: View` 的 `let/var name: Type` 并排除 `body`；HTML 读自定义元素首标签与属性。类型映射 string→文本、boolean→布尔、number→数值、ReactNode/JSX.Element/some View/AnyView/Image→节点；组件属性先精确匹配，再按 label/text/title/文案/标签、tone/variant/type/色调/类型、disabled/禁用、icon/图标、size/尺寸、count/value/数量、src/image/图片 同义词组匹配且类型需兼容，不做模糊兜底。解析后自动填框架、组件名、文件名路径与模板（React `label="{{标签}}"`、`disabled={{{禁用}}}`，Vue `:disabled="{{禁用}}"`，SwiftUI `label: "{{标签}}"`，HTML `label="{{标签}}"`），并提示「已解析 X · 源属性 N · 匹配 M」；空文件回退 `<ComponentName />` 并警告「源文件是空的」。同时修掉验收中暴露的真实 bug：`syncComponentInstance` 把主组件 `codeConnect` 展开到实例根，schema 拒绝实例保存映射，导致整个工程保存失败；现在同步与新建实例都显式清空 `codeConnect`，自动保存 / Ctrl+S 的异常也补了控制台日志。真实 EXE `CodeConnect验收.groma`：选 `cc-master` → 从源文件读取 `PrimaryButton.tsx`（4 个源属性：label / tone / disabled / icon，仅「标签→label」匹配 1 个），表单读到 React / PrimaryButton / PrimaryButton.tsx / `<PrimaryButton label="{{标签}}" />`；保存后实例预览 `<PrimaryButton label="立即开始" />`，`scene.json` 落盘 `cc-master.codeConnect`，`cc-instance.codeConnect` 不存在，底部「已保存」，控制台无报错。截图 `shots/final-code-connect-source.png`、`shots/final-code-connect-source-saved.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **81 文件 / 571 tests 全绿**（codeConnectSource.test 5 例：React / Vue / SwiftUI / 同义词与未知属性 / 空文件与未知扩展名；codeConnect.test +1 验证同步实例不复制映射）。EXE 3,923,968 B（16:21:47）；安装包 1,622,403 B；JS `index-dSxP0tKq.js` 1,058,690 B、CSS `index-D-SmJUUj.css` 157,748 B。边界：静态正则解析，不运行 TypeScript / Vue / Swift 编译器，复杂泛型、交叉类型、`extends`、解构默认值与动态 `defineProps` 变量会漏解析或退化为兜底；同义词匹配是有限白名单，不做语义相似度；只读不写回源文件，不做 Storybook 导入、自动同步或真实 Code Connect CLI；文件路径只取文件名，不保留相对目录。
>
> P0 补充（2026-12-06 15:12）：补 F04「跨工程样式库」。左栏资源库新增第三个页签「本机样式」：扫描最近 12 个本机工程的命名样式，按来源工程与样式名排序，支持按工程名 / 样式名 / 类目搜索；每条显示来源工程和填充、描边、效果、文本、布局网格类目，点「导入」把整条样式复制进当前工程。导入走 `externalStyles`（按来源 `styleOrder` 读全部样式，Style 本身不引用图层/变量/资产，可整条搬运）与 `editor.importStyle`：换全新 id、追加到当前 `styleOrder` 末尾、同名同类型自动改「副本 / 副本 2」，不自动绑定任何图层，一次 doc 历史可撤销。样式检索结果与文档缓存按工程 `updatedAt` 失效，切回页签不重复读盘。真实 EXE `样式排序验收.groma`：本机样式页签读到「旧版栅格 · 样式命名空间验收 · 布局网格」，搜索过滤后只剩 1 条，点击底部提示「已导入「旧版栅格」· 样式命名空间验收」；右栏样式由 4 个变 5 个，排序列表末尾出现「旧版栅格 副本」，布局网格下拉同步出现该选项，原画板绑定与「已绑定 · 1 个图层」不变。截图 `shots/final-style-library.png`、`shots/final-style-library-imported.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **80 文件 / 565 tests 全绿**（styleLibrary.test 2 例：来源顺序、同名副本；editor.test +1 验证换 id 与撤销）。EXE 3,921,920 B（15:10:08）；安装包 1,620,352 B；JS `index-CaDIvjJS.js` 1,052,707 B、CSS `index-CDv-mkTG.css` 157,435 B。边界：只读最近 12 个本机工程的样式，不做团队在线库、发布/订阅、版本历史或变更通知；导入是复制，不保留来源链接，来源样式后续更新不会同步；同名只按同类型判重，不跨类型合并；一次导入一条，没有多选批量导入。
>
> P0 补充（2026-12-06 15:03）：补 F04「样式排序」。`GromaDoc` 新增 `styleOrder: string[]`，样式不再只能按名称排：右栏「样式」标题新增「排序」入口，展开后按当前顺序列出四类样式的名称与类目，每行给 ↑ / ↓ 按钮，只允许在同类型样式之间上下移动，首行上移、末行下移禁用；排序只改 `styleOrder`，走 `editor.moveStyle` 一条 doc 历史，可撤销，不改样式值、绑定图层、`styleRefs` 或导出令牌。`orderedStyles` 以 `styleOrder` 为优先，旧工程没有该字段或新样式未入列时按名称补末尾；样式下拉的分组与组内选项都按此顺序渲染，不再被名称排序覆盖。schema 校验 `styleOrder` 为最多 5000 个不重复非空 id；新建样式追加到末尾，删除样式同步清理 id。真实 EXE `样式排序验收.groma`：4 套网格样式的初始顺序「八列 / 十二列 / 旧版栅格 / 营销十二列」，点第二行下移后变为「十二列 / 八列 / 旧版栅格 / 营销十二列」，首行 ↑ 禁用、末行 ↓ 禁用；「布局 / 网格」下拉选项同步从「八列 / 十二列」变「十二列 / 八列」，画布绑定与「已绑定 · 1 个图层」不变，截图 `shots/final-style-order.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **79 文件 / 562 tests 全绿**（styles.test +1 验证缺省补末尾，editor.test +1 验证排序与撤销）。EXE 3,921,408 B（15:02:59）；安装包 1,620,260 B；JS `index-DNQFkZTj.js` 1,049,376 B、CSS `index-CMNqdmxV.css` 157,419 B。边界：只支持同类型内上下移动，不支持跨类目拖拽、拖放排序、组级排序或折叠；排序后旧工程首次保存才落盘 `styleOrder`；样式下拉仍按命名空间分 `<optgroup>`，跨组顺序不改变组本身的排序；排序不影响令牌文件的输出顺序。
>
> P0 补充（2026-12-06 14:16）：补 G03/K07「原型条件分支」。`PrototypeLink` 新增 `conditionVariableId / conditionOperator / conditionValue / elseTargetId`，任意原型动作执行前先判断变量：等于 / 不等于 / 大于 / 小于 / 已有值 / 没有值；数字按数值比较，布尔按真值，颜色与文本按字符串比较，空字符串视为「没有值」；条件不满足时可选「否则跳转」到另一张画板，选「不执行」就停在原地；变量不存在或取值无效时按不通过处理，不弹提示。右栏「条件」段把任意交互从「总是执行」切成「仅当某变量满足条件」，按变量类型给布尔下拉或文本 / 数字 / 色值输入，并给「否则」画板下拉；说明文字会随是否设置否则分支切换。`presentationFlows` 把 `elseTargetId` 也算作被指向画板，避免 if/else 的返回线让流程入口误判。真实 EXE `原型条件验收.groma`：访客首页「打开会员内容」条件为 `成长值 > 100`，否则跳「条件未通过」。演示初始成长值 0，点击后进入条件未通过页（3/3）；重新开始后点「模拟开通会员 +140」，成长条由透明变满、再点同一按钮进入会员内容（2/3）；条件面板同时读到「会员 / 成长值」「大于」「100」「条件未通过」，截图 `shots/final-proto-condition.png`、`shots/final-proto-else.png`、`shots/final-proto-condition-runtime.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **79 文件 / 560 tests 全绿**（prototypeCondition.test 7 例覆盖 if/else 解析，presentation.test +1 验证否则目标计入流程入口）。EXE 3,920,896 B（14:14:00）；安装包 1,619,638 B；JS `index-Cm1Yprvw.js` 1,047,251 B、CSS `index-Cb8Zp9Qr.css` 156,565 B。边界：只有单层 if/else，没有 elseif、循环、逻辑与或、表达式；否则分支只能跳画板，不能执行另一套动作；变量更新只作用于本次演示，退出即丢弃；条件面板按变量 id 存值，变量被删除后交互会被判为不通过。
>
> P0 补充（2026-12-06 14:04）：补 G03/K07「原型条件动作」。`PrototypeLink` 新增 `conditionVariableId / conditionOperator / conditionValue`，任意原型动作执行前先判断变量：等于 / 不等于 / 大于 / 小于 / 已有值 / 没有值；数字按数值比较，布尔按真值，颜色与文本按字符串比较，空字符串视为「没有值」；变量不存在或取值无效时动作直接不执行，不弹提示。右栏「条件」段可把任意交互从「总是执行」切成「仅当某变量满足条件」，按变量类型给布尔下拉或文本 / 数字 / 色值输入，并可直接清回总是执行。真实 EXE `原型条件验收.groma`：访客首页「打开会员内容」条件为 `成长值 > 100`，演示初始成长值 0，点击后仍停在访客首页（1/2）；点「模拟开通会员 +140」后成长条由透明变满、再点同一按钮进入会员内容（2/2）；条件面板同时读到「会员 / 成长值（数值）」「大于」「100」与拦截说明，截图 `shots/final-proto-condition.png`、`shots/final-proto-condition-runtime.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **79 文件 / 558 tests 全绿**（prototypeCondition.test 6 例：无/有变量、字符串、数字、布尔、is-set/is-not-set、设置变量后由假变真、schema 非法运算符）。EXE 3,920,384 B（13:54:54）；安装包 1,619,394 B；JS `index-DoRYu8ow.js` 1,046,023 B、CSS `index-Cb8Zp9Qr.css` 156,565 B。边界：只有单条 if 判断，没有 else / elseif、循环、逻辑与或、表达式；条件只包住一次动作，不改变动作本身的参数；变量更新只作用于本次演示，退出即丢弃；条件面板按变量 id 存值，变量被删除后交互会被判为不通过。
>
> P0 补充（2026-12-06 13:47）：补 H04/K05「本地 Code Connect」。主组件新增 `codeConnect` 数据：框架（React / Vue / SwiftUI / HTML）、组件名、文件路径、代码模板；模板用 `{{属性名}}` 引用组件属性，实例按当前覆盖值实时填充，子层与嵌套实例从最近主组件继承。右栏新增 Code Connect 段：主组件可连接、编辑、断开、复制；实例与实例子层只读显示当前代码，标注「已按当前实例属性填充」，模板里出现未知占位符会给出警告。schema 只允许主组件保存，组件名 ≤80、路径 ≤300、模板 1–4000 字。真实 EXE `CodeConnect验收.groma`：主组件 PrimaryButton 映射 `src/components/PrimaryButton.tsx`，模板 `<PrimaryButton label="{{标签}}" tone="primary" />`；选中实例时右栏显示 REACT、组件名与代码 `<PrimaryButton label="去支付" tone="primary" />`，点复制后按钮变「已复制」，系统剪贴板读回同一串代码；主组件编辑表单四个字段与「标签」属性胶囊正常，保存后预览回到默认值 `<PrimaryButton label="立即开始" ... />`，截图 `shots/final-code-connect.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **78 文件 / 552 tests 全绿**（codeConnect.test 4 例：实例填充、子层继承、未知占位符、schema 拒绝）。EXE 3,919,872 B（13:49:20）；安装包 1,619,073 B；JS `index-Dqilr7gS.js` 1,042,392 B、CSS `index-Cb8Zp9Qr.css` 156,565 B。边界：只做本地模板替换，不解析真实源文件、不读 Storybook、不校验代码能否编译；模板替换是纯文本，不做转义或类型检查；文件路径仅展示与复制，不检查文件是否存在；断开映射只删主组件字段，已复制出去的代码不受影响。
>
> P0 补充（2026-12-06 13:36）：补 E02/C07「画布内双击文本编辑」。文本工具之外，移动工具双击任意文本节点直接在原位弹出编辑框：编辑框按节点绝对位置、旋转、字号、行高、字距、对齐与填充色还原，原文字在画布层临时隐藏避免重影；输入走 `beginTransaction` + `updateSilent`，自动布局逐帧重排、画板 Hug 实时变化；Esc 还原全文并结束事务，Ctrl+Enter 或失焦提交，整段输入合并成一步撤销。真实 EXE `画布文本编辑验收.groma`：双击 220 宽正文，编辑框中现有全文即全选；一次性换成 86 字新文案，**焦点仍在画布编辑框内**正文 H 从 232.4 实时变为 181.2、画板底边同步上移，右栏 H 同步显示 181.2，选择框与缩放手柄隐藏，截图 `shots/final-inline-text.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 548 tests 全绿**。EXE 3,918,336 B（13:35:39）；安装包 1,617,023 B；JS `index-DvSKzj-c.js` 1,035,628 B、CSS `index-CSr3ngfG.css` 154,043 B。边界：编辑框按轴对齐包围盒定位，旋转文本的编辑框会整体旋转但光标命中仍按未旋转框；暂不支持选区内多个文本同时编辑、画布内富文本片段、拼写检查或输入法候选窗跟随；实例内文本仍走既有覆盖链路，未单独做属性面板提示。
>
> P0 补充（2026-12-06 13:24）：补 B05「绘制时吸附」。矩形 / 椭圆 / 多边形 / 星形 / 画板等拖拽绘制时，起点按下与拖动角点都参与 Smart Guides：以 0×0 包围盒调用 `snapSelectionBounds`，阈值随缩放换算，吸附到其它图层边/中心时同步画参考线；起点参与吸附意味着新图层能直接贴住已有图层的边开始画，角点吸附则让宽高落在整数对齐位置上。直线 / 箭头不做角点吸附，避免方向被拉歪。真实 EXE `绘制吸附验收.groma`：矩形工具从世界 `(120,210)` 拖到 `(268,148)`，起点 y 吸到格子 4 上边 204、终点 x/y 吸到格子 1 右边 260 / 下边 140，新矩形 X=120 Y=140 W=140 H=64，正好填满两行之间 64px 空档并右对齐；截图 `shots/final-draw-snap.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 548 tests 全绿**（snapping.test +1 绘制角点双轴吸附）。EXE 3,917,824 B（13:22:37）；安装包 1,616,256 B；JS `index-D55LdEon.js` 1,033,835 B、CSS `index-BXMVm4Fs.css` 153,590 B。边界：绘制中只吸附当前角点，未吸附整条边/等宽等高；旋转图层仍按未旋转包围盒吸附；绘制时按住 Shift 的等比约束与吸附同时触发时以吸附为先，暂不做二次修正。
>
> P0 补充（2026-12-06 13:19）：补 F04「样式命名空间分组」。命名样式沿用 Figma 的斜杠语义：`按钮/主色/默认` 自动归入「按钮 / 主色」组、显示「默认」；`splitStyleName` 负责拆分与去空段，右栏每个类目的样式下拉改为 `<optgroup>`，未分组项排最前，组按名称排序、组内按名称排序；绑定后样式状态行新增命名空间标签，可直观看到当前样式属于哪一组。真实 EXE `样式命名空间验收.groma`：工程内放「布局/网格/十二列」「布局/网格/八列」「营销/落地页/十二列」「旧版栅格」4 套网格样式，选中画板时下拉 DOM 读出 `optgroups: ["布局 / 网格","营销 / 落地页"]`、选项顺序「未绑定 / 旧版栅格 / 八列 / 十二列 / 十二列」；切到营销组样式后状态行标签由「布局 / 网格」变「营销 / 落地页」，仍「已绑定 · 1 个图层」，画布 12 列网格保留；截图 `shots/final-style-namespace.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 547 tests 全绿**（styles.test +1 命名拆分）。EXE 3,917,824 B（13:16:52）；安装包 1,615,975 B；JS `index-DyDX2vws.js` 1,033,507 B、CSS `index-BXMVm4Fs.css` 153,590 B。边界：只做显示分组，不支持拖拽排序、折叠、重命名组或组级操作；不同组允许同名样式，收起下拉后靠命名空间标签区分；导出令牌仍用完整样式名，不输出组结构。
>
> P0 补充（2026-12-06 13:20）：补 E02/C07「文本输入逐帧实时 Hug」。右栏文本框不再等失焦：聚焦即 `beginTransaction`，每次 `onChange` 用 `updateSilent` 把文本写入节点并触发自动布局重排，容器 Hug 宽/高随输入逐帧变化；失焦 `endTransaction` 把整段输入合并成一步撤销，Esc 会先还原原文本再结束事务，不留下半截历史。真实 EXE `文本Hug验收.groma`：打开卡片 386×200，选中自动高度正文并把内容替换成 109 字长段，**输入框仍聚焦时**正文 H 已从 32 变为 232.4；失焦后画板变 386×328，文字完整换行且不溢出，截图 `shots/final-text-live-hug.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 546 tests 全绿**（editor.test +1 文本实时输入合并撤销）。EXE 3,917,312 B（13:11:43）；安装包 1,616,774 B；JS `index-DoxXa6sN.js` 1,032,842 B、CSS `index-BTT3EMnn.css` 153,352 B。边界：只覆盖右栏文本输入，不支持画布内双击直接编辑；每次输入都重排整页，超长文档下逐帧成本随页面节点数增长，未做输入防抖；文本内容变化不算文本样式，不会解绑排版样式。
>
> P0 补充（2026-12-06 13:08）：补 I01「本地评论」。新增 `CommentThread` 数据模型与 schema 校验（最多 500 条、单条正文 1–4000 字、每条最多 100 回复，坐标/作者/时间完整才放行）；评论按页面锚定在世界坐标，可关联一个图层，随工程 `scene.json` 保存。画布新增评论浮层：顶栏「评论」按钮（`Ctrl+Alt+M`）打开抽屉，点「在画布上添加评论」后十字线点选位置，输入即发布；彩色编号 Pin 与抽屉列表同步，支持回复、标为已解决/重新打开、删除、点「关联图层」跳选；抽屉按未解决优先、时间倒序排列，页面切换只显示当前页评论。当前作者固定为「小方」。真实 EXE `评论验收.groma`：工程内已有 1 条带回复评论，在画布空区新增「这个空状态插画换成绿色版本，和左侧导航呼应。」并追加回复，Pin 从 1 变 2、抽屉头「2 条未解决」、回复数 1；`scene.json` 落盘 2 条评论（含坐标 347.01/493.0 与回复），截图 `shots/final-comments.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 545 tests 全绿**（editor.test +2 评论增删改查与坏结构拒绝）。EXE 3,917,312 B（13:05:22）；安装包 1,616,199 B；JS `index-C3y8a2A5.js` 1,032,622 B、CSS `index-BTT3EMnn.css` 153,352 B。边界：纯本地单机评论，不做 @提及、通知、多人同步或原型内评论；作者名固定；删除评论不进撤销栈，删除图层/页面不会自动清理悬空评论（打开时按 pageId 过滤，图层关联失效只隐藏跳转）；评论不参与导出。
>
> P0 补充（2026-12-06 12:57）：补 F04「编辑即解绑」。命名样式改为 Figma 语义：直接改填充 / 描边 / 效果 / 文本排版 / 布局网格任一受管属性时，`patchNode` 自动从 `styleRefs` 移除对应类目，保留其它类目绑定；套用样式时 patch 显式携带 `styleRefs`，不会被误清。多选批量改同一属性、变量物化、组件覆盖走同一条 patch 链路，行为一致。真实 EXE `网格样式验收.groma`：画板绑定「布局网格样式 1」后显示「已绑定 · 2 个图层」，把列数 12 改为 8，样式下拉立即回到「未绑定」、原画板仍保留 12 列样式，新画板网格变 8 列且不再跟随样式；截图 `shots/final-style-detach.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 543 tests 全绿**（editor 样式用例改为验证编辑后解绑、再手动同步）。EXE 3,913,728 B（12:56:52）；安装包 1,612,691 B；JS `index-CiT-TQGL.js` 1,022,902 B、CSS `index-DySBAnCW.css` 146,698 B。边界：解绑只移除类目引用，不回滚已改值；没有“撤销到样式原值”的中间态；文本内容本身不算文本样式，改字不会解绑。
>
> P0 补充（2026-12-06 12:53）：补 E02/C07「文本内容 Hug」。自动布局容器排版前先把文本子层按自身 Auto width / Auto height 收口：`width` 用 `layoutText` 换行结果算自然宽高，`height` 固定宽只算换行高度，`fixed` 不动；随后容器 Hug 宽/高直接用文本真实尺寸。打开工程即对所有页面跑一次 `reflowPageFrom`，老工程里已有的文本 Hug 不需要手动改一次属性才生效。真实 EXE `文本Hug验收.groma`：竖向自动布局卡片初始 300×120，打开即变为 386×200（标题 Auto width 撑宽、正文按 220 宽换行撑高），把正文字号 16→20 后卡片高 257.6，文字完整换行且不溢出；截图 `shots/final-text-hug.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 543 tests 全绿**（autoLayout.test +1 Auto width / Auto height 撑容器）。EXE 3,913,728 B（12:52:09）；安装包 1,612,785 B；JS `index-DJmM05uc.js` 1,022,315 B、CSS `index-DySBAnCW.css` 146,698 B。边界：只处理自动布局直接子层的文本；Auto width 文本不换行，长文本会把容器撑得很宽；文本内容改变后依赖既有 patch 重排，未做输入时逐帧实时 Hug。
>
> P0 补充（2026-12-06 12:45）：补 F04「布局网格样式」。`StyleKind` 增加 `grid`，`Style` 带 `layoutGrids[]`；schema 校验 1–8 条合法网格、`styleRefs.grid` 可引用；`styles.ts` 支持从画板/区块存网格样式、整组套用、同步、偏离检测，直接改 `layoutGrids` 会自动解除绑定；令牌导出把每套网格摘要成 CSS 值（列/行：`columns 12 · gap 16px · margin 24px`，点阵：`grid 8px`）。右栏「样式」在画板/区块下新增「布局网格」行，可存为样式、下拉绑定、重命名/解除。真实 EXE `网格样式验收.groma`：源画板 12 列 / 间距 16 / 边距 24 存为「布局网格样式 1」，选中 600×400 空白画板绑定后同样出现 12 条粉色列网格，状态「已绑定 · 2 个图层」，`scene.json` 落盘 `kind:"grid"` 与 `styleRefs.grid`；截图 `shots/final-grid-style.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 542 tests 全绿**（styles.test +1、tokens.test +1）。EXE 3,913,728 B（12:44:02）；安装包 1,612,200 B；JS `index-B_2zZ7PO.js` 1,021,537 B、CSS `index-DySBAnCW.css` 146,698 B。边界：网格样式只存布局叠加参数，不改画板尺寸/填充；一次绑定替换整组网格，不保留局部网格；网格仍只显示在画布、不进导出；令牌里的网格值是摘要字符串，不是可直接用的 CSS Grid 声明。
>
> P0 补充（2026-12-06 12:40）：补 C01/H01「多选共同属性」。多选检查器在「选区」下新增「共同属性」：X/Y 平移整个选区外框，W/H 按每个图层统一写入，旋转 / 透明 / 圆角同样整批写；值不一致的字段显示斜体「混合」，输入绝对数值即可统一，混合状态下不做算式与拖动推算。新增 `editor.patchSelection`：跳过页面与锁定层、整批只占一步撤销并返回实际改动数；每次提交 toast「已更新 N 个图层的旋转」。`NumField` 增加 `mixed` 态，统一字段共用。真实 EXE `内阴影验收.groma`：展开画板多选「内阴影方块 / 外投影对照 / 格子 3」，共同属性圆角显示「混合」，旋转输入 12 后三块同时倾斜、toast「已更新 3 个图层的旋转」、图层树三行仍选中；截图 `shots/final-multi-props.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 540 tests 全绿**（editor.test +1 批量写与撤销）。EXE 3,916,288 B（12:38:39）；安装包 1,614,662 B；JS `index-Cbb4CrCy.js` 1,020,710 B、CSS `index-DySBAnCW.css` 146,698 B。边界：W/H 不按选区比例缩放子层，只改每个顶层图层的宽高；X/Y 以选区包围盒平移；圆角只写支持圆角的图层；混合态不支持相对算式。
>
> P0 补充（2026-12-06 12:36）：补 A07「多文件拖入队列」。系统拖入不再只取第一个 SVG / 第一个文本：SVG 与 TXT/MD 分别遍历全部文件，按落点以 24px 阶梯错位插入；单个文件失败只 toast 该文件并继续其余；全部完成合并成一条「已拖入 3 个 SVG 图层 · 2 个文本（共 4 个文件）」。真实 EXE `内阴影验收.groma`：一次拖入 2 个 SVG + 2 个 TXT，图层树新增 `drop-a` / `drop-b` / `路径` / 两段文本共 5 个新层（总数 3→14），画布右下角出现黄底圆、绿三角、两段文本，Esc + Shift+1 后画布 89%；截图 `shots/final-multi-drop.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 539 tests 全绿**。边界：图片仍按原有单文件导入链路逐张处理；错位只按文件序号，不按解析出的图层数；同名图层不做自动去重。
>
> P0 补充（2026-12-06 12:28）：补 H03「Issue 链接」。画板「交接状态」段新增 `Issue 链接`（复用 `SceneNode.link` 与 schema 校验）：支持直接填 `github.com/...` 自动补 `https://`、邮箱自动转 `mailto:`；有链接时出现「打开 / 清除」，打开走新 Rust `groma_open_url`，只放行 http(s)/mailto、长度 ≤2048、拒绝控制字符，Windows 用 `rundll32 url.dll,FileProtocolHandler` 交给系统浏览器；文本图层的链接输入同样获得「打开」。真实 EXE `内阴影验收.groma`：选中画板 `link` 由 `…/issues/42` 改成 `…/issues/43`，输入框与「打开 / 清除」同排显示，`scene.json` 落盘为 `https://github.com/xiaofang/groma/issues/43`；截图 `shots/final-issue-link.png`。`npx tsc --noEmit`、`cargo check --release` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 539 tests 全绿**。EXE 3,912,704 B（12:25:04）；安装包 1,611,173 B；JS `index-EZxaUT8L.js` 1,017,847 B、CSS `index-CIB1m5rT.css` 146,624 B。边界：链接只存本地工程，不做 Issue 状态/评论同步；外部浏览器打开未在验收里实际点击（避免抢焦点），只验证按钮与落盘；只允许 http(s)/mailto，不支持自定义协议。
>
> P0 补充（2026-12-06 12:22）：补 F04「样式重命名 UI」。样式状态行在「已绑定 / 已偏离」旁新增「重命名」：点开变内联输入框，回车或失焦提交、名称去首尾空格并截到 40 字，引用关系与绑定图层不变，走 `editor.renameStyle` 一条 doc 历史可撤销；空名不生效。真实 EXE `内阴影验收.groma`：选中内阴影方块→存为填充样式→点重命名输入「内阴影主色」回车，样式下拉显示「内阴影主色」、状态仍「已绑定 · 1 个图层」、内联框收起；截图 `shots/final-style-rename.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 539 tests 全绿**（editor.test +1 重命名撤销断言）。EXE 3,912,704 B（12:20:14）；安装包 1,612,682 B；JS `index-BkS3Lh1Y.js` 1,017,183 B、CSS `index-CIB1m5rT.css` 146,624 B。边界：只改名称，不支持命名空间分组/拖拽排序；重名不拦截；重命名不受图层锁定影响。
>
> P0 补充（2026-12-06 12:16）：补 H03「资源下载」。命令面板（`Ctrl+/`）新增「导出全部图片资产」：Rust `groma_export_assets` 把工程 `assets/` 下所有原图（含未被图层引用的文件）复制到 `exports/assets/`，保留可读文件名、重名自动加 `-2`，返回目录与文件数；前端 toast「已导出 N 个图片资产到 exports/assets」，未保存工程时提示先保存。真实 EXE `图片调整验收.groma`：命令项为「导出全部图片资产」，执行后 `exports/assets` 出现 `adjust-sample.png` 18,168 B、`fx-head-vars.png` 91,763 B，toast「已导出 2 个图片资产到 exports/assets」；截图 `shots/final-export-assets.png`。`npx tsc --noEmit`、`cargo check --release` 通过。EXE 3,912,704 B（12:15:16）；安装包 1,612,739 B；JS `index-B5gxTHND.js` 1,016,788 B、CSS `index-mxdChPr7.css` 146,448 B。边界：只复制原图，不打包 ZIP、不按图层裁剪/重命名；导出目录固定在工程 `exports/assets`；未引用文件也会导出。
>
> P0 补充（2026-12-06 12:09）：补 H01「只读检查」与 D03「背景模糊 HTML 导出」。**只读检查**：右栏标题旁新增「只读检查 / 退出检查」胶囊；开启后隐藏全部编辑控件，按 `尺寸 / 位置 / 旋转 / 透明度 / 圆角 / 填充 / 描边 / 效果 / 文字` 列成只读规格行，点任一行复制该条，底部直接给 `nodeCss` 生成的 CSS（内阴影已含 `box-shadow: inset …`）并可整段复制；不改文档、不进历史。**背景模糊**：HTML 导出补 `backdrop-filter: blur(px)` 与 `-webkit-backdrop-filter`，叠在填充/内阴影之上。真实 EXE `内阴影验收.groma`：选中 28 圆角方块开只读检查，规格 `220 × 100`、`X 40 · Y 40`、`#2563EB`、`内阴影`，CSS 段含 `box-shadow: inset 0px 10px 16px 10px rgba(0, 0, 0, 0.75)`，控件清空且层级置顶/置底仍可用；点「尺寸」行显示「已复制」，截图 `shots/final-inspect.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 538 tests 全绿**（html.test +1 背景模糊断言）。EXE 3,905,536 B（12:07:47）；安装包 1,608,601 B；JS `index-sWd0A0jt.js` 1,015,928 B、CSS `index-mxdChPr7.css` 146,448 B。边界：只读检查只针对单选非页面层，多选仍走批量检查器；字段复制来自展示值（已四舍五入到 2 位），不是原始浮点；SVG 背景模糊仍未做，HTML 需浏览器支持 backdrop-filter。
>
> P0 补充（2026-12-06 12:02）：补 D03「内阴影导出」与 H01「逐条属性复制」。**内阴影**：修掉画布内阴影被主体位图覆盖的顺序 bug（离屏暗边改为主图之后再合成），SVG 单内阴影也生成 filter（`feMorphology → feOffset → feGaussianBlur → feComposite out → feFlood → feComposite in`，`feMerge` 按投影/主体/内阴影排序），HTML 导出补 `box-shadow: inset x y blur spread color`。**属性复制**：右栏所有 `NumField`（X/Y/W/H、圆角、描边、效果、布局等）右键复制当前值；填充/描边/效果色值右键复制 HEX，均走 Tauri 剪贴板并 toast。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **77 文件 / 537 tests 全绿**（svg/html 各 +1 内阴影断言）。真实 EXE `内阴影验收.groma`：28 圆角方块内阴影 75%/Y10/模糊16/扩散10 在画布显示暗边，右栏 `X` 右键 toast「已复制 X 40」；导出 `exports/内阴影方块.svg` 1,022 B，含 `feMorphology`、`feComposite operator="out"`、`feFlood flood-opacity="0.75"`，`feMergeNode` 顺序 SourceGraphic→eff-inner-0。EXE 3,905,024 B（12:01:17）；安装包 1,607,118 B；JS `index-Dn4hUsxw.js` 1,013,598 B、CSS `index-BS-EhzJG.css` 145,142 B。截图 `shots/final-inner-shadow.png`。边界：背景模糊仍只有 Canvas；内阴影在 SVG 用 sRGB filter，极端大扩散会受 filter 区域裁切；逐条复制目前覆盖数值与色值，文本排版/描边端点等枚举字段仍靠整层复制。
>
> P0 补充（2026-12-06 09:54）：补 C07「复制文本内容」。快速操作面板（`Ctrl+/`）新增「复制文本内容」：选中一个或多个文本图层时，按图层顺序把文字用换行拼成纯文本，走既有 `ui/clipboard.copyText`（桌面端 Tauri 剪贴板插件，浏览器回退 Clipboard API / execCommand）；非文本图层不显示可用态。真实 EXE：`图片调整验收.groma` 选中「主标题」，面板搜「复制文本」只剩 1 项，点击后 PowerShell `Get-Clipboard` 读到「设计一次，四端呈现」；截图 `shots/final-copy-text.png`。`npx tsc --noEmit` 通过。EXE 3,900,928 B（09:52:55）；安装包 1,603,307 B；JS 999,732 B。边界：只拼 `type:'text'` 顶层选中，不递归子层；多个文本按选中顺序换行拼接；不带样式与换行符归一。
>
> P0 补充（2026-12-06 09:46）：补 A08「导出设置恢复默认」。导出弹窗底部摘要条右侧新增「恢复默认」文字按钮：一键回到 PNG / 当前选中 / 2× / 不透明 / 质量 82% / 无边框 / 不打包，并把默认值写回 `localStorage`，下次打开仍是默认。真实 EXE：先把导出设为 JPG 45%，点「恢复默认」后格式回 PNG、摘要「PNG · 2× · 1800 × 688」、`prefs` 变 `{"format":"png","scope":"single","scale":2,"transparent":false,"quality":82,"device":"none"}`；Esc 关闭重开仍为 PNG，截图 `shots/final-export-reset.png`。`npx tsc --noEmit` 通过。EXE 3,900,928 B（09:44:33）；安装包 1,603,325 B；JS `index-C0B7_oMy.js` 999,279 B。边界：恢复默认只影响导出偏好，不动画板；打包 ZIP 开关本来就不记忆，重置时一并清掉。
>
> P0 补充（2026-12-06 09:42）：补 A08「记住上次导出设置」。导出弹窗把 格式 / 范围 / 倍数 / 透明背景 / JPG 质量 / 设备边框 存进 `localStorage['groma.export.prefs.v1']`，下次打开先读回；HTML/PDF 的互斥规则仍在格式切换时兜底，读不到或解析失败退回默认 PNG / 当前选中 / 2× / 82%。同时把弹窗默认高度 620→700、最小高度 420→660，避免 JPG 质量说明在旧窗口高度下被滚动区切掉半行。真实 EXE：`行距验收.groma` 打开导出设为 JPG、质量 45%，Esc 关闭再打开，格式仍 JPG、滑杆 45%、摘要「JPG · 2× · 质量 45%」，`localStorage` 为 `{"format":"jpg","scope":"single","scale":2,"transparent":false,"quality":45,"device":"none"}`；截图 `shots/final-export-prefs.png`。`npx tsc --noEmit` 通过。EXE 3,900,928 B（09:41:33）；安装包 1,602,862 B；JS `index-19_gG1NO.js` 999,183 B、CSS `index-CsXrZoLW.css` 142,295 B。边界：偏好按全局记，不按工程分别保存；ZIP 打包开关不记忆；持久化失败时静默回默认。
>
> P0 补充（2026-12-06 09:34）：补 C01「显示本页全部图层 / 解锁本页全部图层」。快速操作面板（`Ctrl+/`）新增两条命令：递归遍历当前页，把所有 `visible:false` 恢复显示、把所有 `locked:true` 解锁；两项都用 `beginTransaction / updateManySilent / endTransaction` 整批写入，只占一步撤销，返回实际改动数量，没有可改图层时不做任何事。真实 EXE：`行距验收.groma` 造 1 个隐藏层 + 1 个锁定层，面板显示两条命令；点「显示本页全部图层」后隐藏计数 1→0，点「解锁本页全部图层」后锁定计数 1→0，图层树 7 行完整；截图 `shots/final-show-unlock-all.png`。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **73 文件 / 529 tests 全绿**（`tutorialBatch.test.ts` +1，验证显示 1 个、解锁 2 个并一步撤销）。EXE 3,900,928 B（09:32:41）；安装包 1,603,081 B；JS `index-VuDEwL5V.js` 998,815 B、CSS `index-CsXrZoLW.css` 142,295 B。边界：只作用于当前页，不跨页；不区分图层类型统一处理；不弹二次确认，但可一步撤销；不解锁组件主件或实例规则限制之外的东西。
>
> P0 补充（2026-12-06 09:30）：补 B03「参考线颜色」。`GromaDoc.guideColor`（`#RRGGBB`，缺省 `#F2B705`，schema 拒绝非法色值），画布手动参考线通过 `--guide-color` 即时换色，状态栏参考线计数旁新增 黄 / 蓝 / 红 / 绿 四个圆点，当前色带外环高亮；颜色是工程级查看偏好，随工程保存重开，不改参考线位置、不进撤销。真实 EXE：`行距验收.groma` 4 条参考线默认琥珀黄，点红点后 4 条参考线全部变 `#DC2626`、红点高亮、其余三点取消，截图见 `shots/final-guide-color.png`。`npx tsc --noEmit` 通过。EXE 3,900,416 B（09:28:46）；安装包 1,603,249 B；JS `index-C3VpzdGt.js` 997,772 B、CSS `index-CsXrZoLW.css` 142,295 B。边界：颜色全页统一，暂不支持单条参考线独立配色；只影响画布，不进 SVG/HTML/PNG 导出；四档为固定色板，暂不开放任意取色。
>
> P0 补充（2026-12-06 09:40）：补 C06「图片调整预设」与 C02「自动布局行距」。**六档预设**：`IMAGE_ADJUST_PRESETS` 提供 原图 / 黑白 / 电影 / 暖阳 / 冷调 / 高对比，图片节点与图片填充的「图片调整」头部下方新增 3 列按钮；点「原图」写回 `undefined`，其余写整组七项参数；当前参数与某档完全一致时按钮高亮，手动拖滑杆即自动取消高亮。**行距**：`AutoLayout.rowGap`（0–10000，缺省沿用 `gap`）独立控制网格换行与横向换行的行间距，列间距仍用 `gap`；网格内容高度、y 游标与 Hug 高度都按 `rowGap` 计算；schema 校验越界；右栏「间距」旁在网格或「横向 + 换行」时出现「行距」字段。真实 EXE：`行距验收.groma` 900×620 三列网格、列距 16、行距 64 → 改 96 后画板 Hug 高度 620→376（40+100+96+100+40），第二行明显拉开而三列仍紧贴；`图片调整验收.groma` 点「暖阳」后按钮高亮、面板显示「已调整 4 项」且曝光 8 / 色温 35 / 色调 10 / 阴影 15，画布由蓝橙冷调转为偏暖，再点「原图」可整组清除。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **73 文件 / 527 tests 全绿**（`imageAdjust.test.ts` 8 项、`autoLayout.test.ts` +1 行距）。EXE 3,900,416 B（09:21:51）；安装包 1,602,470 B；JS `index-ClSC7TXe.js` 997,007 B、CSS `index-CsjGRnkP.css` 141,834 B。截图 `shots/final-rowgap.png`、`shots/final-preset.png`。边界：预设是固定七项组合，不支持自定义命名/收藏；判定高亮用全字段严格相等，浮点微差即不高亮；行距只影响多行，单行不显示字段；竖向布局没有列间距概念，暂不拆「列距」。
>
> P0 补充（2026-12-06 09:22）：补 C06「图片调整」，并修嵌套图片节点导出空白。新 `src/core/imageAdjust.ts`：`ImageAdjust` 七项（曝光/对比/饱和度/色温/色调/高光/阴影，-100–100），schema 校验越界；逐通道 256 级 LUT 统一画布、SVG、HTML。画布走 `render/imageAdjustRaster.ts`：按资产 + 参数缓存调整后的整图，[`applyImageAdjustPixels`] 顺序为曝光 → 对比 → 高光/阴影 → 色温/色调 → 饱和度，图片节点与矩形/椭圆/钢笔的 `imageFill` 都生效。SVG 输出 `feComponentTransfer` 17 点 table + `feColorMatrix saturate`；HTML 输出 `brightness/contrast/saturate/hue-rotate` 近似。右栏图片节点与图片填充都出现「图片调整」：七条滑杆 + 数值、已调整项数、重置，拖动用 `beginScrub/endScrub` 只占一步撤销，双击滑杆归零。真实 EXE `图片调整验收.groma`：调色样张 600×400，七项设为 42/28/36/55/-22/-40/48，2× PNG 导出 1040×720，前后平均 RGB 差 122.8，画面由蓝橙渐变变为更亮偏暖、深色块转棕；面板显示「已调整 7 项」。顺带修掉 `renderNodeRaster` 对嵌套节点用父级绝对坐标当原点、导致 520×360 图片导出全白的问题，改为按节点自身 x/y 归零。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **73 文件 / 526 tests 全绿**（`imageAdjust.test.ts` 7 项）。EXE 3,899,904 B（09:14:53）；安装包 1,602,815 B；JS `index-vN9GK5de.js` 995.94 kB、CSS `index-D5x9Exzi.css` 141.31 kB。截图 `shots/final-image-adjust.png`。边界：高光/阴影按亮度近似，不做蒙版级局部调整；HTML 的色温/色调是近似；调整不写进组件实例覆盖表；只支持本地位图资产，不处理视频/矢量。
>
> P0 补充（2026-12-06 09:05）：补 A08「JPG 导出质量」，并修掉非画板节点 JPG 导出的格式错。导出弹窗选 JPG 后出现「JPG 质量」滑杆（40–100，默认 82，说明「40% 体积最小，82% 适合网页，100% 压缩痕迹最少」），底部摘要同步显示「· 质量 N%」。质量沿 `renderSliceJpg` / `renderFrameJpg` / `renderNodeRaster` / `renderNodeJpg` 与设备边框 `renderFramedImage` 一路下传到 `canvas.toDataURL('image/jpeg', quality)`，JPG 强制白底；同时新增 `renderNodeJpg`，修掉矩形/文本/图片等非画板节点导 JPG 时仍走 `renderNodePng`、拿 PNG 字节却命名 `.jpg` 的旧问题。真实 EXE：选中 1589×636 矩形，2×、质量 45%，导出 `矩形 1@2x.jpg` 24,637 B，文件头 `FF D8 FF`、解码为 3178×1272 JPEG；同一「桌面官网」画板 2× 下 45% 为 49,510 B、100% 为 176,311 B，质量确实改变压缩体积。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **72 文件 / 519 tests 全绿**。EXE 3,898,368 B（08:57:27）；安装包 1,600,921 B；JS `index-6uaoTrrQ.js` 991.07 kB、CSS `index-DV7_y7eU.css` 140.53 kB。截图 `shots/final-jpg-quality.png`。边界：质量只作用于 JPG，PNG/SVG/HTML/PDF 不显示；滑杆不预估文件体积；非画板节点仍按自身包围盒渲染，不裁父级画板；设备边框合成后的最终 JPEG 也走同一质量值。
>
> P0 补充（2026-12-06 09:00）：补 E03「响应式预览」。新增 `src/core/responsive.ts`：`responsiveDoc(doc, frameId, width)` 深拷贝整份文档，只改目标画板宽度（240–4096），逐层跑 `applyConstraintsOnResize`，再用 `reflowPageFrom` 让自动布局重新排版；原文档不动。右栏选中画板/区块出现「响应式 → 预览宽度」，打开全屏模态：390 / 768 / 1024 + 当前宽度四张卡，按 `renderFramePng` 离屏渲染，卡头标手机/平板/桌面/原稿，卡脚显尺寸与「约束重排」，点击遮罩或 Esc 关闭。真实 EXE：用「响应式验收」桌面官网 1440×900，右侧徽标设 right/top、主图设 scale/top，预览里 390 时徽标从 x=1300 移到 x=270、主图缩到 169 宽，768/1024 依次过渡，1440 原稿不变；关闭模态后画布与原稿保持 1440。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **72 文件 / 519 tests 全绿**（`responsive.test.ts` 2 项）。EXE 3,897,856 B（08:51:29）；安装包 1,600,782 B；JS `index-DK4OFGdB.js` 990.22 kB、CSS `index-Dm-7rDXM.css` 140.27 kB。截图 `shots/final-responsive.png`。边界：只改宽度，不改高；只跑约束与自动布局，不重排纯文本字号/断行；只支持画板/区块，不导出预览图；模态内预览为内存临时文档。
>
> P0 补充（2026-12-06 08:44）：补 A01「回收站」。最近工程右键新增「移到回收站」；Rust 把整个 `.groma` 目录原子移动到 `Documents/Groma/.trash`，同名副本用时间戳避让，并从隐藏列表清掉；欢迎页右上角「回收站」切到回收站视图，逐条显示名称/更新时间/体积，支持「恢复」与两步「彻底删除」。恢复遇到同名工程自动 `-2/-3` 避让后回到最近列表并自动重新显示；彻底删除二次确认后才 `remove_dir_all`。真实 EXE 全链路：右键「第七批验收 副本」→ 移到回收站（卡片消失、Toast「已移到回收站，可在回收站恢复」）→ 回收站出现一行 12.9 KB → 点恢复（Toast「已恢复」、空态）→ 返回工程卡片回归且本地工程数 73→74。`npx tsc --noEmit`、`cargo check --release` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **71 文件 / 517 tests 全绿**。EXE 3,896,832 B（08:43:23）；安装包 1,599,324 B；JS `index-5mE0kyKi.js` 986.65 kB、CSS `index-BwWmOFr4.css` 137.51 kB。截图 `shots/final-trash-menu.png`、`final-trash-list.png`、`final-trash-restored-view.png`、`final-trash-restored.png`。边界：回收站里的旧 id 保留原目录名，恢复同名时另起 id；不自动清理回收站容量；彻底删除不可撤销，需二次点击确认。
>
> P0 补充（2026-12-06 08:05）：补 H02「设计转代码」的 SwiftUI / Jetpack Compose 两档。右栏「代码」段原只有 CSS，现改为 `CSS / SwiftUI / Compose` 三个页签，复制按钮跟随当前语言；新增 `src/core/codegen.ts` 纯函数 `nodeSwiftUI` / `nodeCompose`：矩形/画板/椭圆输出 `RoundedRectangle` / `UnevenRoundedRectangle` 或 `Box + RoundedCornerShape`，带纯色填充、四角圆角、描边、投影（SwiftUI）、透明度、旋转/翻转与父级相对 offset；文本输出字号/字重/颜色/多行对齐与文本框尺寸；图片输出 `Image(...).resizable().scaledToFill()`；图片填充与渐变暂以透明/纯色回退。真实 EXE：选中 1440×900 画板，SwiftUI 页签输出 `ZStack + Rectangle().fill(Color(red: 1, green: 1, blue: 1)).frame(width: 1440, height: 900).offset(x: 0, y: 0)`，Compose 输出 `Box(Modifier.offset(...).size(1440.dp, 900.dp).background(Color(0xFFFFFFFF)))`，复制按钮分别显示「复制 SwiftUI / 复制 Compose」。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **71 文件 / 517 tests 全绿**（`codegen.test.ts` 4 项）。EXE 3,888,128 B（08:04:39）；安装包 1,596,445 B；JS `index-BKDqHzAa.js` 982.95 kB、CSS `index-2OawxV4A.css` 135.35 kB。截图 `shots/final-code-swiftui.png`、`final-code-compose.png`。边界：单图层片段，不递归生成子层；渐变/图案/图片填充与内阴影暂不表达；SwiftUI 阴影 `radius` 取模糊一半，Compose 投影暂不输出；定位用 offset，调用方需自行包 `ZStack` / `Box`。
>
> P0 补充（2026-12-06 07:55）：补 A01「创建工程副本」。欢迎页最近工程右键新增「创建副本」：Rust `groma_duplicate_project` 递归复制整个 `.groma` 目录（`scene.json`、`assets`、`snapshots`、历史版本与导出物一起带走），新目录按「原名 副本」「原名 副本-2」避让，重写 `project.json` 的 name/createdAt/updatedAt，并把 `scene.json` 顶层 name 同步成副本名；完成后直接打开副本，顶栏显示「第七批验收 副本」而不是原名。真实 EXE：右键菜单出现「打开工程 / 创建副本 / 在文件夹中打开 / 从最近移除」，点击后 32 图层、3 画板、1 个资产与 13 份快照完整可用，原工程与副本 `scene.json` 独立（13,220 B / 13,227 B）。`npx tsc --noEmit`、`cargo check --release` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **70 文件 / 513 tests 全绿**。EXE 3,887,104 B（07:53:50）；安装包 1,594,972 B；JS `index-1RYzYp4q.js` 977.92 kB、CSS `index-Ob7OfIHC.css` 134.97 kB。截图 `shots/final-duplicate-menu.png`、`final-duplicate-project.png`。边界：复制为整目录拷贝，不合并快照上限；副本名固定加「副本」，暂不弹重命名框；不复制最近列表的隐藏状态。
>
> P0 补充（2026-12-06 07:45）：按 Figma「从剪贴板粘贴」与「拖放导入」补 A07 三项。**纯文本粘贴**：`Ctrl+V` 在没有剪贴板图片时读 `text/plain`，统一换行、去 `\u0000`、trim；优先落进选中的 Frame/Section/Group，否则落进落点最深画板，再否则视口中心；字号 24，按 CJK 1em / 西文 0.56em 粗算宽度（上限 720），两行样例 419×65；与 `addNode` 共用一条历史，一步撤销。**SVG 粘贴**：`text/plain` 含 `<svg` 时走 `parseSvgDrawing` + `applySvgImport`，落到视口中心，240×128 圆角卡片解析出 4 个矢量图层，Toast「已粘贴 SVG · 4 个图层」。**系统拖入 SVG/TXT/MD**：新增 `dropSvgPaths/dropTextPaths` 与 Rust `groma_read_text_file`（只允许 svg/txt/md、≤4MB、UTF-8），按落点世界坐标插入；SVG 走矢量导入、文本生成可编辑文本层；拖入悬浮提示改为「松开导入图片 / SVG / 文本」。真实 EXE：文本拖入 635×65 两行可编辑文本、SVG 拖入 260×120 画板内含圆/矩形/两段文字，Toast 分别为「已拖入文本 · 拖入 TXT」「已拖入 SVG · 4 个图层」。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **70 文件 / 513 tests 全绿**（`editor.test.ts` 68、`dropFiles.test.ts` 4）。EXE 3,884,032 B（07:41:44）；安装包 1,596,553 B；JS `index-B-Tmw58S.js` 977.42 kB、CSS `index-Ob7OfIHC.css` 134.97 kB。截图 `shots/final-paste-text.png`、`final-paste.png`、`final-drop-svg.png`、`final-drop-text.png`。边界：SVG 只取第一个文件、文本只取第一个 txt/md；拖入落点按 WebView 坐标换算，暂不处理多文件队列；纯文本粘贴不继承字体样式。
>
> P0 补充（2026-12-05 19:40）：按 Figma 免费版「轮廓视图 / 逐边描边 / Corner smoothing」补**第八批**。**轮廓视图** `Ctrl+Shift+\` 或状态栏「轮廓」：场景层只画 1px 墨灰轮廓，画板/区块仍裁剪子层，文字画外框与行基线、图片与矢量描真实边界，填充/图片/效果/混合全部跳过；只影响画布查看，不进撤销、不影响任何导出。**逐边描边**：`Stroke.sides` 四个布尔（上/右/下/左，缺省全开），矩形/画板/图片右栏出现「边」四个开关；Canvas 与 SVG 同步按勾选边输出线段并保留内/中/外对齐的半线宽内缩，四边全开仍走原整圈快路径。**圆角平滑** `cornerSmoothing` 0–100：矩形/画板圆角由圆弧改为 G1 三次贝塞尔，控制柄从 0.5523r 增到 0.9r，形成方圆形/超椭圆；Canvas 填充/描边/裁剪/效果、SVG rect/path、PNG、右栏「平滑」字段与保存重开一致。真实 EXE：轮廓视图 `Shift+2` 后填充消失、只留轮廓；14px 描边关掉右边后只剩上/下/左三条；322×322 圆角 80 + 平滑 100 出方圆形，改回 0 回到标准圆角。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **69 文件 / 493 tests 全绿**（`strokeSides.test.ts` 3 项、`corners.test.ts` +1）。EXE 3,873,280 B（19:35:15）；安装包 1,586,819 B；JS `index-C-MWdBX3.js` 951,352 B、CSS `index-B1xqMraA.css` 133,815 B。截图 `shots/outline-sides.png`、`outline-mode.png`、`smooth-100.png`、`smooth-0.png`。边界：轮廓视图不跟随旋转容器、不显示蒙版/自动布局框；逐边描边不跟圆角走弧、按轴对齐矩形边输出；圆角平滑只作用于矩形/画板/图片等圆角框，矢量路径与布尔组仍用统一圆角算法；HTML/CSS 代码导出仍输出 `border-radius`，不表达超椭圆。
>
> P0 补充（2026-12-04 20:20）：按 Figma 的「设备预览 / 导出套设备壳」补**第七批**。**设备边框**：`io/deviceFrame.ts` 内置 7 种自绘矢量壳（手机·钛金属直边 + 灵动岛 + 侧键、手机·打孔、平板·等宽铝边、笔记本·摄像头模组 + 金属掌托、显示器·立柱 + 脚板、电视·超窄边 + 锥形颈、手表·表冠 + 表带），每壳给 `viewBox / screen / deviceWidth / rasterWidth`，屏幕洞用 `fill-rule="evenodd"` 真挖空（画板 DOM 从洞透出，网页里可交互），画板按 contain 精确 px 定位（`left/top/scale`，origin top-left，避免 translate 亚像素偏移）。按宽高比自动推荐（≤340 宽且 0.6–0.95→手表；<0.62→手机；<0.95→平板或手机；≤1.12→平板；≤1.5→显示器；≤1.62→笔记本；其余→电视），弹窗九宫格 8 项含「无边框」+「推荐」徽标 +「用推荐的X」。**设备预览页**：纸感舞台（径向渐变 + 点阵 + 地面投影）+ 右上「无边框 / 全屏」胶囊，点屏幕或 `F` 切换、`Esc` 退出，无边框隐藏底部说明并把画板等比居中；无边框产物仍是纯静态页。**位图带框**：`io/deviceFrameRaster.ts` 先出画板位图 → 圆角裁剪进洞（手机/平板/手表铺白，笔记本/显示器/电视铺 `#0C0D10`）→ 边框 SVG 压上层；PNG 透明、JPG `#F4F1E8`。真实 EXE 打回并修掉：`.export-btn` 三个导致点到「导入」、嵌套子层坐标重复累加右移、无边框说明压画板、电视洞 1.87 比例两侧白条、笔记本底座像搁板、缩略图占位色太浅。`npx vue-tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **66 文件 / 469 tests 全绿**（`deviceFrame.test.ts` 7 项、`html.test.ts` +1 嵌套坐标）。真实 EXE `第七批验收.groma`：边框 8 格、390×844→手机、1440×900→笔记本、1920×1080→电视；`手机落地页-手机边框.html` 13,699 B（点无边框后画板搬到 `#groma-plain`、407×881 居中、按钮变「设备边框」、`Esc` 复位）、`电视开屏-电视边框.html` 9,316 B、`电视开屏.html` 2,158 B、`桌面官网-笔记本边框@2x.png` 1900×1240 / 429,714 B。EXE 3,857,920 B（2026-12-04 20:18:06）；安装包 1.50 MiB。截图与 5 张配图见 `docs/Figma官方教程原样记录-第七批网页导出与设备边框.md`。边界：SVG/PDF/切片不支持边框（自动回落无边框）、位图按 `rasterWidth` 固定尺寸不跟倍率、边框为矢量自绘非照片、预览页主题与按钮写死、无边框容器按窗口等比缩放无滚动。
>
> P0 补充（2026-12-04 17:15）：按 Figma 免费版「Library 版本提示」与付费版「Variables 导入导出 / Version history 命名版本」补**第六批**。**本机库发布历史与回滚**：组件根节点新增 `libraryVersions`（版本号、发布时间、自动变更摘要、指纹、子树快照，最多 8 条），快照剥掉 `libraryPublication/libraryVersions/librarySource` 防套娃；摘要按“新增/删除/改动层数与层名”生成，无变化写“结构不变”；回滚写回旧快照并生成新版本（摘要“回滚到 vN”），导入与从来源更新剥掉历史；右栏「本机库 vN · 历史 N」展开版本行。**变量批量导入导出**：`core/variablePort.ts` 纯函数，JSON（`groma-variables` v1，Mode 名索引值、alias 写“集合/变量”）与 CSV（`集合,Mode,变量,类型,值,引用`，引号/CRLF/BOM 兼容）双向；同名集合合并、同名变量覆盖值保 id、新 Mode 追加、类型冲突与坏值跳过记 warning；导入后 `materializeVariables` 即时刷新绑定，整次一条历史。**命名版本**：Rust `groma_label_snapshot` 写 `snapshots/labels.json`（name/pinned），列表下发 name 与 pinned；20 份上限只淘汰最旧的非固定版本。真实 EXE 打回并修掉：发布历史时间按 UTC 显示、变量弹窗底溢出、fixture 描边缺 cap/join、命名版本行挤压。`npx tsc --noEmit`、`cargo check --release` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **65 文件 / 461 tests 全绿**（`libraryHistory.test.ts` 5 项、`variablePort.test.ts` 7 项）。真实 EXE `第六批验收.groma`：v2→发布 v3（摘要“结构不变”）→回滚 v1 画布指纹 `62645748→518392515`、当前 v4“回滚到 v1”；导出 JSON/CSV 后导入主色 `#E24A4A` + 新描边，提示“0 新集合 / 合并 1 集合 / 写入 2 变量”；命名“上线前基线”落盘。EXE 3,854,848 B（2026-12-04 17:13:18）；安装包 1,567,721 B；JS `index-DLNLOyfE.js` 892,880 B、CSS `index-dVRWzoZu.css` 117,712 B。截图与 5 张配图见 `docs/Figma官方教程原样记录-第六批库版本变量与命名版本.md`。边界：历史挂在组件根不是独立库文件、变体与来源组件不发版、摘要无人工备注；CSV 不保 Mode 顺序、颜色只认 hex、导入无预览；命名标签按时间戳键不随工程复制。
>
> P0 补充（2026-12-04 13:20）：按 Figma 免费版「效果 Spread / 画布小地图 / 批量导出打包」补**第五批**。**投影与内阴影扩散**：`Effect` 增 `spread`（-256–256，缺省 0，schema 越界拒绝），画布把阴影剪影 alpha 走可分离最大/最小滤波（正膨胀负腐蚀，半径按缩放），内阴影对「洞」做同样处理；轨道留白计入 `|spread|`；SVG 非零扩散改 `feMorphology → feGaussianBlur → feOffset → feFlood → feComposite`，CSS `box-shadow` 与效果令牌补第 4 长度，缩放工具按比例缩 spread，右栏模糊右侧新增「扩散」字段。**画布小地图**：`render/minimap.ts` 纯几何（内容 fit、视口世界矩形、黄框最小 3px、像素↔世界互逆、居中跳转），`drawMinimapBase` 只画两层内容（`hideChrome` 去掉画板名与边框），`drawMinimapViewport` 只画压暗与黄框；底图按 `doc` 身份缓存，平移只重贴图；152×100、`Shift+M` 开关、内容小于视口 1.5 倍自动收起、`z-index: 19` 低于弹窗。**ZIP 打包导出**：Rust `groma_export_zip` + `src-tauri/src/zip.rs`（纯 std store ZIP、CRC32、UTF-8 名、固定时间戳、1000 文件 / 512MB 上限），前端导出弹窗在「本页全部且 >1 文件」时出「打包为 ZIP」开关，包内附 `预览.html`（图片按比例、路径 encodeURIComponent）。真实 EXE 打回并修掉：小地图 z-index 26 盖住导出弹窗、小地图画出画板名、审计总览 17% 看不出扩散。`npx tsc --noEmit`、`cargo check --release` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **63 文件 / 449 tests 全绿**（`minimap.test.ts` 4 项、`effects.test.ts` +1、`svg.test.ts` +1、`schema.test.ts` +3 断言）。真实 EXE `第五批验收.groma`：扩散 0/26/-14、模糊 24、内阴影扩散 12；小地图点击后画布指纹 `878403781→644813340`、`Shift+M` 隐藏恢复；ZIP 提示「已打包 6 个文件」，`Expand-Archive` 得 6 张 `@2x.png` + `预览.html`，包 219,975 B。EXE 3,834,880 B（2026-12-04 13:21）；安装包 1,556,335 B；JS `index-BKOecw0K.js` 876,971 B、CSS `index-DJ9wf_Sy.css` 115,959 B。截图与 6 张配图见 `docs/Figma官方教程原样记录-第五批扩散小地图与打包.md`。边界：扩散为方形核会带圆角、HTML `drop-shadow()` 无扩散、ZIP 为 store 不压缩且平铺不建目录、小地图不跨页。
>
> P0 补充（2026-12-04 12:55）：按 Figma 免费版蒙版面板补**第四批（蒙版羽化 / 蒙版扩展 / 图案填充）**。**蒙版羽化**：右栏「蒙版 → 羽化」（0–512），带羽化即从几何 `clipPath` 改走像素蒙版——蒙版自身画进离屏层（空填充的蒙版先补纯色填充，避免把内容全裁没），alpha 通道 `blur(sigma)`，`sigma = feather × 0.5 × 缩放`，与 SVG 的 `feGaussianBlur stdDeviation="feather/2"` 同口径，几何蒙版在软化时改输出 `<mask mask-type="alpha">`；提示行同步补「· 羽化 N」。**蒙版扩展**：同段「扩展」（-512–512），正外扩负内收，实现是 alpha 通道可分离 max/min 滤波（`src/render/alphaMorphology.ts`，单调队列 O(n)，只在不透明外接框外扩半径内处理），SVG 对应 `feMorphology operator="dilate|erode"`；顺序固定先扩展后羽化。**图案填充**：填充类型由三种扩到四种（纯色 / 线性 / 径向 / 图案），5 种图案（条纹 / 圆点 / 网格 / 棋盘 / 斜纹）+ 单元 4–512、粗细 0.5–period、角度、前景色、底色；画布用 tile + `createPattern`（可旋转），SVG 输出 `<pattern patternUnits="userSpaceOnUse">`，CSS 用 `background-image/size/repeat`，HTML 与令牌导出同步；图案的前景色与底色都计入选区颜色并一起批量替换。本轮真实 EXE 打回三个问题并修掉：空填充蒙版无 alpha、蒙版轮廓二次坐标变换导致错位、腐蚀用 `destination-in` 叠加副本导致过度收缩。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **62 文件 / 443 tests 全绿**（`alphaMorphology.test.ts` 3 项、`tutorialBatch4.test.ts` 3 项、`svg.test.ts` +5、`schema.test.ts` +2 组）。真实 EXE `第四批验收.groma`：羽化 14 蒙版柔化圆、扩展 22 由 120 扩到约 164、内收 -18 由 140 收到约 104、圆点/网格/斜纹/棋盘四种图案与 `圆点 26px` 行摘要、切网格、单元 26→40 均通过。EXE 3,820,544 B（2026-12-04 12:46:54）；安装包 1,548,899 B；JS `index-BdlPbZ7c.js` 868,524 B、CSS `index-Cferafpn.css` 115,006 B。截图与 7 张配图见 `docs/Figma官方教程原样记录-第四批蒙版与图案.md`。边界：羽化上限 512、方形核让圆角跟着伸缩、只有 5 种内置图案（自定义贴图走图片填充）、不做仅扩某一侧、PDF 导出按填充色近似不拆图案。
>
> P0 补充（2026-12-04 08:05）：按 Figma 免费版「选区颜色 / 查找替换 / 实例治理 / 复制为图片」补**第三批九项**。**选区颜色**：多选后右栏列出选区子树里的纯色填充、渐变 stop、描边颜色与引用次数（`visible: false` 不计数，按次数降序）；点色块改 HEX 即批量替换（填充 / 渐变 stop / 渐变主色 / 描边一起换，提示「已替换 N 个图层」，一步撤销）。**查找替换文本** `Ctrl+Shift+F`：弹窗实时统计「命中 N 处 · N 个文本图层」、最多列 6 行命中、区分大小写、可限定所选子树；`替换一处` 只消耗一次预算，`全部替换` 按图层顺序全改，均写成一条 batch 历史。**选中所有相同文本**（当前页文字全等）、**选中所有实例**（按主组件收同页实例）、**重置全部实例覆盖**（清空覆盖表 + `sync-instance`，整批压成一条 doc 历史，一步撤销）。**复制为 SVG / 复制为 PNG 2x**：左栏与画布右键、快速操作三处入口；桌面端改走 `tauri-plugin-clipboard-manager`（WebView2 的 `navigator.clipboard` 会报 Write permission denied），PNG 走 dataURL → `createImageBitmap` → canvas RGBA → `Image.new` → `writeImage`，复制后右下角提示图层名。左栏右键菜单限宽 194px、`max-height: calc(100vh - 28px)` 可滚动，解决菜单项变多后底部点不到。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **60 文件 / 431 tests 全绿**（`tutorialBatch3.test.ts` 10 项）。真实 EXE `第三批验收.groma`：右键 6 项齐全、`#F2B705 ×4`、改色「已替换 4 个图层」、`已复制 SVG · 色调甲` / `已复制 PNG 2x · 色调甲`、相同文本 3 层、所有实例 2 层、重置后置灰、查找 4 行「已替换 4 处」。EXE 3,818,496 B（2026-12-04 07:52:06）；安装包 1,547,068 B；JS `index-0aUjcPAD.js` 858,409 B、CSS `index-D_v-g8CA.css` 114,799 B。截图 `shots/batch3-*.png`；原文与 11 张配图见 `docs/Figma官方教程原样记录-第三批九项.md`。边界：颜色只认 `#rrggbb`、不接样式 / 变量；查找非正则、不跨页；复制只支持单选、固定 2×、切图未接；不递归嵌套实例。
>
> P0 补充（2026-12-02 22:28）：按 Figma 免费版「选择 / 替换 / 排序 / 改名」链路补**第二批十一项**。**粘贴并替换** `Ctrl+Shift+R`（原位、继承 constraints、整批一条 `doc` 历史）；**相同描边** / **相同效果**（`JSON.stringify` 精确匹配当前页）；**相同字体**（字族+字重+斜体，不比较字号）；**匹配图层**（同名同类型）；**反选** `Ctrl+Shift+A`（当前页顶层、跳过锁定、不进画板）；**选择所有兄弟层**；**选择父级** `Shift+Enter`（父级为页面根时忽略）；**Tab / Shift+Tab 切兄弟层**（按图层树显示顺序循环，`next=-1` / `previous=+1`）；**反转图层顺序**（同级多选槽位互换、坐标不动、`structure` 历史）；**图层名双击就地改名**（Enter/失焦提交、Esc 取消、空名不提交）。快速操作从 15 项扩到 26 项，图层右键补 4 项。`npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` 59 文件 / 421 tests 全绿（`tutorialBatch2.test.ts` 10 项）。真实 EXE `第二批验收.groma`：相同描边/效果/字体/匹配图层各 2 层、反选 3 层、兄弟层 3 层、父级「小组」、Tab 前后切换、顺序 `顺序丙/顺序甲/顺序乙`、改名「描边甲改」、粘贴替换后 X160/Y20 不漂移，26 项快速操作齐全。EXE 3,476,480 B（22:28:35）；安装包 1,411,800 B；JS `index-s64wHQEx.js` 839,823 B、CSS `index-ClZjt4Eg.css` 112,375 B。截图 `shots/batch2-quick.png`、`batch2-same-stroke.png`、`batch2-same-font.png`、`batch2-inverse.png`、`batch2-siblings.png`、`batch2-order.png`、`batch2-rename.png`、`batch2-paste-replace.png`、`batch2-final.png`；原文与配图见 `docs/Figma官方教程原样记录-第二批十一项.md`。边界：粘贴替换不做目标 frame 自动居中；反选只处理顶层；反转顺序在无可交换槽位时返回 true 但为 no-op；Tab 全局拦截可能影响键盘焦点导航；相同描边/效果不做近似匹配。
> P0 补充（2026-12-02 20:30）：按 10 个 Figma 教程主题**一次性补十项编辑能力**。**原位粘贴** `Ctrl+Shift+V`（偏移 0；普通粘贴仍 12px 递增）；**顺/逆时针 90°** `Shift+R` / `Alt+Shift+R`（绕自身中心、归一到 −180…180、一条撤销）；**数字键不透明度** `1–9/0`，700ms 两位连按（`34`=34%、`00`=0%）；**Alt+眼睛隐藏其他** / **Alt+锁锁定其他**（只处理同父级兄弟，整批一步撤销）；**选择所有相同填充**（`JSON.stringify(fills)` 精确匹配当前页）；**对齐到像素网格**（X/Y/W/H 四舍五入，W/H 最少 1）；**Tidy up**（同父级一维整理，取最常见间距，唯一间距回落 16px，自动布局父级拒绝）；**选择容器直接子层**（单选画板/分组/区块）；**快速操作面板** `Ctrl+/`（580px 纸感浅色，搜索 + 15 项 + 禁用原因 + ↑↓/Enter/Esc，顶栏搜索图标同步）。`npx tsc --noEmit` 通过；58 文件 / 411 tests 全绿。真实 EXE `十项批量验收.groma`：原位粘贴 `300,120 → 300,120`、旋转 `-90`、不透明度 `50`、相同填充 2 层、像素 `40.4/120.6/80.5/60.2 → 40/121/81/60`、整理 B=96/C=172、子层 9、隐藏 8、锁定 8、快速操作 15 项。EXE 3,474,432 B（20:29:28）；安装包 1,409,672 B；JS `index-ClP3c7hM.js` 830,803 B、CSS `index-bdi-_2-Y.css` 112,187 B。截图 `shots/batch-quick.png`、`batch-rotate.png`、`batch-pixel.png`、`batch-tidy.png`、`batch-hide-others.png`、`batch-lock-others.png`、`batch-children.png`、`batch-final.png`；原文与 10 张配图见 `docs/Figma官方教程原样记录-十项批量.md`。边界：粘贴不做目标 frame 放不下自动居中；旋转只做 90° 步进；像素对齐是一次性命令不是持续吸附；Tidy up 只做一维、不写回自动布局；相同填充不匹配描边/效果/字体；子层只选一层不递归；快速操作固定 15 项不接插件。
> P0 补充（2026-12-02 13:50）：按官方 `Sample colors with the eyedropper tool` 补**吸管工具**。`Tool` 新增 `eyedropper`，`I` 切换、`I` / `Esc` 退出，顶栏新增吸管按钮；画布按设备像素比直读主画布像素，画板底色、图片、图形都能取。悬停出纸感浮层（色块 + HEX + 提示），有选中层显示「点击应用」，空选显示「点击复制」。点击走 `editor.applySampledColor()`：跳过锁定层；有纯色填充替换该层纯色，只有描边改描边，既无填充也无描边则在顶部补纯色；一次点击一条 batch 历史，可撤销。空选点击把 HEX 写进剪贴板并提示「已复制」。`npx tsc --noEmit` 通过；57 文件 / 402 tests 全绿。真实 EXE `吸管验收.groma`：目标卡 `#D9D9D9 → #27AE60`，文字 `#221C00 → #27AE60`，浮层 HUD 显示 `#27AE60`。EXE 3,471,872 B（13:49:22）；安装包 1,407,143 B；JS `index-BNycItRY.js` 819,782 B、CSS `index-TZ35kxjD.css` 110,220 B。截图 `shots/eye-hover.png`、`eye-after.png`、`eye-text.png`；原文与 3 张官方配图 `docs/Figma官方教程原样记录-吸管工具.md`、`docs/tutorial-assets/figma-2026-12-02-eyedropper/`。边界：不接颜色样式/变量（Shift 套用与新建弹窗未做）；Tab 不切 Hex/RGB/HSL/HSB；只有渐变的图层会补一层纯色而不是改渐变；不支持跨应用全屏取样。
> P0 补充（2026-12-02 13:23）：按官方 `Resize layers with the scale tool` 补**缩放工具（Scale）**。`K` 切缩放工具（`Shift+K` 仍是切片），顶栏「移动、抓手与缩放」组新增缩放项；画布出品牌黄虚线包围盒 + 四角白底墨边手柄 + `W × H` 标签，拖角沿对角线换倍数（0.01–100），锚点自动取对角，拖拽时显示预览框与 `×倍数`。右栏新增「缩放」面板：3×3 方向锚点、0.5×/1×/2× 预设、倍数输入、W/H 字段（另一维自动跟随），倍数与字段共用锚点。新增 `src/core/scale.ts`：位置、尺寸、圆角（含四角独立）、描边粗细与虚线、效果偏移/模糊、字号/字距/行高/段距/首行缩进/列表间距、自动布局间距/内边距/列宽/Min-Max 一起缩；忽略嵌套约束；锁定层跳过；组件实例只缩本体、不进内部图层。`editor.scaleSelection()` 单条 batch 历史，可一步撤销。`npx tsc --noEmit` 通过；57 文件 / 400 tests 全绿。真实 EXE `缩放验收.groma`：画板 400×300 拖角 2× 得 800×600；圆角卡圆角 24→48；标题字号 20→40、480×96；左上锚点 0.5× 后 X/Y 仍 80/80、200×120。EXE 3,473,408 B（13:25:50）；安装包 1,409,257 B；JS `index-CRchJKjf.js` 817,326 B、CSS `index-K-nR_I42.css` 109,744 B。截图 `shots/scale-before.png`、`scale-after.png`、`scale-card.png`、`scale-anchor.png`、`scale-text.png`；原文与 2 张官方配图 `docs/Figma官方教程原样记录-缩放工具.md`、`docs/tutorial-assets/figma-2026-12-02-scale/`。边界：缩放不改旋转/翻转，旋转层按未旋转包围盒换算；组件实例内部不随缩；不做 Figma 逐层约束重排。
> P0 补充（2026-12-02 12:50）：按官方 `Create and manage prototype flows` 补**流程起点（Flow starting point）**。`SceneNode` 新增 `flowStart` / `flowDescription`，schema 只允许顶层画板作为起点、描述必须依附起点；右栏「原型」区对顶层画板显示「流程起点」勾选与「流程描述（可选）」输入（Enter/失焦保存，取消勾选清描述）。画板标签左侧按 Figma 蓝色预览图标改成品牌黄播放三角 + 画板名；`presentationFlows()` 显式起点优先，没勾选时沿用原「有连线且不被指向」推断，再退回当前页首屏，流程描述带进演示侧栏。顺带修演示侧栏切换流程后标题/描述/勾选态仍绑定打开时起点的旧 bug，改为跟随当前画板所在流程。`npx tsc --noEmit` 通过；56 文件 / 396 tests 全绿。真实 EXE `演示视图验收.groma`：欢迎页（注册主流程）与列表页（浏览流程）均出黄色播放三角，演示侧栏两条流程，切换后描述分别为「注册主流程」「浏览流程」。EXE 3,468,800 B（12:48:51）；安装包 1,404,008 B；JS `index-B_dEv0Dg.js` 809,731 B、CSS `index-C4j1GYyP.css` 107,575 B。截图 `shots/flow-start.png`、`flow-canvas.png`、`flow-present.png`、`flow-present-list.png`；原文与配图 `docs/Figma官方教程原样记录-流程起点.md`、`docs/tutorial-assets/figma-2026-12-02-flow/`。边界：不做 Figma 的连线自动建起点动画；起点只能手动勾选；流程侧栏不支持拖拽移动起点；描述不支持富文本。
> P0 补充（2026-12-02 07:30）：清掉上一批遗留，并把「微调步长」补齐。**旋转原点（Alt+R）**：`SceneNode.rotationOrigin` 存 0–1 比例，缺省中心；`rotationPivot()` 统一夹取；画布命中/选中框/拖手旋转、Canvas/SVG/HTML/CSS 四套导出、布尔环全部跟随原点；`Alt+R` 显示十字准星目标点，拖动改轴，再按收起。真实 EXE：拖手转 30° 后把原点拖到左下，灰色墨迹质心 648.8,1061.5 → 770.4,1116.2，标记同步移动（`shots/pivot-marker.png`）。**Match（可选）**：`matchLayerName` 正则筛层，`RenameDialog` 加输入，预览与标题计数按匹配结果走。**画板双击改名**：画布标签原位变输入框，Enter/失焦提交、Esc 取消，`editor.renameNode` 一步撤销（`shots/board-rename.png`）。**单个属性复制**：右栏「填充 / 描边 / 图层混合」标题可聚焦（品牌黄高亮），`Ctrl+C` 只复制该条，`Ctrl+V` 贴到选中层（`#8E8E8E → #F2B705`，`shots/property-copy.png`）。**微调步长**：右键「微调步长…」设小步/大步（默认 1/10，localStorage 持久化），方向键与 `Shift+方向键` 立即按新步长走（120→125→175，`shots/nudge-step.png`）。`npx tsc --noEmit` 通过；全量 56 文件 / 394 tests 全绿。EXE 3,468,288 B（07:30:37）；安装包 1,403,743 B；JS `index-D_PzV4aI.js` 807,925 B、CSS `index-CyQmxDjM.css` 107,315 B。原文见 `docs/Figma官方教程原样记录-旋转与翻转.md`（旋转原点）、`docs/Figma官方教程原样记录-重命名与样式.md`（Match / 画板改名 / 单属性）、`docs/Figma官方教程原样记录-微调步长.md`。边界：单属性以整条填充栈/描边栈/混合模式为单位，不是单条 paint；旋转吸附仍按项目约定 10°（官方 15°）。
> P0 补充（2026-12-01 22:15）：按官方 `Rename Layers` 与 `Copy and paste properties` 补两项。**批量重命名**：`Ctrl+R` 或画布右键「重命名图层」打开 `RenameDialog`，模板支持 `{name}` 原名、`{n}` 升序、`{N}` 降序与 0–9999 起始序号；预览「原名 → 新名」前 7 行，超出提示剩余数；应用走 `editor.renameSelectedLayers`（一条 batch 历史，可撤销），弹窗回车即提交。**复制样式**：`Ctrl+Alt+C` / `Ctrl+Alt+V` 与右键「复制样式 / 粘贴样式」，搬运填充、描边（含粗细/虚线/端点/对齐）、效果、混合模式、不透明度、圆角；`src/core/style.ts` `pickStyle` 只取外观字段，`styleClipboard` 存在编辑器内存。`npx tsc --noEmit` 通过；56 文件测试全绿（`rename.test.ts` 4 项、`style.test.ts` 3 项新增）。真实 EXE `翻转验收.groma`：三层选中 `Ctrl+R` 输 `图标 {n}` → `图标 1/2/3`；黄色 `#F2B705` 复制样式后灰色 `#8E8E8E` 矩形变黄并带左上 64 圆角。EXE 3,466,240 B（22:15:04）；安装包 1,401,822 B；JS `index-DlbD9P-M.js` 799,234 B、CSS `index-DDhyx2z7.css` 106,723 B。截图 `rename-dialog.png`、`rename-after.png`、`style-paste.png`；原文与 2 张官方配图见 `docs/Figma官方教程原样记录-重命名与样式.md`。边界：未做 `Match (optional)` 正则筛层、双击画板名就地改名、单个属性复制（右栏高亮属性 `Ctrl+C`），粘贴样式不带文字排版字段。
> P0 补充（2026-12-01 21:07）：按官方同篇的 **Equations** 一节补齐右栏字段算式。新增 `src/core/numeric.ts` `evalEquation(raw, base)`：递归下降解析 `+ - * / ^ ( )`、`x` 与 `Mixed`；以运算符开头按「在当前值上算」处理（`+10`、`*2`、`^2`）；非法/除零返回 `null` 回退普通数字。`NumField` 提交改走 `equation ?? Number(...)`，故 X/Y/W/H/旋转、内边距、间距、最小最大尺寸等所有字段一次生效；算式只在失焦或回车结算，避免边输边改值；悬浮提示补算式示例。单测 `src/core/numeric.test.ts` 4 项；全量 54 文件测试全绿，`tsc` 干净。真实 EXE `翻转验收.groma`：X 120→`+10`=130、旋转 0→`27`→`*2`=54、W 300→`(x/2)+6`=156、Y 380→`mixed+100`=480。EXE 3,467,264 B（21:07:56）；安装包 1,402,601 B；JS `index-DrRRQWde.js` 794,011 B、CSS `index-B4Dqfh32.css` 104,941 B。截图 `equation-check.png`。边界：多选且值不一致时没有 `Mixed` 占位显示，算式按当前展示值算，未做跨多选批量加减。
> P0 补充（2026-12-01 19:44）：按官方 `Adjust alignment, rotation, position, and dimensions` 补两项，并按用户实测改掉旋转精度。**旋转吸附**：新增 `snapRotationDegrees(value, shift)`（`src/core/geometry.ts`），画布框外拖手旋转不按修饰键取**整度**、按住 `Shift` 取 **10° 档**，再统一回绕到 0–359；此前是 `Shift ? 15° : 保留 1 位小数`，用户实测「零点零几度太精细」。注意官方 `Shift` 是 15°，本项目按要求用 10°。**翻转图层**：`SceneNode` 新增 `flipX/flipY`，绕自身包围盒中心镜像、可与 `rotation` 叠加；`applyNodeRotation` 无旋转也执行 `translate → rotate → scale → translate`，画板/容器子层同 `ctx.save()` 内一起翻；SVG 外层 `<g>`、HTML `transform`、CSS `transform` 三处导出同步带 `scaleX(-1)/scaleY(-1)`。入口两处：`editor.flipSelected(axis)`（`patchItems` + 单条 batch 历史，可一步撤销）、`Shift+H` / `Shift+V` 与右键菜单「水平翻转 / 垂直翻转」。`npx tsc --noEmit` 通过；`src/state/editor.test.ts` 63 项、`src/core/geometry.test.ts` 10 项全绿。真实 EXE `翻转验收.groma`：`Shift+H` 后 F 区墨量由「左 2700 / 右 0」变「左 0 / 右 2700」；拖手旋转 27°、`Shift` 拖 40°，字段均为整数。EXE 3,467,264 B（19:44:41）；安装包 1,402,785 B；JS `index-EN8Q4EdM.js` 792,786 B、CSS `index-B4Dqfh32.css` 104,941 B。截图 `flip-before.png`、`flip-after.png`、`rotate-integer.png`、`rotate-shift.png`；原文与 3 张官方配图见 `docs/Figma官方教程原样记录-旋转与翻转.md`。边界：旋转原点（`Alt+R` 拖目标点）未做；角度显示区间为 0–359，官方为 -180…180（几何等价）；翻转不影响效果滤镜。
# Groma × Figma 能力矩阵（执行版）

> P0 补充（2026-12-01 19:21）：修两个用户实测问题。**布尔运算忽略旋转**：`nodeWorldRings` 原来只取 `x/y/w/h`，旋转过的椭圆/矩形参与交集时仍按未旋转的包围盒算——两个 229×337 椭圆、其中一个转 90° 求交集，会直接返回那个未旋转的整椭圆（229×337），看起来“交集没生效”。现按节点自身包围盒中心、与画布同一套角度把环点旋转回去；同一工程求交集得 229×229 圆角方块。切并集 337×337、切回交集 229×229，缓存随运算重算。**画布多选**：Shift / Ctrl / Cmd 点选都是追加，再点已选中的元素取消该元素；点击空白（页面空白或画板外）才清空；带修饰键拖空白为追加框选；带修饰键点容器空白处把容器追加进选区，不再清空；多选后拖任一成员整体移动（335,150 → 377,171，两件一起走）。`npx tsc --noEmit` 通过，53 文件 / 374 tests 全绿（新增 ellipse-intersect 3 项）。EXE 3,466,752 B，2026-12-01 19:21；安装包 1,401,835 B；JS `index-CE8WrBLr.js` 791,255 B。截图 `intersect-check.png`、`multiselect-two.png`、`multiselect-drag.png`。边界：只修布尔几何的旋转；旋转父级里的子层世界坐标仍按未旋转父级累加，属于另一个问题。

> P0 补充（2026-12-01 19:10）：按官方 `Create interactive components with variants` 补齐**互动组件（Change to）**，并修掉选中框旋转手柄。**互动组件**：`PrototypeAction` 增加 `change-variant`，右栏动作下拉新增「切换变体」；选中层在变体实例内时，目标下拉列出同变体集其它变体（普通导航目标已剔除变体集与变体画板）。播放器在本次演示里维护实例变体状态，触发后走 `switch-variant` 重物化实例子树，画面与热区一起重算；命令层补 `prototype` 继承，切变体后实例仍保留互动；演示流程/顺序剔除变体集（此前变体集被算成第二个流程）。`npx tsc --noEmit` 通过；全量 52 文件 / 371 tests 全绿（interactive 2 项新增）。真实 EXE `互动组件验收.groma`：热区标题「切换到 状态=悬停」，悬停后 `data-variant-swap=btn-inst:btn-hover`，画面由黄底“悬停切换”变黑底“已悬停”，流程 1/1；检查器动作=切换变体、目标=状态=悬停、触发=悬停。**手柄**：删掉选中框顶部天线式圆形旋转手柄与牵引虚线（观感贴着顶边、像和框平行），旋转改成 Figma 式框外四角 6–26px 环带 + 弯曲双箭头光标；八个缩放手柄统一 8×8 白底墨边方块，左上圆角手柄改墨环，裁剪框手柄同步改白底墨边。EXE 3,464,192 B，2026-12-01 19:10:46；安装包 1,399,403 B；CSS `index-B4Dqfh32.css` 104,941 B、JS `index-CqQ64v8X.js` 790,800 B。原文与 5 张官方配图见 `docs/Figma官方教程原样记录-互动组件.md`；截图 `interactive-before.png`、`interactive-after.png`、`interactive-inspector.png`、`interactive-editor.png`。边界：变体切换瞬时完成，不接 Smart Animate；只处理单层实例，嵌套实例改外层变体的路径留后续；跨实例状态共享与 Reset 开关未做；同触发方式下的“原型交互优先”规则未做（每个热区一条连接）。

> P0 补充（2026-12-01 14:02）：按官方 `Create overlays in your prototypes` 补齐**原型浮层**，并把演示外壳改回家族化浅色。**浮层**：`PrototypeLink.action` 扩为 导航到/返回/打开浮层/交换浮层/关闭浮层；`SceneNode.overlay` 挂在浮层画板本身（位置七预设 + 手动 X/Y、点击外部关闭、背后遮罩无/变暗/模糊 + 不透明度），与 Figma「设置落在 overlay 上」一致。播放器加浮层栈：打开入栈、交换换栈顶并沿用位置与遮罩、关闭清空、返回清空并回上一屏；浮层按自身尺寸绘制在基准画板的定位盒里，浮层内热区在浮层坐标系里命中；Esc 与点遮罩都只关栈顶。检查器新增「动作」下拉；选中被浮层动作指向的画板时出现「浮层」组。`npx tsc --noEmit` 通过；全量 51 文件 / 369 tests 全绿（overlay 10 项）。真实 EXE `浮层验收.groma`：菜单浮层 300×220 居中（0.115/0.359/0.769/0.282）、遮罩 0.45；交换成 300×180、`blur(6px)` 0.2；关闭/点外部/Esc 后归零且不退出演示；检查器三项设置齐全。**UI**：演示视图与内联预览从深色 `#17150F/#211E17` 换成家族化浅色（`--bg-app/--bg-panel/--line` + 品牌黄），设备框改白机身 + 细环 + 软阴影；所有菜单、流程栏、底部条同步换色，`present-*` / `preview-*` 截图重截。EXE 3,463,168 B，2026-12-01 13:56:21；安装包 1,398,757 B；CSS `index-D-_YEBx8.css` 105,140 B、JS `index-LxUbUUtc.js` 788,419 B。原文与 4 张官方配图见 `docs/Figma官方教程原样记录-原型浮层.md`；截图 `overlay-menu.png`、`overlay-swap.png`、`overlay-inspector.png`、`overlay-final.png`。边界：浮层动画只有淡入上移，不接 Push/Move in 逐层补间；浮层不可拖动、不进历史；遮罩仅黑色；画布不画浮层角标。


> P0 补充（2026-12-01 13:30）：按官方 `Play your prototypes` 补齐**演示视图与内联预览**，并修掉布尔运算的层级/外观 bug。**演示视图**从顶栏「演示」进入：深色外壳，顶栏（返回、流程侧栏、批注占位、流程名、分享占位、选项、全屏），左侧 Flows 栏（入口画板判定＝内部有连线且自身不是任何连线目标，勾选当前流程，「无描述」），底部（‹ / `n / 总数` / › / 设备下拉 / 重新开始 R）。**选项菜单**按配图分组：推荐组（实际尺寸 100%、响应式 Z）、其他缩放组（适应宽度、适应宽高、填满屏幕）、高级设置▸（启用快捷键、点击时显示提示、辅助功能、离线可用）、隐藏界面 Ctrl\。**设备**8 档（自定义 / iPhone 15 Pro 393×852 / Pixel 8 412×915 / iPad Pro 11″ 834×1194 / MacBook Air 1280×832 / MacBook Pro 14″ 1512×982 / 16″ 1728×1117 / TV 1280×720）+ 底部三档设备缩放（适应屏幕 / 放大到填满 / 设备 100%）+ 显示设备框；设备屏按设备自身尺寸成框，设计按等比缩进屏内居中，竖版设计不再把笔记本撑成竖版。**键盘**：← → Space N 翻页、R 回流程起点、Z 切缩放（有设备框时切设备缩放）、F 全屏、Ctrl+\ 隐藏界面、Esc 逐级退出；点击提示开启后点热区外，所有热区加蓝色描边脉冲 900ms。**内联预览**（Shift+Space / 顶栏拆分菜单）为可拖边缩放的画布浮层，工具条 ‹ › ↺ ｜ 缩放菜单、打开演示、关闭，溢出菜单五项（适应宽度、响应式、跟随原型、窗口缩到 100%、重置宽高比）；浮层底栏 `pointer-events:none` 不挡画布。**布尔修复**：`vectorActionBuild` 的外观（填充/描边/不透明度）改取**最上层源**，布尔组插入**最上层源**的层级槽位——此前取最底层，表现为并集“只显示下面那个的颜色”，且组可能掉到其它图层后面；几何基准仍是底层源，差集语义保持底层减上层。`npx tsc --noEmit` 通过；全量 50 文件 / 359 tests 全绿（presentation 11、boolean 11）。真实 EXE `演示视图验收.groma`：流程 `["欢迎页"]`、计数 1/3、选项 7 项、高级 4 项、设备 12 项、Z 改变舞台宽、→ 到 2/3、R 回 1/3、Ctrl+\ 与 Esc 恢复、点击提示 1 个热区、内联溢出菜单 5 项全部通过；`布尔验收.groma` 并集整片顶层深色 `#1F2937`，层树 `布尔测试板 → 圆形 C`、`并集 1`。EXE 3,463,680 B，2026-12-01 13:26:14；安装包 1,399,118 B；CSS `index-pvE-LYpY.css` 104,362 B、JS `index-DX8hCa1R.js` 780,683 B。截图 `present-view.png`、`present-options.png`、`present-advanced.png`、`present-device.png`、`present-device-mac.png`、`present-next.png`、`present-bare.png`、`present-hints.png`、`preview-inline.png`、`preview-more.png`、`present-final.png`、`boolean-after.png`。原文逐条与 9 张官方配图见 `docs/Figma官方教程原样记录-演示视图与预览.md`。边界：分享/批注/Spotlight/离线/辅助功能需要账号、多人会话或读屏桥接，按钮在位但禁用并写明原因；响应式只铺满区域不按约束重排；设备选择不写回工程；流程描述模型无字段恒显示「无描述」；移动端双击长按菜单未做。

> P0 补充（2026-12-01 07:33）：按官方 `Explore text properties` 的 Type settings 配图，把文本面板**图上出现的选项全部**补齐。文本新增 `align: justify`、`verticalAlign`（上/中/下）、`textDecoration`（下划线/删除线）、`letterCase`（原始/全大写/全小写/首字母大写/小型大写）、`hangingPunctuation`、`hangingLists`、`paragraphIndent`、`listSpacing`、`verticalTrim`；`layoutText` 增加逐行 `indents / paragraphStarts / paragraphEnds`，段落首行单独收窄；新增 `renderLines()` 统一三套渲染器的前缀、缩进、悬挂偏移与两端对齐标记。两端对齐 Canvas 按空格或逐字摊开、SVG 用 `textLength + lengthAdjust`、HTML 用 `text-align:justify`；悬挂标点/悬挂列表把字画到框外，Canvas 裁剪区按 `fontSize + 前缀宽` 外扩。顺带修正列表编号：改为**按段落**计数，折行不再重复加序号。`npx tsc --noEmit` 通过；全量 49 文件 / 347 tests 全绿。真实 EXE `教程三组验收.groma` 新增「文本面板全部选项」画板：悬挂样例开关全开、首行缩进 24、列表间距 10；大写标题 `upper` + 下划线；两端对齐按钮按下；垂直居中样例文字落在 96 高框的垂直中线上。截图 `tutorial3-type-indent.png`、`tutorial3-type-case.png`、`tutorial3-type-vertical.png`、`tutorial3-final.png`。EXE 3,456,512 B，2026-12-01 07:33:09；安装包 1,392,326 B；CSS `index-D-pXI1fO.css` 97.38 kB、JS `index-BhEUlupu.js` 763,862 B。原文逐条与 4 张官方配图见 `docs/Figma官方教程原样记录-文本面板全量选项.md`。边界：Case-sensitive forms / Capital spacing / Numbers（style、position、fractions）/ OpenType / Variable（Weight、Slant）需要字体特性与文本选区，Canvas 2D 无对应开关，本轮不做假开关；HTML 导出的悬挂列表仍按行内前缀输出，不做负边距。

> P0 补充（2026-11-30 14:12）：按 Figma 官方三篇教程补齐滚动、绝对定位与文本排版。**原型滚动**新增画板 `scrollOverflow`（无/垂直/水平/双向）、子层 `scrollPosition`（随父层/固定/吸顶）与连接级 `preserveScroll`；播放器把滚动内容整体位移，Fixed 从底图剔除后透明贴回并置顶，Sticky 先随滚、到顶停住，嵌套时按直接父层上下界停靠/离开，滚轮按内容外沿夹取。**Ignore auto layout**（旧称 absolute position）新增 `layoutPositioning`，子层退出自动布局流、保留自身 x/y，父级 Hug 不计入，画布可手动拖；自动布局内设 Fixed 前必须先勾它。**文本排版**新增 `truncateText`、`maxLines`（1–100）、`wrapStyle`（auto/balance/pretty）：固定宽文本按字符/CJK 逐字折行，截断补 `…`，Balance 在同分行数内二分收窄，Pretty 把上一行末词移到孤行；Canvas/SVG/HTML 共用 `layoutText`。`npx tsc --noEmit` 通过；全量 49 文件 / 342 tests 全绿。真实 EXE `教程三组验收.groma`：绝对定位徽标勾选、X=236/Y=18；截断标题 240×58、17px、换行=均衡、最多 2 行并出省略号；390×700 画板下滚 700 后 Sticky 到顶、Fixed 底栏不动。截图 `tutorial3-absolute.png`、`tutorial3-text.png`、`tutorial3-scroll-settings.png`、`tutorial3-sticky-setting.png`、`tutorial3-scroll-before.png`、`tutorial3-scroll-after.png`。EXE 3,454,464 B（3,374 KB），2026-11-30 14:12:25；安装包 1,389,734 B；CSS `index-D-pXI1fO.css` 97.38 kB、JS `index-BE2340pj.js` 754.59 kB。原文逐条与 15 张官方配图见 `docs/Figma官方教程原样记录-滚动与排版.md`。边界：Layers 不做 FIXED/SCROLLS 分组；Sticky 只支持纵向滚动，覆盖层统一在所有滚动内容之上，未复刻夹层叠放；max lines 未接 max height 互斥；Wrap style 只做整层级；Preserve scroll 只记滚动位置，不含交互组件/视频状态。
**原型滚动**新增画板 `scrollOverflow`（无/垂直/水平/双向）、子层 `scrollPosition`（随父层/固定/吸顶）与连接级 `preserveScroll`；播放器把滚动内容整体位移，Fixed 从底图剔除后透明贴回并置顶，Sticky 先随滚、到顶停住，嵌套时按直接父层上下界停靠/离开，滚轮按内容外沿夹取。**Ignore auto layout**（旧称 absolute position）新增 `layoutPositioning`，子层退出自动布局流、保留自身 x/y，父级 Hug 不计入，画布可手动拖；自动布局内设 Fixed 前必须先勾它。**文本排版**新增 `truncateText`、`maxLines`（1–100）、`wrapStyle`（auto/balance/pretty）：固定宽文本按字符/CJK 逐字折行，截断补 `…`，Balance 在同分行数内二分收窄，Pretty 把上一行末词移到孤行；Canvas/SVG/HTML 共用 `layoutText`。`npx tsc --noEmit` 通过；全量 49 文件 / 342 tests 全绿。真实 EXE `教程三组验收.groma`：绝对定位徽标勾选、X=236/Y=18；截断标题 240×58、17px、换行=均衡、最多 2 行并出省略号；390×700 画板下滚 700 后 Sticky 到顶、Fixed 底栏不动。截图 `tutorial3-absolute.png`、`tutorial3-text.png`、`tutorial3-scroll-settings.png`、`tutorial3-sticky-setting.png`、`tutorial3-scroll-before.png`、`tutorial3-scroll-after.png`。EXE 3,454,464 B（3,374 KB），2026-11-30 14:12:25；安装包 1,389,734 B；CSS `index-D-pXI1fO.css` 97.38 kB、JS `index-BE2340pj.js` 754.59 kB。原文逐条与 15 张官方配图见 `docs/Figma官方教程原样记录-滚动与排版.md`。边界：Layers 不做 FIXED/SCROLLS 分组；Sticky 只支持纵向滚动，覆盖层统一在所有滚动内容之上，未复刻夹层叠放；max lines 未接 max height 互斥；Wrap style 只做整层级；Preserve scroll 只记滚动位置，不含交互组件/视频状态。

> P0 收尾（2026-11-29 19:40）：补齐四项此前明确未做的 Figma 主链路。**组件属性**从 Boolean/Text 扩到四类，新增 Instance swap 与 Numeric；swap 默认值必须是本工程主组件，实例换组件时保留位置、按 `swapTo` 深路径重物化嵌套实例，numeric 支持透明度/圆角/字号/旋转四个字段并可在主组件换绑；实例右栏出现下拉与数字框，主组件可一键“设为 Instance swap / 设为数值属性”。**PDF 导出**新增单页 `%PDF-1.4` 生成器：Catalog/Pages/Page/Image XObject（DCTDecode）/Contents，手写 xref 与字节偏移；复用 2× PNG 渲染转 JPEG 0.94 嵌入，页面物理尺寸按设计稿；导出弹窗第五种格式 PDF，隐藏倍数与透明开关，明确“单页 PDF、白底、按设计尺寸”。**Smart Animate 按图层匹配**新增 `smartAnimatePairs`：按深度+类型+名字+同名序号配对，只取发生位置/尺寸/旋转/透明度变化的最浅层，父层动则不重复动子层；播放器以目标画板为底图，按配对层裁切源图做覆盖层，CSS 变量从源矩形/透明度补间到目标，源图同步淡出。**自动布局独立列宽/跨列**新增 `gridColumnWidths`（0＝弹性，最多 32 列）与 `layoutColumnSpan`（1–32）；网格先按跨列流式放行，固定列取指定宽、弹性列均分剩余，行高按实际所在行最高子层，Hug 宽用真正落在弹性列的子层宽稳定收界。`npx tsc --noEmit` 通过；全量 `npx vitest run --exclude src/bench/foundation.bench.test.ts` 48 文件 / 335 tests 全绿。真实 EXE `四项收尾验收.groma`：网格列宽 140/0/0、首块跨 3 列、跨两列与尾列各归其位；实例三属性 `Icon / Heart`、`0.55`、`已保存`；PDF 实际写出 `Button  Save 实例.pdf` 7,221 B，`%PDF-1.4`、Catalog/Page、DCTDecode、MediaBox `[0 0 284 68]`；Smart Animate 播放中 1 个 `会动的卡片` 覆盖层 + 源图淡出，700ms 后与目标完全重合、无重影。截图 `final4-grid.png`、`final4-span.png`、`final4-props.png`、`final4-export-open.png`、`final4-pdf-done.png`、`final4-smart.png`、`final4-smart-end.png`。EXE 3,452,928 B（3,372 KB），2026-11-29 19:24:26；安装包 1,388,504 B；CSS `index-6IWJsp6A.css` 96.80 kB、JS `index-B73bPwLs.js` 741.27 kB。边界：PDF 为单页高清位图容器，不是可选文本/多页；Smart Animate 只匹配同画板内同名同类型层，不做跨画板遮罩与逐路径形变；Instance swap 只列本工程主组件，Numeric 只支持四个字段；网格最多 32 列，跨列按流式换行而非手工占位。
> P0 补充（2026-11-29 18:25）：按全网 Figma 图文教程补画布测量与组件属性链路。选中对象下方显示 `W × H`；单选后按住 Alt 悬停另一层，显示红色测距线、端点刻度与距离（Alt 在悬停后才按下也即时生效）；状态栏“像素”开关在 ≥600% 叠加 1px 网格、每 8px 加重，修掉平移后范围算错；`Shift+A` / `Shift+Alt+A` 开关自动布局；自动布局新增 Min W/H、Max W/H，0＝不限制，Hug/Fixed/Grid/Wrap 统一收界；导出倍率补 3×，`Ctrl+Alt+K` 建组件；主组件子层可暴露 Boolean/Text 属性，实例用开关/单行输入改值，只改实例；组件属性区补进画板/分组/图片检查器，修实例覆盖不重放的命令缺口。全量 47 文件 / 327 tests 全绿；真实 EXE `教程能力验收2.groma` 验证 744% 像素网格、Alt 距离 50、Min 360/Max 392、实例两属性；截图 `tutorial2-pixel.png`、`tutorial2-measure.png`、`tutorial2-limits.png`、`tutorial2-component-props.png`、`tutorial2-size.png`；EXE 3,447,296 B（3,366 KB），2026-11-29 18:21:17；CSS `index-Dc6Dpmxy.css` 95.66 kB、JS `index-iMWm4d4U.js` 728.81 kB。教程来源与逐项映射见 `docs/全网Figma图文教程能力清单.md`。边界：Instance swap/Numeric/Slot、PDF、Smart Animate 按层匹配、自动布局独立列宽/跨列未做。
> 更新：2026-11-29 ｜ 审计基线：`npm test` 44 个测试文件 / 300 tests 全绿；G01 已落地原型一期（Frame/图层点击跳转、右栏“原型”段、顶栏“演示”、本地播放器、百分比热区、返回栈、Esc 退出，真实 EXE 双屏跳转 + 关闭回编辑器），G05 同步落地本地演示；F01 已落地组件一期（Frame 主组件标记、创建实例、显式同步、同步全部、脱离、选中主组件，实例根位置保留、子树重建进撤销历史，真实 EXE 创建实例 + 重开工程 + 右栏无溢出）；D04 已落地四角独立圆角（`cornerRadii` 左上/右上/右下/左下，Canvas/SVG/PNG 与检查器统一，真实 EXE 截图 + 保存重开通过）；D01 已落地同节点最多 16 层填充（纯色/线性/径向、逐层显隐、上下移动，Canvas/SVG 按底层到顶层叠加，右栏“填充 · N 层”）；E01 已落地父 Frame 缩放约束（左/右/居中/左右拉伸/按比例 + 上/下/居中/上下拉伸/按比例，画布与撤销纳入子层）；E02 已落地自动布局一期（Frame/Section/Group 横向/纵向、gap、四边 padding、交叉轴 start/center/end/stretch、主轴 start/center/end/space-between、适应内容主轴；子层按图层顺序，选中子层可在右栏“布局顺序”上移/下移并立即重排，嵌套布局自内向外；拖子层交给布局，改尺寸立即重排，撤销合并父容器与兄弟层）；F04 已落地文档级命名样式（填充/描边/效果/文本四类绑定、同步、解除、删除，右栏显示“已绑定 / 已偏离”，并支持复制变量与导出 CSS/JSON 令牌文件）；C03 已落地钢笔一期/锚点编辑/多轮廓复合路径/共享顶点（`vertexId` 最小内核）/当前轮廓序号与整条轮廓删除，C04 已落地多对象四布尔 Union/Subtract/Intersect/Exclude、同父级校验与 z-order 差集（底层减其余并集），并补齐 Divide / Flatten / Outline stroke；C05 已落地几何形状蒙版与 Alpha/亮度蒙版，多画板画布加入可见区空间索引；C06 已落地图片区域裁剪、剪贴板粘贴与形状图片填充（铺满/适应 + 焦点），C07 已落地字距、段落间距、项目符号/数字列表与字体族建议；D03 已落地多投影与整层模糊（Canvas 离屏效果层 + SVG filter），B02 已补齐 Shift+2 选中适配；百画板总览已改成缩放位图快照 + 低倍/中倍密集画板缩略图 + 独立选中覆盖层 + 增量缩略图 + 建图 12ms 预算 + 左栏行 memo，并加入空闲回调预热（首帧 6 张 / 12ms，空闲片 24 张 / 26ms；600 冷启动 4.2s 内 600 张，500ms 150 张，1 个 >16ms、0 个 >32ms，max 30.9ms）；A02 全链路、A05 浏览回滚与快照 diff、A03 Section 基础链路、A08 PNG/JPG/SVG/HTML 与本页批量导出、选中图层 CSS 检查复制、导出弹窗单焦点重排、页缩略图不抢帧补丁、PNG/JPG/WebP 图片节点与工程资产层（含替换图片）、文本对齐/行高/斜体、C02 直线/箭头/多边形/星形与 Slice 区域导出均已落地；左栏 footer 背景固定与内容裁剪、页面“画板”计数只数 Frame、顶栏宽屏四布尔+“更多 ▾”与窄屏“矢量 ▾”七项菜单、验收截图统一最大化；MCP 19 个 stdio 工具（0.3.4：新增能力查询/单节点精确读/百画板网格/批量改节点/页面改名与背景/四角圆角/多填充/约束/自动布局/原型目标写入）；外部软件工程级导入只留入口，选区回传待补；EXE 3,428,864 B（3,348 KB），2026-11-28 16:46:58；CSS `index-DUtKW0K0.css` 83.76 kB、JS `index-DwsYVuLH.js` 653.81 kB
> P0 补充（2026-11-29 15:13）：按 B 站 Figma 教程补齐六项主链路能力。布局网格（Columns/Rows/Grid，数量/间距/留白/格边长/颜色/透明度/显隐/删除，画板与区块最多 8 条，只叠加设计画布不进导出）；描边内/中/外对齐（Canvas/SVG 对矩形、椭圆、图片、画板、区块按半宽内缩或外扩，圆角同步，路径仍居中）；自动布局换行与网格模式（横向固定宽度分行、行高取该行最高子层；固定列数按行排布，支持 Hug 宽/高）；文本适应宽/高/整体（`textAutoResize` + `measureTextBox` 写回 W/H）；17 种图层混合模式（画板、形状、文本、图片、分组均有右栏“图层混合”，Canvas 合成 + SVG `mix-blend-mode`）；原型点击/悬停/按下触发与瞬时/溶解/滑动/智能动画转场（方向与时长可调）。功能测试 46 文件 / 321 tests 全绿（含渲染基准）；真实 EXE `教程能力验收.groma` 验证布局网格 4 列/16 间距/24 留白、`Shift+G` 隐藏/恢复、自动布局网格 3 列、描边 inside、混合 multiply，截图 `tutorial-grid.png`、`tutorial-autolayout-grid.png`、`tutorial-main.png`；EXE 3,444,224 B（3,363 KB），2026-11-29 15:21:14；CSS `index-BK_ng-np.css` 94.16 kB、JS `index-Dbww78Gd.js` 717.46 kB。另产出 `docs/B站Figma教程能力清单.md`。边界：自动布局无独立列宽/跨列；文本适应是按钮触发，不是编辑时实时回流；原型 Smart Animate 是淡入+缩放，不是按图层匹配补间；PDF、图片调色、组件 Boolean/Text/Numeric 属性、评论、插件、AI 文生图仍未做。
> P0 补充（2026-11-28）：`npm run gate` 44 文件 / 283 tests；F01 实例覆盖 + 组件替换一期（实例子层文字/填充/尺寸等改动按子索引路径写在实例根，主组件同步与切变体后重放，逐层重置；替换组件保留位置并按路径核对同类型同名覆盖；真实 EXE 覆盖→改主组件→同步仍覆盖→重置回主组件、实例换“次要按钮”通过）、F02 变体多属性一期（追加属性维度、2×2 组合矩阵、三属性以上其余属性筛选面、点击空格补齐组合并保持变体集尺寸）、F03 本地组件库（本工程跨页搜索/跳页/实例计数 + 最近 12 个本机工程的跨工程浏览、可迁移组件导入、从来源更新、来源状态检查、断开来源、单组件发布版本与订阅更新）、F05 Variables 一期（集合、Light/Dark 等 Mode、填充/描边色/圆角/描边宽/自动布局间距/内边距/字号绑定、同类型变量引用、切 Mode 批量刷新）已落地；画布补 Groma 右键菜单，不再弹 WebView 默认菜单。真实 EXE `P0.groma` 验收，EXE 3,428,864 B（3,348 KB），2026-11-28 16:46:58；CSS `index-DUtKW0K0.css` 83.76 kB、JS `index-DwsYVuLH.js` 653.81 kB。
> P0 补充（2026-11-28 16:47）：欢迎页最近工程卡片支持悬停垃圾桶移除（只移出最近列表，不删工程目录，9 秒内可撤销；`recent-hidden.json` 记录，真正打开工程后自动回到列表），卡片与欢迎页空白处全部改由 Groma 自定义右键菜单接管，WebView 默认返回/刷新/打印菜单不再出现；真实 EXE 63→62→63、原工程 `scene.json` 保留、菜单 236×148 无溢出，截图 `shots/welcome-delete-hover.png`、`shots/welcome-menu-window.png`。
> P0 补充（2026-11-28 18:44）：画布基础手感落地。绘制按住 Shift 出正方形/正圆/45° 直线，拖拽预览直接画真实形状；画板/分组空白按下先框选子层、原地松手才选容器，部分相交容器不再误入选区，多选后布尔可用；顶栏按 Figma 分组为移动（含抓手）、画板（含区块/切片）、形状（矩形/直线/箭头/椭圆/多边形/星形）三组，每组右侧独立小三角，文字/钢笔无下拉；“矢量 ▾”同用可见三角；旋转手柄 Shift 15° 步进、Shift 移动锁轴、Shift 缩放锁比例；智能参考线红实线补目标极值/中心交点小圆点；径向渐变可拖圆心/半径；效果补内阴影/背景模糊；演示改纸感浅色、竖版白设备边、黄色热区。真实 EXE 验证顶栏三角 8×5、形状菜单 6 项、选椭圆后主按钮变椭圆；正圆 W=H=91、空白工程框选两矩形后并集成功、旋转 90、圆角 44、径向圆心 561.5→598.04、演示白卡/手机 26px。EXE 3,429,888 B（3,350 KB），2026-11-28 18:44:54；CSS `index-QAGvVUJ6.css` 84.54 kB、JS `index-BrL5Snww.js` 647.37 kB。
> P0 补充（2026-11-28 19:53）：可见入口、图层拖拽与单选对齐落地。右栏顶部常驻“层级”条（置底/下移/上移/置顶，按父级边界禁用），单选“对齐与变换”补 6 向相对父级对齐，`Ctrl+]` / `Ctrl+[` 补单步，`Ctrl+Shift+]` / `Ctrl+Shift+[` 仍为两端；画布右键与图层行右键都补齐层级项，图层行右键另有复制、成组/解散、显隐、锁定、删除。图层树支持拖拽：上下缘插入同级、拖到画板/分组/区块中间换父级，跨父级保持世界坐标并整棵子树随行，一次撤销；左栏改为顶层在上。参考线补状态栏入口：页内条数 + 隐藏/显示 + 锁定/解锁；隐藏后不画不吸附，锁定后仍显示吸附但不能拖动/删除。`npm run gate` 44 文件 / 286 tests 全绿；真实 EXE 参考线 2→0→2、锁定 `is-on`、最底层上移后顺序变化、玻璃卡跨父级拖到页面根世界位置不变、单选天空渐变右对齐 X 96→192；EXE 3,431,936 B（3,352 KB），2026-11-28 19:53:42；CSS `index-p4n8iCJ9.css` 88.09 kB、JS `index-DbLD_Ru2.js` 674.74 kB。
> P0 补充（2026-11-28 20:54）：渐变画布编辑补全。画布覆盖层从“只认径向”改为当前图层最上层可见渐变：线性两端点拖动改角度/长度，`Shift` 15° 吸附；线上方偏置空心环整条平移；线上中间色标可拖 offset，右栏位置同步；手柄按节点自身旋转做局部/屏幕换算，旋转图层不漂。径向圆心/半径保留并修正旋转映射。`npm run gate` 44 文件 / 289 tests 全绿；真实 EXE 线性角度 0→344.8、端点位移、整线 +55/+28 角度不变、色标 55%→76%；径向圆心/半径 74→105.9、X/Y/R 87.2/76.2/105.9；截图 `shots/gradient-handles.png`；EXE 3,433,472 B（3,353 KB），2026-11-28 20:54:27；CSS `index-BvLQhksp.css` 88.52 kB、JS `index-EPctUjcU.js` 678.65 kB。
> P0 补充（2026-11-28 21:42）：布尔运算补可见入口。此前四布尔只在顶栏“矢量 ▾”菜单里；现改为至少两个同父级闭合矢量多选时，画布底部居中直接出现“布尔 · 并集 / 差集 / 交集 / 排除 · 合成 1 个图层”快捷条，点完收成单个 `path` 图层并 Toast 明确结果；顶栏按钮在多选可布尔时改称“布尔”；画布右键菜单同步补“布尔运算 · 合成 1 个图层”四项。快捷条不常驻，结果选择后收起，撤销回多选后恢复。`npm run gate` 44 文件 / 289 tests 全绿；真实 EXE 选中“太阳 + 玻璃卡”底部条四按钮齐全、顶栏变“布尔”，点“差集”后 8 层→7 层、只剩“差集 1”、玻璃卡出现太阳形圆洞，撤销恢复两层；截图 `shots/boolean-bar.png`、`shots/boolean-result.png`；EXE 3,433,984 B（3,354 KB），2026-11-28 21:42:22；CSS `index-CKuWlfxa.css` 89.72 kB、JS `index-BXxM91c9.js` 680.63 kB。边界：结果仍是扁平单层路径，不是可展开/可回切运算的布尔组。
> P0 补充（2026-11-29 13:01）：形状/画板旋转真正落到本体。此前旋转只让选中框倾斜，矩形、椭圆、文字、图片内容和画板子层都不转；新增统一 `applyNodeRotation`，以屏幕包围盒中心旋转，Canvas 与 SVG 同步，图片描边、画板裁剪/子层一起转；命中测试对所有带 `rotation` 的节点先逆旋转再判包围盒/布尔路径，点击区域跟实际形状走。真实 EXE `旋转验收.groma` 200×120 椭圆旋转 0→30 后本体倾斜，画布包围 244×145.3→224×174.7；功能测试 43 文件 / 304 tests 全绿（含渲染基准）；截图 `shape-rotate-before.png`、`shape-rotate-after.png`；EXE 3,439,616 B（3,359 KB），2026-11-29 12:59:38；CSS `index-CS-NIsV2.css` 91.61 kB、JS `index-Du4RZ-h1.js` 700.19 kB。边界：旋转不改 X/Y 布局；自动布局子层仍按原布局框排版；对齐参考线暂按未旋转包围盒。
> P0 补充（2026-11-29 12:28）：布尔结果按整体图形收圆角。交集结果若是标准矩形，Canvas/SVG 直接按 `w×h + 统一圆角` 画整体矩形，不再把四条直边或边上的采样点逐个当角；非矩形布尔结果改用只认真实凸拐点的圆角轮廓：去重复点、近直线点直接连线，切线按 `r / tan(θ/2)` 计算，圆弧用 `A` 命令而不是被拉长的二次曲线。功能测试 43 文件 / 302 tests 全绿（含渲染基准）；真实 EXE 两个源圆角 30 的矩形交集 220×200，组圆角 0 左上角实心、圆角 40 四角统一正圆弧；截图 `boolean-intersect-sharp.png`、`boolean-intersect-rounded.png`；EXE 3,439,616 B（3,359 KB），2026-11-29 12:27:54；CSS `index-CS-NIsV2.css` 91.61 kB、JS `index-BIQ6YdWz.js` 699.80 kB。边界：非矩形只收凸角，凹角/孔洞暂保持；布尔组仍统一圆角。
> P0 补充（2026-11-29 12:09）：布尔结果整体圆角、数字框键控微调、欢迎页工程搜索与定位。布尔组创建/重算不再把源矩形自带的圆角带进并集、差集、交集、排除几何，而是先按源形状求结果，再把组圆角切在结果轮廓上；两个圆角 30 的源矩形做交集后，圆角 0 时交集左上角仍是实的，设为 40 后四个角统一变圆。数字框补 `↑↓` 微调（1 / Shift 10 / Alt 0.1），仍实时提交、合并一步撤销。欢迎页补按工程名搜索、匹配计数、空结果状态、`Ctrl+F` 聚焦、`Enter` 打开第一条匹配、`↓` 聚焦首卡、`Esc` 清空；工程右键补“在文件夹中打开”（Tauri `groma_reveal_project`，只定位不改文件）。真实 EXE：交集 220×200 / 源圆角不入结果 / 组圆角 40 四角变圆；W 180↑三次 183↓一次 182；欢迎页 76→7 个“布尔”匹配、无匹配空态；右键菜单三项、高 177.7px 未溢出；截图 `boolean-intersect-sharp.png`、`boolean-intersect-rounded.png`、`number-arrow-key.png`、`welcome-search.png`、`welcome-context-reveal.png`；EXE 3,441,152 B（3,360 KB），2026-11-29 12:09:20；CSS `index-CS-NIsV2.css` 91.61 kB、JS `index-CG7LcN9z.js` 698.27 kB。边界：源圆角不再进入布尔组，是否保留需另做开关；搜索只匹配工程名；数字框 `↑↓` 与画布方向键互不冲突；文件夹定位不替代删除/重命名。
> P0 补充（2026-11-29 11:24）：数字框 scrub、实时圆角提交、欢迎页移除修复、画板/图片独立圆角段。`NumField` 聚焦即开启事务，键入过程中合法数值实时提交，按标签或输入框横拖超过 4px 进入 scrub（向左减、向右加，60px≈30 单位，Shift ×10、Alt ×0.1），拖动与键入合并为一步撤销；画板、矩形、图片、布尔组统一有独立“圆角与透明度”段，画板/图片保留四角独立。首页最近工程垃圾桶后端改为 `fs::write` 直接覆写 `recent-hidden.json`，修复 Windows 上第二次移除只变灰不消失。真实 EXE 矩形圆角 0→36（红色像素 57024→55473）、W 220→250、圆角 36→56、真实点击 W 输入框后键入 180、欢迎页 75→74 且按钮全部可用、画板与图片均出现独立圆角段；截图 `number-radius-36.png`、`number-scrub-w.png`、`number-scrub-radius.png`、`number-click-type.png`、`welcome-remove-after.png`、`radius-image-section.png`；EXE 3,437,568 B（3,357 KB），2026-11-29 11:23:05；CSS `index-BKhM-LZH.css` 90.71 kB、JS `index-B0oifFPB.js` 696.23 kB。测试 44 文件 / 302 项中 301 通过，唯一失败为 5000 节点撤销基准 2468.8ms > 2000ms（机器负载，功能项全过）。边界：首页垃圾桶仍只移出最近列表，不做永久删除；scrub 速度不随画布缩放。
> P0 补充（2026-11-29 10:51）：圆角入口独立成段、画布圆角手柄、边中点吸附与旋转后局部轴拉伸。右栏在“对齐与变换”后新增独立“圆角与透明度”段，布尔组 `radius=false` 只关闭四角独立开关，不再隐藏统一圆角字段；画布对 frame/rect/image/boolean 选中层绘左上角白底黄环圆角手柄，向内拖增大、向外拖减小，写入统一圆角并清四角独立值，手柄随节点旋转；四角保留双向吸附，四边中点改用单轴吸附（左右只吸 X、上下只吸 Y）；旋转不为 0 时拖边先逆旋转到局部坐标，按局部轴算宽高并固定对边/对角，再换算回未旋转包围盒。`npm run gate` 44 文件 / 300 tests 全绿；真实 EXE 右栏独立段与圆角字段同屏、圆角手柄拖出 12、右中点 W220→262 且画布红色像素宽 418.5 CSS px、旋转 30° 后拖右边 W→261/H200/角度 30 均通过；截图 `boolean-rounded.png`、`boolean-radius-handle.png`、`boolean-rotated-resize.png`；EXE 3,437,568 B（3,357 KB），2026-11-29 10:51:08；CSS `index-CibxLhyv.css` 90.42 kB、JS `index-BEoDBVbr.js` 694.88 kB。边界：圆角手柄固定 11px 不随半径移动，布尔组仍只有统一圆角，旋转后拖边不吸附。
> P0 补充（2026-11-29 10:24）：布尔组补齐圆角、整体旋转与 8 向拉伸。右栏新增布尔组圆角，直接切合并后轮廓的内外角，画布/SVG/PNG 一致，缩放时圆角同比缩放；布尔形状本体按节点中心旋转，命中测试做逆变换，SVG 导出同步旋转；选择框从 4 角扩到 4 角+4 边中点，边中点只改单轴；布尔组绝对包围盒改为结果包围盒，选中框、W/H 与拖拽使用同一尺寸。`npm run gate` 44 文件 / 298 tests 全绿；真实 EXE 圆角 24、旋转 30°、右中点拖拽 68px 使 W 220→262/H 不变均通过；截图 `boolean-rounded.png`、`boolean-rotated.png`、`boolean-resized.png`、`boolean-edge-resize.png`；EXE 3,436,544 B（3,356 KB），2026-11-29 10:24:12；CSS `index-CibxLhyv.css` 90.42 kB、JS `index-CYa8Pd8x.js` 691.28 kB。边界：边中点磁吸、旋转后按局部轴拖边。
> P0 补充（2026-11-28 22:50）：布尔升级为 Figma 式布尔组。多选执行并集/差集/交集/排除后，源图层不再被吃掉，而是成为布尔组的子层；图层树可展开，底部条切换为“布尔类型”，右栏与顶栏都能随时切换运算并即时重算。布尔组 W/H 缩放同步缩放子形状；命中按合并路径计算，差集洞和子形状溢出区域不再误选；拍平、解散与撤销都按组工作，嵌套布尔组按层级重算。`npm run gate` 44 文件 / 296 tests 全绿；真实 EXE 差集生成“差集 1”、展开“蓝块/红块”、W 220→330 同步缩放、切并集、拍平“拍平 1”、撤销恢复全部通过；截图 `shots/boolean-group.png`、`boolean-resized.png`、`boolean-union.png`、`boolean-flattened.png`；EXE 3,436,032 B（3,356 KB），2026-11-28 22:46:53；CSS `index-CibxLhyv.css` 90.42 kB、JS `index-Di0a1xkB.js` 689.56 kB。边界：布尔组旋转后子层局部编辑、蒙版/自动布局子项尚未专项验收。
> 功能底本：[`Figma功能蒸馏参考.md`](./Figma功能蒸馏参考.md)（能力清单，不是完成清单）
> 权威顺序：`README.md` 第零章 → 本文 → 其他规划文档
> 一句话：**Figma 免费版是功能基线，其他工具的长处是融合层；矩阵只认双击 EXE 能跑的结果。**

---

## 0 口径（先定死，避免又做成功能表）

### 0.1 基线

1. **主对标对象是 Figma Design。** 画布、页面/区块/画板、矢量、布尔、文本、填充/描边/效果、约束、Auto Layout、组件/变体/库、样式/变量、原型、Dev Mode，逐项都要有归宿。
2. **“免费对标”指 Groma 不复制 Figma 的套餐分层。** Figma 免费版能用的能力，Groma 不做付费墙；不拿“Figma 免费版限制”当削减功能的理由。
3. **Figma 的其他产品不硬塞进 Groma 主壳。** FigJam、Slides、Sites、Buzz、Draw 的能力保留在矩阵里，但由独立产品/独立模式承接；主编辑器保持“界面设计工作台”这一条窄路，避免 Reelix 式万能面板。
4. **功能清单不等于交付。** 只有通过“入口 → 结果 → 撤销 → 保存重开 → 真实 EXE 截图”五关，状态才写成“已落地”。

### 0.2 融合层

融合不是“Figma 没有就加一个按钮”。进矩阵的条件：

- 确实服务界面设计工作流，而不是另一个产品硬塞进来；
- 有明确的 UI 归宿：右键、上下文栏、属性分组、命令面板、独立服务或独立应用；
- 不抢画布面积、不增加常驻面板数量、不拖垮拖拽帧率；
- 同样过五关，且写清楚 Figma 原生做不到 / 只能靠插件或外部工具的部分。

### 0.3 状态图例

| 标记 | 含义 |
| --- | --- |
| ✅ 已落地 | 有真实入口、结果、撤销、保存重开、EXE 截图 |
| ◐ 部分 | 主链路能跑，但缺关键子能力；不能对外说“这个模块做完了” |
| ○ 缺口 | 尚未实现，不能出现在界面里 |
| — | 明确不并入 Groma 主编辑器，另立产品或远期 |
| ? 待决 | 与现有红线/产品边界冲突，需要单独立项，不自动排期 |

### 0.4 当前判断（2026-11-23）

- **地基能撑住的**：场景树、命令层、撤销、原子保存、快照、序列化校验、5000 节点基准、选择/多选/成组/对齐、移动缩放吸附、手动参考线、A02 多页面全链路（拖排序 / 缩略图 / 跨页搜索 / 页级视口持久化）、A03 Section 基础链路（创建/命名/折叠/填充/Frame 入块/PNG 整块导出）、A05 快照浏览与回滚、A08 PNG/JPG/SVG 单画板/区块与本页批量导出、导出弹窗单焦点重排。
- **最缺的不是“效果数量”，是 Figma 的结构能力**：矢量、布尔、组件、变体、样式/变量、约束、Auto Layout、原型、Dev Mode。
- **最大风险**：在文件模型、样式体系、布局引擎没定型前先铺组件/原型面板，最后整套返工。
- **本轮结论**：先做文档结构，再做对象模型，再做样式/布局，最后才做组件/原型；UI 始终复用现有五区骨架，不另开常驻区域。

---

## 1 Figma Design 基线矩阵

### 1.1 文件、页面、结构

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| A01 | 工程/文件管理 | Recents、Drafts、Team projects、搜索、回收站 | ◐ 欢迎页有最近工程、新建、按工程名实时搜索（匹配计数/空态/`Ctrl+F`/`Esc`）与右键“在文件夹中打开”；顶栏工程名可重命名；2026-12-06 最近工程右键“创建副本”递归复制整个工程目录（场景/资产/快照），自动避让重名并同步副本标题后打开；同批上线回收站：右键“移到回收站”、独立回收站视图、恢复、两步彻底删除；无草稿箱 | 草稿箱、团队工程 | P2 |
| A02 | 多页面 | 单文件多 Page，新建/复制/重命名/拖排序/删除，切页独立画布 | ✅ 2026-11-23 全链路：页列表、新建/改名/复制/删除/切换/拖排序、页级撤销、保存重开；实时页面缩略图；左栏跨页图层搜索并跳页选中；当前页与各页视口按工程持久化，关掉重开恢复 | 页面模板/跨页组件不属于免费版核心，留后续 | **P0** |
| A03 | Sections | 画布区块包 Frame，可命名、折叠、背景、整体导出 | ◐ 2026-11-23 基础链路：`S` 工具 / 画布拖建、命名、图层树折叠、通用填充背景、Frame 可挂入区块、PNG 整体导出（含子 Frame）已真实窗口验收；无 Section 专属色板与自定义封面，嵌套 Section 只允许一层 | Section 专属视觉、更多嵌套规则 | P1 |
| A04 | Frame | 设备预设、自定义、无限嵌套、裁剪、圆角、滚动方向 | ◐ 设备预设/新建、移动缩放、裁剪；嵌套与滚动未验 | 嵌套 Frame、滚动设置 | P1 |
| A05 | 版本历史 | 自动/手动快照、命名、回滚、对比、分支合并 | ◐ 2026-11-23 已落地快照列表、页面预览、手动存版本、二次确认回滚、恢复前自动留底；2026-11-27 选中旧快照显示“相对当前：+N / -M / ~K”及变化图层名（本地文档 diff）；无命名版本、分支合并 | 命名版本、分支合并 | P1 |
| A06 | 保存/恢复 | 自动保存、崩溃恢复、保存失败可见 | ✅ 自动保存/三态已落地；2026-12-07 13:35 补崩溃恢复：原子写先留 `scene.json.bak`，打开时自动从 `scene.json.tmp` / `.bak` 捡回完整场景， toasted「已从上次未完成保存恢复 · 数据没有丢」，坏文件留 `.corrupt`；真实 EXE 用只剩临时文件的工程验收 | 事务 WAL、恢复二选一入口 | P1 |
| A07 | 导入 | `.sketch`、SVG 粘贴、图片、文本、拖放 | ◐ 2026-11-24 已落地 SVG 文件导入（含内嵌图片）与 PNG/JPG/WebP 位图导入；位图写入工程 `assets`，场景只存引用，可作为图片节点选中/变换/替换/保存/重开/导出；2026-11-26 增加剪贴板图片粘贴；2026-12-06 增加剪贴板纯文本粘贴（CJK/西文宽度粗算、选中容器优先、一条历史）、粘贴 SVG（解析为矢量画板）、系统拖入 SVG/TXT/MD（Rust 读文本 + 按落点插层）、多文件拖入队列（全部 SVG/文本按 24px 阶梯错位，单文件失败不打断）；未做 `.sketch` | `.sketch`、图片多文件队列 | P2 |
| A08 | 导出 | PNG/JPG/SVG/HTML/PDF、倍率、批量、Copy as CSS | ◐ 2026-11-27 四格式：PNG/JPG/SVG 原有能力保留；新增 HTML 可运行网页（文字可选、形状 CSS、路径内联 SVG、图片 data URL，无倍率），真实 EXE 导出 1200×760 / 3,376 B，Edge 与画板一致。范围仍支持当前选中图层 / 画板 / 区块 / 切片 / 本页全部，批量逐个写文件；JPG 强制白底，Section 仍按边界裁剪；导出弹窗单焦点，不挂外部应用；选中图层的 Copy as CSS 已在右栏图层检查器提供（`.样式卡-a` + 定位/圆角/渐变/描边/阴影/文本），未进导出弹窗；2026-12-06 补 PDF、ZIP 打包、设备边框合成与 JPG 质量滑杆（40–100，默认 82，沿切片/画板/普通节点/设备边框全部下传），并修掉非画板节点导 JPG 误出 PNG 字节的问题；同批补「全部页面」范围，跨页文件名带页面名前缀，ZIP 预览标题同步 | 保存目录选择、导出体积预估 | P1 |

### 1.2 画布与导航

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| B01 | 缩放/平移 | 2%–6400%、滚轮锚点、空格/中键、触控板 | ✅ 基础缩放平移、快捷键、适配 | 触控板手势验收 | P2 |
| B02 | 全部/选中适配 | `Shift+1` / `Shift+2`，180ms 缓出 | ✅ 2026-11-26 `Shift+1` 全部适配、`Shift+2` 选中适配；顶栏适配按钮有选中时按选区、无选中时按画板，均 180ms 缓出；真实 EXE 选中 320×200 卡片后 Shift+2 到 321%，卡片完整入画 | 触控板手势 | P2 |
| B03 | 标尺/参考线 | 开关、拖出、锁定、隐藏、删除 | ◐ 标尺、手动参考线、移动/删除/吸附已落地；2026-11-28 状态栏补页内参考线条数、隐藏/显示、锁定/解锁，隐藏后不画不吸附、锁定后仍显示吸附但不可拖动删除；2026-12-06 补工程级参考线颜色（黄/蓝/红/绿，状态栏圆点切换，随工程保存）与命令面板「清空本页参考线（N）」整步撤销；未做单条参考线独立配色 | 单条参考线独立配色 | P2 |
| B04 | 像素/布局网格 | 像素网格、列/行/点阵布局网格 | ✅ 点阵背景、像素网格开关与 Frame 布局网格（Columns/Rows/Grid，数量/间距/边距/颜色，最多 8 条）均已落地并真实窗口验收；2026-12-06 布局网格可存为命名样式并整组复用 | — | P2 |
| B05 | 智能参考线 | 对齐线、间距数字胶囊、中心线 | ◐ 对齐吸附、手动参考线与拖动间距胶囊已落地；2026-12-06 绘制矩形时起点与当前角点都参与吸附并显示参考线（真实验收 120,210→268,148 落成 120,140,140×64）；同批补「指定间距分布」：2 个以上图层按 24px 等 gap 排开，支持负间距，整批一步撤销 | 旋转后角点吸附 | P1 |
| B06 | 小地图 | 左下缩略全页、拖拽定位、`Shift+M` | ✅ 2026-12-04 左下 152×100 小地图，内容 fit、视口黄框、点击/拖动定位，`Shift+M` 开关，内容小于视口 1.5 倍自动收起 | 跨页小地图 | P2 |
| B07 | 轮廓视图 | `Ctrl+Shift+\` 只看轮廓 | ✅ 2026-12-05 `Ctrl+Shift+\` 或状态栏「轮廓」只画 1px 轮廓，填充/图片/效果/混合跳过，只影响画布查看、不进导出 | 轮廓跟随旋转容器 | P2 |
| B08 | 大工程帧率 | 5000 节点 60fps 平移缩放 | ◐ mock 基准通过，真实帧时间未量 | 真实帧时间 + 选择层分离 | P0（地基） |

### 1.3 工具与对象

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| C01 | 选择/框选/多选/成组/对齐分布 | V、Shift 加减选、框选、Ctrl+G、6 向对齐、等距 | ✅ 已真实窗口验收；2026-11-28 增补图层树拖拽改序/换父级、层级条、图层右键层级项、单选 6 向相对父级对齐，多选整批层级移动；2026-12-06 快速操作补「显示本页全部图层 / 解锁本页全部图层」，整批一步撤销；多选检查器补「共同属性」（X/Y 平移选区、W/H/旋转/透明/圆角统一写入，混合值斜体提示，整批一步撤销） | 多选整组拖拽、跨页拖拽 | P2 |
| C02 | 基础形状 | Frame、矩形、直线、椭圆、多边形、星形、三角形、箭头、Slice | ● 2026-11-24 Frame/矩形/椭圆/文字 + 直线 + 箭头（线身 + 可填充三角头，SVG 同步导出）+ 多边形/星形（`path` 参数化，边数/角数 3–12、星形内径 10–90%）+ Slice（青色虚线标注、PNG/JPG/SVG 区域裁切）已落地；三角形可用多边形 3 边生成，无独立图标 | 形状参数化扩展 | P1 |
| C03 | 钢笔/矢量网络 | 角点/平滑点、拖手柄、增删锚点、分支路径 | ◐ 2026-11-25 钢笔一期+锚点编辑+多轮廓+共享顶点最小内核：`P` 钢笔工具、角点与对称手柄、首锚点闭合、双击/`Enter` 收尾、锚点叠层；拖锚点/手柄（`Alt` 单边）、线段插点、`Delete` 删点、整段拖动单步撤销；同一节点内 `Alt`+点空白追加多条轮廓，`Alt`+点锚点从同一坐标起分支；`PathAnchor.vertexId` 重复即共享顶点，拖动/删点/切角同步所有同 id 锚点，右栏显示“共享顶点 N 个”；右栏显示“当前轮廓 第 N / M 条”，`Ctrl/Cmd+Delete` 删除整条轮廓（只剩 1 条时拒绝）；闭合轮廓才填，开放轮廓只描边；双击切角点/平滑点；仍缺完整 Vector Network 图边/区域填充 | 完整 Vector Network、区域填充、图边遍历 | P1 |
| C03b | 铅笔 / 自由手绘 | Pencil 拖画任意曲线，松手成可编辑矢量 | ✅ 2026-12-08 `Shift+P` 或顶栏铅笔；RDP 简化 + 平滑把手，闭合去重末点并填色，开放路径 2px 圆头描边；图层「铅笔 N」、右栏「铅笔路径」可继续改锚点；Esc 退回移动工具 | 压感笔锋 | P2 |
| C04 | 布尔运算 | Union/Subtract/Intersect/Exclude、Flatten、Outline stroke | ● 2026-11-25 多对象四布尔 + Divide/Flatten/Outline：至少两个对象、同一父级、不得有子图层；支持矩形（圆角近似）、椭圆（48 点）、多边形/星形、闭合钢笔轮廓；贝塞尔固定 12 段 flatten；四布尔支持 3+ 对象，按父级 `children` 取 z-order（数组前为底层），差集为“底层减其余对象并集”；Divide 对 2–8 个对象枚举全部非空子集，逐块抠出互不重叠区域，复制最高层对象外观；Flatten 把所有闭合轮廓合成一个 `fillRule:nonzero` 的 `path`，复制底层外观；Outline 把每条实线描边按宽度转填色带（miter/bevel/round 近似），源描边清空；结果均单步撤销/重做，保存重开与 PNG/SVG 导出通过。2026-11-28 补可见入口：多选可布尔时画布底部出现四操作快捷条并注明“合成 1 个图层”，顶栏按钮改称“布尔”，画布右键同步四项。2026-11-28 22:50 改为 Figma 式布尔组：`type:'boolean'` 保留源图层为子层，图层树可展开，底部“布尔类型”/右栏/顶栏随时切换运算并即时重算，W/H 缩放同步缩放子形状，命中按合并路径计算，支持嵌套、拍平为单路径、解散与整体撤销。2026-11-29 补布尔组圆角、整体旋转与 8 向拉伸：圆角切合并轮廓内外角并随缩放同比，形状本体按中心旋转且命中做逆变换，选择框 4 角+4 边中点，边中点单轴拖拽；布尔组绝对包围盒改为结果包围盒，选中框/W/H/手柄一致，真实拖右边中点 W220→262、H 不变。2026-11-29 10:51 补圆角入口显性化、画布圆角手柄、四边中点单轴吸附与旋转后局部轴拉伸：右栏独立“圆角与透明度”段（布尔组统一圆角可见），画布左上角白底黄环圆角手柄向内/外拖调整并随旋转，四角双向吸附、边中点单轴吸附，旋转拖边先逆变换到局部坐标再算宽高；真实 EXE 圆角手柄拖出 12、右中点 W262 时画布像素宽 418.5、旋转 30° 后右拖 W261/H200/角度不变。2026-11-29 11:57 修正布尔组“虚拟整体”语义：源矩形圆角不再进入并集/差集/交集/排除几何，组圆角只作用于结果轮廓；真实 EXE 两个圆角 30 源矩形交集后，组圆角 0 时交集角仍实、设 40 后四角统一变圆 | 布尔组四角独立圆角、旋转后拖边吸附、圆角手柄随半径移动；蒙版/自动布局子项行为；更精确的 join/虚线转轮廓；源圆角进入布尔的开关 | P1 |
| C05 | 蒙版 | 形状蒙版、图层裁剪、Alpha/亮度蒙版 | ● 2026-12-07 补蒙版组、图片/文本蒙版：形状、图片、文本与有子层的分组都可作蒙版；图片/文本/组自动走 Alpha 像素蒙版（Canvas `destination-in`、SVG `mask-type="alpha"`），轮廓模式自动退化 Alpha；蒙版组递归任一子层命中，羽化/扩展可调；右栏 Shape/Image/Group 共用 `MaskEditor`，图片/文本/组禁用轮廓并提示按 Alpha 裁切。仍只支持同容器单蒙版 | — | P1 |
| C06 | 图片 | 图片填充/资产、粘贴、裁剪焦点、调整 | ◐ 2026-11-26 图片区域裁剪、粘贴图片与形状图片填充：PNG/JPG/WebP 导入、检查器替换图片、归一化 `imageCrop` 四角裁剪（框外压暗、拖动单步撤销、Esc/Enter、恢复/重置）；`Ctrl+V` 把剪贴板位图写入 `assets`，选中单一形状时直接填成图片；矩形/椭圆/钢笔路径支持 `imageFill`（铺满 cover / 适应 fit、焦点 X/Y、透明度），Canvas/SVG/PNG 一致；2026-12-06 增加图片调整：曝光/对比/饱和度/色温/色调/高光/阴影七项，画布走像素 LUT + 缓存、SVG 输出 feComponentTransfer、HTML 输出近似 CSS filter，图片节点与形状图片填充共用；同时修掉嵌套图片节点导出为空白（导出原点误用父级绝对坐标）；并补六档调整预设；2026-12-06 补未使用图片资产清理：命令面板显示孤儿数量，一次删除并整步撤销；2026-12-07 补自定义图片调整预设（最多 50 条、重名避让、应用/删除均一步撤销、只存调整值）；2026-12-07 14:57 补预设双击重命名（重名避让、一步撤销、id 与调整值不变）；2026-12-07 15:13 补预设 ↑/↓ 排序（一步撤销）；2026-12-07 15:24 双击只应用一次再重命名；2026-12-07 15:40 头部显示当前命中的预设名 | 跨工程预设库 | P1 |
| C07 | 文本 | 富文本、字体、行高、字距、段落、列表、路径文字、链接 | ◐ 2026-12-09 基础文本、字号、字重、左/中/右对齐、行高、斜体、字距、段落间距、项目符号/数字列表、文本链接已落地；路径文字已落地（字号/偏移/起点-居中-终点/左右侧/字距，Canvas + SVG textPath）；富文本片段样式、系统字体全量枚举未做 | 富文本 | P1 |
| C08 | Slice 切图 | 独立导出区域 | ● 2026-11-24 独立 `slice` 节点 + `K` 工具，画布青色虚线框与“切片 N”标签；导出按切片矩形裁切真实画面，PNG/JPG 位图、SVG 以切片尺寸建 `viewBox` + clipPath，切片自身不进导出；当前只支持单个矩形，不支持批量切片网格 | 切片嵌套与批量扩展 | P2 |

### 1.4 外观

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| D01 | 填充 | 多填充、纯色/渐变/图片/图案 | ✅ 2026-11-28 同节点最多 16 层填充：纯色/线性/径向、逐层透明度与显隐、上下移动；右栏“填充 · N 层”列表 + 选中层详细编辑；Canvas 画布手柄支持线性端点改角度/长度、线上方圆环整条平移、中间色标拖 offset（`Shift` 15° 吸附），径向拖圆心/半径，几何按节点旋转换算；Canvas/SVG/PNG 按底层→顶层叠加，上层半透明可透出下层；图片填充存在时颜色层暂不参与绘制 | 图案填充、颜色层与图片层混排、多层渐变手柄联动 | P1 |
| D02 | 描边 | 内/中/外、虚线、端点/拐角、可变宽度、转轮廓 | ◐ 2026-12-10 多描边栈已落地：数组顺序 0 为最上层，Canvas/PNG/SVG 逐条绘制，右栏可增删、上下移动、逐层显隐（最多 12 层），每层独立颜色/透明度/宽度/对齐/虚线/端点/转角/逐边/可变宽；HTML 导出用多层 box-shadow 环近似普通多描边（逐边/虚线仍走首条边框）；Outline stroke 可转形状；未做自定义 stop 曲线、圆头/方头端点下的可变宽、虚线接入、渐变/图片描边 | 自定义宽度曲线、渐变描边 | P1 |
| D03 | 效果 | 投影/内阴影/图层模糊/背景模糊，多效果 | ◐ 2026-11-28 四类效果：多投影、内阴影、整层模糊、背景模糊；右栏四类效果两列添加，可显隐/删除；Canvas 背景模糊按节点轮廓裁剪身后画面，内阴影离屏只画内部暗边；2026-12-06 修画布内阴影被主体盖住的顺序 bug，SVG 补内阴影 filter 链路、HTML 补 `inset box-shadow` 与背景模糊 `backdrop-filter`，PNG/JPG/SVG/HTML 四路一致 | SVG 背景模糊、效果样式库 | P1 |
| D04 | 圆角 | 四角独立、缩放圆角 | ✅ 2026-11-27 四角独立圆角：`cornerRadii` 左上/右上/右下/左下，缺省回退统一圆角；右栏“四角独立/统一圆角”切换，Canvas 路径、PNG 导出、SVG rect/path 与工程保存重开一致；真实 EXE 截图 `shots/corners-final.png` | 缩放时保持视觉圆角（单角随 W/H 压缩） | P1 |
| D05 | 混合/透明度 | 全套 blend mode、整体透明度 | ◐ 整体透明度与常用混合模式（正常/正片叠底/滤色/叠加/变暗/变亮等）已进右栏「图层混合」，Canvas 合成生效，SVG/HTML 未逐项验收 | 导出同步核对 | P2 |
| D06 | 轮廓/扁平化 | Outline stroke、Flatten | ◐ 2026-11-25 随 C04.3 落地：Outline stroke 与 Flatten 已可从矢量菜单执行，支持单对象描边转形状；虚线/开放轮廓描边仍拒绝 | 更精确的 join、虚线转轮廓 | P1 |

### 1.5 布局

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| E01 | Constraints | 左/右/居中/拉伸、上/下/居中/拉伸 | ✅ 2026-11-27 父 Frame/Section 缩放时按子层约束重排：右/下按父尺寸差平移、居中平移一半、左右/上下拉伸、按比例缩放；`patchNode` 尺寸变化自动应用，画布事务把子层纳入同一撤销；右栏水平/垂直双下拉，仅直接父级为 Frame 时显示 | 嵌套 Group 内子层递归、Auto Layout 衍生 | P1 |
| E02 | Auto Layout | 方向、padding、gap、主轴/交叉轴、Hug/Fill/Fixed、嵌套 | ◐ 2026-11-28 自动布局二期：Frame/Section/Group 支持横向/纵向、gap、四边 padding、交叉轴 start/center/end/stretch、主轴 start/center/end/space-between；容器宽高可分别 Hug，子层支持主轴 Fill 平分剩余、交叉轴 Fill、交叉轴对齐覆盖；主轴/交叉轴 Hug 时回退到开启 Fill 前的固定尺寸；最多 4 轮后序遍历，嵌套容器被外层拉伸后内部二次回流。右栏新增“布局尺寸”段（主轴/交叉轴 Fill）与“适应宽度/适应高度”双勾选。生命周期已接：插入、删除、恢复、复制子层立即重排，不再手动点“重排”；容器 Hug 时复制子层 700→870、5 个按钮 x=20/190/360/530/700，撤销/重做同步恢复。真实 EXE 按钮 1 横向 Fill 150→210、纵向 Fill 64→104，适应宽度 760→700，关闭 Fill 回 150。已补换行（横向 wrap）、布局网格、网格逐列宽/跨列、行距与画布堆叠顺序；画布拖拽子层重排已落地（横向按 X 中心、纵向按 Y 中心、网格按最近单元格，实时重排并合并为一步撤销）；2026-12-06 文本子层按 Auto width / Auto height 自然尺寸参与 Hug，打开工程即自动收口；同日右栏文本输入改为逐帧实时回流：事务内 `updateSilent`、失焦合并一步撤销；2026-12-06 画布内双击文本直接出现原位编辑框，隐藏原文字避免重影，输入逐帧重排、画板 Hug 同步变化，Esc 还原、Ctrl+Enter 或失焦提交 | 富文本片段、旋转后编辑框精确贴合 | P1 |
| E03 | 响应式预览 | 宽度变化 + 约束 + Auto Layout 的组合验证 | ◐ 2026-12-06 右栏「响应式 → 预览宽度」：深拷贝画板，按 390/768/1024/原宽重跑约束与自动布局，离屏渲染四张对比卡，只读不写原稿；2026-12-07 改为宽高同时重排：390×844 / 768×1024 / 1024×768 / 原稿，垂直 top/bottom/topBottom 与水平约束全部生效 ；2026-12-07 14:52 补自定义宽高 240–4096、Enter 加入、一档可移除，与预设/原稿去重排序；2026-12-07 15:06 每卡可复制 1× PNG 到剪贴板；2026-12-07 15:28 自定义尺寸按画板记忆，坏数据自动忽略 | 预览文件导出、文本重排 | P2 |

### 1.6 组件、样式、变量

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| F01 | Component / Instance | 主组件、实例、Detach、Swap、Override | ◐ 2026-11-28 组件一期 + 实例覆盖 + 实时联动：Frame 主组件标记、创建实例、脱离、选中主组件；实例数统计与“同步全部”；实例子层文字/填充/圆角/尺寸/位置/透明度/显隐覆盖按路径写入实例根，同步/切变体后重放，可逐层重置。编辑主组件或其子层后自动重建全部实例并保留覆盖，右栏改属性与画布拖动都走同一条撤销；改实例内部不会反灌主组件。组件替换已落地。真实 EXE 主组件文字改动后实例立即同步，一次撤销主组件与实例同时回退。未做组件属性面板与嵌套属性 | 组件属性、嵌套属性 | P1 |
| F02 | Variants | 属性组合、Boolean/Text/Numeric/Variant、嵌套 | ◐ 2026-11-28 变体一期 + 多属性矩阵：多选主组件合并变体集，首变体“默认”、后续自动命名；根属性可改，可追加属性维度，2×2 组合矩阵显示已填/空格，点空格按属性网格补组合并保持变体集尺寸；三属性以上矩阵仍画前两轴，其余属性用筛选面固定后再补格；实例下拉切换同集变体并保留位置/尺寸用目标。未做 Boolean/Text/Numeric 属性编辑器、嵌套与组件属性面板 | 属性类型、嵌套 | P1 |
| F03 | Libraries / Assets | 团队库、个人库、发布/更新、资产搜索 | ◐ 2026-11-28 本地组件库：左栏弹层跨页列出本工程主组件，按名称/页面/变体搜索，显示尺寸与直接实例数，点击跳页选中；“本机工程”页签扫描最近 12 个本地工程，逐组件检查图片/样式/变量/实例等外部依赖，可迁移组件一键导入当前视口中心并换全新 id，导入后保留来源，右栏显示“已是最新 / 内容有差异 / 来源已发布新版本 / 来源工程不可用 / 来源含外部依赖”，可“从来源更新”换成本机最新版本并同步实例，也可“断开来源”回到普通主组件；独立主组件可“发布到本机库”递增版本，订阅方按 `librarySource.version` 识别新版本；2026-12-06 导入带命名样式的组件时自动深拷贝所引用样式、重映射 `styleRefs` 并在 `librarySource.styleMap` 留映射，来源刷新不再重复造副本；同日补库级批量发布：资源库「本工程」底部「发布全部 N」只发未发布或有改动的主组件，逐个升版并合并成一步撤销；并补「更新全部 N」：来源版本更高的导入主组件批量换新并同步实例，样式 id 按 `styleMap` 还原后比较来源状态，不再误报内容差异；同批补「取消发布 N」：从本机库移除已发布独立主组件，清掉发布与历史字段但保留组件本体和实例，整批一步撤销；2026-12-06 晚补主组件「组件描述」与发布「发布说明」：描述 1000 字、实例只读展示，说明 200 字、当前版本与历史条目同步记录，批量发布共用一条说明 | 在线团队库、变更日志批量审阅 | P2 |
| F04 | Styles | Paint/Text/Effect/Grid 四类样式、命名空间 | ◐ 2026-11-27 文档级命名样式：填充/描边/效果/文本四类，节点 `styleRefs` 绑定；右栏“存为样式 / 绑定 / 同步到样式 / 解除 / 删除”，样式值偏离时提示“已偏离”；更新样式会同步所有同类绑定图层，删除样式清引用；右栏“复制变量”输出 `:root { --groma-... }`，“导出令牌”写 CSS + JSON 两个文件到工程 `exports`（真实 EXE：CSS 272 B / JSON 375 B），多填充按顶层到底层、纯色转合法渐变；2026-12-06 样式状态行补「重命名」内联输入，回车/失焦提交、引用关系不变；2026-12-06 改为 Figma 式编辑即解绑：直接改受管属性会移除对应类目 styleRef，保留其它绑定；同批补 Grid 布局网格样式（画板/区块存为样式、整组绑定/同步/重命名/解除、令牌导出为摘要值）；2026-12-06 样式下拉按名称里的 `/` 分组为 `<optgroup>`，未分组项排最前，组内按名称排序，绑定后在状态行显示「命名空间」标签；2026-12-06 补样式排序：右栏「排序」面板按 `styleOrder` 在同类型样式内 ↑/↓ 移动，下拉组内顺序同步，旧工程按名称补末尾，排序可撤销；同批补跨工程样式库：左栏资源库「本机样式」扫描最近 12 个本机工程的命名样式，可搜索并整条导入当前工程，换新 id、同名追加副本、可撤销，但只复制不保留来源；同日补组件导入自动带入其引用的命名样式，重映射绑定并用 `librarySource.styleMap` 支持来源刷新复用；2026-12-06 晚补「导入全部 N」：按当前本机样式筛选结果整批导入，换新 id、同名追加副本、整批一笔撤销 | 在线团队库/样式订阅 | P1 |
| F05 | Variables | Color/Number/String/Boolean、集合、Modes、绑定、引用 | ◐ 2026-11-28 变量一期：文档级集合 + 1–16 个 Mode（Light/Dark）+ 四类型变量；变量值改或切 Mode 时批量物化到已绑定节点，保留 `variableBindings`，仍走本地工程/撤销；填充、描边色、圆角、描边宽、自动布局间距、内边距与字号可分别绑定颜色/数值变量，切 Mode 批量物化；同类型变量可跨集合引用，按目标当前 Mode 沿链解析并拒绝循环/跨类型引用；2026-12-07 13:42 补渐变色标绑定：每色标稳定 id + `gradientStopBindings`，右栏逐色标选颜色变量、立即物化、切 Mode 刷新，真实 EXE 浅色蓝白 → 深色黄红；批量导入/导出已于 2026-12-06 落地；2026-12-07 14:03 补画板级 Mode 覆盖：节点 `variableModes` 按集合覆盖、子层继承最近覆盖，右栏画板新增「变量模式」下拉，同一画布可同屏浅色/深色，删集合自动清覆盖 ；2026-12-07 14:51 分组与实例右栏也能快捷覆盖，同画板可左组跟随、右组深色；2026-12-07 15:18 叶子层也能「只影响本层」覆盖 | 渐变位置绑定数值、自动解绑、批量复制覆盖 | P1 |
| F06 | Design Tokens | 变量导出到代码 token | ✅ 2026-12-05 样式令牌 + 变量令牌：CSS `--groma-var-集合-变量`、JSON v2 `variables`（集合/Mode/类型/值），别名变量输出 `var()`；右栏「导出令牌」写 CSS + JSON 到工程 `exports` | 令牌导入、Grid 样式 | P2 |

### 1.7 原型

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| G01 | 交互连接 | Trigger + Action + Destination；点击/拖拽/悬停/按键/定时/页面加载 | ◐ 原型一期起支持 click / hover / press / mouse-enter / mouse-leave / mouse-down / mouse-up / after-delay / page-load / drag-left / drag-right / drag-up / drag-down / key 多种触发与目标画板热区；页面加载在进入画板后自动执行一次；未做可视化连线 | 连线 UI | P2 |
| G02 | Overlay / Swap / Scroll | 浮层、替换、滚动到、返回 | ✅ 导航、返回、打开/交换/关闭浮层、滚动到、切换变体、设置变量、切换变量模式均落地；浮层位置/遮罩/点击外部关闭可用 | 连线可视化 | P2 |
| G03 | 变量/条件/表达式 | Set variable、if/else、loop | ◐ Set variable、切换变量模式、单层 if/else 与多分支条件已落地（多分支最多 8 条，按顺序命中首个满足项，可跳画板或继续原动作；只影响本次演示、不改工程）；elseif 嵌套、loop、表达式未做 ；2026-12-07 15:07 分支卡支持 ↑/↓ 调优先级并一步撤销 | 循环与表达式、分支独立动作、拖拽排序 | P2 |
| G04 | 转场 | Instant/Dissolve/Move/Slide/Push/Smart Animate、时长/缓动 | ✅ 五类基础转场 + Smart Animate 按图层匹配，方向/时长可调，真实演示通过 | 自定义缓动曲线 | P2 |
| G05 | 演示 | Present、设备框、多起点、录屏、分享 | ◐ 本地演示一期：顶栏/右栏“演示”入口、画板长边 1600 内栅格化、透明热区、返回栈、Esc；无设备框/录屏/分享 | 设备框与本地 HTML 分享 | P3 |

### 1.8 Dev Mode 与交付

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| H01 | Inspect | 尺寸/颜色/字体/间距/圆角/阴影属性 | ◐ 右栏检查器完整读出几何、填充、描边、效果、文本、布局与自动布局；`Ctrl+Alt+C/V` 或命令面板复制/粘贴整层外观（填充/描边/效果/圆角/透明度）；代码页签输出 CSS/SwiftUI/Compose；2026-12-06 数值字段右键复制当前值、色值右键复制 HEX，并新增「只读检查」模式（隐藏编辑控件、逐条复制规格与整段 CSS）；缺文本/枚举字段逐条复制 | 文本/枚举逐条复制 | P2 |
| H02 | 代码生成 | CSS / SwiftUI / Compose | ● 2026-12-07 三种语言递归子树：CSS 扁平规则逐层输出、子层类名带 id 尾巴；SwiftUI `ZStack` 递归插入子层并补 `.frame/.clipped`；Compose `Box { ... }` 递归；有描边无填充时补透明底座。仍不生成渐变/图片填充/Compose 投影，SwiftUI 仍用绝对 offset 而非 HStack/VStack | — | P2 |
| H03 | Assets / 标注 / 状态 | 资源下载、Frame 状态、Annotations、Issue 链接 | ● 本地标注、画板交接状态（待开发/进行中/待评审/已阻塞，画布徽标、图层树状态点、导出不绘制）已落地；2026-12-06 补「导出全部图片资产」与画板「Issue 链接」：复用 `node.link`，右栏可填 URL、打开系统浏览器、清除，随工程保存 | — | P2 |
| H04 | Code Connect | 组件映射真实代码组件 | ◐ 2026-12-06 本地 Code Connect：主组件可存框架 / 组件名 / 文件路径 / 代码模板，模板用 `{{属性名}}` 绑定组件属性；实例右侧按当前实例属性实时填充并支持一键复制，子层与嵌套实例继承同一映射；schema 限制只有主组件可存、模板 1–4000 字。同日补源文件读取：React / Vue / SwiftUI / HTML 静态解析 Props、按精确与同义词组匹配组件属性、自动生成模板，≤2MB；2026-12-06 晚补 Storybook 导入：读 CSF / 静态 JSON 的 title/component/argTypes/args，排除 action 与 onXxx，复用属性匹配生成模板 | 自动同步、真实 Code Connect CLI | P2 |
| H05 | VS Code / 外部集成 | 设计查看、代码片段 | ○ 只有 MCP | 本地 MCP/CLI 扩展 | P3 |

### 1.9 协作与生态

| ID | 能力 | Figma 基线 | Groma 现状 | 下一缺口 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| I01 | 评论 | 对象评论、@提及、线程、Resolve、原型内评论 | ◐ 本地评论：画布 Pin、线程回复、Resolve、删除、关联图层、随工程保存 | @提及/通知、原型内评论、多人同步 | P3 |
| I02 | 实时多人 | 多人光标、Presence、Follow、权限 | — 现有单机红线；局域网无账号协作远期 | 另立项，不塞主壳 | 远期 |
| I03 | 插件 | JS/TS 插件读写节点、UI、社区市场 | ◐ 有 MCP stdio，不是应用内插件 | 本地插件沙箱，无市场 | P2 |
| I04 | REST / Webhooks | 文件/评论/版本/导出 API | — 本地版不做云端 API；文件 JSON + MCP 替代 | 不排期 | — |
| I05 | 多平台 | Web/macOS/Windows/iPad/移动查看 | ◐ Windows 桌面已跑；macOS/Linux/iPad 未打包 | 先 Windows 稳定，再跨平台 | P3 |

### 1.10 Figma 衍生品（保留归宿，不塞主壳）

| ID | 能力 | 去向 | 状态 |
| --- | --- | --- | --- |
| J01 | FigJam 白板 | 独立白板产品/不并入 Groma | — |
| J02 | Figma Slides | Lanterna 承接 | — |
| J03 | Figma Sites | 独立发布产品，不并入主编辑器 | — |
| J04 | Figma Buzz | 独立品牌资产产品 | — |
| J05 | Figma Draw / 插画 | Vecora 承接；仅“文字沿路径/可变宽度描边”可择机进 Groma | — / 待择机 |

---

## 2 融合矩阵（Figma 原生弱项或需外部工具）

| ID | 融合能力 | 参考来源 | 为什么值得 | Groma 现状 | UI 归宿（不许新增常驻面板） | 优先级 |
| --- | --- | --- | --- | --- | --- | --- |
| K01 | 本地优先、离线工程 | Chapter / 本地工具 | Figma 强云依赖；本地文件更可控 | ✅ `.groma` + 快照 | 文件系统，不进面板 | 已落地 |
| K02 | MCP / 外部自动化 | 小方工作室全线要求 | 外部客户端不开界面读写工程 | ◐ 0.3.1 / 19 个 stdio 工具；新增 `groma_capabilities`、单节点精确读、2×3/百块画板网格、最多 200 节点批量改、页面改名/背景、`cornerRadii` 四角补丁；布尔与分组写入仍未注册 | 独立服务，不进主界面 | P1 |
| K03 | 可读 JSON / Git 友好 | Penpot / 开源工具 | diff、回滚、脚本、CI | ◐ scene.json 可读；无 diff/合并 | 文件格式，不加 UI | P2 |
| K04 | 本地插件沙箱 | Figma Plugin API | 扩展能力但不依赖社区市场 | ○ | 命令面板 + 独立插件窗口 | P2 |
| K05 | 代码组件映射 | Figma Code Connect / Storybook | 设计组件直接对应真实代码 | ◐ 2026-12-06 与 H04 同一套本地映射：选中主组件可编辑映射与模板，选中实例或实例子层显示按当前属性填充的代码并复制；模板占位符可点属性胶囊插入；可读 React / Vue / SwiftUI / HTML 源文件提取 Props 并生成模板 | Storybook 导入、自动同步 | P2 |
| K06 | 局域网无账号协作 | tldraw / Penpot 自托管 | 小团队不想上云 | ○ | 顶栏在线状态；不新增协作面板 | 远期 |
| K07 | 高级原型逻辑 | ProtoPie / Framer | 条件、变量、真实数据 | ◐ 已有变量设置 / 切换模式与单层 if/else，演示内可做阈值门禁与失败分支；elseif、循环、表达式与真实数据源未做 | 多分支、循环与数据源 | P3 |
| K08 | 矢量动效时间线 | Rive / AE | 图标、加载、交互动效 | ○ | 独立 Motion 模式，不塞 Design 右栏 | P3 |
| K09 | 3D / 视频 | Spline / AE | 视觉表现强，但不是 UI 主链路 | — 现有产品红线 | 独立产品，不进 Groma | 不排期 |
| K10 | AI 辅助 | Figma AI / Galileo 等 | 生成/整理/检查 | ? 与工作室红线冲突 | 即使做也只进命令面板侧车 | 待决 |

### 2.1 融合排序原则

1. **先做“工程能力”而不是“炫技能力”**：K01–K05 先于 K07–K10。
2. **任何融合能力都不能改主壳布局**；必须能找到已有归宿，否则不开工。
3. **3D/视频/AI 不自动立项**。它们与现有红线或产品边界冲突，必须单独决策，不能借“融合”名义混进主编辑器。

---

## 3 刀序（避免架构返工）

| 刀 | 目标 | 为什么这个顺序 | 出口 |
| --- | --- | --- | --- |
| 1 | **A02 多页面与页面管理**（含拖排序、缩略图、跨页搜索、页级视口持久化） | 文件模型必须先定；否则组件库、版本历史、导出都要返工 | 建/切/改名/复制/删除/拖排序，切页恢复各自视口，缩略图与跨页搜索，撤销与保存重开；窗口截图 |
| 2 | **A03 Sections + A05 版本历史浏览与回滚** | 页面之下需要区块；版本回滚要能看到真实快照 | A05 已落地快照列表/预览/手动存版本/回滚；A03 基础链路（创建/命名/折叠/填充/Frame 入块/PNG 整块导出）已落地，专属视觉与嵌套规则仍待补 |
| 3 | **C03 矢量 + C04 布尔 + C05 蒙版** | 组件、图标、布尔都依赖矢量节点；这是对象模型地基 | C03 已落地钢笔、锚点/手柄、闭合/开放、锚点拖拽/插点/删点、同节点可编辑多轮廓、共享顶点（`vertexId`）、当前轮廓序号与整条轮廓删除、角点/平滑点切换、开放轮廓只描边、持久化与单图层导出；C04 已落地多对象（2+）Union/Subtract/Intersect/Exclude、同父级校验、按 z-order 的差集方向，并补齐 Divide / Flatten / Outline stroke、单步撤销/重做与保存重开导出；C05 已落地几何形状蒙版与 Alpha/亮度蒙版，画布/SVG/PNG/JPG 一致；下一刀补蒙版组、图像蒙版、羽化与完整 Vector Network |
| 4 | **D01–D06 外观 + F04 样式 + F05 变量** | 先有统一 paint/style/token，再做组件库，避免每个组件各写一套颜色 | 多填充/描边/效果/四角；样式与变量能绑定、能切 Mode |
| 5 | **E01 约束 + E02 Auto Layout** | 布局引擎要先于组件变体，否则组件尺寸规则无法闭合 | Frame 改尺寸子节点按约束响应；Auto Layout Hug/Fill/Fixed |
| 6 | **F01–F03 组件/变体/库** | 依赖矢量、样式、变量、布局四层 | 主组件/实例/变体/覆盖/本地库 |
| 7 | **G01–G05 原型** | 依赖组件、变量、转场；太早做会变成假连线 | 点击/悬停/定时 + 跳转/浮层 + Smart Animate + 本地播放 |
| 8 | **H01–H04 Dev Mode** | 依赖完整属性与组件映射 | Inspect/CSS/资源/本地 Code Connect |
| 9 | **A07 导入、PDF / 保存对话框 + K02–K05 融合** | 对象模型稳定后再扩格式，避免反复改序列化 | SVG/图片导入、PDF、保存目录、MCP 补全、本地插件 |
| 10 | **I01 评论 / K06 局域网 / K07–K10** | 最后做协作与高风险管理项 | 单独立项，不阻塞主线 |

### 3.1 第一刀：A02 多页面核心（2026-11-22 已落地）

**A02 多页面与页面管理**，只做这一条链路：

- 左栏 Pages 区：当前页高亮；新建、改名、复制、删除、切换。
- 每页独立根节点、背景、参考线；切页清空选区，画布显示对应页。
- 页操作进入撤销历史；删除最后一页禁用并说明原因。
- 保存 → 关窗 → 重开，页顺序/名称/内容/参考线一致。
- 不做页面模板、跨页组件、页面缩略图；这些等后续刀。
- UI 不新增第六个区域；只在现有左栏 Pages 区内做列表与一个“+”入口。

**验收记录（2026-11-22）**

- 数据：`Page{id,name,rootId,background,guides?}` 已有；新建页生成独立 `type='page'` 根节点，页名与根节点名同步；复制页深克隆整棵子树并重映射 id。
- 逻辑：页面增删改复制与切页进入 `pages` 历史条目；撤销/重做恢复页结构与选区，切页清空选区；只剩一页时删除被禁用并显示“至少保留一个页面”。
- 测试：`src/core/pages.test.ts` 5 条 + `src/state/editor.test.ts` 4 条页面链路，完整 14 个测试文件、72 条测试通过。
- 真实窗口：`shots/pages-first.png` 初始页列表；`pages-add.png` 新建“页面 2”空态；`pages-switch.png` 切回页面 1 后画布/图层恢复；`pages-rename-commit.png` 行内改名 `Home`；`pages-duplicate.png` 复制为“页面 1 副本”；`pages-delete.png` 删除副本并切回页面 1；`pages-last-menu-final.png` 最后一页删除禁用并显示“至少保留一个页面”；`pages-undo.png` / `pages-redo.png` 新建页撤销重做；`pages-save-add.png` / `pages-save-reopen.png` 保存重开仍是两页；`pages-compact.png` / `pages-wide.png` 最小与宽屏无溢出；`pages-final.png` 最终 EXE 三页状态。
- 交付指纹：`npm run gate` PASS（14 个测试文件、72 条测试；MCP selftest 通过）；EXE 3,215 KB，2026-11-22 19:58:34。
- 边界：拖排序、页面缩略图、跨页搜索、页级缩放/滚动记忆未做；不把 A02 写成“Figma 全量已完成”。（拖排序与页级视口记忆已在 3.2 补齐）

### 3.2 A02 第二批：拖排序与页级视口记忆（2026-11-22 已落地）

**这一批只补 A02 内的两条缺口，不另开面板：**

- 页面拖排序：在现有页行上 pointer 拖动，5px 阈值后才进入拖动态；按其余页行的中点计算目标索引，固定定位的 2px 主黄插入线标出落点；拖动页行淡到 45%，列表内滚动到上下边缘时自动滚；松手只调用一次 `editor.movePage()`，并抑制拖动后误触的一次点击。
- 键盘等价入口：页行聚焦后 `Alt+↑/↓` 上移/下移一页（越界不动）。
- 每页视口记忆：`EditorState.viewports` 按页 id 保存 `{x,y,scale}`；切页、撤销/重做跨页、删除页后切相邻页均优先恢复该页记录，没有记录才重新适配；平移、滚轮缩放、顶栏缩放、Shift+1 都会写回当前页。
- 撤销：页面排序作为 `kind:'pages'` 历史条目，记录排序前后文档、当前页与选区；排序不改变当前页。

**验收记录**

- 纯函数：`pages.test.ts` 新增“移动页面只改 pages 顺序，越界和原位返回 null”；`editor.test.ts` 新增拖排序撤销/重做、当前页不变、页级视口切换恢复、删除页后相邻页与撤销恢复被删页视口。
- 真实窗口：`shots/pages-drag-hold.png` 按住拖动显示插入线与源页行淡出；`pages-drag-top.png` 页面 3 拖到顶部；`pages-drag-bottom.png` 从非当前页把页面 1 拖到底部，松手后当前页仍是页面 3（验证点击抑制）；`pages-viewport-page1.png` 页面 1 空格拖平移；`pages-viewport-page2.png` 切到页面 2 后回到默认视口；`pages-viewport-back.png` 切回页面 1 恢复平移；`pages-final-drag.png` 最终 EXE 三页拖排序结果。
- 交付指纹：`npm run gate` PASS（14 个测试文件、76 条测试；MCP selftest 通过）；EXE 3,216 KB，2026-11-22 21:10:07。
- 边界（历史，已补）：11-22 时视口记忆只在本次会话内存中；11-23 已改为按工程写 `localStorage`，重开恢复，见 3.3。页面缩略图、跨页搜索亦已在 3.3 补齐。`Alt+↑/↓` 已接入，但虚拟桌面的 `PostMessage` 不能可靠合成 Alt 按下状态，未单独实拍；鼠标拖拽的顶部/底部落点已实拍。

### 3.3 A02 第三批：缩略图、跨页搜索、页级视口持久化（2026-11-23 已落地）

- 页缩略图：`drawPageThumbnail` 复用 `drawNode`，内容包围盒等比适配，34×22 CSS px @ DPR 2；当前页随 doc 重画，非当前页缓存；空页画淡“空”字。没有新面板。
- 跨页搜索：页头搜索按钮 → 左栏瞬态浮层；按页深度优先搜图层名与本地标注，标注命中显示命中位置附近的原文片段；显示图层名/父级路径或标注片段/页名，`↑/↓` 循环选择并自动滚动到可见，回车打开当前结果；点击结果切页 + 选中 + 页行焦点；`Esc` 与外部点击关闭，`Esc` 恢复搜索按钮焦点。
- 页级视口持久化：`project-ui.ts` 以 `groma:project-ui:v1:<projectId>` 存 `{pageId,viewports}`；打开工程/`--open` 读取，`EditorShell` 120ms 防抖 + `beforeunload` 写回；坏 JSON/坏视口值忽略。
- 自动保存守卫：`savedDocRef/savedProjectRef` 跳过“首次挂载只打开就保存”，修复无端多版本。

**验收**：搜索 4 条、界面记忆 2 条、`loadDoc` 恢复 1 条；16 文件 / 84 测试全绿。`thumb-base.png`、`thumb-live-rect.png`、`thumb-active-check.png` 证明缩略图实时；`search-open/query/select/crosspage/two-pages/click-first/esc.png` 覆盖搜索与焦点；`persist-page-before/reopen.png` 证明关窗重开回页面 3 且标尺位移保持。

**边界**：非当前页缩略图不后台实时刷新。视口记忆在 WebView `localStorage`，换机器/清数据会丢视图，不影响工程内容。不做页面模板/自定义封面。

### 3.4 A05 版本历史浏览与回滚（2026-11-23 已落地，未全量）

- 后端四个命令：list/create/load/restore；快照 `<工程>/snapshots/<ms>.json`，最多 20 份，恢复前先把当前 scene 快照，回滚可再回滚。恢复前前端先 `saveProject(...,false)` 把内存最新改动落盘，避免刚改完就恢复时丢未保存编辑。
- 手动存版本：`saveProject(..., false)` 只落 scene，不额外留快照，再 `createSnapshot` 一条；普通保存/自动保存仍默认 `snapshot_before=true`。
- 同内容去重：`groma_save_project` 读当前 `scene.json` 与待写文本，完全一致则跳过快照；恢复后自动保存、重复保存不会多版本。
- UI：820×620 上限响应式弹窗，左列表/右预览、多页切页、保存版本、二次确认恢复、`Esc`/背景关闭；1040×680 复验后预览标题/元信息不被画布覆盖。

**验收**：`version-topbar/open/confirm/restored.png` 覆盖入口、列表、预览、确认与 3 页→1 页回滚；`version-noop-open.png` 5→5；`version-manual-one.png` 手动存版本文件 9→10；`version-restore-no-dup.png` 恢复最新版 12→13；`version-restore-3pages-final.png` 恢复 3 页快照，页面 2/3 出现，13→14；`version-compact.png` 1040×680；`version-open-final.png` 打开工程 13→13；`version-final-restore.png` 在复制工程上完成最终 EXE 恢复，画布显示 6 图层设计；`version-final-modal.png` 打满 20 份快照的自检工程打开后仍 20→20。EXE 3,232 KB，2026-11-23 13:58:48。

**边界**：无命名版本/diff/分支合并；无自定义上下键与焦点陷阱；恢复不能 `Ctrl+Z`，只能再恢复留底；快照是整份 JSON，无压缩/增量；关闭窗口前 600ms 改动仍可能丢；正常自动保存与“只剩 tmp/bak”的崩溃恢复已验收，但还没做事务级 WAL 或“恢复 / 放弃恢复”二选一。

### 3.5 C02 形状与切片工具：直线 / 箭头 / 多边形 / 星形 / Slice（2026-11-24 已落地）

- 入口：顶栏在椭圆后依次新增斜线、箭头、多边形、星形、钢笔、切片图标；快捷键 `L` / `A` / `G` / `Y` / `P` / `K`。工具激活后画布显示行内预览，松手回到选择工具；1040 紧凑窗口隐藏工具分组竖线，保证 13 个入口完整且文件名不被挤没。
- 直线：`Tool` 增加 `line`；`addNode` 支持 `path`，写入 `pathData / pathW / pathH / strokes`；path 默认 `fills: []`，默认 `#221C00`、2px 尖角描边。
- 箭头：`src/core/arrow.ts` 生成线身 `pathData` 与填充三角头 `arrowHeadData`；头长随线长夹在 8–24，两翼计入包围盒；`SceneNode` 增加 `arrowHeadData`，`shapeKind:'arrow'`。画布用描边色填充三角头，SVG 同时输出线身 `<path>` 和三角头 `<path>`，改描边颜色/宽度同步生效。
- 多边形/星形：`src/core/shapes.ts` 生成闭合 `polygonPath(w,h,sides)` / `starPath(w,h,points,innerRatio)`；边数/角数夹在 3–12，星形内径 0.1–0.9、默认 0.38，第一个顶点固定在正上方。
- 数据：`SceneNode` 增加 `shapeKind / shapeSides / shapeInnerRatio`；`schema.ts` 校验范围与 `arrowHeadData` 非空；`pathData` 仍是最终渲染线身路径，参数化字段只用于改边数时重算。
- 创建：画布拖出包围盒后生成 5 边多边形 / 5 角星形，默认 `#D9D9D9` 填充、无描边、名称“多边形 N / 星形 N”；拖动宽或高 <3px 时兜底 120×120。箭头起止点 <3px 时兜底 120×60，名称“箭头 N”。
- Slice：`NodeType / Tool` 增加 `slice`；拖出的切片挂在最深画板，名称“切片 N”，`fills:[]`、`children:[]`、不裁剪，宽或高不足时兜底 160×120。画布仅显示青色虚线框、极淡青底与左上角“切片 N”标签，常态可见，导出时强制隐藏；不进入画板计数。
- 切片导出：`renderSliceRaster / Png / Jpg` 从页面根重绘并平移到切片零点后裁切，透明 PNG 保留透明、不透明与 JPG 先铺白底；`renderSliceSvg` 以切片尺寸为 `width/height` 与 `viewBox`，用独立 clipPath 裁切，切片节点自身不输出。普通画板/区块导出和缩略图也打 `exporting` 标记，避免虚线混入。
- 检查器：多边形/星形显示“形状”段（边数 / 角数 + 内径%），改值调用 `setShapeParams` 并按当前 W/H 重算，只进一条撤销；箭头的 `setShapeParams` 直接拒绝，避免把三角头改坏。
- 渲染：复用现有 path 渲染、命中、缩放与 SVG 导出，不新增第二套形状图元；箭头三角头跟随描边透明度与颜色。
- 测试：`line.test.ts` 4 条、`arrow.test.ts` 4 条、`shapes.test.ts` 4 条；`schema.test.ts` 14 条（含切片类型与非法几何）；`svg.test.ts` 8 条（两形状闭合路径、箭头双 path、切片裁切与居中文本锚点）；`editor.test.ts` 29 条（含切片落盘/无填充/撤销）；`doc.test.ts` 5 条（画板计数忽略根级切片）。
- C02 收口时 `npm run gate` PASS（23 个测试文件 / 135 条测试，MCP selftest 通过）；当时 EXE 3,281 KB，2026-11-24 20:57:07；前端 `index-CPsLA2Dx.css` 58.03 kB、`index-BTAErJ2y.js` 422.13 kB。当前全量见 3.13：25 文件 / 166 条。
- 真实 EXE：`shape-final.groma` 拖出五边形/五角星，改八边形/内径 55%，保存重开仍在；`arrow-final.groma` 拖出斜向与近水平两支箭头，`scene.json` 两支都挂 `frame-1`，各有 `arrowHeadData`、`fills:[]`、2px `#221C00` 描边，保存重开三角头与方向不变；`slice-final.groma` 中切片 `slice-mwuomxf8-1` 为 X443/Y182/527×497，保存重开恢复且画板计数仍为 1。
- UI：`shots/arrow-final-1440.png`（两支箭头与箭头检查器）、`arrow-reopen-1440.png`（重开）、`arrow-final-1280.png` / `arrow-1040.png`（紧凑窗口）；`shots/slice-reopen-1440.png`（展开图层、选中切片、青色虚线框、检查器）、`slice-export-dialog-1440.png`（切片 SVG 527×497）、`slice-compact-1040.png`（12 入口不重叠、文件名完整）、`slice-final-export-1440.png`（SVG 导出 Toast）。`shots/shapes-final-1440.png` / `shapes-final-1280.png` / `shapes-1040-inspector.png` 为多边形/星形三档。左栏 footer 实底、左右面板 `overflow:hidden`、页行与底栏“画板”只统计 Frame。
- 切片导出实测：PNG `切片 1@1x.png` 527×497 / 14,235 B；SVG `切片 1.svg` 1,278 B，`viewBox="0 0 527 497"`，Edge 渲染与 PNG 的卡片右缘、墨色圆、标题尾“oma”、副标题残段与横条一致；导出文件不含青色虚线或“切片 1”标签。
- 边界：直线/箭头都没有锚点编辑；箭头只做直线段 + 单色三角头，没有曲线箭头、端点样式、虚线端帽专属控件；多边形/星形无旋转角、圆角专属控件；三角形只能用多边形 3 边生成，没有独立工具；Slice 只支持单个矩形区域，尚未做批量切片网格、嵌套切片全部参与本页批量导出，1040×680 三栏下画布仍偏窄。

### 3.6 C03 钢笔/矢量路径一期（2026-11-24 已落地）

- 入口：顶栏在星形和切片之间加钢笔图标，`P` 快捷键；左栏图层图标与右栏类型 chip 统一为“钢笔”。画布底部提示：“单击放锚点 · 拖动出手柄 · `Enter` / 双击收尾 · 点首点闭合”。
- 几何：新增 `src/core/pen.ts`。`PenAnchor` 存世界坐标，`PathAnchor` 存节点局部坐标；相邻锚点任一有手柄时输出三次贝塞尔 `C`，否则 `L`；闭合路径补最后一段并加 `Z`。`penGeometry` 把锚点与 in/out 手柄一起计入包围盒，同时输出节点 `x/y/w/h`、`pathW/H`、局部锚点与 `closed`；少于 2 个锚点无效，闭合少于 3 个锚点时降级为开放路径。
- 数据：`SceneNode` 增加 `pathAnchors?: PathAnchor[]` 与 `pathClosed?: boolean`；`PathAnchor` 为 `{x,y,inX,inY,outX,outY}`，schema 校验至少 2 个锚点、六个字段均为有限数字、`pathClosed` 必须布尔。钢笔节点仍是 `type:'path'`，靠 `pathAnchors` 判定，旧路径节点不受影响。
- 创建：第一次点击确定父画板并开会话；之后每次点击加锚点，拖动生成对称手柄（out=指针点，in=锚点镜像）；点首锚点（≥3 个且屏幕距离 ≤8px）闭合。靠近最后锚点 420ms 内再次按下视为双击收尾；`Enter/Escape` 在捕获阶段收尾；切换工具自动收尾。收尾后新增节点、选中并切回移动工具。闭合路径默认 `#D9D9D9` 填充、无描边；开放路径不传填充，沿用 `#221C00` 2px 描边。
- 叠层：新增 `pen-overlay` SVG，品牌黄虚线预览、白底锚点方块、首锚点实心黄、灰手柄线与圆点；选中钢笔节点且当前工具为钢笔时也显示锚点。节点被缩放时按 `w/pathW`、`h/pathH` 映射锚点，避免缩放手柄后错位。
- 单图层导出：新增 `renderNodePng / renderNodeSvg`，选中任意非页面图层时以自身包围盒为零点导出；`ExportDialog` 不再把选中的钢笔/形状强制上溯到父画板。PNG 支持 1×/2×、透明背景，SVG 输出该图层自身 `viewBox`。画板/区块/切片继续走原专用导出。
- 顶栏回归：第 13 个工具入口曾把 1440 物理窗口（CSS viewport 946、DPR 1.5）的工程名压到工具条下。把紧凑规则从 `max-width:900px` 上移到 `max-width:1180px`，工具按钮 28→23、隐藏 `.tool-sep`、隐藏导入/版本文字、工程名 `min-width:0`；复测 `.topbar-left` 右界 294 = `.topbar-tools` 左界 294，工程名 x101–221 完整。
- 测试：新增 `pen.test.ts` 4 条（路径命令、包围盒含手柄、闭合降级、锚点映射）；`schema.test.ts` +1（接受钢笔锚点、拒绝非法手柄/残缺锚点，共 15）；`editor.test.ts` +1（闭合钢笔落盘/填充/描边/撤销，共 30）；`svg.test.ts` +1（单图层钢笔 SVG 零点与路径，共 9）。
- 完整 `npm run gate` PASS：24 个测试文件 / 142 条测试，MCP selftest 通过；EXE 3,283 KB，2026-11-24 21:42:32；前端 `index-CH1qqibQ.css` 58.40 kB、`index-DLuSIfC-.js` 430.08 kB。
- 真实 EXE：`pen-final.groma` 在 `桌面 1440` 内画一条 5 锚点闭合曲线和一条 4 锚点开放曲线，保存后 `scene.json` 为 `钢笔 1`（`pathClosed:true`、5 锚点、`#D9D9D9` 填充、无描边、377.33×427.38）与 `钢笔 2`（`pathClosed:false`、4 锚点、无填充、1 条 2px 墨色描边、296.47×369.63）；重开图层、锚点叠层与检查器全部恢复。
- 导出实测：选中 `钢笔 1` 后弹窗标题“图层 · 钢笔 1”、PNG 1× 377×427；`钢笔 1@1x.png` 白底位图、`钢笔 1.svg` 471 B、`viewBox="0 0 377.33 427.38"`，Edge headless 渲染与 PNG 轮廓一致；开放路径 `钢笔 2@1x.png` 为 296×370，线身只在开放段，无闭合填充。
- UI：`shots/pen-create-1440.png`（闭合+开放两条路径、选中钢笔、锚点/手柄叠层、检查器 5 锚点/闭合）、`pen-reopen-1440.png`（保存重开恢复）、`pen-reopen-1280.png` / `pen-reopen-1040.png`（紧凑窗口）、`pen-export-dialog-1440.png`（图层目标与 377×427）、`pen-export-png-1440.png`（PNG Toast）、`pen-export-open-1440.png`（开放路径导出）、`topbar-pen-probe2.png`（13 入口不与工程名重叠）。
- 一期当时边界：锚点只读展示，不能拖动改手柄、增删锚点或把路径拆成子路径；只做单条连续路径，分支/多路径矢量网络未做；钢笔默认填充/描边是固定值，未做成可记忆的工具样式；1040×680 下工程名会省略为“钢…”，三栏画布仍偏窄。锚点编辑已在 3.7 补齐。

### 3.7 C03 钢笔锚点编辑（2026-11-24 已落地）

- 几何命中：`nearestOnPenPath` 对直线段直接投影，对贝塞尔段按 32 段采样，返回最近段序号、参数 `t`、落点与屏幕距离；`pathAnchorsToWorld` 按节点 `w/pathW`、`h/pathH` 把局部锚点/手柄还原到世界坐标，缩放过的小路径也能正确命中。
- 在线段插点：`insertPenAnchor` 对贝塞尔段用 De Casteljau 在 `t` 处切分并同时改写相邻两端手柄，插点不改变原曲线形状；对直线段插入无手柄角点。少于 2 个锚点时 `removePenAnchor` 拒绝删除。
- 编辑器写入口：新增 `setPathAnchors(id, anchors, closed, silent)`。重算 `penGeometry`、节点包围盒和 `pathData`；`silent=true` 供拖动中连续更新，配合 `beginTransaction/endTransaction` 把一次拖拽合成一条撤销；插点/删点不静默，直接写一条历史。
- 画布交互：钢笔工具下选中单条钢笔时，指针距锚点 ≤7px 或手柄 ≤6px 即进入编辑；拖锚点会连同 in/out 手柄整体平移，拖 out/in 手柄默认保持对称，按住 `Alt` 只改单边；点击路径段 ≤6px 处插点并选中新锚点；`Delete/Backspace` 删除选中锚点，最少保留 2 个；`Escape` 只清锚点选择，不退出钢笔工具。
- 反馈：选中锚点加 `.pen-anchor.is-selected` 深色描边；画布底部提示改为“拖动锚点/手柄改形 · 点线段加点 · Delete 删锚点”；右栏说明同步。检查器锚点数与开放/闭合随编辑即时刷新。
- 测试：`pen.test.ts` 从 4 增至 7 条（线段命中/插点、贝塞尔切分/删点下限、缩放还原）；`editor.test.ts` 31 条（锚点编辑重算包围盒、单步撤销、静默拖拽事务合并）。
- 完整 `npm run gate` PASS：24 个测试文件 / 146 条测试，MCP selftest 通过；EXE 3,284 KB，2026-11-24 22:28:12；前端 `index-D--MXBsj.css` 58.48 kB、`index-C_v_y0DE.js` 436.22 kB。
- 真实 EXE：复制 `pen-final.groma` 为 `pen-edit.groma`，最大化到 1707×1019 工作区、缩放到 100%，选中 `钢笔 1` 后拖动第 3 个锚点，包围盒由 377.33×427.38 变为 473.33×438.75；拖手柄改形后点线段插点，锚点 5→6，按 `Delete` 回到 5；保存后 `scene.json` 仍为闭合 5 锚点，重开锚点叠层、检查器和改写后的 `pathData` 全部恢复。
- `Alt` 单边手柄实测：另复制 `pen-alt.groma`，按住 `Alt` 向右上拖第 3 锚点的 out 手柄，`out` 从 377.33,296.47 变为 431.33,264.47，`in` 保持 377.33,219.47 不动；`W` 由 377.33 变 431.33，保存重开保持。驱动脚本 `tools/cdp-pen-edit.mjs` / `cdp-pen-alt.mjs` 可复跑。
- UI：`shots/pen-edit-max.png`（最大化窗口下 5 锚点、选中锚点深色描边、检查器 473.33×438.75）、`shots/pen-edit-reopen-max.png`（保存重开）、`shots/pen-alt-max.png`（`Alt` 单边手柄后 W 431.33）。`tools/shot.ps1` 新增 `-Maximized`，用 `ShowWindow(hwnd, 3)` 铺满工作区后再截图，不再用 1440×900 小窗口验收。
- 边界：仍是单条连续路径，分支/多路径 Vector Network 未做；锚点最少 2 个，删到 2 后拒绝继续删除；手柄默认对称、`Alt` 单边是当前手感，尚未加“断开手柄”独立状态；插点按 32 段采样，极限放大时落点精度仍可能差一个采样步长；缩放后编辑把 `w/pathW` 重置为 1 的视觉跳动尚未专项压测。（多轮廓与角点/平滑切换已在 3.8 补齐）

### 3.8 C03 多轮廓复合路径 + 角点/平滑点（2026-11-24 已落地）

- 数据：`PathContour { anchors: PathAnchor[]; closed: boolean }`；`SceneNode.pathContours?: PathContour[]`。单轮廓仍只写旧 `pathAnchors/pathClosed`，多轮廓才写 `pathContours` 并把第一条镜像回旧字段；schema 校验 `pathContours` 非空、每条至少 2 个合法锚点、`closed` 为布尔，旧工程无字段照常加载。
- 几何：`penContoursGeometry` 让多条轮廓共享同一个包围盒原点，`pathData` 按每条轮廓拼一个 `M` 子路径，闭合轮廓带 `Z`；`nodePathContours` 优先读 `pathContours`，否则把旧 `pathAnchors` 包成单轮廓；`pathContoursToWorld` 逐条还原世界坐标。
- 写入口：统一为 `commitPathContours` / `setPathContours`；`setPathAnchors` 改为只替换第一条轮廓并保留其他轮廓，避免旧调用把分支吃掉。节点 `w/h`、`pathW/pathH`、`pathData` 每次重算，拖拽仍按一次事务合并撤销。
- 画布：锚点引用从单个索引升级为 `{ contour, index }`；命中、拖锚点/手柄、线段插点、`Delete` 删点、选中态都按具体轮廓工作；删到不足 2 个锚点时，若还有别的轮廓就整条移除并选中相邻轮廓。钢笔工具下选中一条钢笔后，`Alt`+点击空白向当前节点追加新轮廓；`Alt`+点已有锚点则以相同世界坐标起一条新分支轮廓，收尾后保持钢笔工具与节点选中。
- 填充与描边：Canvas 与 SVG 都按轮廓拆绘制，只有闭合轮廓参与填充，开放轮廓固定 `fill="none"`、只吃节点描边；追加开放分支时若节点原本没有描边，自动补 2px `#221C00` 实线，避免开放线不可见。
- 角点/平滑点：`togglePenAnchorType` 根据前后锚点连线生成共线等长手柄，开放端点只看唯一邻居，闭合轮廓首尾环绕；双击锚点即可切换，再双击还原角点。手柄长度取相邻距离较小值的 33%，只改局部锚点，不移动锚点本身。
- 反馈：右栏“钢笔路径”新增“轮廓 N 条”，锚点显示总数，路径状态可显示“1 闭合 / 1 开放”；说明补“双击锚点切角/平滑；Alt + 点锚点起分支，Alt + 点空白追加轮廓”。画布底部提示同步。
- 测试：`pen.test.ts` 10 条（多轮廓包围盒/双 `M`/缩放两轮廓、角点↔平滑手柄共线等长）；`editor.test.ts` 32 条（追加第二轮廓、更新首条保留分支）；`schema.test.ts` 15 条（合法/非法 `pathContours`）；`svg.test.ts` 10 条（新增多轮廓只填闭合、开放 `fill="none"`）。
- 完整 `npm run gate` PASS：24 个测试文件 / 151 条测试，MCP selftest 通过；EXE 3,286 KB，2026-11-24 23:23:55；前端 `index-D--MXBsj.css` 58.48 kB、`index-DRVSHOf4.js` 441.97 kB。
- 真实 EXE 多轮廓：复制 `pen-final.groma` 为 `pen-branch.groma`，最大化 1707×1019、100% 缩放，选中 `钢笔 1` 后 `Alt`+点击画出第二条 3 锚点开放轮廓；锚点 5→8、轮廓 1→2；拖第二轮廓首锚点、在线段插点 8→9、`Delete` 回 8，保存成功。`scene.json` 为 `pathContours` 2 条（第一条 5 锚点闭合、第二条 3 锚点开放），`pathAnchors` 仍镜像第一条 5 锚点，`pathData` 含 2 个 `M`；重开恢复 2 条/8 锚点/“1 闭合 / 1 开放”。
- 真实共点分支：另建 `pen-branch-stroke.groma`，在 `钢笔 1` 第一轮廓第 1 锚点 `Alt`+点起笔，再点两下落笔收尾；`pathContours` 2 条，第二条 3 锚点开放、首锚 `(96.26,65.45)` 与第一条首锚完全相同；节点自动补 2px `#221C00` 描边。重开仍为 2 条/8 锚点/1 闭合 1 开放，分支线可见。
- 真实导出：分支项目 `钢笔 1` PNG 1× 605×817（分支为黑色开放线，无隐式填充），SVG 766 B、两个 `<path>`；闭合轮廓 `fill="#D9D9D9"` + 2px 描边，开放轮廓 `fill="none"` + 2px 描边。旧的 `pen-branch` 工程没有重跑导出，`钢笔 1-2.svg` / `钢笔 1@1x-2.png` 仍是填充修正前版本，不能当成开放只描边的证据。
- 真实角点/平滑：复制 `pen-branch.groma` 为 `pen-anchor-type.groma`，双击第一轮廓第 2 锚点，手柄清零、`H` 668.05→641.10，保存重开仍为角点；再次双击还原平滑，手柄共线，`H` 回到 680.53，保存重开保持。驱动脚本 `tools/cdp-pen-branch.mjs` / `cdp-pen-type.mjs` 可复跑。
- UI：`shots/pen-branch-clean-max.png`（共点分支、闭合填充 + 开放黑线、右栏 2 条/8 锚点/1 闭合 1 开放）、`shots/pen-type-final2-max.png`（平滑点、两轮廓、开放轮廓只描边）、`pen-branch-stroke-svg-max.png` / `pen-branch-stroke-png-max.png`（导出）。
- 边界：本节的分支只是“相同坐标起笔”的两条独立轮廓，拖动起点会分开；共享顶点与整条轮廓删除已在 3.9 / 3.10 补齐。平滑手柄固定等长，未支持断开手柄独立调；工程重命名目前需要同步 `scene.json` 的 `name`，只改 `project.json` 顶栏不刷新。

### 3.9 C03 共享顶点（`vertexId` 最小内核）（2026-11-25 已落地）

- 数据：`PathAnchor` 与 `PenAnchor` 都增加可选 `vertexId?: string`；同一节点内 id 重复即共享顶点，旧工程无 id 仍按独立锚点，schema 只要求“存在时非空字符串”，允许重复。
- 几何：`penContoursGeometry`、`pathAnchorsToWorld`、`pathContoursToWorld`、插点/切角重建都保留 `vertexId`；新增 `syncSharedPenVertex(contours, source)` 把源锚点的 `x/y/in/out` 复制到所有同 id 锚点；新增 `removePenVertex(contours, source)` 从每条轮廓移除同 id 锚点，某条不足 2 锚点时整条移除，全部删空返回 `null`；`countSharedPenVertices` 统计跨轮廓引用的顶点数。
- 画布：普通落点与插点生成新 `v<base36>-<seq>`；`Alt`+点已有锚点起分支时复用该锚点 id，旧锚点无 id 时先静默补 id 再起分支；拖锚点/手柄先改目标，再同步所有同 id 锚点，整次拖拽仍是一条撤销；双击切角/平滑也同步所有共享点。
- 反馈：右栏在多轮廓时显示“当前轮廓 第 N / M 条”，有共享顶点时显示“共享顶点 N 个”；画布底部提示补 `Ctrl+Delete`。
- 测试：`pen.test.ts` 12 条（共享 id 同步、删除共享点、几何/世界坐标保留）、`schema.test.ts` 15 条（接受共享 id、拒绝空 id）、`editor.test.ts` 33 条（共享删除与布尔事务）；完整 `npm run gate` PASS：25 个测试文件 / 157 条，MCP selftest 通过；前端 `index-BE5AWfgH.css` 58.73 kB、`index-ByhmZPB3.js` 477.66 kB；EXE 3,296 KB，2026-11-25 07:50:38。
- 真实 EXE 共享拖动：复制 `pen-branch-stroke.groma` 为 `pen-vertex.groma`，`Alt` 点首锚起分支再落两笔，得到 3 轮廓 / 11 锚点（1 闭合 2 开放）；拖动共享首锚 +58/+36 后闭合轮廓与分支首锚由 `96.26,65.45` 同步到 `177.58,115.93`，独立第二轮廓首锚保持 `96.26,65.45`；`scene.json` 中两条轮廓首锚共享 `vertexId:"vmwvbs3cp-1"`；保存重开仍是 3/11、共享顶点 1。
- 真实 EXE 删共享点：复制为 `pen-vertex-del.groma`，选中重叠共享锚点按 `Delete`，锚点 11→9，三条轮廓变为 4 / 3 / 2 个，`scene.json` 同步；另复制 `pen-vertex-undo.groma` 做删除后 `Ctrl+Z`，锚点 9→11、共享顶点恢复 1，保存成功。
- 导出：`钢笔 1-3.svg` 849 B，闭合轮廓 `fill="#D9D9D9"`，开放轮廓 `fill="none"`、均 2px `#221C00`；`钢笔 1@1x-3.png` 605×817 / 28,924 B。
- UI：`shots/pen-vertex-after-max.png`（共享拖动后）、`shots/pen-vertex-final-max.png`（保存重开）、`pen-vertex-svg-max.png` / `pen-vertex-png-max.png`（导出）、`pen-vertex-delete-max.png`（删共享点后 9 锚点）、`pen-vertex-delete-undo-max.png`（撤销回 11 锚点）。
- 边界：这是最小共享顶点，不是完整 `VectorRegion / 区域填充 / 任意图边`；共享点只能同步坐标与手柄，没有跨轮廓的拓扑约束、自动闭合区域或图边遍历。

### 3.10 C03 当前轮廓与整条轮廓删除（2026-11-25 已落地）

- 选择桥：新增 `src/state/pen-selection.ts` 外部 store，`CanvasView` 同步当前锚点 `{nodeId, contour, index}`，`RightPanel` 用 `usePenAnchorSelection` 读取当前轮廓序号，不改场景数据、不产生历史。
- 删除轮廓：钢笔工具下按 `Ctrl/Cmd+Delete` 删除当前整条轮廓；只剩 1 条时拒绝，画布 Toast 2.6 秒提示“至少保留一条轮廓”；成功时 Toast“已删除整条轮廓”，删除动作走编辑器历史，`Ctrl+Z` 只恢复这一条。
- 真实 EXE：`pen-vertex.groma` 当前轮廓第 1/3 条，`Ctrl+Delete` 后 3 轮廓 / 11 锚点→2 轮廓 / 6 锚点；`Ctrl+Z` 恢复 3/11，保存状态“已保存”。
- UI：右栏多轮廓时显示“当前轮廓 第 N / M 条”，提示补“`Ctrl+Delete` 删除整条轮廓”；`shots/pen-vertex-after-max.png` 可见右栏序号与共享顶点数。
- 边界：`Delete` 仍只删一个锚点；`Ctrl+Delete` 只删当前选中轮廓，不能多选轮廓批量删；没有右键菜单/图层树入口。

### 3.11 C04 最小布尔 Union / Subtract（2026-11-25 已落地，3.12 扩展为四布尔）

- 依赖：新增 `polygon-clipping@0.15.7` 与 `src/polygon-clipping.d.ts`；`src/core/boolean.ts` 提供 `booleanEligibility` / `booleanPathNode`。
- 输入：正好 2 个唯一对象，支持 `rect`（圆角用近似弧）、`ellipse`（48 点）、`polygon/star`、闭合钢笔路径；贝塞尔固定 12 段 flatten；开放路径、箭头、文本、图片、带子图层对象拒绝；对象必须至少有一条闭合轮廓。
- 输出：结果为新 `path` 节点，`pathContours` 每个结果环一条闭合轮廓、`fillRule:"evenodd"`，复制首个对象的 fills/strokes/opacity，名称“并集 N / 差集 N”；不修改源对象。
- 历史：`editor.booleanSelected(op)` 用一条 `structure` 历史删除两个源对象并插入结果节点；一次 `Ctrl+Z` 恢复两个源对象，`Ctrl+Shift+Z` 恢复结果。
- 入口：TopBar 在选中 ≥2 对象时显示“并集/差集”；条件不满足时禁用，`title` 给出具体原因；成功 Toast“并集完成 / 差集完成 · 布尔结果已扁平化为折线”。
- 测试：新增 `boolean.test.ts` 3 条、`editor.test.ts` 1 条；完整 gate 25 文件 / 157 条通过，EXE 3,296 KB，2026-11-25 07:50:38。
- 真实 EXE Union：新建 `boolean-union.groma`，画两个重叠矩形，图层树点选 + Shift 多选；结果“并集 1”，1 轮廓 / 8 锚点 / 646×449 / `fillRule:evenodd`；一步撤销恢复两矩形，重做恢复结果；保存重开正常。
- 真实 EXE Subtract：`boolean-subtract.groma` 结果“差集 1”，1 轮廓 / 6 锚点 / 407×379，L 形正确；同样一步撤销/重做；导出 `并集 1.svg` 324 B、`差集 1.svg` 304 B，重开工程后导出仍成功。
- 失败态：`pen-final.groma` 选中两条钢笔（含开放路径），并集/差集均禁用，`title` 为“并集：需要至少一条闭合路径”“差集：需要至少一条闭合路径”；1280 窗口下可视文字“需两条闭合对象”与右侧缩放、导出控制不重叠；1040 最小窗口在 760px CSS 以下收起原因文字，按钮 `title` 保留原因，顶栏无溢出（viewport 679 / 工具条右界 451 / `overflow:0`）。
- UI：`shots/boolean-union-max.png`（并集与 Toast）、`boolean-subtract-max.png`（差集 L 形）、`boolean-union-svg-max.png` / `boolean-subtract-svg-max.png`（重开导出）；后续顶栏截图见 3.12。
- 本节为当时边界：不做 Intersect / Exclude / Divide / Outline / Flatten，不处理 3 个以上对象；差集 subject 取 `selectedIds[0]`，尚未按 z-order 归一；所有曲线固定 12 段 flatten。3.12 已补 Intersect/Exclude、同父级与 z-order 与 3+，3.13 已补 Divide/Outline/Flatten。

### 3.12 C04.2 四布尔、3+ 对象与 z-order、紧凑菜单（2026-11-25 已落地）

- 数据与算法：`BooleanOp` 扩为 `union | subtract | intersect | exclude`，`BOOLEAN_PREFIX` 固定输出“并集 / 差集 / 交集 / 排除 N”；`intersect` 用 `polygonClipping.intersection`、`exclude` 用 `polygonClipping.xor`，其余仍走同一 flatten + `polygon-clipping` 路径。
- 输入约束：至少 2 个唯一对象，必须同一父级，不得有子图层，至少一条闭合轮廓；跨 Frame/Group 布尔直接拒绝，不做隐式提升。
- z-order：源对象按父节点 `children` 顺序排序（数组前为底层、后为上层），`sourceIds` 与几何顺序都按 z-order；差集为“底层减其余对象并集”，不再依赖 `selectedIds[0]` 或点选先后。
- 多对象：`union` / `exclude` 直接 variadic，`subtract` 底层减其余并集，`intersect` 取全部对象交集；3+ 对象仍只产生一个结果节点和一条 `structure` 历史。
- 输出：结果仍是单个 `path` 节点，每条结果环一条闭合轮廓、`fillRule:"evenodd"`，复制底层对象的 fills/strokes/opacity；源对象删除 + 结果插入仍合成一条 `structure` 历史，单步撤销/重做。
- 入口（本节当时）：TopBar 选中 ≥2 时显示四按钮；宽屏 `.bool-wide` 四按钮文字，CSS `max-width:760px` 切到单个“布尔 ▾”按钮；3.13 已改为 7 动作、断点 1180。
- 测试：`boolean.test.ts` 6 条（并集、差集/内孔、交集/排除、反选 z-order、三对象折叠、失败原因），`editor.test.ts` 34 条；完整 gate 25 文件 / 161 条通过，MCP selftest 通过；前端 `index-DNnTPhXM.css` 59.63 kB、`index-B_OAYmV-.js` 479.39 kB；EXE 3,297 KB，2026-11-25 19:52:36。
- 真实 EXE Intersect：`boolean-four.groma` 结果“交集 1”，1 轮廓 / 4 锚点 / 154×295 / evenodd；导出 `交集 1.svg` 286 B。
- 真实 EXE Exclude：`boolean-exclude.groma` 结果“排除 1”，2 轮廓 / 6+6 锚点 / 646×449 / evenodd；导出 `排除 1.svg` 374 B，SVG 两个子路径且 `fill-rule="evenodd"`。
- 真实 EXE z-order：`差集方向验收`（目录 `boolean-zorder.groma`）反选两个矩形（先点“矩形 2”再 Shift“矩形 1”）执行差集，结果仍为底层 矩形1 减上层 矩形2 的 L 形，1 轮廓 / 6 锚点 / 407×379。
- 真实 EXE 紧凑菜单：`boolean-compact.groma`（由 `arrow-final.groma` 复制出的验收副本）在 1040×680 窗口、CSS viewport 679 下只显示“布尔 ▾”；打开菜单四操作均可用，点“并集”后生成“并集 1”（2 轮廓 / 54 锚点 / 520×480），Toast“并集完成 · 布尔结果已扁平化为折线”。
- 真实 EXE 三对象：`boolean-three.groma` 选中“黄色卡片 + 墨色圆 + 墨色横条”三个同父级对象，1040 紧凑菜单点并集生成“并集 1”，3 轮廓 / 102 锚点 / 580×480，三个源对象全部消失，仍有且仅有一条可撤销历史。
- UI：`shots/boolean-four-wide-max.png`（最大化 1707 CSS：四按钮 + 原因到 x1211，右侧导入/导出完整）、`boolean-four-wide-1280.png`（839 CSS：四按钮到 x601，右侧缩放完整，文件名“钢笔…”可见）、`boolean-compact-1040.png`（679 CSS：单“布尔 ▾”+ 四操作菜单）、`boolean-compact-union-1040.png`（菜单执行两对象并集）、`boolean-three-1040.png`（菜单执行三对象并集）；三档均 `overflow:0`，无按钮挤压。
- 边界：3+ 对象已支持；Divide、Outline、Flatten 由 3.13 补齐。同父级仍是限制，跨容器布尔需产品口径；曲线固定 12 段 flatten，结果不可继续编辑曲线。

### 3.13 C04.3 Divide / Flatten / Outline stroke（2026-11-25 已落地）

- 统一入口与数据：`VectorAction = BooleanOp | "divide" | "flatten" | "outline"`；`vectorActionEligibility` 先做同父级、无子图层、闭合轮廓、唯一对象校验，再按动作要求检查对象数；`vectorActionBuild(doc, ids, action, nextId)` 返回 `nodes / sourceIds / removeSourceIds / sourcePatches / parentId / replaceSources`。旧 `booleanPathNode` 保留为单结果兼容包装。
- Divide：按父级 `children` 的 z-order 对 2–8 个对象枚举全部非空子集（`mask = 1..(1<<n)-1`）；每个子集先求 `intersection`，再减去子集外所有对象的 `union`，得到互不重叠区域；每块复制该子集最高层对象的 fills/strokes/opacity，名称“分割 N”，源对象全部删除。空区域跳过；超过 8 个对象拒绝。
- Flatten：把所有源对象的闭合轮廓直接合并为一个 `path`，`fillRule:"nonzero"`，复制底层对象的 fills/strokes/opacity，名称“拍平 N”，源对象删除。重叠轮廓靠 nonzero 覆盖，SVG 同步写 `fill-rule="nonzero"`。
- Outline：对每条实线描边按 `width` 生成描边带：逐边四边形 + 每个凸角的 join 几何（miter 上限 4×half，超限回退 bevel；bevel 三角；round 16 边形），再逐块 union；结果只填充描边颜色/透明度、无描边，名称“描边 N”。每个源对象的每条实线 stroke 生成一个节点；源对象清空 `strokes`，若 `fills` 为空则删除源对象，否则保留填充。虚线、开放轮廓、零描边拒绝；至少 1 个对象即可执行。
- 历史：`editor.vectorSelected(action)` 支持一次插入多个结果节点与 `sourcePatches`，只产生一条 `structure` 历史；`replaceSources=true` 时结果插到最低源对象原索引前；Outline 插到最高源对象之后；`redoRemove=removeSourceIds`、`undoRemove=所有新节点 id`。`editor.booleanSelected(op)` 保留并委托给 `vectorSelected`。
- 稳健性：`nodeFromWorldRings` 过滤面积 `<=1e-6` 的退化环。圆角描边带被 `polygon-clipping` 留下零面积三角时不会成为第 3 条轮廓；描边验收因此稳定为 2 轮廓。
- UI：7 个矢量动作。宽屏（CSS >1180）显示四布尔 + “更多 ▾”（分割/拍平/描边）；窄屏（CSS ≤1180）只显示单个“矢量 ▾”，菜单七项按“布尔 / 分割 / 拍平 / 描边”分组并带分隔线；点遮罩、Esc、选中对象变化关闭；单对象也显示“矢量 ▾”，Outline 可用，Divide/Flatten 禁用并给原因。
- 测试：`boolean.test.ts` 9 条（含 Divide 三区域面积、Flatten 2 轮廓/nonzero、Outline 圆角描边 2 轮廓与源描边清理），`editor.test.ts` 36 条（含 Divide/Outline 一步撤销重做）；定向 45 条通过。完整 `npm run gate` PASS：25 文件 / 166 条，MCP selftest 通过；前端 `index-bURbZLJI.css` 59.82 kB、`index-CUR12QF0.js` 484.68 kB；EXE 3,299 KB，2026-11-25 20:26:05。
- 真实 EXE Divide：`vector-divide.groma`（`arrow-final.groma` 副本，矩形 2 改为与黄色卡片重叠）在最大化 1707 CSS 下选中“黄色卡片 + 墨色横条”，点“更多 ▾ → 分割”：3 个源对象变成“分割 1/2/3”三条闭合路径，全部选中，Toast“分割完成 · 已拆成独立区域路径”；导出“分割 1.svg”320×200 / 519 B，单轮廓、`fill-rule="evenodd"`。1040 窗口（679 CSS）从“矢量 ▾”七项菜单执行同一操作，同样得到 3 条结果。
- 真实 EXE Flatten：`vector-flatten.groma` 同两对象执行“拍平”：只剩“拍平 1”，2 轮廓 / 32 锚点 / 380×260 / `fillRule:nonzero`，源两对象消失；导出“拍平 1.svg”634 B，`fill-rule="nonzero"`、2 个子路径。
- 真实 EXE Outline：`vector-outline.groma` 单对象“黄色卡片”加 12px 红色 miter 描边，执行“描边”：新增“描边 1”，2 轮廓 / 104 锚点 / 332×212，填充 `#FF0000`、无描边；源卡片保留填充、`strokes` 清空；导出“描边 1.svg”1,723 B、2 个子路径。1040 窄屏单对象同样从“矢量 ▾”执行成功。
- UI：`shots/vector-divide-max.png`（1707 CSS：四布尔+更多、3 条分割结果）、`vector-divide-1040.png`（679 CSS：单“矢量 ▾”）、`vector-menu-compact-1040.png`（七项菜单完整）、`vector-menu-1440.png`（946 CSS：单“矢量 ▾”，文件名完整）、`vector-outline-max.png`、`vector-outline-1040.png`、`vector-flatten-max.png`；导出 Toast 见 `vector-divide-svg-max.png`、`vector-flatten-svg-max.png`、`vector-outline-svg-max.png`。
- 边界：Outline 是自研描边带近似，不是 clipper 级布尔；miter 4×half 上限、bevel 三角、round 16 边形；虚线直接拒绝。Flatten 产生的重叠轮廓依赖 nonzero 渲染，曲线仍按 12 段 flatten，结果不可继续编辑贝塞尔曲线。Divide 最多 8 个输入，跨父级不隐式提升。

### 3.14 C05 形状蒙版 + Alpha/亮度蒙版（2026-11-25 已落地）

- 数据：`SceneNode.isMask?: boolean` 与 `maskType?: 'geometry' | 'alpha' | 'luminance'`，缺省 `geometry`；`src/core/mask.ts` 提供 `maskEligibility`、`maskIndexForParent`、`maskForParent`、`maskTypeOf`、`pointInMask`。蒙版必须位于 `frame / section / group` 内，草稿层不能有子图层，必须是 `rect / ellipse / path` 且至少一条闭合轮廓；UI 启用时同父级只允许一个蒙版，且上方必须存在可裁切图层。`schema` 校验父级、类型、`maskType` 枚举与无子图层；删除上层后留下的惰性蒙版仍可保存/重开，不会让工程损坏。
- 语义：蒙版节点自身不绘制，只裁切同父级中位于其上方的兄弟；下方图层不受影响。隐藏蒙版不裁切；锁定蒙版仍裁切。多个轮廓按 `evenodd` 处理，保留路径内孔。轮廓蒙版只取几何；Alpha 蒙版读取蒙版图层的像素透明度；亮度蒙版按 `0.2126R + 0.7152G + 0.0722B` 乘以原 alpha 转成遮罩强度。
- 画布：`drawChildren` 统一处理同父级子图层；几何蒙版用世界坐标 rings 建 `Path2D`，`ctx.clip(path,"evenodd")` 后绘制上方兄弟。Alpha/亮度走 `drawPixelMaskedChildren`：把上方兄弟与蒙版分别画到同尺寸离屏 canvas，`destination-in` 合成后贴回主画布；离屏层继承当前变换与全局 alpha，嵌套容器、画板/区块/编组与编辑器根循环共用。若浏览器缺少离屏或 `getTransform`，退化为几何轮廓裁切，不中断绘制。
- 导出：SVG 几何蒙版用 `<defs><clipPath><path fill-rule="evenodd">` + `<g clip-path>`；Alpha/亮度输出 `<mask maskUnits="userSpaceOnUse" mask-type="alpha|luminance" style="mask-type:...">`，再用 `<g mask="url(#...)">` 包住上方兄弟。画板 PNG/JPG、切片 PNG/JPG、组合图层 PNG 都走同一套 canvas 蒙版裁剪。画板自身 `clipContent` 与蒙版裁剪可叠加。
- 命中：`walkHit` 在蒙版外跳过上方兄弟，避免点到看不见的区域；蒙版自身仍可通过图层树选中，空白蒙版区域也可在画布上点选。**Alpha/亮度命中仍按几何轮廓，不逐像素判定**，这是当前实现边界。
- UI：右栏“蒙版”分组提供“用作蒙版 / 取消蒙版”，禁用时显示具体原因；启用后出现“轮廓 / Alpha / 亮度”三段切换，默认轮廓，并显示“裁切上方 N 个图层”。图层行显示“蒙版”小标签。入口只在候选形状出现，不铺常驻面板。
- 历史：复用 `editor.applyPatch`，启用/取消/切换类型各一条 patch 历史；`Ctrl+Z` 一步恢复。
- 多画板可见区：根级画板加空间索引（`FRAME_INDEX_CELL=512`，单画板最多 64 格，超大画板进 oversized 列表，查询最多 4096 格，视口外扩 48 屏幕像素）。每帧只取视口覆盖网格里的画板候选，再按原 z-order 绘制；索引按画板位置/尺寸/旋转/显隐生成轻量签名，拖动或缩放后自动失效重建。少于 24 个根节点、或根上有蒙版时退回原来的完整 `drawChildren`。600 画板 × 8 子节点、1420×880 视口：30 次平均 **0.14ms**，只绘制 **57 / 5,399** 个节点。
- 测试：`src/core/mask.test.ts` 5 条（资格与唯一性、矩形/椭圆点包含、命中过滤、几何 SVG clipPath、Alpha/亮度 SVG mask）；`schema.test.ts` 16 条（含非法 `maskType`、蒙版父级/类型、惰性/重复蒙版可保存）；`render.bench.test.ts` 2 条（5000 节点 + 600 画板索引/失效）。完整 `npm run gate` PASS，26 文件 / 173 条通过，MCP selftest 通过；CSS `index-BCHVFPQA.css` 60.20 kB、JS `index-kmMm65-c.js` 493.41 kB；EXE 3,301 KB，2026-11-26 07:34:37。
- 真实 EXE：`mask-demo.groma` 用椭圆几何蒙版裁切“蓝色大图层 + 蒙版内文字”；最大化截图见 `shots/mask-final-max.png`，1440 见 `mask-1440.png`，1040 见 `mask-1040.png`。启用后图层显示“蒙版”，右栏提示“裁切上方 2 个图层”；`Ctrl+Z` 恢复未蒙版，重做恢复蒙版。`alpha-demo.groma` 把同一蒙版改为 Alpha，右栏“Alpha”点亮，椭圆内蓝色大图层从实心渐变到透明、蒙版内文字同步淡出，截图 `shots/alpha-final-max.png`；PNG `桌面 1440@1x-3.png` 50,442 B，SVG `桌面 1440-3.svg` 1,421 B（`mask-type="alpha"`），Chromium 渲染与 PNG 一致。`luma-demo.groma` 把蒙版改成黑→白渐变并切到“亮度”，蓝色图层左淡右实，截图 `shots/luma-final-max.png`；PNG 113,855 B，SVG 1,372 B（`mask-type="luminance"`），Chromium 渲染与 PNG 一致。
- 真实导出：几何画板 SVG `桌面 1440.svg` 1,713 B，含 `groma-mask-1` clipPath 与 `fill-rule="evenodd"`，浏览器渲染为椭圆窗口；PNG `桌面 1440@1x-2.png` 1,440×900，画面与 SVG 一致（修复了首版 PNG 导出未走蒙版路径的问题）。
- 边界：不做蒙版组、多个蒙版串联、羽化/扩展、跨父级提升；文本/图片不能直接作为蒙版。复制图层可能带出第二个 `isMask`，渲染只取最上面一个可见蒙版，其余蒙版节点不绘制。Alpha/亮度使用整窗离屏 canvas，多个大蒙版会放大内存与合成成本，后续应按可视包围盒裁小。命中仍是几何。空间索引只作用于根级画板，非裁剪容器若子图层大量越界，仍以画板自身外接框参与候选，边界待补。

### 3.15 C06.2 图片裁剪 + 剪贴板粘贴（2026-11-26 已落地）

- 数据：`SceneNode.imageCrop?: { x, y, w, h }` 存归一化源图区域（0–1），缺省整张图，旧工程不带此字段直接按全图渲染。`src/core/image.ts` 提供 `FULL_IMAGE_CROP`、`MIN_IMAGE_CROP=0.02`、`normalizeImageCrop`（非法/NaN 回全图、越界收拢、最小 2%、round 6 位）、`imageCropOf`、`isFullImageCrop`、`imageSourceRect`、`cropPercent`。`schema` 校验四项有限、`x/y>=0`、`w/h>0`、`x+w<=1.0001`、`y+h<=1.0001`。
- 画布：普通状态 `drawImage(image, sx, sy, sw, sh, x, y, w, h)` 只画裁剪区域；裁剪模式由 `DrawOptions.cropPreviewId` 让该图片临时按 `FULL_IMAGE_CROP` 画整张源图，框外压暗、框内保持原色。`CanvasView` 把 `cropId` 作为渲染依赖。裁剪只改源图可见区域，不移动/缩放节点；替换图片会重置裁剪。
- SVG：不用嵌套 `<svg viewBox>`（Chromium 会退化成整张源图）；当前方案是 `<clipPath>` 裁节点矩形（含圆角）+ 图层绘制放大后的整图（`drawW=node.w/crop.w`、`drawH=node.h/crop.h`、`x=nodeX-crop.x*drawW`、`y=nodeY-crop.y*drawH`）+ `clip-path`。真实 Chromium 渲染与 PNG 一致。
- 交互：双击图片或选中后 `Enter` 进入裁剪；Esc 退出。四角 8px 命中收放，框内拖动平移，最小保留 2%；拖动用 transaction 合成一条撤销；`Ctrl+Z` 回退。检查器提供“裁剪图片/退出裁剪”“恢复原比例”“替换图片”“重置裁剪”，并显示“可见 59% × 39%”。
- 粘贴：全局 `paste` 读 `clipboardData` 里的第一个 `image/*` 文件，非输入框焦点时拦截；调用 `importImageAsset(projectId, file)` 写进 `<工程>/assets`，再用 `editor.insertImage(asset)` 插到当前画板并选中；Toast 显示文件名与原始尺寸。工程未保存、剪贴板不是位图时给出明确提示，不静默失败。
- 测试：新增 `src/core/image.test.ts` 4 条（缺省全图、越界收拢、源像素矩形、节点裁剪归一化）；`schema.test.ts` 17 条（含 `imageCrop` 越界与文本 `letterSpacing`）；`svg.test.ts` 11 条（含裁剪 `clipPath`/放大 image 与 `letter-spacing`）。完整 `npm run gate` PASS，27 文件 / 179 条，MCP selftest 通过；CSS `index-DpScZLvd.css` 60.35 kB、JS `index-GnaOjMl4.js` 501.17 kB；EXE 3,301 KB，2026-11-26 13:29:18。
- 真实 EXE 裁剪：`image-crop.groma` 源图 `assets/lake.jpg` 1881×1254 / 3,640,836 B，节点 1200×600，初值 `{x:.2,y:.18,w:.72,h:.55}`；拖右下角到 59%×39%，`Ctrl+Z` 从 46%×22% 回 59%×39%，Esc 后按钮恢复“裁剪图片”、覆盖层消失。持久化 `{x:.2,y:.18,w:.5915,h:.3864}`；截图 `shots/image-crop-max.png` 可见框外整图压暗（左侧帐篷、右侧小船），框内裁剪区。PNG `桌面 1440@1x-2.png` 1,474,137 B，SVG `桌面 1440-2.svg` 4,855,607 B，均无框外内容，Chromium 渲染与 PNG 一致。
- 真实 EXE 粘贴：`粘贴图片验收.groma` 用页面内 canvas 生成 480×320 PNG 并合成 `ClipboardEvent` 投递，Toast“已粘贴图片 · paste-test.png · 480 × 320”，图层树出现图片行并选中；保存后 `scene.json` 增加 `asset-mwx451tc-1` 与 `image-mwx451td-1`（480×290 起点、480×320），`assets/paste-test.png` 147,882 B。截图 `shots/paste-image-max.png`。
- 边界：图片裁剪命中仍按节点矩形，不按像素；旋转图片的裁剪覆盖层未按旋转处理（渲染本身也未处理旋转）；未做图片填充到形状、裁剪焦点/焦点定位、孤儿资产清理。1040 紧凑窗口的 `适应画板` 仍会停在 7%，是既有适配问题，与本轮功能无关。

### 3.16 C07.1 文本字距（2026-11-26 已落地）

- 数据：`SceneNode.letterSpacing?: number`，单位 px，正负均可，`schema` 限制 `|value| <= 200`；0 时存 `undefined`，旧工程兼容。
- 渲染：Canvas 在绘制文本前设置 `ctx.letterSpacing = "${n}px"`，画布与 PNG/JPG 同步；SVG 文本节点输出 `letter-spacing="n"`，Chromium 与画布一致。
- UI：右栏字号/字重/字距改为三列 `.field-grid.is-triple`；字距字段可直接填、Enter 提交、Esc 还原；拖动文本仍按节点矩形命中。
- 真实 EXE：`文字样式验收.groma` 选中“标题”，字距从 0 改成 6，画布标题字距拉开；保存后 `scene.json` 的 `text-1.letterSpacing` 落盘为 6，重开仍显示 6；导出 `exports/标题.svg` 含 `font-size="96" font-weight="700" letter-spacing="6"`。截图 `shots/text-spacing-max.png`、`text-spacing-reload.png`、`text-spacing-export.png`。
- 测试：`svg.test.ts` 居中文本用例断言 `letter-spacing="2"`；`schema.test.ts` 允许 -2、拒绝 201。全量 gate 27 文件 / 179 条通过。
- 边界：只做整段字距，不做富文本片段字距、字偶距（kerning）覆盖、路径文字与段落/列表。

### 3.17 C06.3 形状图片填充 + 粘贴成填充（2026-11-26 已落地）

- 数据：`SceneNode.imageFill?: { assetId, mode: 'fill' | 'fit', focusX, focusY, opacity }`，只允许 `rect / ellipse / path`；存在时优先于 `fills`，缺省/非法时退回纯色或渐变。`schema` 校验资产存在、模式枚举、焦点 0–1、透明度 0–1；旧工程无此字段直接按原填充渲染。
- 计算：`src/core/imageFill.ts` 的 `imageFillBox` 按原图/形状比例算目标框；`fill` 取 cover（`max` 缩放，按焦点保留溢出区域），`fit` 取 contain（`min` 缩放，按焦点留白）。焦点越界收拢到 0–1，零尺寸图不产生 NaN。
- 画布：矩形按圆角裁剪、椭圆按椭圆裁剪、钢笔按 `Path2D` 与 `fillRule` 裁剪，再 `drawImage`；图片未加载时先 `requestImageAsset` 并回退原填充。路径的图片在局部源坐标绘制，再套用节点自身的平移/缩放。
- SVG：矩形/椭圆输出 `<clipPath>` + `<image>`；钢笔路径把 clipPath 与 image 放进同一 `translate/scale` 组；均使用 `groma-image-fill-N`、`preserveAspectRatio="none"`，不依赖 `<pattern>`。描边仍单独输出，图片填充不吞描边。
- UI：右栏填充区新增“图片填充”块：选择/换图、移除、工程资产缩略图选择器、导入图片、铺满/适应切换、焦点 X/Y。选中单一形状时 `Ctrl+V` 直接写入 `imageFill`，Toast 改为“已填充形状”；未选中形状仍按图片节点插入。图片填充块明确写“图片填充优先于纯色/渐变；移除后恢复”。
- 测试：新增 `src/core/imageFill.test.ts` 4 条（cover 焦点、contain、竖框、零尺寸/越界）；`schema.test.ts` 19 条含图片填充资产/模式；`svg.test.ts` 13 条含图片填充 clipPath/image。全量 `npm test`：28 文件 / 187 条通过；`tsc --noEmit` 与 Vite build 通过。
- 真实 EXE：`粘贴图片验收.groma` 的“黄色卡片”320×200，资产 `paste-test.png` 480×320；选择后点“选择图片”，应用铺满并把焦点 X 改到 25，画布即时显示图片，右栏“铺满”点亮、焦点 25/50；保存后 `scene.json` 落 `imageFill: {assetId:"asset-mwx451tc-1", mode:"fill", focusX:0.25, focusY:0.5, opacity:1}`；截图 `shots/image-fill-max.png`。
- 真实 SVG：导出“黄色卡片.svg”197,695 B，含 `groma-image-fill-1` clipPath 与 `<image x="0" y="-6.67" width="320" height="213.33" ...>`，焦点/cover 计算与 PNG 一致；导出 Toast 截图 `shots/image-fill-export.png`。
- 边界：帧/区块/文本/图片节点不能设 `imageFill`；每节点只支持一张图片填充，不做多层图片叠加、图案平铺、图片蒙版；图片节点自身的裁剪焦点仍未做。

### 3.18 C07.2 段落间距 + 列表 + 字体族建议（2026-11-26 已落地）

- 数据：`SceneNode.paragraphSpacing?: number`（px，0–200）与 `listStyle?: 'none' | 'bullet' | 'number'`；`schema` 校验范围与枚举，旧工程缺省无段距/无列表。
- 渲染：文本按 `\n` 分行；`bullet` 在每行前加 `•  `，`number` 加 `${i+1}.  `；行距 = `fontSize*lineHeight + paragraphSpacing`。Canvas 与 SVG 共用同一规则，SVG 每个后续 `tspan` 的 `dy` 是累计行距。字距、字体、字重、斜体与填充仍照常叠加。
- UI：文本区新增一行三段：`• 列表`、`1. 列表`、`段距`；列表按钮可相互切换、再点关闭。字体族输入框挂 `groma-font-options` datalist，提供 Segoe UI / 微软雅黑 / 苹方 / 思源黑体 / 霞鹜文楷 / Arial / Georgia / Consolas 等常用族，仍允许手输任意 CSS family。
- 测试：`svg.test.ts` 新增数字列表用例，断言 `1.  第一行`、`2.  第二行` 与 `dy="33.4"`；`schema.test.ts` 接受 12px 段距与 number，拒绝非法 `listStyle`。全量 28 文件 / 187 条通过。
- 真实 EXE：`文本列表验收.groma` 标题 3 行、56px、行高 1.4，文本框 1160×420；点“• 列表”、段距 14，画布显示 3 条项目符号且行间拉开；保存后 `scene.json` 的 `listStyle="bullet"`、`paragraphSpacing=14`；截图 `shots/text-list-max.png`。导出 `exports/标题-3.svg` 为 1160×420，三个 `tspan` 分别为 `•  设计稿交付`、`•  组件状态补齐`、`•  导出一致性检查`，后两行 `dy="92.4"`（78.4 行高 + 14 段距）。
- 边界：列表是整个文本块的逐行前缀，不做悬挂缩进、多级列表、列表内富文本；居中/右对齐时标记随整行对齐；不换行自动折行，超长行仍靠文本框裁剪。富文本片段样式与路径文字未做。

### 3.19 D03.1 多投影 + 整层模糊（2026-11-26 已落地）

- 数据：`SceneNode.effects?: Effect[]`，单节点最多 12 条；`drop-shadow` 存 `x/y/blur/color/opacity/visible`，`layer-blur` 存 `blur/visible`。`schema` 校验类型、模糊 0–1000、透明度 0–1、`visible` 布尔；旧工程无字段视为无效果。
- Canvas：有可见效果的节点先画到离屏层，再按 alpha 出投影。每条投影复制节点层、用 `source-in` 填成投影色，按偏移/模糊画回主画布；整层模糊最后用 `ctx.filter: blur()` 合成。离屏像素密度跟主画布（DPR / 导出倍率），并用 `effectsLayer` 抑制画板名等编辑标签。投影/模糊不进入命中、尺寸和图层树。
- SVG：同一批效果输出 `<filter>`，`feDropShadow` 逐条投影，`feGaussianBlur` 做整层模糊，最后 `feMerge` 把每条投影与正文叠回去；filter 区域放到节点包围盒的 -100%～300%，避免大偏移被硬切。
- UI：右栏新增“效果”分组，可“＋ 投影”“＋ 模糊”，每条效果显示/隐藏、移除；投影编辑 X/Y/模糊/颜色/透明度，模糊编辑半径。效果分组挂在画板、矩形/椭圆/钢笔/文本/区块、图片、分组检查器，切片与页面不显示。
- 测试：新增 `src/core/effects.test.ts` 3 条（可见性、外扩、滤镜与投影色）；`schema.test.ts` 增加效果合法/非法（20 条）；`svg.test.ts` 增加 filter 输出（14 条）。全量 29 文件 / 192 条通过，`tsc --noEmit` 与 Vite build 通过。
- 真实 EXE：`效果验收.groma` 的“黄色卡片”320×200，投影 `y=14`、`blur=22`、`#221C00` 50%，整层模糊 3；画布出现柔和边缘与下投影，右栏两条效果卡和值一致，保存重开保留 `scene.json.effects`；性能改动后回归图 `shots/effects-after-perf.png`。
- 真实 SVG：画板导出 `exports/桌面 1440.svg` 1,601 B，含 `<filter id="groma-effect-1">`、`<feDropShadow dx="0" dy="14" stdDeviation="11" flood-color="#221C00" flood-opacity="0.5">` 与 `feGaussianBlur`；Chromium 渲染 `shots/effects-frame-svg-render.png` 与画布一致。同画板 PNG `exports/桌面 1440@1x.png` 76,288 B 也保留投影与模糊。单图层导出 `黄色卡片.svg` 763 B 同样带 filter，但画布尺寸仍按图层 320×200，落在图层外的投影会被裁掉；要完整投影应导出画板/区块。
- 边界：只做投影与整层模糊，不做内阴影、背景模糊、投影扩展（spread）、多层组混合和效果样式；离屏层在超大节点上会限制到 4096px 内（按需降采样），不影响常规画板。

### 3.20 B02.1 Shift+2 选中适配（2026-11-26 已落地）

- 入口：`Shift+1` 全部适配，`Shift+2` 选中适配；顶栏适配按钮有选中时走选区，无选中走画板。两者都复用 `animateViewportTo` 的 180ms 缓出，拖动/滚轮仍即时。
- 计算：`editor.fitSelection()` 取 `selectionBounds`，再用同一 `fitRect` 算目标视口；无选中、边界为空或宽高为 0 时回退 `fitAll()`，不会留下空视口。适配只改视口，不动文档、不进撤销。
- 真实 EXE：`效果验收.groma` 选中“黄色卡片”按 `Shift+2`，视口从 71% 到 321%，卡片完整落在画布中心区域。
- 边界：目前只按未旋转的世界包围盒适配，旋转节点按 AABB；没有 Figma 的触控板双指缩放/旋转手势。

### 3.21 P01 百画板总览不卡（2026-11-26 已落地）

- 问题：200 画板 × 50 子节点，10% 总览滚轮每步 90ms、rAF p95 56.3ms；画板越多越卡。
- 改法：滚轮期间只缩放内容区位图，停手 180ms 再提交 viewport 并做真实重绘；`scale < 0.5` 跳过 <4px 叶子，`scale ≤ 0.3` 跳过画板阴影/名称；低倍与可见画板 >32 的 ≤50% 场景每块根画板走 5% 档位缩略图缓存（64MB 封顶），缓存键含画板 id/档位/DPR，每张记子树对象引用，编辑一块只重建一块；首次总览每帧最多 6 张且 12ms 截止，CanvasView 续帧补齐；左栏行 `memo`、计数按 doc memo、`content-visibility:auto`。
- 真实 EXE：200 画板 10% 宽 40 步滚轮 rAF p95 **0.8ms** / max 3.4ms；600 画板 7% 宽 30 步 p95 **8.0ms** / max 9.0ms；600 画板平移 p95 **1.9ms** / max 21.4ms（一次尖峰，p50 0.9ms）。截图 `shots/perf-200-verified.png`、`shots/perf-600-verified.png`。
- 边界：位图缓存用于低倍与可见画板 >32 的 ≤50% 密集场景；缩略图不反映总览倍率下对子图层的即时编辑，停手后只重建被改的那块；缩放百分比在停手后才更新。

### 3.21.1 P01 百画板编辑不再整批重建（2026-11-26 已落地）

- 旧问题：文档一变，下一次停手总览清空 64MB 缓存重做全部小图；600 画板拖一块，松手重建 600 张、rAF p95 114.4ms；200 画板 p95 77.1ms。
- 改法：缓存从按画板对象改成稳定 id 键，每张记录整棵子树对象引用；命中时逐层比对引用，只有改动画板/子对象不匹配才重建。图片资产异步加载才整批失效。首次总览 6 张/帧补齐，手势中不建图。
- 真实 EXE A/B：200 画板重建 200 张 → **1 张**，p95 **77.1ms → 6.4ms**；600 画板重建 600 张 → **1 张**，p95 **114.4ms → 11.3ms**；两者长帧都从 1 个降到 0。600 冷启动首次 `Shift+1` 600 张在 2.6s 内补齐，p50 12.2ms / p95 23.0ms / max 29.7ms，无 >32ms 长帧。
- 边界：单块重建仍 6–14ms，未搬 Worker；600 图补齐期间约 43fps，不是 60fps。

### 3.21.2 引擎第二刀：选中层、中倍画板小图与建图预算（2026-11-27 已落地）

- 选中层：主画布 `selection:false`，新 `.canvas-selection` 只重绘黄框/手柄；空选中时覆盖层 `display:none`。选中一次不再重画整张场景。
- 中倍画板：`OVERVIEW_BITMAP_SCALE` 0.2→0.5；可见根画板 >32 且 ≤50% 时整块贴小图，命中后只补 1px 边框与画板名；旋转/带效果画板仍走矢量。
- 建图预算：每帧最多 6 张，12ms deadline 超时即停，余下交给 `overviewPending` 下一帧续；拖动/缩放中不建图。
- 真实 EXE：200 冷启动 `Shift+1` 全部 200 张，p95 8.0ms / max 11.4ms；600 冷启动 7% 全部 600 张，p95 20.8ms / max 25.4ms，0 个 >32ms；600 拖一块只重建 1 张，p95 7.7ms；200 拖一块 p95 3.7ms；600 从 7% 到 32% 建 50 张，p95 3.3ms；32% 选中一次 p95 1.0ms、0 张新画布。
- 截图 `shots/engine-200-fit.png`、`shots/engine-600-fit-final.png`、`shots/engine-600-drag-final.png`、`shots/engine-200-drag-final.png`、`shots/engine-600-medium-final.png`、`shots/engine-600-drag-medium-final.png`。
- 边界：中倍贴图不含投影/效果/旋转；拖动时文档在变，场景仍整场重画；600 首次补齐约 2.6s。

### 3.22 D01 多填充 + E01 约束 + F04 样式（2026-11-27 已落地）

- D01：`Paint.visible`；`fills` 数组约定顶层→底层，渲染反向铺；`MAX_FILLS=16`。新增 `src/core/fills.ts`（增删改移/显隐/汇总），Canvas `paintFillStack` 逐层 `save/restore` 并乘 `globalAlpha`，SVG `paintStack` 逐层输出，描边单独补透明填充形状。右栏 `FillEditor` 顶部“填充 · N 层”“添加填充”，每行色块/类型/色标数/显隐/删除，选中层保留原详细编辑与上下移动。修正矩形/椭圆/画板/区块渐变坐标：改按节点屏幕原点 + 缩放创建渐变，避免渐变落在画布原点导致整块取末色（`shots/figma33-gradient.png`）。
- E01：新增 `src/core/constraints.ts`；`patchNode` 在 frame/section 尺寸变化时调用 `applyConstraintsOnResize` 递归子层；`changedDescendants` 把子层变化写进 `PatchItem[]`，`beginTransaction` 快照整棵子树，画布缩放父画板也能一步撤销。右栏 `ConstraintsSection` 两枚下拉，仅父级为 Frame 时显示。
- F04：`StyleKind = fill | stroke | effect | text`；`GromaDoc.styles` + `SceneNode.styleRefs`；`src/core/styles.ts` 负责取/套/比对/偏离类型；编辑器 `createStyle/applyStyle/updateStyle/detachStyle/deleteStyle/renameStyle`，`HistoryEntry.doc` 保存前后整文档，样式增删改可回滚。右栏 `StylesSection` 按节点适用类型列行，支持绑定、存为样式、同步到样式、解除、删除，显示“已绑定 · N 个图层 / 已偏离样式”。
- 真实验收工程 `C:\Users\ASUS\Documents\Groma\Figma33.groma`：1200×760 画板，三张 300×220 卡片（多填充渐变卡、两张共用 `品牌蓝紫` 填充样式卡），选中样式卡 A 后右栏显示 2 层填充、样式绑定 2 图层、约束左右/上下拉伸。截图 `shots/figma33-final.png`（填充栈）、`shots/figma33-final-inspector.png`（样式 + 约束）、`shots/figma33-gradient.png`（渐变修正）。
- 测试：新增 `fills.test.ts` 3、`constraints.test.ts` 3、`styles.test.ts` 2；`schema.test.ts` +3、`svg.test.ts` +1、`editor.test.ts` +3；该刀完成时全量 **37 文件 / 228 tests** 通过。MCP 0.3.2 当时支持 `fills` / `constraints` 写入，selftest `frames=8 · snapshots=8` 通过。
- 边界：D01 图片填充存在时颜色层不绘制；E01 仅 frame/section 子层递归，Group 内子层不跟随；F04 为手动同步语义，无 Grid 样式与重命名 UI。

### 3.23 引擎第三刀：空闲回调预热 600 画板（2026-11-27 已落地）

- `DrawOptions` 新增 `overviewBudget / overviewDeadlineMs / idleOverview`；首帧仍 6 张 / 12ms，空闲回调每片 24 张 / 26ms（`timeout=160`，无 `requestIdleCallback` 回退 rAF），cleanup 同时取消 rAF 与 idle callback。
- 真实 EXE 600 画板 `Shift+1` 冷启动：`created=600`，500ms 内 150 张，rAF `p50 0ms / p95 0.2–0.4ms / max 30.9ms`，`>16ms` 1 个、`>32ms` 0 个，`TaskDuration 711.1ms`。旧第二刀同场景为 500ms 84 张、p95 20.8ms / max 25.4ms。
- 截图 `shots/engine-600-fit-idle-final.png`。边界：建图仍占主线程空闲片，未搬 Worker/磁盘缓存；600 张在 4.2s 窗口内补齐，不是瞬时。

### 3.24 超越 Figma 的第一刀：HTML / 令牌 / 图层 CSS / 版本 diff（2026-11-27 已落地）

- HTML：`ExportFormat` 增加 `html`；新增 `src/render/html.ts` 的 `renderFrameHtml / renderNodeHtml`。画板/区块走 `renderFrameHtml`，任意图层走 `renderNodeHtml`；文字输出为可选中 `<div>`，矩形/椭圆/画板用 CSS 渐变 + 圆角 + 溢出裁剪，钢笔路径复用 `renderNodeSvg` 内联，图片节点/形状图片填充用 `data URL` 内嵌；绝对坐标按画板原点归零，隐藏图层不输出。后端 `groma_export_file` 接受 `html` 并写 UTF-8 文本，导出弹窗第四格式去掉倍率、保留透明背景。
- HTML 验收：真实 EXE 导出 `C:\Users\ASUS\Documents\Groma\Figma33.groma\exports\组件验收画板-2.html`，1200×760 / 3,376 B；Edge 渲染与画板一致，文字清晰、三张卡片渐变/圆角正确；截图 `shots/html-export-ui.png`、`shots/html-export-toast.png`、`shots/html-export-browser.png`。
- CSS 令牌：新增 `src/io/tokens.ts` 的 `styleTokens / styleTokensCss / styleTokensJson`，把 `GromaDoc.styles` 四类命名样式转 `:root { --groma-... }`；多填充按顶层→底层输出，纯色在多层时转 `linear-gradient(color,color)` 以保证 CSS 合法。右栏 `StylesSection` 提供“复制变量”和“导出令牌”；后者复用 `exportTextFile` 一次写 `.css` 与 `.json` 到工程 `exports`，真实 EXE 得到 272 B CSS / 375 B JSON，按钮状态“已导出 CSS + JSON”；截图 `shots/code-tokens.png`。
- 图层 CSS：新增 `src/core/css.ts` 的 `nodeCss(doc, nodeId)`，输出定位尺寸、透明度、变换、圆角、纯色/多渐变、首条描边、投影、整层模糊与文本字体规则；类名由图层名生成（`.样式卡-a`）。右栏 `CssSection` 显示代码块并提供“复制 CSS”，`src/ui/clipboard.ts` 先走 `navigator.clipboard`、失败退回隐藏 textarea；真实 EXE 可信鼠标点击后按钮变“已复制”，截图 `shots/copy-css.png`。
- 版本 diff：新增 `src/core/diff.ts` 的 `diffDocs / diffSummary`，比较节点增删改与子层顺序；`VersionHistory` 选中旧快照时显示“相对当前：+N / -M / ~K”及前 4 个变化图层。真实 EXE 存快照、拖动“样式卡 A”后对旧快照显示 `~1 · 样式卡 A`，截图 `shots/version-diff.png`。
- 测试：新增 `src/render/html.test.ts` 3、`src/io/tokens.test.ts` 2、`src/core/diff.test.ts` 3、`src/core/css.test.ts` 3；该刀完成时全量 **38 文件 / 233 tests** 通过；`dist` JS `index-Fq1ihmWL.js` 557,337 B，CSS `index-COthPGDc.css` 67,252 B；EXE 3,398,656 B（3,319 KB）/ 2026-11-27 20:26:24。
- 边界：HTML 只支持单画板/单图层/本页批量，不支持 Slice；文本仅整段样式，富文本片段、路径文字、离线字体嵌入未做；CSS 令牌只做单主题 `:root`，无多 Mode/别名；版本 diff 是结构级增删改与子层顺序，不做像素级逐帧对比；不做云端协作/账号/评论。

### 3.25 E02 自动布局一期（2026-11-27 已落地）

- 数据：`SceneNode.layout?: AutoLayout`，含 `mode / gap / padding(top,right,bottom,left) / align / justify / hug`；只允许 Frame/Section/Group，旧工程无此字段照旧手动坐标。
- 引擎：`src/core/autoLayout.ts` 的 `layoutSubtree / reflowPageFrom`。先递归子层（内层嵌套先定尺寸），再按主轴累计尺寸、gap、padding、justify 计算位置；交叉轴按 start/center/end/stretch；`hug` 时主轴尺寸包住内容。
- 接线：`patchNode` 在容器自身或父容器带 `layout` 时重排同一页，并回传 `beforeNodes/afterNodes`；`patchItems` 合并父容器与兄弟层变化，撤销一次恢复全部。画布拖动/键盘微调自动布局子层被拦截，尺寸与布局参数仍可改。
- UI：Frame/Section/Group 右栏新增“自动布局”段；关闭态一个“开启自动布局”，开启态“重排 / 关闭”改为图标按钮，横向/纵向用方向图标 + 文字，间距、四边内边距、交叉轴/主轴下拉、适应内容主轴；字段标签改为自适应宽度，右栏文本溢出审计为空。右栏分区内边距 16/18、字段间距 10、按钮组间距 8，填充行显隐/删除改为眼睛/垃圾桶图标并留 6px 间距。
- 验收：真实 EXE 打开 `AutoLayout.groma`，按钮组 4 个 150×64 子层、gap 20、padding 上/下 28 · 右/左 20、交叉轴居中、主轴两端，画布与右栏一致；方向图标、图标按钮与字段标签无溢出；截图 `shots/autolayout-ui-final.png`。选中子层后“布局顺序”从 `1 / 4` 下移到 `2 / 4`，画布与图层树同步，截图 `shots/layout-order-final.png`。
- 子层顺序：新增 `reorder` 命令，选中自动布局子层后在右栏“布局顺序”上移/下移，父容器立即重排；`moveLayoutOrder` 记一条 structure 历史。真实 EXE 从 `1 / 4` 点下移到 `2 / 4`，截图 `shots/layout-order-final.png`。
- 测试：`autoLayout.test.ts` 5 条（新增重排后按新顺序布局并可撤销）；`schema.test.ts` +1 条布局校验；全量 **38 文件 / 234 tests**。MCP 0.3.3 已支持 `layout` 写入并通过 selftest。EXE 3,399,680 B（3,320 KB），2026-11-27 22:04:01。
- 边界：新增子层后不自动重排，需点“重排”；顺序重排已支持右栏按钮，画布拖拽排序未做；未做 Fill/Fixed 全组合、换行、布局网格；容器旋转不参与布局计算。

### 3.26 F01 组件一期（2026-11-27 已落地）

- 数据：`SceneNode.isComponent?: boolean` 标记主组件，`componentOf?: string` 标记实例并指回主组件；两者只允许 Frame，且不能同时存在。旧工程无字段照旧。
- 命令：新增 `create-instance`（复用 `cloneNode`，根名加“ 实例”，清主组件标记、写 `componentOf`，默认放主组件下方 40px）与 `sync-instance`（保留实例根 id/父级/位置/名称，按主组件子树重建后代，新 id 后代 + `beforeNodes/afterNodes` + `undoRemove/redoRemove`）。
- 编辑：`createComponent / createComponentInstance / syncComponentInstance / syncComponentInstances / detachComponentInstance / selectComponentMaster`；创建/同步/脱离都进撤销历史，同步一条 structure 恢复整棵实例子树。
- UI：Frame 右栏新增“组件”段；未标记显示“创建组件”，主组件显示实例数、“创建实例 / 同步全部”，实例显示主组件名、“同步主组件 / 脱离组件 / 选中主组件”；类型 chip 区分“主组件 / 实例”，左栏图层行加“组件 / 实例”小标签。
- 验收：真实 EXE 打开 `Components.groma`，主组件 360×240 带 4 个子层；点“创建实例”后图层树出现实例、画布下方同步渲染、右栏切到实例段；`scrollWidth` 溢出审计 `[]`。重开工程实例仍在，主组件段显示“实例 1 个 / 同步全部”。截图 `shots/component-final.png`、`shots/component-master.png`。
- 测试：`components.test.ts` 4 条（创建实例、同步复制主组件新内容并保留实例位置、脱离保留内容、schema 拒绝非 Frame/双重身份）；全量 **39 文件 / 238 tests**。EXE 3,401,216 B（3,322 KB），2026-11-27 23:21:45。
- 边界：显式同步，不做主组件修改后的实时联动；变体见 3.28，实例内部覆盖、跨工程发布/版本订阅、嵌套实例未做；删除主组件后实例会成孤儿，当前只显示“已失效”。

### 3.28 P0 组件变体 + 本地组件库 + Variables + 画布右键菜单（2026-11-28 已落地一期）

- 变体数据：`SceneNode.isVariantSet / variantSetId / variantProps`；变体集只能是 Frame，变体必须是集内主组件，同一集属性名一致、组合不重复。
- 变体命令：`create-variant-set` 把同父级 2+ 主组件收进 Frame 并按原位重写子层坐标；`add-variant` 克隆当前变体并生成新属性值；`switch-variant` 保留实例位置、采用目标变体尺寸与内容；创建变体实例时移出变体集，避免结构校验失败。
- 变体 UI：Frame 右栏“合并为变体集”、变体根属性编辑、新增变体、从当前变体新增副本；实例下拉切换；左栏显示“变体集 / 变体”。
- 组件库：左栏“组件库”弹层跨页列出主组件，按名称/页面/变体搜索，显示尺寸与直接实例数，点击跳页选中；“本机工程”页签扫描最近 12 个本地工程，检查图片/样式/变量/嵌套实例等外部依赖，可迁移组件导入当前视口中心并换全新 id，来源依赖不可迁移时明确标出；导入主组件保留 `librarySource`，右栏“从来源更新”按来源工程最新内容替换并同步全部实例；来源状态比较子树，本地改内容立即变成“内容有差异”，移动/锁定不算；可“断开来源”并撤销；独立主组件发布后版本递增，订阅方来源状态显示“来源已发布新版本（本地 vN）”，更新后写回新版本。
- 变量数据：`GromaDoc.variables` 集合 + `variableModes`；四类型变量、1–16 个 Mode；节点 `variableBindings.fill / cornerRadius`。`materializeVariables` 在绑定、改变量值与切 Mode 时把当前 Mode 值写入节点，`schema` 校验类型与未知 Mode。
- 当时边界：变量 UI 顶栏“变量”弹层做集合/Mode/变量表；右栏“变量”段对填充首色与统一圆角绑定，显示当前 Mode。后续已补变量引用与描边/间距/内边距/字号绑定。
- 右键菜单：画布 `contextMenu` 接 `preventDefault`，先按命中节点选中，空白清选区；菜单按条件显示复制、创建实例、新增变体、同步/脱离/选主组件、合并变体集、创建组件、成组/解散、显隐、锁定、删除、全选；窗口 blur / Escape / 外部 pointerdown 关闭。
- 验收：真实 EXE `P0.groma` 实例默认→悬停切换、右栏组件下拉“悬停”；组件库 2 行（默认 0 实例 / 悬停 1 实例）；变量弹层浅/深两 Mode，卡片填充 `#F7F5EF→#1D2126`、圆角 `12→24`、标题/正文颜色同步；右键“标题”出现 Groma 224px 菜单；右栏 `overflow: []`。截图 `shots/p0-variant.png`、`shots/p0-variable-panel.png`、`shots/p0-variables-dark.png`、`shots/p0-context-menu.png`、`shots/p0-library.png`。
- 测试：`variants.test.ts` 9 条、`instance.test.ts` 7 条、`variables.test.ts` 6 条、`library.test.ts` 7 条；全量 **44 文件 / 280 tests**。EXE 3,419,136 B（3,339 KB），2026-11-28 15:51:40；CSS `index-Bv6obcoY.css` 81.68 kB、JS `index-CLz1V38Y.js` 648.21 kB。
- 边界：变体矩阵画前两个属性，三属性以上用其余属性筛选面，不能三轴同屏展开，无 Boolean/Text/Numeric 属性编辑器/嵌套；实例覆盖只重放文字/填充/描边/圆角/尺寸/位置/透明度/显隐与字号，不覆盖结构与子层顺序；组件替换按路径同名同类型核对，结构差异大时旧覆盖会丢弃；组件库可跨本机工程浏览、导入、从来源更新、检查来源状态与断开来源，单组件可本地发布、订阅方按版本判断更新，但未做库级批量发布、版本回滚/变更日志，也不监听来源文件变更；断开后不提供重新链接；变量可跨集合引用同类型变量并拒绝循环/跨类型，但未做渐变 stop 绑定与批量导入/导出；右键菜单无子菜单/键盘导航。

### 3.27 G01 原型一期（2026-11-27 已落地）

- 数据：`PrototypeLink { targetId: string; trigger: 'click' }`，挂在 `SceneNode.prototype?`；`schema` 拒绝非对象、空 `targetId` 与非法 trigger；目标必须是 Frame，失效目标可保存重开，不阻断工程。
- 核心：`src/core/prototype.ts` 提供 `framesInPage / topLevelFrames / nearestFrame / prototypeStart / prototypeHotspots`；热区递归遍历节点，用 `absoluteRect` 换算到画板本地坐标；从选区找最近 Frame 作为演示起点，否则取页面第一个顶层 Frame。
- 编辑：`setPrototypeTarget(id,targetId)` 校验 Frame 目标、写/清节点字段并入撤销；`openPrototype/closePrototype` 管理 `prototypeStartId`，演示时全局键盘处理直接 return，避免 Delete 等编辑快捷键穿透。
- UI：右栏“原型”段接入 Frame/Shape/Section/Image/Group；下拉“点击跳转”列出当前页其他 Frame 与“无”，失效目标显示“目标已失效”；“演示”按钮；说明文案；左栏图层行“交互”小标签；顶栏“演示”入口。
- 播放器：`PrototypePlayer` 先 `preloadDocImages` 再 `renderFramePng`（长边 1600、scale 0.5–2）；画板按比例居中，热区用百分比定位覆盖，悬停显示虚线高亮；点击跳转维护返回栈，顶部显示画板名与热区数，Esc/关闭按钮退出；无目标时热区 disabled。
- 验收：真实 EXE 打开 `Prototype.groma`，首页 390×844、详情页 390×844，首页按钮 `prototype.targetId=detail`、详情返回按钮指回首页；顶栏“演示”打开播放器，首页“1 个热区”，点热区跳到“详情页”，返回键可用，Esc 关闭后回到编辑器。另在真实 EXE 里选中按钮，下拉“点击跳转”从“无”改到“详情页”，保存后 `scene.json` 落盘 `{targetId:'detail',trigger:'click'}`；`Ctrl+Z` 回到“无”、图层“交互”标签消失，重做恢复。截图 `shots/prototype-editor.png`、`shots/prototype-inspector.png`、`shots/prototype-player.png`。
- 测试：`prototype.test.ts` 3 条（顶层画板/最近 Frame、热区本地坐标、schema 拒绝空目标/非法 trigger）；全量 **40 文件 / 242 tests**。EXE 3,401,216 B（3,322 KB），2026-11-28 08:28:35；CSS `index-ibJdzh2Q.css` 70.55 kB、JS `index-BYEBEDKv.js` 575.06 kB。
- MCP：版本 0.3.4，`groma_update_node` / `groma_update_nodes` 的 `prototype` 可写：`{targetId}` 设置点击目标、`null` 清除；校验目标必须是现有画板，触发只支持 click；工具总数仍 19，selftest 覆盖写入、落盘与拒绝非画板目标。
- 边界：只做 click trigger；无拖拽/悬停/按键/定时/页面加载；无 Overlay、Swap、Scroll、Smart Animate、设备框、录屏、分享；热区按节点矩形，不按像素；画板图片是栅格快照，不是实时 DOM。

---




```md
能力 ID：
用户可见结果：
入口（工具栏/菜单/快捷键/右栏）：
数据与文件格式变化（含旧工程兼容）：
撤销与保存重开：
空态 / 禁用 / 错误态：
键盘可达性：
性能预算（拖拽/切页/大工程）：
不做清单（明确这次不碰什么）：
真实验收（EXE 时间、截图、落盘字段）：
```

没有这张单，不开工；没有真实验收，不写“已落地”。

---

## 5 反 Reelix UI 红线（每个功能都要过）

| 红线 | 具体要求 |
| --- | --- |
| 不堆常驻面板 | 现有五区骨架不改；新能力优先进上下文栏、右栏折叠分组、命令面板、独立服务 |
| 不铺“功能目录” | 未实现的功能不显示；不拿灰按钮/“稍后开放”占位 |
| 不一屏全展开 | 右栏分组默认折叠；效果/填充/描边用“添加”渐进披露；同时可见分组有上限 |
| 不抢画布 | 面板可折叠；最小窗口下画布不被挤到 0 宽；三档窗口无横向溢出 |
| 不造第二套视觉 | 只用现有令牌：中性底、单一品牌黄、6/8/12/16 圆角、12/13/14 字号、4 的倍数间距 |
| 不做假动效 | 动效只解释状态变化；不做循环光效、重阴影、backdrop-filter；`prefers-reduced-motion` 必须生效 |
| 不阻塞 UI | 超过一帧的活必须有进度/取消/降级；重活不进拖拽热路径 |
| 不牺牲可读性 | 单行文本 `min-width:0` + 省略；行高给足；数字输入可拖/滚/直填 |
| 不把局部功能做成新模式 | 只有 Prototype/Dev Mode/Motion 这类确实改变工作目标的能力才允许独立页签 |
| 不跳过空态 | 每个新面板先写空态、禁用原因、错误提示，再写正常态 |

**Reelix 加强版的具体样子（禁止）**：顶栏塞 20 个图标、右栏一屏 8 个展开分组、每个功能一个常驻面板、功能表很满但一半是灰的、EXE 比源码旧。出现任意一条，这一刀返工。

---

## 6 完成判定（缺一不算）

1. 入口真实存在，键盘可达。
2. 有可见结果，落盘字段可查。
3. 撤销只退一步，重做能回来。
4. 保存 → 关窗 → 重开一致；旧工程能打开。
5. 空态/禁用/错误态都有中文说明。
6. 三档窗口（1440×900 / 1280×800 / 1040×680）无溢出、无面板互压。
7. 真实 EXE 截图，EXE 时间晚于全部源码。
8. `npm run gate` 全绿；测试数只增不减。
9. 没有新增假按钮、假路径、假成功。
10. UI 过第 5 节红线。

---

## 7 一页结论

Groma 的对手不是“功能更多的 Figma 皮肤”，而是**能把 Figma 的结构能力做完整、又保持本地工具克制感的免费工作台**。

- 先把页面/区块/版本这些文件结构做对；
- 再把矢量/外观/样式/变量这些对象与 token 做对；
- 再把约束/Auto Layout/组件这些布局与复用做对；
- 最后才做原型、Dev Mode、协作与融合。

**A02 全链路（缩略图/跨页搜索/页级视口持久化）、A05 版本浏览回滚、A03 Section 基础链路、A08 PNG/JPG/SVG 批量导出与导出弹窗单焦点重排、图片节点/工程资产层已落地；外部软件工程级导入只留入口，下一刀补选区回传、图片填充/裁剪与 A07 粘贴/拖放，随后再碰组件/变量，仍不从面板数量开始。**














---

## 8 最近补齐（2026-12-05）

- 轮廓视图：`Ctrl+Shift+\` 或状态栏「轮廓」，只画 1px 轮廓，不影响导出。
- 逐边描边：矩形/画板/图片可单独开关上/右/下/左，并支持四边独立线宽；0 宽等于移除该边。
- 圆角平滑：矩形与画板圆角可在圆弧和超椭圆之间连续调节，画布、SVG、PNG、右栏一致。
- 自动布局画布堆叠：`堆叠 = 最后在上 / 最先在上`，只改绘制与命中顺序，不改图层树。
- 原型触发：点击、悬停、按下、鼠标进入/离开/按下/松开、延迟之后、四向拖拽、按键；延迟可设 0–60000ms。
- 原型动作新增「滚动到」：可把滚动画板平滑滚到画板内任意图层。
- 椭圆弧：起始角、扫过角、内径比例；画布、SVG、图片填充裁剪、蒙版与布尔轮廓共用同一路径。
- 椭圆弧画布手柄：选中非完整椭圆后在起点/终点画白底墨边圆点，直接拖起点或终点改角度；Shift 吸附 15°，0.5° 以下按 360°，悬停手柄显示抓取光标，与右栏数值输入共用一步撤销。
- 原型「设置变量」：动作菜单新增第 8 项；右栏按变量类型选变量并填值（颜色 `#RRGGBB`、数值、布尔、文本），演示时改写当前 Mode 并立即物化所有绑定层，只影响本次演示，不改工程；非法值、别名变量、未设置变量/值时热区禁用。
- 原型「切换变量模式」：动作菜单第 9 项；选变量集合与 Mode，演示时切该集合当前 Mode 并刷新绑定层；与「设置变量」一样不写工程。
- 设计令牌：样式令牌之外，把变量按集合当前 Mode 一起导出；CSS 变量名 `--groma-var-集合-变量`，别名变量输出指向目标变量的 `var()`；JSON 升到 v2，新增 `variables` 数组（集合、Mode、类型、值）。
- 画板/图层标注：右栏新增「标注」多行输入，2000 字符上限，失焦提交、一步撤销，标题旁可一键复制；只保存在工程里，不进画布/图片导出与演示；画板名右侧与图层行名称后各出现青色小圆点提示已有标注，点图层圆点会选中该层并直接聚焦右栏标注框。左栏跨页搜索同时索引标注，命中时显示原文片段，`↑/↓` 选择、`Enter` 打开当前结果。
- 本批 `npx tsc --noEmit` 通过；`npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2` **70 文件 / 509 tests 全绿**。真实 EXE：椭圆起始 30 / 扫过 240，拖终点手柄后扫过 329、起点不变；设置变量把绑定填充从 `#2563EB` 改为 `#27AE60`；切换变量模式把绑定圆角从 12 改为 48；画板标注输入 35 字后右栏计数与画布圆点同步。EXE 3,878,400 B；安装包 1,591,744 B；JS `index-DvjysObH.js` 973,925 B、CSS `index-Ob7OfIHC.css` 134,965 B。全量 70 文件 / 510 tests 全绿。搜索用 `↑/↓` 循环选择并自动滚动到可见，回车打开当前结果。截图 `shots/final-arc-handles.png`、`shots/final-arc-drag.png`、`shots/final-set-variable.png`、`shots/final-set-mode.png`、`shots/final-annotation.png`。边界：弧手柄只对椭圆且非完整弧生效，半径命中 10px；设置变量只写当前 Mode，不改其它 Mode；切换模式只切一个集合；演示值不持久化；变量令牌只导出当前 Mode，别名变量在目标集合内解析；标注只有纯文本、无 @ 提及与解决状态。
# 2026-12-06 图层颜色标签

- 图层右键菜单新增「颜色标签」色板：红 / 橙 / 黄 / 绿 / 蓝 / 紫 / 灰 七色与清除，写入 `SceneNode.labelColor`（`#RRGGBB`，schema 校验）。
- 图层树行首显示 6px 色点，与 Figma 图层色标一致；颜色随工程保存，不进入导出画面。
- 命令面板新增「选中所有相同颜色标签」，选中任一带色图层即可一次选中同页全部同色图层；配套单测 `src/state/labelColor.test.ts`。
# 2026-12-06 文本链接

- 文本图层新增 `link`（http/https/mailto，schema 校验）；右栏文本面板新增「链接」输入，支持裸域名自动补 https://、邮箱自动转 mailto:、一键清除；锁定图层禁用链接编辑。
- 画布中带链接文本强制显示下划线；HTML 导出输出 `<a target="_blank" rel="noopener">`，SVG 导出包 `<a href>`，PNG/JPG/PDF 按视觉下划线渲染。
# 2026-12-06 画板交接状态

- 画板新增 `frameStatus`：无 / 待开发 / 进行中 / 待评审 / 已阻塞，右栏「交接状态」下拉切换并随工程保存。
- 画布右上角绘制彩色状态徽标；图层树同步显示 7px 状态点与中文悬停说明；画板图层右键可直接切换交接状态；导出、缩略图、演示视图不绘制徽标，保证交付画面干净。
# 2026-12-06 自动布局画布拖拽重排

- 画布上直接拖动自动布局子层即可换位：横向按 X 中心、纵向按 Y 中心、网格按最近单元格落点计算目标索引，拖拽过程中实时重排并重算布局。
- 重排走结构历史（`kind:'structure'` 的 `beforeNodes/afterNodes`），一次拖拽只占一步撤销；锁定子层不再参与拖拽重排。
# 2026-12-06 拖动间距胶囊

- 拖动图层时实时计算四侧最近间距：只取投影有重叠、180px 内最近邻，画红色距离线与数字胶囊，`core/spacing.ts` 纯函数 + 单测。
- 与 Smart Guides 共用清理时机，松开指针立即消失；只在拖动移动时显示，不进入导出与缩略图。
# 2026-12-06 页面加载触发

- 原型新增 `page-load` 触发：进入画板后自动执行一次连接动作，切换画板/关闭演示时清掉排队任务，不会重复触发。
- 右栏触发下拉与 schema 白名单同步；真实 EXE 从「首页」开始演示，自动走 `dissolve` 进入第二屏，页脚 2/2。
# 2026-12-06 未使用图片资产清理

- 新增 `core/assets.ts`：扫描全部图片节点 `assetId` 与形状 `imageFill.assetId`，找出 `assets` 里无人引用的孤儿。
- 命令面板显示「清理未使用图片资产（N）」，一次删净并只占一步撤销；结果显示在画布提示条。真实 EXE 清 2 个，`scene.json` 的 `assets` 归零。
# 2026-12-06 属性复制与参考线清空命令

- 命令面板新增「复制图层属性 / 粘贴图层属性」，复用 `Ctrl+Alt+C/V` 的整套外观复制，执行后提示条反馈；真实 EXE 把格子 1 的蓝色填充贴到格子 6。
- 命令面板新增「清空本页参考线（N）」，显示当前页条数，一次清空并整步撤销；真实 EXE 清 4 条，画布参考线与状态栏计数同步归零。




