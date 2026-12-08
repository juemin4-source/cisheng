import { LifeBook, LifeDrawer, LifeNote, LifeOpen, LifeRoom, LifeTask, freshBook, stamp } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { ChatCounter, ChatFact } from '../model/ChatTypes';
import { chatFact, chatState, counterTotal } from '../model/Chat';
import { canConnectRoom, drawerChatNotes, drawerCountFacts, linkedDrawers, linkedGoals, linkedRooms, roomDefaultDrawer, roomDrawerConfig } from '../model/ChatDrawers';
import { LifeFormField } from './WorkPages';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, MUTED, OLIVE } from './Paper';

@Component
export struct ChatDrawerLinks {
  @Prop journal: LifeBook = freshBook();
  entity: string = ''; fromDrawer: boolean = false; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  @State warning: string = '';
  private drawers(): LifeDrawer[] { return this.journal.drawers.filter(d=>d.id!=='u'&&(!d.archived||linkedDrawers(this.journal,this.entity).some(x=>x.id===d.id))); }
  private rooms(): LifeRoom[] { return this.journal.rooms.filter(r=>canConnectRoom(this.journal,r.id)); }
  private active(room: string, drawer: string): boolean {return linkedDrawers(this.journal,room).some(d=>d.id===drawer);}
  private run(room: string, drawer: string, action: 'link' | 'unlink' | 'default' | 'clear_default'): void {
    const result=this.dispatch({op:'set_chat_drawer_link',roomId:room,drawerId:drawer,linkAction:action});
    this.warning=result.code==='OK'?'':'没能保存关联，请检查聊天与抽屉是否可用。';
  }
  @Builder linkRow(room: string, drawer: string, label: string, archived: boolean) {
    Column({space: 6}) {
      Text(label + (archived?' · 已归档':'') + (roomDefaultDrawer(this.journal,room)===drawer?' · 默认':''))
        .fontSize(15).fontColor(INK).width('100%')
      Flex({wrap:FlexWrap.Wrap}) {
        if(this.active(room,drawer)) {
          LifeAction({label:this.fromDrawer?'打开聊天':'打开抽屉',action:()=>this.open(this.fromDrawer?'room':'drawer',this.fromDrawer?room:drawer)}).margin({right:6,bottom:4})
          if(!archived) {
            if(roomDefaultDrawer(this.journal,room)===drawer) {
              LifeAction({label:'取消默认',action:()=>this.run(room,drawer,'clear_default')}).margin({right:6,bottom:4})
            } else {
              LifeAction({label:'设为默认',controlId:'link-default-'+room+'-'+drawer,action:()=>this.run(room,drawer,'default')}).margin({right:6,bottom:4})
            }
          }
          LifeAction({label:'解除关联',controlId:'link-remove-'+room+'-'+drawer,action:()=>this.run(room,drawer,'unlink')}).margin({bottom:4})
        } else if(!archived) {
          LifeAction({label:'关联',controlId:'link-add-'+room+'-'+drawer,action:()=>this.run(room,drawer,'link')})
        }
      }.width('100%')
    }.width('100%').alignItems(HorizontalAlign.Start).padding({left:14,right:14,top:10,bottom:10})
  }
  build() {
    Column({space:12}) {
      LifeHint({label:'可以关联多个。默认抽屉接收快捷计时与计数；更改默认或解除关联，不移动或删除以前的记录。'})
      LifePanel({heading:this.fromDrawer?'选择聊天':'选择抽屉'}) {
        if(this.fromDrawer) {
          ForEach(this.rooms(), (r:LifeRoom)=>{
            this.linkRow(r.id,this.entity,r.title,this.journal.drawers.find(d=>d.id===this.entity)?.archived===true)
          },(r:LifeRoom):string=>r.id+'-'+String(this.active(r.id,this.entity))+'-'+roomDefaultDrawer(this.journal,r.id))
        } else {
          ForEach(this.drawers(), (d:LifeDrawer)=>{
            this.linkRow(this.entity,d.id,d.title,d.archived===true)
          },(d:LifeDrawer):string=>d.id+'-'+String(this.active(this.entity,d.id))+'-'+roomDefaultDrawer(this.journal,this.entity))
        }
      }
      if(this.warning) LifeHint({label:this.warning})
    }.width('100%')
  }
}

