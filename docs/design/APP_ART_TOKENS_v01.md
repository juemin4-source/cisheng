# 《此生》App 美术 Token 整理稿 v1.0

> 整理日期：2026-12-07。本文只做**规范整理与对照检查**，未修改任何产品代码。

## 0. 结论先行

- 当前真正生效的视觉基线是 **Settings 01 / Design System Refactor 02**，不是文档目录里另两份历史稿。
  - 唯一生成源：`desktop/web/design/interface.css`。
  - 鸿蒙原生：`scripts/build-harmony-design.mjs` 从该 CSS 生成 `entry/src/main/ets/components/DesignTokens.ets` 和 `entry/src/main/ets/model/SettingsDesign.ts`，**生成物不可手改**。
  - 历史稿 `docs/design/this-life.tokens.json`（v0.1，proposed）与 `docs/design/v02/life-tokens.json`（v0.2，candidate）只作溯源，不是当前产品规范。
- 真机（唯一 USB 设备 `3DK0224B01003391`）已核查聊天、想做、梦想图鉴、未来、收信箱、设置及外观/手感子页：**主面板、卡片、图框、图标容器均为圆角**。
- 确认了一类典型的直角白卡：页面的独立操作行用了 `LifeLine`，而该组件写死 `borderRadius(0)`，只在放进圆角面板时才合法。最显眼的是「未来 → 观察邀请设置」（`Future.ets:90`），与用户的截图一致；静态扫描还发现多处同类用法（见 3.3）。
- 代码层面另有一处明确的「直角画框」：日记「原始素材」里的图片没有圆角（`DiaryBlocks.ets:95`）。当前设备没有对应数据，未能复现到该页；按源码判定为不合规。
- 更普遍的问题是：**原生端半径没有 token，硬编码值散落**（12 出现 11 次，24 出现 7 次，14 出现 7 次，另有 10/11/13/17/18/19/20/22/23/26/28 等），导致 Web 与原生在照片、气泡、图标容器上已经出现可见差异。

---

## 1. 当前生效的 Token 源与优先级

| 优先级 | 来源 | 角色 |
|---|---|---|
| 1（规范源） | `desktop/web/design/interface.css` 顶部 `:root` | Web 正式界面的变量定义；Settings 01 高保真落地产物 |
| 2（原生映射） | `scripts/build-harmony-design.mjs` → `DesignTokens.ets` / `SettingsDesign.ts` | 鸿蒙原生颜色、图标、插画与偏好配置的唯一生成路径 |
| 3（组件例外） | `desktop/web/design/interface.css` 中 `html.life-system ...` 段落 | 聊天、信箱、图鉴等模块的局部规则；允许专用圆角/底色 |
| 参考，不生效 | `docs/design/this-life.tokens.json`、`docs/design/v02/` | 历史候选方案，供追溯，不直接接入产品 |

> 规则：要改颜色/圆角/字号，先改 Web 生成源；再用 `node scripts/build-harmony-design.mjs --check` 验证同步。原生生成物里的值不手改。

---

## 2. 核心 Token 表

### 2.1 颜色

