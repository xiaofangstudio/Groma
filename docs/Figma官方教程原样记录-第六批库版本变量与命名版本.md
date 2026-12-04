# Figma 官方教程原样记录 · 第六批（本机库版本 / 变量导入导出 / 命名版本）

> 记录日期：2026-12-04
> 对照对象：Figma 免费版的 Library 版本提示、Variables 导入导出（付费版）、版本历史命名版本（付费版）
> 对应实现：`src/core/libraryHistory.ts`、`src/core/variablePort.ts`、`src-tauri/src/main.rs`（`groma_label_snapshot`）、`src/ui/RightPanel.tsx`、`src/ui/VariablesDialog.tsx`、`src/ui/VersionHistory.tsx`
> 本轮不查外部教程，只按 `docs/超越Figma路线.md` 与 README「下一刀」清单补：本地库版本回滚/变更日志、变量批量导入导出、命名版本。
> 配图目录：`docs/tutorial-assets/figma-2026-12-04-batch6/`

## 1. 本机库发布历史、变更日志与回滚

**Figma 位置**：Assets 面板选中组件 → 版本提示；Library 更新弹窗列出「有更新的组件」。

**官方行为要点**：发布新版本后，使用方可看到“已更新”，更新说明通常由发布者填写；旧版本内容不会被订阅方直接还原。

**Groma 实现**：
- `LibraryPublication` 之外新增 `libraryVersions`：每版记录版本号、发布时间、变更摘要、指纹与整棵子树快照，最多 8 条，超出从最旧丢。
- 快照在写入前剥掉 `libraryPublication` / `libraryVersions` / `librarySource`，避免版本套版本把 `scene.json` 撑爆。
- 摘要是自动生成的变更日志：对比上一版快照，按“新增 N 层 / 删除 N 层 / 改动 N 层（层名）”拼一行；内容没动时写“结构不变”。
- 回滚把该版快照写回场景（多余子层一并删掉，根节点保持原父级与位置），同时生成一个新版本，摘要写“回滚到 vN”，所以回滚本身可以再回滚。
- 右栏组件段：`本机库 vN` 旁多出「历史 N」，展开是版本行（版本号、摘要、本地时间、当前/回滚），回滚只在非当前版本上出现。
- 导入与「从来源更新」会剥掉 `libraryVersions`，订阅方不会继承别人的发布历史。

**本次实测**：`第六批验收.groma` 的「徽章」起步 v2（历史 v2“改动 1 层（徽章字）”、v1“首次发布”）→ 点「发布新版本」变 v3 且摘要“结构不变” → 展开历史 3 条 → 点 v1 的「回滚」，画布指纹 `62645748 → 518392515`，徽章由黄底“v2 徽章”变蓝底“v1 徽章”，当前版本升到 v4、摘要“回滚到 v1”。

![库版本历史](tutorial-assets/figma-2026-12-04-batch6/01-groma-library-history.png)

![回滚到 v1](tutorial-assets/figma-2026-12-04-batch6/02-groma-library-rollback.png)

**边界**：历史存在组件根节点上，不是独立库文件；变体组件与来自本机库的组件不允许发布，因此也没有历史；摘要只描述结构/属性差异，不写人话备注；8 条上限按版本数算，不按时间。

## 2. 变量批量导入 / 导出（JSON / CSV）

**Figma 位置**：Variables 面板 → 右上角菜单 → Export / Import variables（付费版）。

**官方行为要点**：导出 JSON 可在别的文件导入，同名变量按名字合并，Mode 与值一并带上。

**Groma 实现**：
- 变量面板右上角三颗按钮：`导出 JSON`、`导出 CSV`、`导入`。前两个写进工程 `exports`（`变量-N个集合.json/.csv`），Rust 侧 `normalize_export_ext` 新增 `csv`。
- JSON 结构 `{ format: 'groma-variables', version: 1, collections: [...] }`，集合写名字、`modes` 写 Mode 名、`default` 写默认 Mode 名，变量值按 Mode 名索引，引用写“集合/变量”。
- CSV 一行一个“集合·Mode·变量”，列固定为 `集合,Mode,变量,类型,值,引用`；支持引号内逗号、双写引号、BOM 与 CRLF。
- 导入按扩展名挑解析器（`.csv` 走 CSV，其余当 JSON）；同名集合合并、同名变量按名字覆盖值且保留 id，新 Mode 追加并给旧变量兜底值；类型对不上或坏值跳过并记 warning，不炸整次导入。
- 导入后对已绑定节点跑一次 `materializeVariables`，颜色/圆角等字面属性立即跟着新值，画布即时刷新；整个导入是一条历史记录，可撤销。
- 颜色宽容解析：`#abc` 展开成 `#AABBCC`，缺 `#` 视为非法；布尔接受 `true/false/1/0/是/否/有/无`。

**本次实测**：导出得到 `变量-1个集合.json`（1 集合 3 变量，强调色 `alias: 主题/主色`）与 `变量-1个集合.csv`（表头正确、6 行）→ 用文件输入框导入一份把主色改成 `#E24A4A`、加一个「新描边 6」的 CSV → 提示“已导入 0 新集合 / 合并 1 集合 / 写入 2 变量”，变量表主色变 `#E24A4A`、多出「新描边」，画布上绑定主色的色块同步变红。