@Component
export struct DrawerChatRecords {
  @Prop journal: LifeBook = freshBook(); drawerId: string = ''; open: LifeOpen = () => {};
  @State displayed: number = 30;
  private countCaption(f: ChatFact): string {
    const total=drawerCountFacts(this.journal,this.drawerId).filter(x=>x.counterId===f.counterId).reduce((sum:number,x:ChatFact)=>sum+x.delta,0);
    return `${total} ${f.unit}`;
  }
  private counts(): ChatFact[] {
    const seen=new Set<string>();
    return drawerCountFacts(this.journal,this.drawerId).filter(f=>{if(seen.has(f.counterId))return false;seen.add(f.counterId);return true;});
  }
  build() {
    Column({space:12}) {
      LifePanel({heading:'计数成果 · 此抽屉'}) {
        if(!this.counts().length) LifeHint({label:'还没有归入这只抽屉的计数。'})
        ForEach(this.counts(),(f:ChatFact)=>{
          LifeLine({label:f.title,detail:this.countCaption(f),icon:'count'})
        },(f:ChatFact):string=>f.counterId+'-'+this.countCaption(f))
      }
      LifePanel({heading:'相关聊天记录'}) {
        LifeHint({label:'普通消息只在这里供查阅，不计入投入、成果，也不会自动变成事项。'})
        if(!drawerChatNotes(this.journal,this.drawerId).length) LifeHint({label:'这里还没有相关记录。'})
        ForEach(drawerChatNotes(this.journal,this.drawerId).slice(0,this.displayed),(n:LifeNote)=>{
          LifeLine({label:n.text,detail:(this.journal.rooms.find(r=>r.id===n.room)?.title??'聊天')+' · '+stamp(n.at),icon:n.kind==='trace'?'clock':'note',action:()=>this.open('roomNote',n.id)})
        },(n:LifeNote):string=>n.id+'-'+n.text)
        if(drawerChatNotes(this.journal,this.drawerId).length>this.displayed) LifeLine({label:'查看更多记录',action:()=>{this.displayed+=30;}})
      }
    }.width('100%')
  }
}

@Component
export struct ChatCounterPage {
  @Prop journal: LifeBook = freshBook(); roomId: string = ''; dispatch: LifeDispatch = unavailableLife; back: () => void = () => {};
  @State counter: string = ''; @State drawer: string = ''; @State delta: string = '1'; @State title: string = ''; @State unit: string = ''; @State warning: string = '';
  aboutToAppear(): void {
    const cfg=roomDrawerConfig(this.journal,this.roomId);
    this.counter=this.options().some(x=>x.id===cfg?.counterId)?cfg?.counterId??'':'';
    this.delta=String(this.picked()?.step??1);this.drawer=roomDefaultDrawer(this.journal,this.roomId);
  }
  private options(): ChatCounter[] {return chatState(this.journal).counters.filter(c=>!c.disabled&&!c.futureMode&&!this.journal.future?.sources.some(s=>s.counterId===c.id));}
  private selectOptions(): SelectOption[] {const options:SelectOption[]=[{value:'无默认计数器'}];return options.concat(this.options().map((c:ChatCounter):SelectOption=>({value:c.title+' · '+c.unit})));}
  private picked(): ChatCounter | undefined {return this.options().find(c=>c.id===this.counter);}
  private drawerIds(): string[] {return [''].concat(linkedDrawers(this.journal,this.roomId).filter(d=>!d.archived).map(d=>d.id));}
  private caption(id: string): string {return this.journal.drawers.find(d=>d.id===id)?.title??'不归入抽屉';}
  private create(): void {
    const reply=this.dispatch({op:'save_counter',roomId:this.roomId,chatCounter:{id:'',title:this.title,unit:this.unit,mode:'sum',step:1,initial:0,disabled:false,revision:0}});
    if(reply.code==='OK'&&reply.entityId){this.counter=reply.entityId;this.delta='1';this.title='';this.unit='';this.warning='';}
    else this.warning='未建立计数器，请填写名称和单位。';
  }
  private bind(): void {
    const reply=this.dispatch({op:'set_chat_counter',roomId:this.roomId,targetId:this.counter});
    this.warning=reply.code==='OK'?'已保存默认计数器。':'没能保存计数器。';
  }
  private record(): void {
    const reply=this.dispatch({op:'add_count_event',roomId:this.roomId,targetId:this.counter,drawerId:this.drawer,capacity:Number(this.delta)});
    if(reply.code==='OK')this.back();else this.warning='没有记下，请检查计数器、抽屉和增减数。';
  }
  build() {
    Column({space:12}) {
      LifePanel({heading:'记录一次计数'}) {
        Column({space:9}) {
          Select(this.selectOptions())
            .selected(this.options().findIndex(c=>c.id===this.counter)+1).value(this.picked()?.title??'选择计数器')
            .onSelect((i:number)=>{this.counter=i?this.options()[i-1].id:'';this.delta=String(this.picked()?.step??1);})
          if(this.picked()) {
            Text('计数器总数：'+counterTotal(chatState(this.journal),this.picked()!)+' '+this.picked()!.unit).fontSize(13).fontColor(MUTED)
            LifeFormField({caption:'本次增减',contentText:this.delta,changeText:(v:string)=>{this.delta=v;}})
            Text('本次归入').fontSize(13).fontColor(MUTED)
            Select(this.drawerIds().map((id:string):SelectOption=>({value:this.caption(id)}))).selected(this.drawerIds().indexOf(this.drawer))
              .value(this.caption(this.drawer)).onSelect((i:number)=>{this.drawer=this.drawerIds()[i];})
            LifeAction({label:'记录到聊天',primary:true,action:()=>this.record()})
          }
          LifeAction({label:this.counter?'设为聊天默认计数器':'清除默认计数器',action:()=>this.bind()})
        }.alignItems(HorizontalAlign.Start).padding(14).width('100%')
      }
      LifePanel({heading:'新建计数器'}) {
        Column({space:9}) {
          LifeFormField({caption:'名称',contentText:this.title,fieldId:'chat-counter-title',changeText:(v:string)=>{this.title=v;}})
          LifeFormField({caption:'单位',fieldId:'chat-counter-unit',example:'如「个」「页」',contentText:this.unit,changeText:(v:string)=>{this.unit=v;}})
          LifeAction({label:'新建并设为默认',action:()=>this.create()})
        }.alignItems(HorizontalAlign.Start).padding(14).width('100%')
      }
      if(this.warning) LifeHint({label:this.warning})
    }.width('100%')
  }
}

