@scopes work
@arcdef project_story work subject beginning return
@capability bookmark.save 1 work subject

@event beginning
@scope work
@subject subject
@arc project_story beginning
@trigger signal session.finished
:: a offer bookmark.save 120s 留个书签 -> b else f decline d
:: b say -> c
> 书签保存好了。
:: c advance return -> z
:: f say -> z
> 没能保存，稍后再试吧。
:: d say -> z
> 好，先不留啦。
:: z end
@end

@event return
@scope work
@subject subject
@arc project_story return
@trigger signal project.resumed
:: a say -> b
> 欢迎回来。
:: b advance complete -> z
:: z end
@end
