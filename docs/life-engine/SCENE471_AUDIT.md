# 471 场景独立验收：来源路由是否兑现原型行为

**集成复跑（2026-12-08）：独立审查套件 43/43 通过。** 原六个高优先级及次要反例已在正式新路由复测（`RETEST-04/05/08/09/10/11`）。表单追加测试覆盖配置、共享授权候选、旧断点计时、推荐入口、新建来源编号等；这些是 Node 下的正式命令及表单投影测试，不是 ArkUI 或 USB 真机逐项验证。

**下文为首次独立审查的历史记录（当时不通过）。** 末次仍有 5 项 P1、1 项 P2；未发现已证实的 P0。主要问题不在于找不到场景，而在于新入口选用了含义不同的旧处理器，或写入方与简报读取方没有读同一种事实。旧预设回归通过与新源行为不达标并不矛盾。

## 可复跑的证据

- 正式工作树 只读；独立测试在 `plus471-audit` 工作树运行。测试只创建内存手帐，调用 `LifeApplication.runOwner`、`refreshLifeEngine`、按需调用 `refreshDelegations`；重启重新构造应用，仓库 `load` 走 `decodeLifeState`。视图和闹钟使用正式投影。未写主目录业务文件、未构建或操作设备。
- audit 分支底本 `3c887ea` **不包含**用户同步的全部 WIP。验收时两树 `entry/src/main/ets/model` 下 78 个 `.ts` 文件的集合摘要均为 `84b9466b969793daf33f8d5eabb0e39bc4b6f7069fa91d69f8df427daf11584a`（文件名排序，逐个 SHA-256 流输入 `文件名、NUL、文件字节、NUL`）。原型 `docs/user/高保真/THIS_LIFE_生活预设471场景完整版_v01.html` 统一 LF 后 SHA-256：`f9a66a86785e2c498f19c8408e3b6a87382ee7b8a318499ed8bad22d7d385e73`。测试读取原始目录，并在独立 JS 上下文执行原型的三个纯业务批次，不加载其 UI、存储或网络。

```powershell
# 在包含上述 WIP 的 audit 工作树中，Node v24.14.1
node --test --test-reporter=spec tests/scene471-independent.test.mjs
node --test --test-reporter=spec --test-name-pattern='AUD-04|AUD-05|AUD-08|AUD-09|AUD-10|AUD-11' tests/scene471-independent.test.mjs
```

独立套件 **25 项，19 通过、6 失败**；失败项是期望正确行为的普通断言，未标为 skip/TODO。对照：audit 的 `life-engine-v1`、`life-presets`、`engine-presets`、`scene471-routing` 四套原有测试 **102/102 通过**；从主目录只读运行 `scene-{rhythm,records,events,advanced}471` 四套原有测试 **58/58 通过**。后两组不计入独立通过数。

## 阻断项（按修复优先级）

| 级别 / 用例 | 正式入口、最短实证 | 与原型的差异 / 影响 |
|---|---|---|
| **P1 AUD-05：已核实账单可超付** | 从 LS-313 源建信用卡账期，正式 `record_delegation_amount` 先核实 10000 分，再记一笔 10001 分；返回 `OK`，重启 `payments[0].amountMinor === 10001`。 | 原型 `billPay` 拒绝超过当期余额；同一事实账本已不自洽。没有发生真实银行扣款。 |
| **P1 AUD-08：零到账凭据可结清退款** | LS-095 未登记总额、没有任何部分到账；只传实际时间的 `complete_delegation` 返回 `OK`，重启 `status='completed'`，`completion` 里没有金额。 | 原型 `followDone` 拒绝：金额型跟进须已知总量且已收等于总量；不催/停止不是已收款。 |
| **P1 AUD-10：共同账单的核账被路由为垫付分摊** | 分别建旧 LS-325 与新别名 LS-460。旧实例显式登记实际垫付 100 元，账本正确；新实例初始只有 `b3Split, stop`，向本期提交“核实 100 元，尚未付款”返回 `INVALID_ARGUMENT`。 | 原型生成独立月期、`paid=0` 和两份成员份额；向成员结算与向服务方付款分开。旧 `b3Split` 会记 `settledMinor=amount`，绝不能用它模拟“核实”。影响 LS-325/460 的新入口，不是旧记账功能坏了。 |
| **P1 AUD-11：未能授权同房间账单进入未来财务简报** | `life` 中 LS-316 已核实待付 **43.21 CNY**。从 LS-334 源新建，不能选既有账单；可用动作仅 `obligation, stop, scene471Pause`，正式设来源命令为 `INVALID_ARGUMENT`。 | 原型显式选中该账单即汇总 43.21，且无需在简报再登记一笔义务。当前实现只看简报自身的义务；隐私反例 AUD-01 已修好，但没有补上正向授权的功能。 |
| **P1 AUD-09：部分恢复后丢失已配置的下次验证** | LS-368 配 7 天，12 月 9 日记录“部分恢复”；重启后该实例的未来闹钟为空。 | 原型 `inspect` 结果为 `issue=true` **且** `next=2026-12-16`。旧专用处理器保留当前问题，但只在成功验证时重新排程。不是要求把部分恢复记录成成功。 |
| **P2 AUD-04：轮值来源误用自由文本执行人** | 新 LS-461 与旧 `MY-rotation` 各配置成员甲/乙。提交丙为实际执行人：旧版按原契约接受；新版也 `OK`，重启留下 `甲 → 丙`，轮到乙。 | 原型 `rotationDone` 要求执行人是列表成员。旧版是另一种合法产品行为；共享成员数据或全面禁止旧版代办都不是正确修复。 |

## 具体修正建议（未改生产代码）

