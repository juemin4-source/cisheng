# 固定公历周年与未知事实安全的组合条件
@facts active minutes weekend
@scopes daily
@event anniversary
@trigger annual 02-29 last 08:00 10:00
@if-json {"op":"all","conditions":[{"fact":"minutes","op":"gte","value":60},{"op":"any","conditions":[{"fact":"active","op":"eq","value":true},{"fact":"weekend","op":"eq","value":true}]}]}
:: a branch-json {"op":"not","condition":{"fact":"active","op":"eq","value":false}} ? b : z
:: b say -> z
> 今天也值得留个纪念。
:: z end
@end

@event weekend
@trigger weekly 0,6 14:00 17:00
:: a say -> z
> 下午好。
:: z end
@end

@event month_end
@trigger monthly 31 last 18:00 20:00
:: a say -> z
> 这个月快结束啦。
:: z end
@end