![变量导出](tutorial-assets/figma-2026-12-04-batch6/03-groma-variables-export.png)

![变量导入后绑定刷新](tutorial-assets/figma-2026-12-04-batch6/04-groma-variables-import.png)

**边界**：CSV 不支持一次带“新建集合的默认 Mode 顺序”，默认取第一行出现的 Mode；JSON 里 `alias` 只解析“集合/变量”两级名，不认 id；导入不做预览确认，点选文件即合并（可撤销）；颜色缩写成 3 位时自动展开，其他格式（`rgb()`、带透明度）不认。

## 3. 命名版本（快照命名与固定）

**Figma 位置**：File → Version history → 给版本命名 / 恢复。

**官方行为要点**：命名版本在历史里可长期保留，不会像自动版本那样很快被清理；恢复命名版本同样先留底。

**Groma 实现**：
- 版本历史详情区多出命名行：输入名字 + `保存名称` + `固定 / 取消固定`；命名即自动固定，清空名字且不固定时才清掉标记。
- 标记写在 `snapshots/labels.json`（`{ "<时间戳>": { "name": "...", "pinned": true } }`），Rust 新命令 `groma_label_snapshot` 负责读写；`groma_list_snapshots` 下发 `name` 与 `pinned`。
- 清理规则改为“固定版本先保住”：超过 20 份时只从最旧的非固定版本淘汰，命名版本一直留着。
- 左侧列表命名版本第一行是时间、第二行是名字（品牌黄），右侧标签显示“固定 · 大小”；恢复流程不变，仍会先给当前场景留一份版本。

**本次实测**：打开版本历史 → 「存一个版本」→ 输入“上线前基线” → 保存 → 列表显示 `12-04 17:13:38 / 上线前基线`、右侧 `固定 · 11 KB`，`snapshots/labels.json` 同步落盘。

![命名版本](tutorial-assets/figma-2026-12-04-batch6/05-groma-named-version.png)

**边界**：命名只对本机工程目录生效，不随工程复制带走标签（按时间戳键，复制后可能错位）；固定版本没有数量上限，理论上可以无限留；命名最长 32 字，重名不拦。

## 本轮被真实 EXE 打回来的问题

1. **时间显示成 UTC**：发布历史的时间戳直接按 ISO 切字符串，真实窗口里显示 `12-04 09:07`，比本地时间少 8 小时。改成 `new Date()` 后按本地时区格式化，现在显示 `12-04 17:13`。
2. **变量弹窗顶出窗口**：加了导出/导入按钮与提示条后，弹窗高度超过窗口，底部“变量可引用同类型变量…”被切掉。`.variables-body` 从固定 `min-height: 430px` 改成 `flex: 1 1 auto` + `min-height: 380px`，主区自己滚动，弹窗回到 660px 上限内。
3. **fixture 描边字段缺 cap/join**：第一版 `第六批验收.groma` 打不开，欢迎页报“描边必须是合法的描边数组”。补上 `opacity/cap/join` 后正常打开——这条也提醒：手写 fixture 必须按 `Stroke` 全字段写。
4. **命名版本行挤成一行**：名字跟在时间后面被截成“上线前基线 · …”。改成时间与名字上下两行，大小与固定标签放右侧。

## 速查表

| 能力 | Figma | Groma 入口 | 说明 |
| --- | --- | --- | --- |
| 发布历史 | Library 更新提示 | 右栏组件段「历史 N」 | 每版摘要、本地时间、当前标记 |
| 变更日志 | 发布时手写说明 | 自动生成 | 新增/删除/改动层数与层名 |
| 版本回滚 | 不能回滚旧库版本 | 历史行「回滚」 | 写回快照并生成新版本，可再回滚 |
| 变量导出 | Variables → Export | 变量面板「导出 JSON / 导出 CSV」 | 写入工程 `exports` |
| 变量导入 | Variables → Import | 变量面板「导入」 | 合并同名集合/变量，绑定即时刷新 |
| 命名版本 | Version history 命名 | 版本历史详情「保存名称」 | 命名即固定，不参与 20 份清理 |
| 固定版本 | 命名版本长期保留 | 「固定 / 取消固定」 | 标签写 `snapshots/labels.json` |

## 回归结果

- `npx tsc --noEmit`：通过。
- `cargo check --release`：通过。
- `npx vitest run --exclude src/bench/foundation.bench.test.ts --maxWorkers=2`：**65 文件 / 461 tests 全绿**（新增 `libraryHistory.test.ts` 5 项、`variablePort.test.ts` 7 项）。
- 真实 EXE 审计 `tools/cdp-tutorial-batch6-audit.mjs`：`{"ok":true,"library":{...v2→v3→回滚 v4...},"variables":{"brand":"#E24A4A","names":["主色","卡片圆角","强调色","新描边"]},"named":{"rows":["上线前基线"]}}`。
- 构建：`groma.exe` 3,854,848 B（2026-12-04 17:13:18）；安装包 `Groma_0.1.0_x64-setup.exe` 1,567,721 B；前端 `index-DLNLOyfE.js` 892,880 B、`index-dVRWzoZu.css` 117,712 B。
