# 471 原始编号：磁盘重开后的业务验收

2026-12-08，Node v24.14.1。按最终路由连续两次独立全跑：**471 / 471 条业务链通过**。两次生成的 `SCENE471_RUN_EVIDENCE.json` 字节一致（LF，SHA-256 `1ceafa1b861f84e938dff5cec316c19c56b0cecbce8b5c6f187ab639b2ce1b10`）。这不是对 471 项所有分支或设备表现的全通过声明。

```sh
node scripts/verify-scene471-effects.mjs
node scripts/verify-scene471-effects.mjs --only LS-083,LS-144,LS-461
node scripts/verify-scene471-effects.mjs --only LS-338,LS-339
node scripts/verify-scene471-effects.mjs --catalog-scope --only LS-338,LS-339
node --test tests/scene471-report-scope.test.mjs
```

- **基线**：在 evidence 树运行；从主目录只读同步最终 `Scene471Routing.ts`、`SceneRecords471Sources.ts`、`EnginePresetDefinitions.ts`。复跑时需要对应的 471 集成代码和本次的 `SceneRecords471.ts` 新建表单修正；不需要 HAP、设备或真实手帐。
- **范围**：对照原始 HTML 逐号跑 LS-001 至 LS-471。462 项新建为 `scene-*`；9 项使用保留的 8 个专用定义（034、071、108、166、352、354、376、383，别名 457 另行建实例走 108）。总计 454 个规范定义；17 个别名逐一独立执行；LS-424 至 LS-432 九项维护全部包含。历史已安装实例不按新入口重写。
- **隔离和判定**：每项从 `freshBook()` 开始，JSON repository 位于本次运行的临时目录，业务时钟从 2026-12-08 09:00 UTC+08:00 开始。通过 `LifeApplication.runOwner` 配置、保存；用 `decodeLifeState` 和新 `LifeApplication` 重开；按真实详情的目标及当前 revision 提交动作，并对金额、原事实、时间或状态变化等作断言。业务动作后再重开核对手帐、引擎和委托投影。没有把打开页面、单独 stop/pause 或弱存在性判断当作证据。维护的权限/同步/备份记录是人工检查结果，不是 OS/远端投递凭据。
- **输出**：全量运行原子替换 `SCENE471_RUN_EVIDENCE.json`，键为原始编号，每项只有 `persisted` 和 `effect`。只写通过项；失败输出编号、断言及堆栈并以非零码退出。`--only`（包括 `--catalog-scope` 诊断）不写清单。

## 最终路由：从 468 到 471 的三项

原样同步重跑先得到 **468 通过、3 失败**，其余 468 项没有沿用缓存。修的是下面三条验收链，不是把旧链改标成功。

| 原编号 / 表单 | 旧断言为什么失败 | 最终路由的实测证据 |
| --- | --- | --- |
| LS-083 查日程冲突 | `conflict` 模式不提供预留空档的 `a471Reserve`。 | 登记交接 10:00–11:00、面谈 10:30–11:30，精确断言唯一冲突为 10:30–11:00。确认重叠后，回执绑定该时段对，冲突消失，两份原安排起止均未改变。 |
| LS-144 今天安排一览 | 所选来源是过去的手记，不是未来窗口中的日程；不能把“1 条实际记录”当安排。 | 选同房间的 `scene-LS-083` 实例，登记当天 10:00–10:30 的交接会议。实时行、`d471ReportSave` 的来源事实及冻结明细都含该会议和起止时间。 |
| LS-461 分工打扫 | 旧断言期待 `MY-rotation`，新建正式路由是 `scene-LS-461`。 | 配甲/乙轮值，非成员丙被拒且磁盘内容不变；登记乙实际替甲完成，回执显示「预定 甲 → 实际 乙」，下轮仍按原顺序轮到乙，计划时间为实际完成后 7 天。旧轮值允许自由文本不是此入口的证据。 |

## 默认值审查：LS-338 / LS-339

**决定：保留原型原文和静态目录，只改这两项正式新建表单的观察方向。** 原始 HTML 的 `window.LIFE_CATALOG` 和静态 `defaultsJson` 一致：两项都是 `mode:finance, gap:7, window:7, scope:past, reportTag:""`。原型 `report()` 的 `past` 按实际收付日期取流水；`future` 按窗口内到期/跟进的未结项目取剩余金额。「待收的钱一览」与「还没结的账单」问的都是尚未结清多少，而非已经收付多少。因此新表单预选 `future`，保留 7 天窗口、显式来源选择和 `past` 选项；并不表示汇总所有历史逾期金额。未修改任何聚合逻辑、存量配置或收付款分录。

| 同一笔来源事实 | 新建不改观察方向 | 新建时显式切回 `past` |
| --- | --- | --- |
| LS-338：50.00 USD 押金，到期 12/09，12/08 收到 12.58 | 待收 37.42 USD | 已收 12.58 USD |
| LS-339：80.00 CNY 账单，到期 12/09，12/08 付出 42.58 | 待付 37.42 CNY | 已付 42.58 CNY |

专项测试修正前 **0/3**（表单及重开均读到 `past`），修正后 **3/3**。它逐个比对原型与静态简报目录，检验其他 `scene-*` 简报未改变初值；又为每个编号在同一手帐先保存过去窗口、再按新默认安装第二个实例，只登记一次收/付。重开核对两份配置、实时明细、冻结窗口（12/02–12/08 和 12/08–12/14）、来源 ID、金额以及来源原件未变。全量 runner **不传 scope 覆盖值**给这两个新建表单；`--catalog-scope` 显式使用静态 `past`，断言历史流水而非未结余额。

## 最终集成与历史交叉回归

主工作目录完成最终回归：**479/479**；其中独立审查套件 **43/43**。两条早期旧路由夹具已替换为核对实际新建路由及旧实例兼容的断言。下表保留早期 evidence 工作树结果，不是最终状态。

| 套件 | 最终快照结果 |
| --- | --- |
| `tests/scene471-independent.test.mjs`（独立原型对照） | **25/25**；旧路由下的 AUD-04/05/08/09/10/11 六个反例在最终路由上均重跑通过，未跳过或改断言。 |
| `tests/scene471-reuse-review.test.mjs`（保留/改派及历史兼容） | **67/67**。 |
| 四域 `tests/scene-*471.test.mjs`、`tests/scene471-routing.test.mjs`、`tests/engine-presets.test.mjs` 和本次默认值专项 | **141/143**。其中两项仍硬编码旧路由，实际失败如下。 |

```sh
node --test --test-name-pattern="catalog setup follows" tests/scene-advanced471.test.mjs
node --test --test-name-pattern="共同账单默认" tests/scene-events471.test.mjs
```

第一项在 LS-461 期待 `MY-rotation`，实际 `scene-LS-461`；第二项在 LS-325 期待 `LS-325`，实际 `scene-LS-325`。两条原测试保留失败结果，未通过修改断言把它们记成绿灯。逐项 JSON 只证明其记录的业务动作，不替代这些回归测试，也不包含 Web/ArkUI/真机验收。