| 语义角色 | Web 变量 | 值 | Harmony 常量 | 使用边界 |
|---|---|---|---|---|
| 应用底色 | `--life-canvas` | `#F0F2ED` | `PAPER` | 页面纸底 |
| 面板/卡片 | `--life-surface` | `#FBFCF9` | `CARD` | 所有承载内容的面板 |
| 实体白 | `--life-white` | `#FFFFFF` | `WHITE` | 高对比局部 |
| 主字 | `--life-ink` | `#242C25` | `INK` | 正文与标题 |
| 次字 | `--life-muted` | `#616C61` | `MUTED` | 说明、时间；不用于 disabled |
| 分隔线 | `--life-line` | `#DCE2DA` | `LINE` / `EDGE` | 非交互分隔 |
| 控件边界 | `--life-control` | `#879287` | `CONTROL` | 输入等可操作边界 |
| 主操作 | `--life-action` | `#28332A` | `OLIVE` | 每个区域只有一个主动作 |
| 选中标记 | `--life-selection` | `#698D36` | —（缺口） | 选中/标记 |
| 焦点 | `--life-focus` | `#456B32` | —（缺口） | 键盘焦点 |
| 辅助强调 | `--life-emphasis` | `#435745` | `ACCENT` | 次标题、图标 |
| 柔和底 | `--life-soft` | `#E4E9E1` | `LEAF` | 次级按钮、图标底 |
| 悬停底 | `--life-hover` | `#E9EFE5` | —（缺口） | hover |
| 成功 | `--life-positive` | `#356B48` | —（缺口） | 已保存/真实完成 |
| 错误 | `--life-negative` | `#A23838` | —（缺口） | 错误/危险操作 |
| 警告 | `--life-warning` | `#805419` | `WARNING` | 需注意 |
| 错误底 | `--life-error-bg` | `#FBE9E8` | —（缺口） | 错误辅助底色 |
| 焦点光晕 | `--life-focus-halo` | `#9DBB9628` | —（缺口） | 焦点外圈 |
| 聊天自己气泡 | `--chat-out` | `#e3edda` | `CHAT_OUT` | 自己消息 |
| 聊天对方气泡 | `--chat-in` | `#fff` | `CHAT_IN` | 对方消息 |
| 聊天底 | `--chat-room` | `#f0f3ed` | `CHAT_PAPER` | 会话背景 |

**三套可切换色调**（`SettingsDesign.ts` / `designTone()`）：

| id | 名称 | canvas | surface | soft | action | ink | line | muted | focus |
|---|---|---|---|---|---|---|---|---|---|
| original | 原版春日 | `#F0F2ED` | `#FBFCF9` | `#E4E9E1` | `#28332A` | `#242C25` | `#DCE2DA` | `#616C61` | `#456B32` |
| warm | 矿物暖白 | `#F1EEE8` | `#FCFAF5` | `#E9E2D6` | `#40382D` | `#342F28` | `#E0D8CA` | `#655C50` | `#7A5E38` |
| cool | 雾蓝微光 | `#EAF0F2` | `#F7FAFB` | `#DDE7EB` | `#293E48` | `#26343B` | `#D5E0E5` | `#52646C` | `#3E6475` |

**模块专属调色板**（不属于全局 token，但属于美术资产，需登记）：聊天头像 7 组渐变、想做图标 13 个 tint（`WANT_*_TINT`）、Hero 渐变、环境光 5 组（v0.2 候选：citrus / rain / dusk / lake / mineral / original；原生当前未接环境光）。

### 2.2 圆角（本轮重点）

| Token | Web 值 | 用途 | 原生现状 |
|---|---|---|---|
| `radius.panel` | `24px`（`--life-radius`） | 面板、卡片 | `LifePanel` 24；但抽屉 22、`Now` 23、`NativeScheduled` 20 等 |
| `radius.input` | `12px`（`--life-radius-input`） | 输入、表单 | 12 / 14 / 17 / 22 混用 |
| `radius.icon` | `16px`（`--life-radius-icon`） | 图标容器、头像位 | 10 / 11 / 12 / 13 / 14 / 15 / 16 / 17 / 18 混用 |
| `radius.pill` | `999px`（`--life-radius-pill`） | 按钮、筛选、胶囊 | `ButtonType.Capsule` 与之等价 |
| `radius.dialog` | `28px`（`--life-radius-dialog`） | 弹层 | 原生未见统一常量 |
| `radius.hero` | `48px 24px 48px 24px`（`--life-radius-hero`） | 有机主视觉 | 各模块自定：梦想 34/18/18/37、未来 44/24/24/44、信封 48/24/24/42、抽屉 40/24/24/44 |
| `radius.bubble` | `20px`，方向角 `7px` | 聊天气泡 | 原生 `18px`，方向角 `5px` |
| `radius.photo` | `13px`（Web `.chat-photo`） | 图片/照片画框 | 聊天缩略图 10，日记照片 12，**原始素材图片 0** |
| `radius.list-row` | `0` | 通栏列表行，由面板裁剪 | 允许例外（必须位于 24px 面板内） |

**强制规则：**

