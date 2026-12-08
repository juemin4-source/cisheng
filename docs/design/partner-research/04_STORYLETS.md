# 《此生》生活伙伴 · 行业设计研究 04：系统化叙事与 Storylets

日期：2026-12-08。状态：研究提案，未冻结需求，未改动生产代码。继承无 AI、无伙伴独立生活、无好感度惩罚原则。

## 案例与证据
- KONAMI《心跳回忆》官方历史（1994-05-27 首发）：https://www.konami.com/games/tokimeki/about/index.html
- Famitsu 2025 初代重制版攻略：角色登场可依赖属性、行动、日期和先前事件；朝日奈夕子需先出现特定事件多次。攻略为可观察行为证据，并非原作引擎源码。https://www.famitsu.com/article/202505/41535
- 2008 桥野桂访谈：Social Link 的核心为人与人之间的小世界与联系；Persona 4 的日程及对话选项扩充。https://mollielpatterson.com/katsura-hashino-persona-4/
- Persona 3 Reload 开发访谈译文：宿舍日常和 Link Episode 扩展人物表现，后者可发生于特定剧情期间。https://personacentral.com/p3r-developer-interview-production-gameplay/
- 《公主 Maker 2 Regeneration》发行方资料：日程管理、持续显示角色状态参数。https://prtimes.jp/main/html/rd/p/000000009.000123106.html
- 2024-10-01 4Gamer 《Princess Maker Children of Revelation》开发访谈：设计成长相册记录一次游戏历程而非仅收藏结局；当时为开发中项目，不能当成已交付现状。https://www.4gamer.net/games/842/G084232/20241001023/
- Emily Short 2019 Storylets: You Want Them：内容、前置条件、状态影响；可组合事件与局部分支。https://emshort.blog/2019/11/29/storylets-you-want-them/
- Emily Short 2016 Beyond Branching：QBN、salience-based、waypoint 叙事。https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/
- Failbetter 2012 StoryNexus 开发日志：小故事由可变状态控制并反过来影响状态。https://www.failbettergames.com/news/storynexus-developer-diary-2-fewer-spreadsheets-less-swearing
- Failbetter 2015 编剧规范：尽量少新增状态变量，确保中断后可找回故事。https://www.failbettergames.com/news/fallen-london-writer-guidelines-part-ii
- StoryNexus 是历史实践，不建议依赖其在线服务（官方宣布 2026-01-27 关闭）。https://www.failbettergames.com/news/storynexus-worlds-will-shut-down-on-27th-january-2026

## 对此生的架构推导
建议采用模块化叙事单元，而非全局 Galgame 分支树。Storylet 内可有小型分支；跨事件通过事实、事件实例状态及显式选择关联。并行故事以实体 ID 隔离（同类两个项目独立）。不建全局玩家等级、不把事实转换为人格评分。

三类状态分离：
1. 生活事实：项目、时迹、关系、记录、预约，由既有 LifeApplication 业务接口管理。缺记录不是否定事实。
2. 事件状态：未触发、候选、已投递、已回应、待后续、结束/取消；记录定义版本、实例、主体、选项、投递记录，不能污染生活事实。
3. 表达偏好：触达权限、静默/频率、角色风格、主题偏好；不等同好感度。

选择机制：首先硬筛选事实、授权、时段、主体可用性、冷却、互斥、前序依赖；再按事件优先级/情境相关性/新鲜度与用户偏好选择，保留静默。相对延时回访独立实例，到期重新验证，过期正常结束。重要用户预约和事务不能参加随机关怀竞争，使用现有确定性业务链。用稳定种子或持久化选择结果防重启抽取漂移。选择完成与投递状态原子提交或幂等重试。
 
事件定义候选字段：id, version, scope, subjectType, trigger, preconditions, priority, weight, cooldown, maxOccurrences, mutexGroup, contentVariants, choices, effects, followUp, expires, deliveryPolicy, privacyScope。并非已冻结 schema。
 
新增剧本应优先复用已有状态，禁止每条事件都创建新的全局 Flag；只有跨事件确有必要的选择/状态才持久化。业务变更须调用现有命令并尊重授权，台词不作为事实。
 
## 原型用例（原创）
- 早安：现实时间窗，允许日常重复、低概率特殊表达与静默。
- 收工：按真实计时结束，提供简短反馈或轻量关怀，不自动判定工作结束了一整天。
- 出去走走：用户明确同意下午回访；如果取消/未确认出门则不得展示假定出门的后续。
- 书签：项目暂停与重新开始；两个项目实例不串线，停用后不追问。
- 成长相册：用户确认项目完成，选择许可范围内的创建记录、里程碑与图片；可编辑/跳过，不虚构叙事。
- 时光电话：明确预约与原始录音，独立于普通关怀调度，错过可回看。
 
## 验收与开放问题
先做代表事件的可运行原型，调试时间旅行（模拟时钟而非改系统时间）、候选日志、取消/拒绝、同主体与跨主体冲突、离线重启、重复投递、跨日、授权撤回、内容版本升级、归档及状态恢复。确认不存在无限循环/无终止回访/永远无法触发事件。正式触达、系统后台限制、数据规模性能需实测。没有逆向上述游戏、没有运行此生代码或验证 500 事件的实际效果；本文为研究推导。
