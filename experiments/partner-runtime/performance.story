# 演出试验：素材仅为注册 ID，不包含真实音视频
@facts title active
@scopes work daily
@locals reply token
@asset desk image 1
@asset welcome voice 1
@asset theme music 1
@asset wave animation 1

@event scene
@scope work
@subject subject
@trigger signal session.finished
@if active eq true
@mutex workscene
@cooldown 30m
@ttl 1h
:: a cue image desk show -> b
:: b cue music theme play -> c
:: c say -> d
> {{fact.title|这个项目}}，辛苦啦。
:: d wait 2s -> e
:: e cue animation wave show -> f
:: f cue voice welcome play -> g
:: g choice save reply
- yes 明天再来问我吧 -> h
- no 不用啦 -> stop
:: h set token "书签" -> i
:: i schedule scene_follow 1d carry reply,token -> stop
:: stop cue music theme stop -> hide
:: hide cue image desk hide -> z
:: z end
@end

@event scene_follow
@scope work
@subject subject
@trigger followup
@if active eq true
@ttl 3h
:: a branch local.reply eq "yes" ? b : z
:: b random
- 70 -> c
- 30 -> d
:: c say -> z
> {{local.token|旧记录}}：今天要继续{{fact.title|这个项目}}吗？
:: d say -> z
> 回来啦，今天也慢慢来。
:: z end
@end