@Component
export struct ChatGoalOutcome {
  @Prop journal: LifeBook = freshBook(); roomId: string = ''; dispatch: LifeDispatch = unavailableLife; back: () => void = () => {};
  @State goalId: string = ''; @State amount: string = ''; @State warning: string = '';
  aboutToAppear(): void {this.goalId=linkedGoals(this.journal,this.roomId)[0]?.id??'';}
  private goals(): LifeTask[] {return linkedGoals(this.journal,this.roomId);}
  private picked(): LifeTask | undefined {return this.goals().find(g=>g.id===this.goalId);}
  private save(): void {
    const reply=this.dispatch({op:'record_want_outcome',targetId:this.goalId,roomId:this.roomId,amount:Number(this.amount)});
    if(reply.code==='OK')this.back();else this.warning='未记录，请检查所选目标与成果数量。';
  }
  build() {
    Column({space:12}) {
      if(!this.goals().length) LifeHint({label:'先关联目标所在抽屉，再给目标设置成果计量。'})
      else LifePanel({heading:'把成果记到目标'}) {
        Column({space:9}) {
          Select(this.goals().map((g:LifeTask):SelectOption=>({value:g.title}))).selected(this.goals().findIndex(g=>g.id===this.goalId))
            .value(this.picked()?.title??'选择目标').onSelect((i:number)=>{this.goalId=this.goals()[i].id;})
          LifeFormField({caption:'成果 · '+(this.picked()?.measure?.unit??''),contentText:this.amount,changeText:(s:string)=>{this.amount=s;}})
          LifeAction({label:'记录成果',primary:true,action:()=>this.save()})
        }.width('100%').alignItems(HorizontalAlign.Start).padding(14)
      }
      if(this.warning) LifeHint({label:this.warning})
    }.width('100%')
  }
}

