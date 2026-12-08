# 《此生》生活伙伴 · 行业设计研究 02：Mystic Messenger / The Ssum

日期：2026-12-08。状态：研究与设计推导，不是冻结需求。V1 不依赖 AI；不建设伙伴独立生活，不引入好感度惩罚。

## 一、案例事实
- Mystic Messenger（Cheritz，2016）：约11天的实时剧情，聊天室、短信、电话、邮件等媒介联动；角色可在群聊后私聊或来电延续话题。2016 Siliconera 体验文章记录不同角色在不同媒介中的表达区别。
- 2018 Honey's Anime 对开发团队及声优访谈：电话录音需要进入真实通话的表演情境，而非只读普通对白。
- 2018 Crunchyroll 访谈检索摘要：The Ssum 的生产目标是每天编写一天份量的剧情；为降低美术生产耗时调整素材制作方式。原页面正文未能完整读取，此点按检索摘要保存，待复核。
- The Ssum 2022 正式推出，后续 Google Play 开发者介绍明确提及某角色从200天追加165天到365天；按用户日程提供互动是其设计方向。不能把单角色的365天当成全部角色的覆盖。
- 批判性资料：Sarah Christina Ganzon（2018在线发表、2019卷期）研究 Mystic Messenger 的实时互动与情感劳动，指出错过互动的付费补救等机制将玩家时间商品化。The Ssum 商店评论及 Reddit 用户也有固定日程、通话/聊天等待、修改日程收费等体验反馈；仅为个案，不代表全体玩家。

## 二、此生设计推导
1. 跨媒介连续事件：一条生活话题可经过文字问询、延时通话、晚间纸条、长期回忆。用同一事件实例、前序回应和事实引用联系起来。不是每个触达各开计时器。
2. 关系以用户的生活为中心：角色不需要用户照顾自己的情绪或追随自己的作息。用户错过非必要互动不惩罚、不丢失已预约的语音或重要事实，不付费买回错过的时间。
3. 真实时间不等于硬性时间表。区分时间窗（适合问候）、相对延时（回应后）、绝对预约（时光电话）、状态触发（完成/开始/休息）、回归触发（重新打开）、低频抽样（偶发惊喜）。重要约定独立于关怀频率预算。
4. 电话是一种演出协议：开场、停顿、可选回应、分支语音、结束；可预录实现，不需要实时语音模型。应用内接听与锁屏系统级触达必须分别验收。
5. 不制造人为等待。需要稍后回访时，应允许用户关闭应用、自由安排现实生活。不能把消息播放速度或等待消除作为收费摩擦。
6. 内容生产采用可复用机制 + 手工事件编剧，短事件、连续事件、现实活动剧本和特殊演出分别预算。事件可引用经许可的项目、日期、关系、记录等变量；不根据自由文字虚构事实。
7. 可售卖角色剧本包、专属声音、美术与演出，保留基础关怀、重要预约接听和数据读取/导出。付费意愿未验证，不冻结价格。

## 三、试验事件：出去走走
- 上午时间窗，询问今天是否想出去走走。
- 明确选择「下午可能出去」后，允许约定下午再次询问。选择不想去或忽略则正常结束或按设置跳过，不认定用户没有出门。
- 午后按授权方式进行轻量回访或模拟来电；若不接听，提供可回看的语音/记录，无扣分。
- 仅在用户确认已外出后，可于晚间邀请记录看到的东西或照片。
- 用户选择收藏时可在未来经许可召回；未收藏不意味着应删除普通事实。
- 验收：跨日/重启、拒绝、超时、暂停、前序事件取消、同一实例去重、事实修改、权限撤销、系统通知与应用内状态分离。

## 四、原始出处
- Google Play Mystic Messenger: https://play.google.com/store/apps/details?id=com.Cheritz.MysticMessenger
- Siliconera (2016-09-20), Mystic Messenger Is A More Social Otome Game: https://www.siliconera.com/mystic-messenger-social-otome-game/
- Honey's Anime (2018-08-20), Mystic Messenger Development Team interview: https://honeysanime.com/honeys-anime-interview-mystic-messenger-development-team-sujin-ri-developer-founder-of-cheritz-co-soojin-kang-voice-actor-young-sun-kim-voice-actor-ho-san-yi-voice-actor-kyuh/
- Crunchyroll (2018-09-24), Otakon interview: https://www.crunchyroll.com/news/features/2018/9/24/did-you-get-mysterious-messages-the-mystic-messenger-cast-talk-about-how-they-got-started-in-voice-acting-and-more （正文读取受限，引用搜索摘要待复核）
- The Ssum 官网：https://ssum.cheritz.com/
- Google Play The Ssum: https://play.google.com/store/apps/details?id=com.Cheritz.TheSsum.ForbiddenLab
- Otome Kitten (2022-08-16), launch: https://otomekitten.com/2022/08/16/the-ssum-releases-worldwide-today/
- Ganzon, Investing Time for Your In-Game Boyfriends and BFFs, Games and Culture 14(2), 139–153: https://doi.org/10.1177/1555412018793068
- 玩家个案：https://www.reddit.com/r/Ssum/comments/wx4pg7/ ; https://www.reddit.com/r/mysticmessenger/comments/1bxu4lh/

没有读取完整商业游戏脚本、调度源码或全量玩家数据。所有此生事件方案均为原创设计假设，需原型和实机验证。
