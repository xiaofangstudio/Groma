# Figma 官方教程原样记录：微调步长（Nudge amount）

- 原文页：`https://help.figma.com/hc/en-us/articles/4404575206295-Set-small-and-big-nudge-values`
- 取文接口：`https://help.figma.com/api/v2/help_center/articles/4404575206295.json`
- 抓取时间：2026-12-02

## 原文要点

> You can use your arrow keys to nudge the position of your layers. Figma allows you to set two default nudge amounts: **small nudge** and **big nudge**.
>
> By default, small nudge is set to `1` and big nudge set to `10`. Both of these values are in resolution-independent points.
>
> Adjust nudge settings
>
> 1. Click on the menu.
> 2. Go to **Preferences > Nudge amount...**
> 3. Enter your desired **Small nudge** and **Big nudge** in the fields provided.
> 4. Click outside the window or use the close icon to apply and close.

## Groma 落地

- 方向键移动选中层，小步默认 1px；`Shift + 方向键` 用大步，默认 10px（此前已实现）。
- 新增「微调步长…」弹窗（`src/ui/NudgeDialog.tsx`）：小步 / 大步两个数字框，保存后立即生效，并写入 `localStorage`（`groma:nudge-small` / `groma:nudge-big`）供下次启动沿用。
- 入口：画布右键菜单「微调步长…」，通过 `groma:nudge` 事件交给外壳弹窗。
- 校验：非数字或 ≤0 回落到默认值，最大 9999。

## 验收

真实 EXE（`tools/cdp-nudge-audit.mjs`）：打开弹窗把 1/10 改成 5/50 → 方向键右键 X 120 → 125，再 `Shift+→` 175，步长与设置一致。截图 `shots/nudge-step.png`。

## 差异

| 项 | Figma | Groma |
| --- | --- | --- |
| 入口 | 主菜单 → Preferences → Nudge amount… | 画布右键 → 微调步长… |
| 默认值 | 1 / 10 | 同 |
| 持久化 | 账号偏好 | 本机 localStorage |
