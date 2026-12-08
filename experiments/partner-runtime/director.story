@scopes daily
@asset hello voice 1
@event voice_scene
@trigger signal demo.voice
@style rest voice 2 1
@ttl 10m
:: a cue-await voice hello 30s -> b else f
:: b say -> z
> 刚才的话听到了吧。
:: f say -> z
> 没关系，文字也一样。
:: z end
@end

@event quiet_note
@trigger signal demo.note
@style hobby chat 1 0
:: a say shuffle -> z
> 今天有没有什么想记录的？
> 有趣的小事也可以留下来。
:: z end
@end
