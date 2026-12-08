# 《此生》生活伙伴 · 技术预研 06：最小叙事运行时

日期：2026-12-08。研究提案，未冻结需求，未实现。V1 完全本地、无 AI，不模拟伙伴的独立生活。

## 已核查仓库
- entry/src/main/ets/model/LifeApplication.ts：同步单写入边界；execute 克隆状态、apply、保存 repository、成功后替换内存状态；runtime.now/roll/id；当前公开业务事件类型仅 session.finished、session.anomaly_detected、task.completed。不得假设已存在任意事件总线。
- Journal.ts：LifeBook、LifeNote、clock、traces、bookmark 等。
- Proactive.ts：6 早安、4 晚安，时间窗、权重、冷却、日去重、通知映射、日记邀请。
- Future.ts：观察邀请独立频率控制。
- LifeEngine.ts：确定性事实/策略/事务，已有兴趣召回等策略，先核查复用，禁止平行重造生活事实。
- 手机主账本、Windows 配对副本：伙伴实例的选择和写入原则上只由主账本负责；副本不能自行再次触发；离线能力依现有命令授权范围，不擅自扩展。

## 工具参考与取舍
Ink 的脚本编译 JSON、Yarn Spinner 的 Dialogue Runner/变量/Line Provider/commands、Ren'Py 的存档与控制流可借鉴。现阶段建议小型共享 ArkTS/TS 数据解释器而非直接移植完整引擎，尚未做兼容性原型，保留后续评估。
- https://www.inklestudios.com/ink/
- https://github.com/inkle/ink
- https://docs.yarnspinner.dev/components/dialogue-runner
- https://www.renpy.org/doc/html/save_load_rollback.html

## 最小架构
1. 内容包：定义 ID、版本、触发、条件、主体范围、冷却/频率、节点、资源和权限。创作格式可为 JSON/YAML，构建期校验后产出规范 JSON；运行时只解释受控指令，不 eval，不加载任意代码。
2. 事实适配：由现有业务状态提供带类型、权限、来源的只读事实；unknown 与 false 分离。状态触发只来自权威业务提交/已验证事实变化。已有事件总线不够时，增加窄范围内部提交钩子或可持久化事件游标，不能把 agent 公开接口当内部全量总线。
3. 调度：区分实时业务触发、时间窗口、显式预约、相对延时、回归触发；按资格、频率预算、权重选择，保存选择结果。业务提醒独立，不参与普通关怀随机竞争。时间窗过期可舍弃，预约按明确补偿策略，回访重新验证事实。
4. 解释器：say/voice/image/music/wait/choice/branch/random/query/set_state/schedule/offer_action/call/letter/end 为候选指令；先实现 say/choice/branch/schedule/end。wait 的短演出和跨时间持久化 schedule 分开。offer_action 只能通过已验证命令和用户确认执行，台词不改变事实。有限执行步数、无无限循环。
5. 实例：instanceId、definitionId/version、subjectId、currentNode、status、pendingChoice、dueAt、expiresAt、选择/投递收据。可并行、跨重启、按实例隔离。已发生的台词保存快照或保留版本，不因更新剧本改变历史；升级缺旧版时明确定义迁移或安全结束，不重复发出业务动作。
6. 持久化：事件状态与聊天消息尽可能同一 LifeApplication 提交；外部通知/音频等不可事务化副作用使用持久化待投递记录和稳定 ID 对账，不承诺 OS 级严格恰好一次。隐私撤回和主体删除阻断未执行事件。音频权限与主账本同步另外设计。
7. 平台演出：运行时输出结构化演出意图，聊天、来信、声音、来电由各端呈现；不能因为 UI 播放中断而重复提交事实。

## 鸿蒙实机阻塞优先验证
官方代理提醒可在进程退后台/终止后由系统按预先登记时间通知，不代表任意条件脚本能后台执行。部分设备受管控，需申请开放能力及通知授权。官方当前普通应用数量限制 API 26+ 64 个，API 25及以下 30 个；无权限可能为零。日历 Kit 替代须用户授权且符合场景，不能假装等价锁屏来电。常驻后台任务有合规条件，不为随机关怀滥用。
- https://developer.huawei.com/consumer/cn/doc/HarmonyOS-guides/agent-powered-reminder/
- https://developer.huawei.com/consumer/en/doc/harmonyos-references/errorcode-reminderagentmanager/
- https://developer.huawei.com/consumer/en/doc/harmonyos-guides/background-task-overview/
第一步测试前台、后台、进程终止、锁屏、重启、拒绝通知、权限未申请、配额满、时间变更与点击路由。应用内模拟来电与系统级响铃分开验收。长期预约事实与有限 OS 队列分离，明确离线且长期不打开时无法滚动安排的限制。

## 最小技术验证
A 时间窗早晚安迁移兼容；B 收工按真实提交触发且不重复；C 午餐选项后两小时回访，重启仍恢复，取消后不发；D 旧项目双主体隔离、事实撤销和隐私变化；E 预约录音，错过可重看且不受随机预算影响；F 剧本版本变化时未完成实例可迁移或结束。先用文字和简单 UI，不制作正式人设素材。
开发期使用 fake clock、注入随机、内存仓库和真实持久化回归，批量模拟多个人设/记录密度/日期，统计触发、重复、过期、沉默、不可达节点、无终止循环、未授权读取及跨主体串线。编译器校验 ID、类型、节点可达、资源引用、条件组合、循环上限、版本。后续再开发编辑器和正式内容包。
 
未运行代码、未实机验证、未检查完整端侧适配与构建配置。以上不属于已交付实现。只提交本研究文档。