1. **AUD-11：保留隔离，补上真正的来源选择。** 最新 `EnginePresetView.ts:421–426` 已传 `{kind:'finances',instanceId:p.id,...}`；它正确地不读别的实例，但无法读取用户明确选中的账单。LS-334 新安装应走 `SceneRecords471Sources.ts` 的 `selected` + `report`，仅汇总 `sources ∩ 当前可读实例`，同房间、每次重验，空集返回空。不要撤销 `instanceId` 修复来恢复全局聚合，也不要复制选中账单到简报。对旧简报保留原登记的义务；从未授权过的其它来源仍为空。
2. **分开“新建采用的定义”和“可读取的历史定义”。** 在 `Scene471Routing.ts:7–21` 让新源 `095/313/325/334/368` 走 `scene-LS-*`，LS-460 自然继承 325；LS-461 新建走 `scene-LS-461`，移除当前 `return 'MY-rotation'` 的新建特判。`existing:...`/旧实例继续原 `presetId` 调度。以上是建议实施路径，不是把编号移入列表就算修好：更新源表、表单、Web/ArkUI 分支、现有静态断言，并重跑真实命令。若选择不改 313/095 路由，也必须在**正式命令**而非仅表单中检查：`payment > 0 && amountKnown && payment <= actualTotal - paid`；金额型 `finish` 必须 `verifiedTotal !== undefined && received === verifiedTotal`，不能把“预计”当“已核实”。
   - **兼容陷阱：** `LifeEngine.ts:142` 与 `Delegations.ts:69` 恢复快照时也检查 `scene471AcceptsSource`。不能让新建路由表的变化使旧快照不再可读。建议新增 `canReadStoredSource(presetId, sourceId)`，只接受目前/明确历史对应对（含 `MY-rotation ↔ LS-461` 和别名）；安装仍严格用 `canInstallSource`，保留来源，不改历史事实。在切路由前先留带来源 WIP 快照作固定迁移 fixture；旧实例关联按实例 ID 保留而非按显示名迁移。
   - **AUD-10/04：** `PlusBatch3Application.ts:198–214,281–295` 是实付后拆分/旧轮值；不要在它们上面补假期次或重写历史责任人。正式源应落到 `SceneEvents471Bills.ts` 的 `BillVerify/BillPay/SharePay` 与 `SceneAdvanced471Turns.ts` 的成员校验、换人和撤销。已有 `scene-events471` 共同账单用例及 `scene-advanced471` 轮值用例直接构造 `PresetTxn` 测了正确分支，却没有证明从该源安装能到达它。
   - **AUD-09：** 新入口走 `SceneRhythm471` 的 `check`：用实际检查日期加用户选择的间隔排下一次，用 `issueResults` 单独保存/呈现风险；不要进入 `EnginePresetApplication.ts:358–370` 中只在 `result==='verified'` 时推进的旧恢复验证流程。
3. **保留已修复的跨域回归。** AUD-01 原先在 `life` 的空来源 LS-334 看见 `work` 的 9876.54，即使已关工作房间历史；末次同一反例通过。AUD-02 原先 LS-316 核实 100 元、12 月 8 日实付 12.34、12 月 18 日到期，已选来源的 LS-336 实时明细及快照均漏算。末次 `SceneRecords471Sources.ts` 已读取 `bill_payment` 的最新有效 revision 并用 `minorOf` 还原分值；独立用例核对实时、保存、撤销后实时移除、撤销来源后快照隐藏，均通过。两项均不计入当前失败。

## 已验证与未验证的界线

- **目录**：60 个旧 ID 保持；471 个源、454 个规范定义、17 个别名关系。418 个源走 406 个新定义；53 个源复用 48 个旧定义。这里只验证身份和分派，不代表 471 个业务均已验收。
- **六类 rhythm 共 199 个源，每个至少一次真实业务动作 + 重启读取结果**：daily 19、once 23、cycle 108、check 7、follow 27、invite 15。190 个走新域，9 个走旧适配器。新域逐源重放同一旧 revision 并断言拒绝且不写入；检查了实际 observation、slot completion ID、取消状态或下次日期。只证明所执行动作，不冒充完整生命周期逐项通过；尤其 095/368 的基本写入成功与上述反例同时成立。
- **期次/别名**：同房间同标题的 LS-324/446 分开核账，向另一实例的期次 ID 下命令被拒绝；12 月付款、跨年滚期、重启撤销均不动另一本账或 1 月未知金额。LS-436 与旧床单委托并存、LS-464 与旧客户版本记录并存；另测 LS-279 部分归还、LS-441 部分收货、LS-416 仅结束指定临时模式。
- **跨域/隐私**：暂停后跨过一个时段再恢复，重复 refresh 不补发暂停期回执，次日只发一次，兄弟实例照常。LS-424/426 可暂停/恢复选定别名实例，拒绝操作受保护时段和另一房间；同名实例与历史不合并。LS-147 显示已选未结 follow，停止后消失；已选 follow 的实际金额可汇总，撤回房间历史可见性后实时和保存简报均隐藏原明细，不删除原事实。受限手机端命令拒绝，本轮样本未进入 LAN 投影。
- **已转绿，不列缺陷**：AUD-06 在早一份 WIP 能复现“计时结束并确认却不进时长简报”，末次同步的实际 `LS-018 → LS-150` 已通过（5 分钟）；保留回归断言。AUD-03、07 也是对照，不是当前问题。
- **未覆盖**：其他域是独立抽查，不是对余下 272 个源做全部动作；未验收 ArkUI/Web 界面、USB/HAP、锁屏实际送达、外部账户或云服务。闹钟为正式计划投影，不是系统投递证明；所有金额都是隔离手帐的合成记录。
