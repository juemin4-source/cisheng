# 长期叙事：两个独立事件，以同一项目的叙事标记关联
@facts active title
@scopes work
@flag bookmark work subject ["left"]
@event remember
@scope work
@subject subject
@trigger signal session.finished
@if active eq true
:: a choice
- yes 留个书签 -> b
- no 不用啦 -> z
:: b mark bookmark "left" -> c
:: c say -> z
> 好，我记得了。
:: z end
@end

@event recall
@scope work
@subject subject
@trigger signal project.resumed
@if flag.bookmark eq "left"
@salience 50 active eq true
:: a say shuffle -> b
> 书签还在。今天继续{{fact.title|这个项目}}吧。
> 回来啦，之前的书签替你收着。
> 那么，继续上次的故事。
:: b mark bookmark clear -> z
:: z end
@end
