# 此生 · 生活伙伴 / 示例剧本
# 一行一条台词，> 表示随机变体；选项与节点采用稳定 ID。
@facts minutes active wantsFollowup
@scopes daily work

@event morning
@trigger window 07:00 10:00
:: a say -> z
> 早安。
> 早啊，今天也慢慢来。
:: z end
@end

@event evening
@trigger window 21:00 23:30
:: a say -> z
> 晚安，明天见。
:: z end
@end

@event lunch
@trigger window 11:30 13:00
@cooldown 7d
:: a say -> b
> 今天准备吃什么呀？
:: b choice
- yes 下午再问我吧 -> c
- no 不聊这个啦 -> z
:: c schedule lunch_follow 2h -> z
:: z end
@end

@event lunch_follow
@trigger followup
@ttl 3h
:: a say -> z
> 后来决定吃什么啦？
:: z end
@end

@event work_end
@scope work
@subject subject
@trigger signal session.finished
@if minutes gte 60
@cooldown 30m
:: a say -> b
> 收工！
> 辛苦啦。
:: b branch active eq true ? c : z
:: c choice
- yes 明天提醒我继续 -> d
- no 不用啦 -> z
:: d schedule work_follow 1d -> z
:: z end
@end

@event work_follow
@scope work
@subject subject
@trigger followup
@if active eq true
:: a say -> z
> 昨天说好今天再来问问。要继续吗？
:: z end
@end