1. 凡承载内容的面 —— 面板、卡片、图框、图片缩略图 —— **不得为 0 圆角**；最小 12px。通栏列表行、全屏图片查看器、系统级通栏容器是例外。
2. 图片画框统一走 `radius.photo`；原生当前建议统一为 **12px**（与日记照片一致），Web 13px 与原生 12px 的差异需登记为平台差异或统一其一。
3. 圆角值只能取 token 表中的值；新增值必须先写进本规范并同步 Web 生成源。
4. 有机 Hero 的形状属于模块专属构图，引用 `radius.hero` 时允许覆盖，但需在本表登记。

### 2.3 间距与布局

| Token | 值 | 说明 |
|---|---|---|
| `--life-space-1..10` | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40px | 4px 栅格 |
| `--life-inset` | 20px；≤360px 时 16px | 页面左右留白 |
| `--life-hero-inset` | 24px | 主视觉内边距 |
| `--life-list-inset` | 16px | 列表组内缩 |
| `--life-gap` / `--life-section` | 12px / 24px | 图文间距 / 分节间距 |
| 栅格 | 390px 基准 4 栏，gutter 12px | 与 v0.2 候选一致 |
| `--life-tap` | 44px | 最小触控区；图标视觉尺寸不等于点击区 |

### 2.4 字体与字号

| Token | 值 |
|---|---|
| `--life-sans` | `Inter, "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif` |
| `--life-serif` | `"Noto Serif CJK SC", "Songti SC", SimSun, serif` |
| `--life-number` | `Georgia, "Times New Roman", serif` |
| `--life-title` | 36px；≤360px 32px；≥681px 40px |
| `--life-subtitle` / `--life-section-size` | 25px / 20px |
| `--life-body-size` | 14px（原生 normal 14 / large 16 / compact 13） |
| `--life-label-size` / `--life-caption-size` | 13px / 12px |
| `--life-body-leading` / `--life-title-leading` | 1.65 / 1.2 |

### 2.5 阴影、描边、动效

| Token | 值 |
|---|---|
| `--life-shadow` | `0 3px 15px #263D1D08` |
| `--life-overlay-shadow` | `0 20px 55px #20272126` |
| `--life-stroke` | 1.65px（线性图标） |
| `--life-ease` | `cubic-bezier(.2,.75,.2,1)` |
| press / feedback / page / content | 120 / 160 / 190 / 220ms；减少动态 0ms |
| 手感参数 | 精密 5.2/1/1.5，柔韧 4.2/.9/2.5，沉稳 3.5/1.1/1（频率/阻尼/压缩） |

> 鸿蒙原生未实现投影，属于平台差异，不算违规；但圆角、颜色、字号应保持一致。

---

## 3. 真机对照检查

### 3.1 方法

- 设备：`hdc list targets -v` 显示唯一 USB 真机 `3DK0224B01003391`，未使用模拟器，未安装/卸载任何包，未清除数据。
- 取图：`hdc shell snapshot_display -f ...` + `hdc file recv`；结构：`hdc shell uitest dumpLayout`。
- 截图留存：`.local/art-audit/`（01 聊天列表、02/03 生活会话、04 未来、05 收信箱、06 想做·梦想、07 梦想图鉴、08 设置、09 外观与排版、10 交互手感、12 全部问题）。

### 3.2 通过项

- 聊天列表、会话气泡、头像容器、底部导航、想做卡片、梦想图鉴卡片、未来 Hero/面板、收信箱 Hero/面板、设置面板与色调预览：**基本为圆角**，与面板 token 一致。
- 被 `LifePanel` 包裹的列表行虽然自身 `borderRadius(0)`，但由 24px 面板裁剪，属于允许的例外。
- 全屏照片查看器为满屏渲染，无「画框」，0 圆角不算违规。

### 3.3 不符合规范 / 需收敛

