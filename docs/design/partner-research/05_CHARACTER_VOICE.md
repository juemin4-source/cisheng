# 《此生》生活伙伴 · 行业设计研究 05：人格、倾听与媒介叙事

日期：2026-12-08。状态：研究笔记，不冻结产品需求，不改生产代码。延续 V1 无 AI、无伙伴独立生活、不以好感度或关系惩罚驱动互动。

## 1. 原始资料及设计启发

### VA-11 Hall-A (2016)
- 任天堂 2019 开发者访谈：选择传统上作为配角的酒保担任主人公，关注宏大世界中的普通生活。https://www.nintendo.com/jp/topics/article/bb8cce01-8827-11e9-b641-063b7ac45a6d
- Sukeban Games 2025-06-18 官方问答再次解释该切入点。https://sukeban.moe/index.php/2025/06/18/sukeban-visions-qanda-revisited/
- Game Developer 2016-07-12，Fernando Damas 解释调酒如何成为隐含对话选项：饮料种类及配制影响后续对话。https://www.gamedeveloper.com/design/a-breakdown-of-the-drink-choice-mechanic-in-sukeban-games-i-va-11-hall-a-i-
- 推导：人格通过对普通事物的态度体现，不需要自编生活史；现有用户操作可以成为叙事分支输入，减少额外选项。业务操作结果必须明确，隐藏的只是非必要演出。

### Coffee Talk (2020)
- Mohammad Fahmi 2018 开发日志：将故事和氛围视为核心，以减法设计去除非必要玩法。https://www.gamedeveloper.com/design/coffee-talk-devlog-1-how-the-game-came-to-be-the-seed-the-anxiety-and-the-belief-of-design-by-subtraction
- Toge Productions 2020 访谈，构想为雨夜、温暖饮品、音乐、谈话；受《深夜食堂》启发。https://unwinnable.com/2020/04/29/cozy-in-the-cafe-kris-antoni-hadiputra-on-developing-coffee-talk/
- Xbox Wire 2023-04-20 续作编剧 Junkipatchi / Anna Winterstein 访谈：轻量互动鼓励角色敞开心扉；续作需维护既有人格与熟悉感。https://news.xbox.com/en-us/2023/04/20/blending-storytelling-in-coffee-talk-episode-2/amp/
- 推导：记录、保存、安静也属于倾听体验；无演出、微回应、短互动、连续事件、特殊演出分级。普通行为不总需要评价或反馈。角色版本更新须保护辨识度而不是不断换口气。

### NEEDY GIRL OVERDOSE (2022)
- 电ファミニコゲーマー 2023-01-23，制作人斉藤大地及导演とりい访谈：由四位女主角改为一位，以较少界面及 OS/网络服务形式承载编剧擅长的互联网文本；小团队集中制作。https://news.denfaminicogamer.jp/interview/230123a （约105—137行）
- AUTOMATON WEST 2026 访谈：nyalra 表明主题更重视互联网共同体及如何在网络上生活，心理困境不是全部内核。https://automaton-media.com/en/interviews/i-wanted-my-next-game-to-be-entirely-my-own-needy-streamer-overload-creator-nyalra-on-starting-his-own-game-company-and-pursuing-90s-eroge-legacy/
- 推导：用现有聊天、来信、回顾和操作空间承载演出；文化气质、台词和界面统一；先制作一个高质量伙伴。不能移植该作品中依赖、压力、失控、关系维护等机制。

### OneShot (2014 原型、2016 商业版)
- Film Stories 开发者采访，Eliza Velasquez / Nightmargin / Michael Shirt：玩家与 Niko 是两个能对话的主体；以平常态度处理打破第四面墙；2014 年关闭游戏导致主角死亡的设计在后来 Steam 版移除；主机版改用虚拟桌面解决平台边界。https://filmstories.co.uk/features/breaking-the-fourth-wall-in-video-games-for-fun-and-profit/ （76—89行）
- 推导：不需要把用户扮演成虚构主人公，伙伴直接回应现实用户；将软件特有能力作为叙事媒介，但必须明确权限、来源和边界。不擅自读取桌面文件、不假装监控现实、不因为离开应用而惩罚用户。

## 2. 此生人格设计候选规范
- 人格内核：价值观（珍惜普通日子、尊重创作和休息、好奇、时间意识）→ 观察角度 → 行为选择 → 语言与演出。上述是提案，不冻结人设、年龄、性别、外形。
- 用角色能辨认出的态度而非同义替换塑造辨识度。例如「工作暂时失去了对你的所有权」「接下来十分钟可以毫无生产价值」仅适合某些轻松情境，避免在重要事务、负面情境滥用幽默。
- 专属词汇及意象（书签、续写、小型冒险、人类维护时间）只用于角色台词或可选演出；操作标签保持直观。避免过度口癖。
- 日常操作是事件输入：计时开始/结束、断点保存、用户确认完成/暂停、照片收藏、主动休息等。只按实际动作判断，不推断用户的思想或情绪。
- 两种语言：普通业务反馈清晰、可预测、无歧义；角色语言鲜活但可跳过，且不能隐瞒失败或冒充事实。
- 剧本制作前先定角色声音：同场景写多个角度，盲测能否辨认同一角色；去除口癖后是否仍有独特性；在无画面、无配音时能否成立；与严肃情境匹配；无高压和关系惩罚。
- 事件示例：收工后的轻量幽默；保存照片时只确认、偶发邀请命名、经授权未来召回；重新打开旧项目的书签；预约来电。全部为原创提案，不需要 AI。

## 3. 下一步建议
行业研究已覆盖日常相处、真实时间、跨媒介、编剧/演出、模块化事件架构、人格与减法设计。建议先写角色声音规范及 8—12 个代表短篇并试玩，再决定后续案例与批量制作规模。此数量为试验预算，不是冻结需求。可选后续重点是长期语料管理和模拟验证，而不是继续泛化综述。

## 4. 边界
未逆向商业作品或获取完整事件资源；不将开发者设计意图视为实证因果，不估计市场转化率。上述设计推导未在此生实机验证。未改生产代码。