@Component
export struct TaskChatActions {
  @Prop journal: LifeBook = freshBook(); taskId: string = ''; reminder: boolean = false; objectKind:string='task';
  dispatch: LifeDispatch = unavailableLife; back: () => void = () => {};
  @State room: string = ''; @State time: string = '21:00'; @State days: string = '7'; @State ruleOn: boolean = false; @State warning: string = '';
  private task(): LifeTask | undefined {return this.journal.tasks.find(t=>t.id===this.taskId);}
  private rooms(): LifeRoom[] {
    const ids=linkedRooms(this.journal,this.task()?.drawer??'').map(r=>r.id);
    if(this.reminder&&this.objectKind!=='task')return this.journal.rooms.filter(r=>canConnectRoom(this.journal,r.id));
    const configured=this.journal.want?.rules.find(r=>r.objectId===this.taskId)?.roomId;
    return this.journal.rooms.filter(r=>canConnectRoom(this.journal,r.id)&&(ids.includes(r.id)||this.reminder&&(r.id==='life'||r.id===configured)));
  }
  aboutToAppear(): void {
    const rule=this.journal.want?.rules.find(r=>r.objectId===this.taskId);
    this.room=this.reminder?rule?.roomId??linkedRooms(this.journal,this.task()?.drawer??'')[0]?.id??'life':this.rooms()[0]?.id??'';
    this.ruleOn=rule?.enabled??false;this.time=rule?.time??'21:00';this.days=String(rule?.days??(this.objectKind==='dream'?30:7));
  }
  private save(): void {
    if(!this.rooms().some(r=>r.id===this.room)){this.warning='请先选择聊天。';return;}
    const reply=this.reminder?this.dispatch({op:'save_want_reminder',targetId:this.taskId,roomId:this.room,time:this.time,days:Number(this.days),done:this.ruleOn}):
      this.dispatch({op:'set_task_done',targetId:this.taskId,roomId:this.room,done:true});
    if(reply.code==='OK')this.back();else this.warning='没能保存，请检查提醒设置或是否仍在计时。';
  }
  build() {
    Column({space:12}) {
      LifePanel({heading:this.reminder?'行动提醒':'完成并记到聊天'}) {
        Column({space:9}) {
          Text(this.task()?.title??(this.objectKind==='habit'?'习惯':this.objectKind==='dream'?'梦想':'事项')).fontSize(16).fontColor(INK)
          if(this.rooms().length) Select(this.rooms().map((r:LifeRoom):SelectOption=>({value:r.title}))).selected(this.rooms().findIndex(r=>r.id===this.room))
            .value(this.rooms().find(r=>r.id===this.room)?.title??'选择聊天').onSelect((i:number)=>{this.room=this.rooms()[i].id;})
          if(this.reminder) {
            Toggle({type:ToggleType.Switch,isOn:this.ruleOn}).selectedColor(OLIVE).accessibilityText('开启行动提醒').onChange((v:boolean)=>{this.ruleOn=v;})
            LifeFormField({caption:'提醒时间',contentText:this.time,example:'21:00',changeText:(v:string)=>{this.time=v;}})
            if(this.objectKind!=='habit')LifeFormField({caption:'每隔几天',contentText:this.days,numeric:true,changeText:(v:string)=>{this.days=v;}})
            LifeHint({label:this.objectKind==='habit'?'按习惯自己的日、周或月周期检查。达标不再提醒。':'从下一个周期开始，提醒发进所选聊天。目前在打开《此生》时检查。'})
          }
          LifeAction({label:this.reminder?'保存提醒':'确认完成并发送',primary:true,action:()=>this.save()})
        }.width('100%').alignItems(HorizontalAlign.Start).padding(14)
      }
      if(this.warning) LifeHint({label:this.warning})
    }.width('100%')
  }
}

@Component
export struct ChatCountDetail {
  @Prop journal: LifeBook = freshBook(); noteId: string = ''; dispatch: LifeDispatch = unavailableLife; open: LifeOpen = () => {};
  @State confirming: boolean = false; @State warning: string = '';
  private fact(): ChatFact | undefined {
    const n=this.journal.notes.find(n=>n.id===this.noteId);return n?chatFact(this.journal,n):undefined;
  }
  private undo(): void {
    const reply=this.dispatch({op:'undo_count_event',targetId:this.noteId});
    this.confirming=false;this.warning=reply.code==='OK'?'':'这笔计数不能撤销，请先检查后续记录。';
  }
  build() {
    Column({space:10}) {
      if(this.fact()) { LifePanel({heading:this.fact()!.title}) {
        LifeHint({label:String(this.fact()!.delta)+' '+this.fact()!.unit+' · '+stamp(this.fact()!.at)+(this.fact()!.voided?' · 已撤销':'')})
        if(this.fact()!.drawerId) LifeLine({label:'查看归属抽屉',icon:'drawers',action:()=>this.open('drawer',this.fact()!.drawerId!)})
        if(!this.fact()!.voided) {
          if(this.confirming) {
            LifeLine({label:'确认撤销这笔计数',detail:'聊天保留撤销标记，抽屉成果同步扣除',icon:'count',action:()=>this.undo()})
            LifeLine({label:'取消',action:()=>{this.confirming=false;}})
          } else LifeLine({label:'撤销计数',action:()=>{this.confirming=true;}})
        }
      } } else LifeHint({label:'没有找到这笔计数。'})
      if(this.warning) LifeHint({label:this.warning})
    }.width('100%')
  }
}