| # | 级别 | 位置 | 现象 | 依据 / 证据 |
|---|---|---|---|---|
| 1 | P1 | `Future.ets:90`「观察邀请设置」；同类见下方清单 | **独立的直角白卡**：`LifeLine` 自身 `borderRadius(0)`（`Paper.ets:145`），脱离面板单独摆放时四角是直角，与周围 24px 圆角面板冲突 | 真机截图 `.local/art-audit/04-future.jpeg`；用户提供截图同款 |
| 2 | P1 | `DiaryBlocks.ets:95`「原始素材」图片 | **直角画框**：`Image` 未设置 `borderRadius`，默认 0；同文件 `:40` 的日记照片为 12px | 违反硬规则 1；当前设备无对应日记照片来源，未能复现截图 |
| 3 | P2 | `ChatMedia.ets:34` vs Web `interface.css:275` | 聊天图片缩略图原生 10px，Web `.chat-photo` 13px | 同一「图片画框」两端不一致 |
| 4 | P2 | `Chat.ets:515`、`SharedNotebook.ets:391` vs Web | 气泡原生 18px + 5px 方向角，Web 20px + 7px 方向角 | 圆角 token 未落到原生 |
| 5 | P2 | 原生全局 | 圆角硬编码约 13 种取值（10/11/12/13/14/16/17/18/19/20/22/23/24/26/28 等） | 无 `radius.*` token；Web 与原生无法自动同步 |
| 6 | P3 | 原生全局 | 102 个十六进制颜色字面量；其中大量为一次性 UI 色（如 `ChatMedia.ets:30,60,61`、`Chat.ets:232,463`、`Future.ets:259`） | 未经 `DesignTokens` / `designTone`；改色调时不跟随 |
| 7 | P3 | `DesignTokens.ets` | 原生缺少 `selection/focus/hover/positive/negative/error-bg/focus-halo` 等 Web 语义色常量 | 原生实现同类状态时只能写死颜色 |
| 8 | P3 | `Future.ets:259` 等 | 数据可视化与插画使用自定义色（`#547C76`、`#E0E9EC` 等） | 属于模块专属资产，允许但需登记，不能当成全局状态色 |

**同类「独立 LifeLine 直角白卡」静态扫描候选**（未逐页截图，需按数据状态确认）：

- `Future.ets:90` 观察邀请设置（已真机确认）
- `LifePresets.ets:68–69` 从预设中选择 / 逐项核实
- `DailyMail.ets:56` 继续未保存的修改（需有草稿）、`DailyMail.ets:104` 往日信纸行（作为 `DiaryHistory` 子组件时通常在面板内）
- `DiaryEditor.ets:339–340,354` 底稿 / 已保存版本 / 放弃草稿
- `FutureRecords.ets:210,319,353` 总开关已关闭 / 查看这项观察 / 打开原始时迹
- `NativeMail.ets:135,137,139,144` 查看原始记录 / 原始事项 / 当月记录 / 预约记录
- `NativeScheduled.ets:199` 回到关联事项、`Past.ets:182` 回到聊天中的原时迹
- `WantObjects.ets:63,157` 梦想提醒 / 习惯提醒

### 3.4 关于「直角的画框」

按你补充的截图，直角问题不是图片本身，而是**独立摆放的 `LifeLine` 白条**：

- 组件定义 `Paper.ets:145` 写死 `borderRadius(0)`，设计意图是作为面板内的分隔行。
- 一旦像 `Future.ets:90` 那样直接放在页面根列里，就变成一块白色直角卡，和相邻 24px 圆角 Hero / 面板明显不是一套语言。
- 修复方式二选一：把这些调用包进 `LifePanel`，或给 `LifeLine` 增加 `standalone` / `radius` 参数，在独立使用时输出 24px 圆角并裁剪。前者不改公共组件、影响面最小。
- 另两类 0 圆角是例外：面板内的通栏列表行、全屏照片查看器。

---

## 4. 建议的收敛顺序（未执行）

1. 先处理独立 `LifeLine` 直角白卡：`Future.ets:90` 等调用包进 `LifePanel`，或给 `LifeLine` 增加独立圆角参数；逐页核对上面清单。
2. 修正 `DiaryBlocks.ets:95` 图片缺省圆角，按 `radius.photo` 补上。
3. 把 `radius.photo` / `radius.bubble` 补进 Web 生成源，由 `build-harmony-design.mjs` 生成原生常量；再用新常量替换高频硬编码圆角（12 / 24 / 16 先接，长尾逐页清）。
4. 补齐原生缺失的语义色常量；一次性 UI 色迁到 `designTone` 或登记为模块资产。
5. 按 `AGENTS.md`：改完原生代码后跑相关测试与签名构建，并用 `scripts/install-device.ps1` 覆盖安装到当前 USB 真机再验收。
