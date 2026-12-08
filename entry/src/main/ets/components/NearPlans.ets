import { LengthMetrics } from '@kit.ArkUI';
import { LifeBook, LifeTask, LifeOpen, LifeDrawer, dateKey, freshBook, stamp } from '../model/Journal';
import { LifeCommand, LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { NearBlock, NearBlockSpec, NearEntry, NearPeriod, NearPlan, NearSampleBlock, NearTemplate } from '../model/NearPlanTypes';
import { NearChoice, nearBlankCells, nearBlockKinds, nearBoardStates, nearBrowse, nearColumns, nearCommon, nearComputed, nearDate, nearDayIndex,
  nearDays, nearGantt, nearHeading, nearNext, nearPeriod, nearPlan, nearRowLabels, nearStages, nearState, nearTasks, nearTemplates, nearViewType, nearWeekdays } from '../model/NearPlans';
import { taskState } from '../model/WantDo';
import { LifeAction, LifeHint, LifeIconButton, LifeLine, LifePanel } from './Paper';
import { LifeFormError } from './WorkPages';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';

type NearPlanBack = (back:()=>boolean)=>void;
const wrapSpace:LengthMetrics=LengthMetrics.vp(6);
const sectionName=(s:string):string=>nearBlockKinds.find((k:NearChoice):boolean=>k.id===s)?.label??'';
const dateLabel=(iso:string):string=>iso.slice(5).replace('-','月')+'日';
const rangeLabel=(p:NearPeriod):string=>p.start===p.end?p.start:p.start+' 至 '+p.end;
function feedback(r:LifeReply):string {
  if(r.code==='CONFLICT')return '内容已更新，或该事项仍在计时。请核对后再试。';
  if(r.code==='NOT_FOUND')return '该计划、抽屉或事项已不可用。';
  if(r.code==='STORAGE_ERROR')return '暂时没能保存，填写的内容还在。';
  return '请检查填写内容和日期范围，未写入更改。';
}

@Component
struct NearHeadingText {
  @StorageProp('lifeDesignPrefs') prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop label:string=''; @Prop large:boolean=false;
  build(){Text(this.label).width('100%').fontFamily('serif').fontSize(designSize(this.prefs.size).body+(this.large?12:4))
    .fontColor(designTone(this.prefs.tone).ink).textAlign(TextAlign.Start)}
}

@Component
struct NearTemplatePicker {
  @StorageProp('lifeDesignPrefs') prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop journal:LifeBook=freshBook(); @Prop append:boolean=false;
  choose:(id:string)=>void=()=>{}; add:(kind:string)=>void=()=>{}; cancel:()=>void=()=>{}; dispatch:LifeDispatch=unavailableLife;
  scrollTo:(y:number)=>void=()=>{};
  @State private query:string=''; @State private category:string=''; @State private picked:string='';
  @State private expanded:boolean=false; @State private sample:boolean=true;
  private all():NearTemplate[]{return nearTemplates(this.journal);}
  private template():NearTemplate|undefined{return this.all().find((t:NearTemplate):boolean=>t.id===this.picked);}
  private matches():NearTemplate[]{const q=this.query.trim().toLowerCase();return this.all().filter((t:NearTemplate):boolean=>
    (!this.category||this.category==='全部'||this.category==='收藏'&&nearState(this.journal).favorites.includes(t.id)||t.category===this.category)&&
    (!q||(t.name+' '+t.desc+' '+t.category).toLowerCase().includes(q)));}
  private setTemplate(id:string):void{this.picked=id;this.sample=true;this.scrollTo(0);}
  @Builder rows(ids:string[]){
    ForEach(this.all().filter((t:NearTemplate):boolean=>ids.includes(t.id)),(t:NearTemplate)=>{
      LifeLine({label:t.name,detail:t.desc,icon:'note',controlId:'near-template-'+t.id,action:()=>this.setTemplate(t.id)})
    },(t:NearTemplate):string=>t.id)
  }
  @Builder blockButtons(start:number,end:number){
    Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
      ForEach(nearBlockKinds.slice(start,end),(b:NearChoice)=>{
        LifeAction({label:'＋ '+b.label,controlId:'near-add-block-'+b.id,action:()=>this.add(b.id)})
      },(b:NearChoice):string=>b.id)
    }.width('100%')
  }
  private sampleLines(b:NearSampleBlock):string[]{
    if(this.sample&&b.sample?.length)return b.sample.slice(0,8).map((r:string[]):string=>r.join(' · '));
    const labels=nearRowLabels(b);if(labels.length)return labels;
    if(b.type==='text')return ['从这里开始写…'];
    if(b.type==='list')return ['○   添加一项'];
    if(b.type==='board')return ['待做   ｜   进行中   ｜   完成'];
    if(['week','calendar','day'].includes(b.type))return ['可按日期安排事项'];
    if(b.type==='gantt')return ['事项   ｜   开始日期   ｜   结束日期'];
    return [nearColumns(b).join('   ｜   ')];
  }
  build(){Column({space:12}){
    if(this.template()){
      LifeAction({label:'‹ 模板库',action:()=>{this.picked='';this.scrollTo(0);}})
      NearHeadingText({label:this.template()!.name,large:true})
      LifeHint({label:this.template()!.desc})
      Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
        LifeAction({label:'填写样例',primary:this.sample,action:()=>{this.sample=true;}})
        LifeAction({label:'空白样张',primary:!this.sample,action:()=>{this.sample=false;}})
        LifeAction({label:nearState(this.journal).favorites.includes(this.picked)?'★ 已收藏':'☆ 收藏',action:()=>{
          this.dispatch({op:'favorite_near_plan_template',nearPlan:{templateId:this.picked},done:!nearState(this.journal).favorites.includes(this.picked)});
        }})
      }.width('100%')
      LifePanel({heading:this.sample?'样张 · 示例不带入计划':'空白样张'}){
        Column({space:12}){
          ForEach(this.template()!.blocks,(b:NearSampleBlock,i:number)=>{
            Column({space:3}){
              NearHeadingText({label:b.title})
              ForEach(this.sampleLines(b),(line:string)=>{LifeHint({label:line})},(line:string,j:number):string=>String(j)+line)
            }.width('100%').alignItems(HorizontalAlign.Start)
          },(b:NearSampleBlock,i:number):string=>String(i)+b.title)
        }.width('100%').padding(12)
      }
      LifeAction({label:this.append?'添加到正文':'使用此模板',primary:true,controlId:'near-template-use',action:()=>this.choose(this.picked)})
    }else{
      Row(){NearHeadingText({label:this.append?'补充内容':'选择模板',large:true})}.width('100%')
      if(this.append&&!this.category&&!this.query){
        this.blockButtons(0,8)
        LifeAction({label:this.expanded?'收起更多格式':'更多格式',action:()=>{this.expanded=!this.expanded;}})
        if(this.expanded)this.blockButtons(8,nearBlockKinds.length)
      }
      TextInput({text:this.query,placeholder:'搜索模板'}).id('near-template-query').maxLength(80).onChange((s:string)=>{this.query=s;})
      if(!this.category&&!this.query){
        if(nearState(this.journal).recent.length)LifePanel({heading:'最近使用'}){this.rows(nearState(this.journal).recent)}
        LifePanel({heading:this.append?'思考与计划模板':'常用模板'}){this.rows(this.append?['t4-53','t4-56','t4-57']:nearCommon)}
        LifePanel(){
          LifeLine({label:'我的模板',action:()=>{this.category='我的模板';}})
          LifeLine({label:'收藏',action:()=>{this.category='收藏';}})
          LifeLine({label:'浏览全部模板 · '+String(this.all().length)+' 张',controlId:'near-template-all',action:()=>{this.category='全部';}})
        }
      }else{
        Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
          ForEach(['全部','常用计划','生活场景','经典方法','深度思考','我的模板','收藏'],(c:string)=>{
            LifeAction({label:c,primary:this.category===c,action:()=>{this.category=c;}})
          },(c:string):string=>c)
        }.width('100%')
        if(!this.matches().length)LifeHint({label:'没有匹配的模板。'})
        LifePanel(){ForEach(this.matches(),(t:NearTemplate)=>{
          LifeLine({label:t.name,detail:t.category+' · '+t.desc,controlId:'near-template-'+t.id,action:()=>this.setTemplate(t.id)})
        },(t:NearTemplate):string=>t.id)}
        LifeAction({label:'回常用模板',action:()=>{this.category='';this.query='';}})
      }
    }
    LifeAction({label:'返回',action:this.cancel})
  }.width('100%').alignItems(HorizontalAlign.Start)}
}

@Component
export struct NearPlanList {
  @Prop journal:LifeBook=freshBook(); @Prop drawerId:string=''; @Prop fixedGoal:string=''; @Prop savedGoal:string=''; @Prop savedQuery:string='';
  remember:(goal:string,query:string)=>void=()=>{}; scrollTo:(y:number)=>void=()=>{}; registerBack:NearPlanBack=()=>{};
  open:LifeOpen=()=>{}; dispatch:LifeDispatch=unavailableLife;
  @State private quick:boolean=false; @State private creating:boolean=false; @State private picking:boolean=false; @State private title:string='';
  @State private useTemplate:string='t4-1'; @State private goalIds:string[]=[]; @State private query:string=''; @State private showSearch:boolean=false;
  @State private goal:string=''; @State private filter:boolean=false; @State private foldPaused:boolean=true; @State private foldDone:boolean=true;
  @State private message:string='';
  aboutToAppear():void{this.goal=this.fixedGoal||this.savedGoal;this.query=this.savedQuery;this.showSearch=!!this.query;this.registerBack(()=>this.closeEditor());}
  aboutToDisappear():void{this.registerBack(()=>false);}
  private closeEditor():boolean{
    if(this.picking){this.picking=false;this.scrollTo(0);return true;}
    if(this.creating){this.creating=false;this.scrollTo(0);return true;}return false;
  }
  private goals():LifeTask[]{return this.journal.tasks.filter((t:LifeTask):boolean=>t.kind==='goal');}
  private rows(stage:string):NearPlan[]{
    const q=this.query.trim().toLowerCase();return nearState(this.journal).plans.filter((p:NearPlan):boolean=>
      (!this.drawerId||p.drawerId===this.drawerId)&&p.state===stage&&(!this.goal||this.goal==='@active'&&p.state==='active'||this.goal==='@solo'&&!p.goalIds.length||p.goalIds.includes(this.goal))&&
      (!q||[p.title,p.checkpoint,...p.goalIds.map((id:string):string=>this.goals().find((t:LifeTask):boolean=>t.id===id)?.title??''),
        ...nearTasks(this.journal,p).map((t:LifeTask):string=>t.title),...p.blocks.flatMap((b:NearBlock):string[]=>b.cells.flat())].join(' ').toLowerCase().includes(q)))
      .sort((a:NearPlan,b:NearPlan):number=>b.updatedAt-a.updatedAt);
  }
  private newPlan(quick:boolean=false):void{this.quick=quick;this.scrollTo(0);this.creating=true;this.title='';this.useTemplate='t4-1';this.goalIds=this.goals().some((g:LifeTask):boolean=>g.id===this.goal)?[this.goal]:[];this.message='';}
  private setGoal(value:string):void{this.goal=value;this.filter=false;this.remember(value,this.query);}
  private goalLabel():string{return this.goal==='@active'?'当前在推进':this.goal==='@solo'?'未关联目标':this.goals().find((g:LifeTask):boolean=>g.id===this.goal)?.title??'关联目标';}
  private save():void{
    const r=this.dispatch({op:'create_near_plan',title:this.title,drawerId:this.drawerId,nearPlan:{templateId:this.useTemplate,goalIds:this.goalIds}});
    if(r.code==='OK'&&r.entityId){this.creating=false;this.open('nearPlan',r.entityId);}else this.message=feedback(r);
  }
  @Builder stage(k:string){
    if(k==='paused'||k==='done'){
      LifeLine({label:nearHeading(k),detail:String(this.rows(k).length)+' 项',icon:'files',standalone:true,action:()=>{
        if(k==='paused')this.foldPaused=!this.foldPaused;else this.foldDone=!this.foldDone;
      }})
    }else NearHeadingText({label:nearHeading(k)})
    if((k!=='paused'||!this.foldPaused||this.query)&&(k!=='done'||!this.foldDone||this.query)){
      LifePanel(){
        if(!this.rows(k).length)LifeHint({label:k==='active'?'暂时没有正在推进的计划':k==='idea'?'还没有想做的计划':'暂无计划'})
        ForEach(this.rows(k),(p:NearPlan)=>{
          LifeLine({label:p.title,detail:[p.period?rangeLabel(p.period):'',p.state==='active'?nearNext(this.journal,p):''].filter((s:string):boolean=>!!s).join('\n'),
            icon:k==='done'?'check':k==='active'?'clock':'note',controlId:'near-open-'+p.id,action:()=>this.open('nearPlan',p.id)})
        },(p:NearPlan):string=>p.id+':'+p.revision+':'+nearNext(this.journal,p))
      }
    }
  }
  build(){Column({space:13}){
    if(this.picking)NearTemplatePicker({journal:this.journal,dispatch:this.dispatch,scrollTo:this.scrollTo,choose:(id:string)=>{this.useTemplate=id;this.closeEditor();},cancel:()=>{this.closeEditor();}})
    else if(this.creating){
      NearHeadingText({label:this.quick?'快速记下':'新计划',large:true})
      TextArea({text:this.title,placeholder:'想做什么？'}).id('near-new-title').maxLength(100).constraintSize({minHeight:82}).onChange((s:string)=>{this.title=s;this.message='';})
      if(!this.quick)LifePanel(){LifeLine({label:'选择模板',detail:nearTemplates(this.journal).find((t:NearTemplate):boolean=>t.id===this.useTemplate)?.name??'自由计划',controlId:'near-choose-template',action:()=>{this.picking=true;this.scrollTo(0);}})}
      if(!this.quick&&this.goals().length)LifePanel({heading:'关联目标（选填）'}){ForEach(this.goals(),(g:LifeTask)=>{
        LifeLine({label:(this.goalIds.includes(g.id)?'✓ ':'')+g.title,icon:'star',action:()=>{this.goalIds=this.goalIds.includes(g.id)?this.goalIds.filter((id:string):boolean=>id!==g.id):this.goalIds.concat(g.id);}})
      },(g:LifeTask):string=>g.id)}
      if(this.message)LifeFormError({message:this.message})
      Row({space:8}){LifeAction({label:'记下来',primary:true,controlId:'near-create-save',inactive:!this.title.trim(),action:()=>this.save()})
        LifeAction({label:'取消',action:()=>{this.closeEditor();}})}
    }else{
      if(this.fixedGoal)NearHeadingText({label:this.goalLabel(),large:true})
      if(this.drawerId)LifeHint({label:'所属抽屉 · '+(this.journal.drawers.find((d:LifeDrawer):boolean=>d.id===this.drawerId)?.title??'')})
      Row({space:8}){
        LifeIconButton({picture:'search',label:'搜索计划',controlId:'near-search-button',action:()=>{this.showSearch=!this.showSearch;if(!this.showSearch){this.query='';this.remember(this.goal,'');}}})
        if(!this.fixedGoal)LifeAction({label:this.goal?'已筛选':'筛选',action:()=>{this.filter=!this.filter;}})
        LifeAction({label:'＋ 新计划',primary:true,controlId:'near-create',action:()=>this.newPlan()})
      }.width('100%')
      LifeAction({label:'快速记下',controlId:'near-quick-create',action:()=>this.newPlan(true)})
      if(this.showSearch)TextInput({text:this.query,placeholder:'搜索计划、事项或正文'}).id('near-search').maxLength(100).onChange((s:string)=>{this.query=s;this.remember(this.goal,s);})
      if(this.filter)LifePanel({heading:'按关联目标筛选'}){
        LifeLine({label:'全部计划',action:()=>this.setGoal('')})
        LifeLine({label:'当前在推进',action:()=>this.setGoal('@active')})
        LifeLine({label:'未关联目标',action:()=>this.setGoal('@solo')})
        ForEach(this.goals(),(g:LifeTask)=>{LifeLine({label:g.title,icon:'star',action:()=>this.setGoal(g.id)})},(g:LifeTask):string=>g.id)
      }
      if(this.goal&&!this.fixedGoal)LifeAction({label:this.goalLabel()+' ×',action:()=>this.setGoal('')})
      this.stage('active')
      if(this.goal!=='@active'){
        this.stage('idea')
        if(this.rows('paused').length)this.stage('paused')
        if(this.rows('done').length)this.stage('done')
      }
    }
  }.width('100%').alignItems(HorizontalAlign.Start)}
}

@Component
struct NearCells {
  @StorageProp('lifeDesignPrefs') prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop block:NearBlock={id:'',type:'text',title:'',cells:[['']],taskIds:[]};
  save:(cells:string[][],columns:string[]|undefined)=>boolean=()=>false; cancel:()=>void=()=>{};
  @State private cells:string[][]=[]; @State private headings:string[]=[]; @State private serial:number=0;
  aboutToAppear():void{this.cells=this.block.cells.map((r:string[]):string[]=>r.slice());this.headings=nearColumns(this.block).slice();}
  private put(i:number,j:number,v:string):void{this.cells=this.cells.map((r:string[],k:number):string[]=>k===i?r.map((s:string,l:number):string=>l===j?v:s):r);}
  private labels():string[]{return nearRowLabels(this.block);}
  private canAdd():boolean{return ['table','timeline','tree','list','habit'].includes(this.block.type);}
  private addRow():void{this.cells=this.cells.concat([this.headings.map((s:string):string=>'')]);}
  private dropRow(i:number):void{
    if(this.block.type==='tree'&&this.cells.some((r:string[]):boolean=>Number(r[1])===i+1))return;
    this.cells=this.cells.filter((r:string[],k:number):boolean=>k!==i).map((r:string[]):string[]=>
      this.block.type==='tree'&&Number(r[1])>i+1?[r[0],String(Number(r[1])-1),r[2]]:r);this.serial++;
  }
  private resizeColumns(delta:number):void{
    if(delta>0){this.headings=this.headings.concat('新列');this.cells=this.cells.map((r:string[]):string[]=>r.concat(''));}
    else{this.headings=this.headings.slice(0,-1);this.cells=this.cells.map((r:string[]):string[]=>r.slice(0,-1));}this.serial++;
  }
  build(){Column({space:12}){
    NearHeadingText({label:this.block.title})
    if(this.block.type==='tree')LifeHint({label:'上级填前面某一行的行号，或留空作为根节点。'})
    if(this.block.type==='matrix')LifeHint({label:'行影响列。可填「促进」「冲突」或理由，留空表示未判断。'})
    if(this.block.type==='range'||this.block.type==='countdown')LifeHint({label:'日期格式：YYYY-MM-DD'})
    if(this.block.type==='table'||this.block.type==='timeline'){
      ForEach(this.headings,(s:string,j:number)=>{
        TextInput({text:s,placeholder:'列标题'}).maxLength(80).onChange((v:string)=>{
          this.headings=this.headings.map((h:string,k:number):string=>k===j?v:h);
        })
      },(s:string,j:number):string=>String(this.serial)+':'+String(j))
      if(this.block.type==='table')Row({space:6}){
        LifeAction({label:'加一列',inactive:this.headings.length>=8,action:()=>this.resizeColumns(1)})
        LifeAction({label:'移除末列',inactive:this.headings.length<=1||this.cells.some((r:string[]):boolean=>!!r[r.length-1]),action:()=>this.resizeColumns(-1)})
      }
    }
    ForEach(this.cells,(r:string[],i:number)=>{
      Column({space:5}){
        if(this.labels()[i]||this.canAdd())LifeHint({label:this.labels()[i]??('第 '+String(i+1)+' 行')})
        ForEach(this.headings,(h:string,j:number)=>{
          if(this.block.type==='habit'&&j>0){
            LifeAction({label:'周'+h+(r[j]==='1'?' · 已记':' · 未记'),primary:r[j]==='1',action:()=>this.put(i,j,r[j]==='1'?'':'1')})
          }else if(this.block.type==='text'||this.labels().length===this.cells.length&&this.headings.length===1){
            TextArea({text:r[j]??'',placeholder:this.labels()[i]??'写一点…'}).id('near-cell-'+String(i)+'-'+String(j))
              .maxLength(this.block.type==='text'?12000:1400).constraintSize({minHeight:68}).onChange((v:string)=>this.put(i,j,v))
          }else if(this.block.type!=='matrix'||i!==j){
            TextInput({text:r[j]??'',placeholder:h||'内容'}).id('near-cell-'+String(i)+'-'+String(j)).maxLength(1400).onChange((v:string)=>this.put(i,j,v))
          }
        },(h:string,j:number):string=>String(this.serial)+':'+String(j))
        if(this.canAdd()&&this.cells.length>1)LifeAction({label:'移除此行',inactive:r.some((s:string):boolean=>!!s)||this.block.type==='tree'&&this.cells.some((rr:string[]):boolean=>Number(rr[1])===i+1),action:()=>this.dropRow(i)})
      }.width('100%').alignItems(HorizontalAlign.Start)
    },(r:string[],i:number):string=>String(this.serial)+':'+String(i))
    if(this.canAdd())LifeAction({label:'＋ 添加一行',inactive:this.cells.length>=60,action:()=>this.addRow()})
    Row({space:8}){
      LifeAction({label:'保存正文',primary:true,controlId:'near-save-block',action:()=>{this.save(this.cells,['table','timeline'].includes(this.block.type)?this.headings:undefined);}})
      LifeAction({label:'取消',action:this.cancel})
    }
  }.width('100%').alignItems(HorizontalAlign.Start).padding(12)}
}

@Component
export struct NearPlanDetail {
  @StorageProp('lifeDesignPrefs') prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop journal:LifeBook=freshBook(); @Prop planId:string=''; open:LifeOpen=()=>{}; dispatch:LifeDispatch=unavailableLife;
  scrollTo:(y:number)=>void=()=>{}; readOffset:()=>number=()=>0; registerBack:NearPlanBack=()=>{};
  private editorOffset:number=0;
  aboutToAppear():void{this.registerBack(()=>{if(!this.mode)return false;this.clear();return true;});}
  aboutToDisappear():void{this.registerBack(()=>false);}
  @State private mode:string=''; @State private layout:boolean=false; @State private blockId:string=''; @State private draft:string=''; @State private message:string='';
  @State private placement:boolean=false;
  @State private drawer:string=''; @State private goals:string[]=[]; @State private start:string=''; @State private end:string=''; @State private clock:string='';
  @State private taskId:string=''; @State private boardSeed:string=''; @State private openedRecords:boolean=false; @State private showPlanItems:boolean=false;
  @State private browse:Record<string,string>={}; @State private selected:Record<string,string>={};
  private openingRevision:number=-1; private scheduleRevision:number=0;
  private p():NearPlan|undefined{return nearPlan(this.journal,this.planId);}
  private item(id:string):LifeTask|undefined{return this.journal.tasks.find((t:LifeTask):boolean=>t.id===id);}
  private block():NearBlock|undefined{return this.p()?.blocks.find((b:NearBlock):boolean=>b.id===this.blockId);}
  private clear():void{const restore=!!this.mode;this.mode='';this.message='';if(restore)this.scrollTo(this.editorOffset);}
  private begin(mode:string,value:string='',blockId:string=''):void{if(!this.mode)this.editorOffset=this.readOffset();this.mode=mode;this.scrollTo(0);this.draft=value;this.blockId=blockId;this.message='';this.openingRevision=this.p()?.revision??-1;}
  private result(cmd:LifeCommand,refresh:boolean=false):LifeReply{
    const reply=this.dispatch(cmd);
    this.message=reply.code==='OK'?'':feedback(reply);
    if(reply.code==='OK'&&refresh)this.clear();return reply;
  }
  private current():number{return this.p()?.revision??-1;}
  private editMeta(p:NearPlan):void{
    this.begin('meta',p.title);this.drawer=p.drawerId;this.goals=p.goalIds.slice();this.start=p.period?.start??'';this.end=p.period?.end??'';
  }
  private saveMeta(p:NearPlan):void{
    this.result({op:'edit_near_plan',targetId:p.id,title:this.draft,drawerId:this.drawer,nearPlan:{revision:this.openingRevision,goalIds:this.goals,
      start:p.period?this.start:undefined,end:p.period?.kind==='custom'?this.end:undefined}},true);
  }
  private setStatus(state:string):void{this.result({op:'set_near_plan_state',targetId:this.planId,state,nearPlan:{revision:this.current()}},true);}
  private modify(mode:string,b:string='',kind:string='',templateId:string='',title:string='',editing:boolean=false):void{
    this.result({op:'edit_near_plan_layout',targetId:this.planId,mode,title,nearPlan:{revision:editing?this.openingRevision:this.current(),
      blockId:b||undefined,blockType:kind||undefined,templateId:templateId||undefined}},editing);
  }
  private textSave():void{
    if(this.mode==='rename'){this.modify('rename',this.blockId,'','',this.draft,true);return;}
    if(this.mode==='checkpoint')this.result({op:'save_near_plan_checkpoint',targetId:this.planId,text:this.draft,nearPlan:{revision:this.openingRevision}},true);
    else if(this.mode==='note')this.result({op:'add_near_plan_note',targetId:this.planId,text:this.draft,nearPlan:{revision:this.openingRevision}},true);
    else if(this.mode==='template')this.result({op:'save_near_plan_template',targetId:this.planId,title:this.draft,nearPlan:{revision:this.openingRevision}},true);
  }
  private newTask(blockId:string='',date:string='',state:string='',title:string=''):void{
    this.begin('addTask',title,blockId);this.start=date;this.end='';this.clock='';this.boardSeed=state;this.taskId='';
  }
  private scheduleFor(t:LifeTask):void{
    this.begin('schedule');this.placement=false;this.taskId=t.id;this.scheduleRevision=t.updatedAt??0;
    this.start=t.nearSchedule?.start??'';this.end=t.nearSchedule?.end??'';this.clock=t.nearSchedule?.time??'';
  }
  private linkTask(t:LifeTask):void{
    // Linking is not rescheduling or a board transition. Both are explicit edits on the original item.
    const linkedRevision=this.openingRevision+1;
    const r=this.result({op:'link_near_plan_task',targetId:this.planId,taskId:t.id,nearPlan:{revision:this.openingRevision,blockId:this.blockId||undefined}});
    if(r.code==='OK'){if(this.start&&t.nearSchedule?.start!==this.start){const wanted=this.start;this.scheduleFor(t);this.openingRevision=linkedRevision;this.start=wanted;this.placement=true;if(this.end&&this.end<wanted)this.end='';}
      else this.clear();}
  }
  private createTask():void{
    const r=this.result({op:'create_near_plan_task',targetId:this.planId,title:this.draft,state:this.boardSeed||undefined,nearPlan:{revision:this.openingRevision,
      blockId:this.blockId||undefined,start:this.start||undefined,end:this.end,time:this.clock}});
    if(r.code==='OK'&&r.entityId)this.clear();
  }
  private unlink(t:LifeTask,blockId:string=''):void{this.result({op:'unlink_near_plan_task',targetId:this.planId,taskId:t.id,nearPlan:{revision:this.current(),blockId:blockId||undefined}});}
  private matching():LifeTask[]{const q=this.draft.trim().toLowerCase();return this.journal.tasks.filter((t:LifeTask):boolean=>t.kind!=='goal'&&(!q||t.title.toLowerCase().includes(q))).slice(0,10);}
  private dateInput(field:string):void{
    const v=field==='start'?this.start:this.end;
    this.getUIContext().showDatePickerDialog({selected:nearDate(v)?new Date(v+'T12:00:00'):new Date(),start:new Date(1900,0,1),end:new Date(2199,11,31),
      onDateAccept:(d:Date)=>{if(field==='start')this.start=dateKey(d.getTime());else this.end=dateKey(d.getTime());}});
  }
  private timeInput():void{
    const d=new Date();if(this.clock){const parts=this.clock.split(':');d.setHours(Number(parts[0]),Number(parts[1]));}
    this.getUIContext().showTimePickerDialog({selected:d,useMilitaryTime:true,onAccept:(v:TimePickerResult)=>{
      this.clock=String(v.hour).padStart(2,'0')+':'+String(v.minute).padStart(2,'0');}});
  }
  @Builder timeFields(showEnd:boolean,showTime:boolean){
    Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
      LifeAction({label:this.start||'开始日期',controlId:'near-date-start',action:()=>this.dateInput('start')})
      if(showEnd)LifeAction({label:this.end||'结束日期（选填）',action:()=>this.dateInput('end')})
      if(showTime)LifeAction({label:this.clock||'时间（选填）',action:()=>this.timeInput()})
      if(showTime&&(this.start||this.end||this.clock))LifeAction({label:'清空日期时间',action:()=>{this.start='';this.end='';this.clock='';}})
    }.width('100%')
  }
  @Builder taskRow(t:LifeTask,b:string=''){
    Column({space:4}){
      Row({space:5}){
        LifeAction({label:t.done?'✓':'○',controlId:'near-check-'+t.id,action:()=>{this.result({op:'set_want_state',targetId:t.id,state:t.done?'想做':'完成'});}})
        Column(){LifeLine({label:t.title,detail:[taskState(t),t.nearSchedule?.start??'',t.nearSchedule?.time??''].filter((v:string):boolean=>!!v).join(' · '),
          icon:t.done?'check':'note',action:()=>this.open('task',t.id)})}.layoutWeight(1)
        LifeIconButton({picture:'more',label:'事项安排',controlId:'near-task-options-'+t.id,action:()=>this.scheduleFor(t)})
      }.width('100%')
      if(this.layout&&b)LifeAction({label:'仅移除此处引用',action:()=>this.unlink(t,b)})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  private unit(b:NearBlock):string{return b.type==='calendar'?'month':b.type==='week'?'week':'day';}
  private viewPeriod(p:NearPlan,b:NearBlock):NearPeriod{return nearPeriod(this.unit(b),this.browse[b.id]||p.period?.start||dateKey(Date.now()));}
  private selectedDay(p:NearPlan,b:NearBlock):string{
    const per=this.viewPeriod(p,b),d=this.selected[b.id]??dateKey(Date.now());return d>=per.start&&d<=per.end?d:per.start;
  }
  private browseBy(p:NearPlan,b:NearBlock,dir:number):void{
    const target=nearBrowse(this.viewPeriod(p,b).start,this.unit(b),dir);
    if(nearDate(target)){
      const next:Record<string,string>={}; for(const k of Object.keys(this.browse))next[k]=this.browse[k];next[b.id]=target;this.browse=next;
    }
  }
  private selectDay(id:string,day:string):void{const next:Record<string,string>={};for(const k of Object.keys(this.selected))next[k]=this.selected[k];next[id]=day;this.selected=next;}
  private agenda(p:NearPlan,d:string):LifeTask[]{return nearTasks(this.journal,p).filter((t:LifeTask):boolean=>t.nearSchedule?.start===d)
    .sort((a:LifeTask,b:LifeTask):number=>(a.nearSchedule?.time??'').localeCompare(b.nearSchedule?.time??''));}
  private outside(p:NearPlan,per:NearPeriod):LifeTask[]{return nearTasks(this.journal,p).filter((t:LifeTask):boolean=>!t.nearSchedule?.start||t.nearSchedule.start<per.start||t.nearSchedule.start>per.end);}
  private calendarCells(p:NearPeriod):string[]{
    const blank=p.kind==='month'?(new Date(p.start+'T00:00:00Z').getUTCDay()+6)%7:0;
    const pad:string[]=[];for(let i=0;i<blank;i++)pad.push('');return pad.concat(nearDays(p));
  }
  @Builder dates(b:NearBlock){
    Row({space:6}){
      LifeAction({label:'‹',controlId:'near-prev-'+b.id,action:()=>this.browseBy(this.p()!,b,-1)})
      Text(rangeLabel(this.viewPeriod(this.p()!,b))).layoutWeight(1).textAlign(TextAlign.Center).fontColor(designTone(this.prefs.tone).ink)
      LifeAction({label:'›',controlId:'near-next-'+b.id,action:()=>this.browseBy(this.p()!,b,1)})
    }.width('100%')
    if(b.type!=='day')GridRow({columns:{xs:7,sm:7,md:7,lg:7,xl:7,xxl:7},gutter:3}){
      ForEach(nearWeekdays,(weekday:string)=>{GridCol(){Text(weekday).textAlign(TextAlign.Center).fontSize(12).width('100%').fontColor(designTone(this.prefs.tone).muted)}},(weekday:string):string=>weekday)
      ForEach(this.calendarCells(this.viewPeriod(this.p()!,b)),(d:string,i:number)=>{
        GridCol(){
          if(!d)Blank().height(38)
          else Button(String(Number(d.slice(8)))+(this.agenda(this.p()!,d).length?' ·':''),{type:ButtonType.Normal}).height(40).width('100%').padding(0)
            .fontSize(13).borderRadius(9).backgroundColor(this.selectedDay(this.p()!,b)===d?designTone(this.prefs.tone).action:designTone(this.prefs.tone).soft)
            .fontColor(this.selectedDay(this.p()!,b)===d?Color.White:designTone(this.prefs.tone).ink).accessibilityText(d).onClick(()=>this.selectDay(b.id,d))
        }
      },(d:string,i:number):string=>String(i)+d)
    }.width('100%')
    NearHeadingText({label:dateLabel(this.selectedDay(this.p()!,b))})
    ForEach(this.agenda(this.p()!,this.selectedDay(this.p()!,b)),(t:LifeTask)=>{this.taskRow(t)},(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
    LifeAction({label:'＋ 添加事项',controlId:'near-date-add-'+b.id,action:()=>this.newTask('',this.selectedDay(this.p()!,b))})
    if(this.outside(this.p()!,this.viewPeriod(this.p()!,b)).length)LifeAction({label:'未安排 / 其他周期 · '+String(this.outside(this.p()!,this.viewPeriod(this.p()!,b)).length),
      action:()=>{this.showPlanItems=!this.showPlanItems;}})
    if(this.showPlanItems)ForEach(this.outside(this.p()!,this.viewPeriod(this.p()!,b)),(t:LifeTask)=>{this.taskRow(t)},(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
  }
  private byStatus(p:NearPlan,s:string):LifeTask[]{return nearTasks(this.journal,p).filter((t:LifeTask):boolean=>taskState(t)===s);}
  private boardStates(p:NearPlan,b:NearBlock):string[]{
    const initial=b.labels?.[0]==='收集箱'?['收集箱','想做','等待中','搁置','完成']:['想做','进行中','完成'];
    return initial.concat(nearBoardStates.filter((s:string):boolean=>!initial.includes(s)&&this.byStatus(p,s).length>0));
  }
  private span(t:LifeTask,p:NearPeriod,right:boolean):number{
    if(!t.nearSchedule?.start)return 0;
    const total=nearDayIndex(p.end)-nearDayIndex(p.start)+1;
    return 100*(right?nearDayIndex(t.nearSchedule.end||t.nearSchedule.start)-nearDayIndex(t.nearSchedule.start)+1:
      nearDayIndex(t.nearSchedule.start)-nearDayIndex(p.start))/total;
  }
  @Builder visualBlock(b:NearBlock){
    if(b.type==='list'&&b.actionable){
      if(!nearTasks(this.journal,this.p()!,b.id).length)LifeHint({label:'还没有事项'})
      ForEach(nearTasks(this.journal,this.p()!,b.id),(t:LifeTask)=>{this.taskRow(t,b.id)},(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
      LifeAction({label:'＋ 添加事项',controlId:'near-add-task-'+b.id,action:()=>this.newTask(b.id)})
    }else if(['day','week','calendar'].includes(b.type)){this.dates(b)}
    else if(b.type==='board'){
      Scroll(){Row({space:8}){
        ForEach(this.boardStates(this.p()!,b),(s:string,i:number)=>{
          Column({space:6}){
            NearHeadingText({label:(b.labels?.[i]??(s==='想做'?'待做':s))+' · '+String(this.byStatus(this.p()!,s).length)})
            ForEach(this.byStatus(this.p()!,s),(t:LifeTask)=>{this.taskRow(t)},(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
            if(s!=='完成')LifeAction({label:'＋ 添加事项',action:()=>this.newTask('','',s)})
          }.width(265).padding(10).borderRadius(14).alignItems(HorizontalAlign.Start).backgroundColor(designTone(this.prefs.tone).soft)
        },(s:string):string=>s)
      }.alignItems(VerticalAlign.Top)}.width('100%').scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Auto)
    }else if(b.type==='gantt'){
      if(nearGantt(nearTasks(this.journal,this.p()!)))LifeHint({label:rangeLabel(nearGantt(nearTasks(this.journal,this.p()!))!)})
      ForEach(nearTasks(this.journal,this.p()!),(t:LifeTask)=>{
        this.taskRow(t)
        if(t.nearSchedule?.start&&nearGantt(nearTasks(this.journal,this.p()!)))Row(){
          Blank().width(String(this.span(t,nearGantt(nearTasks(this.journal,this.p()!))!,false))+'%')
          Blank().width(String(this.span(t,nearGantt(nearTasks(this.journal,this.p()!))!,true))+'%').height(6).borderRadius(3).backgroundColor(designTone(this.prefs.tone).action)
        }.width('100%').height(6).backgroundColor(designTone(this.prefs.tone).soft).borderRadius(3)
      },(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
      LifeAction({label:'＋ 添加事项',action:()=>this.newTask()})
    }else{
      if(!b.cells.some((r:string[]):boolean=>r.some((v:string):boolean=>!!v)))LifeHint({label:b.type==='text'?'从这里开始写…':'还没有填写'})
      else if(b.type==='mandala'||b.type==='grid'||b.type==='rolling'){
        GridRow({columns:{xs:b.type==='mandala'?3:2,sm:b.type==='mandala'?3:2,md:3,lg:3,xl:3,xxl:3},gutter:6}){
          ForEach(b.cells,(r:string[],i:number)=>{GridCol(){Column({space:4}){
            Text(nearRowLabels(b)[i]??'').fontColor(designTone(this.prefs.tone).action)
            Text(r[0]||'—').width('100%').fontColor(designTone(this.prefs.tone).ink)
          }.width('100%').padding(9).borderRadius(12).backgroundColor(designTone(this.prefs.tone).soft)}},(r:string[],i:number):string=>String(i))
        }.width('100%')
      }else if(['table','timeline','matrix','habit','metric','pert','range'].includes(b.type)){
        Scroll(){Column({space:4}){
          Row(){ForEach(nearColumns(b),(h:string,i:number)=>{Text(h).fontColor(designTone(this.prefs.tone).muted).width(112).padding(6)},(h:string,i:number):string=>String(i)+h)}
          ForEach(b.cells,(r:string[],i:number)=>{Row(){ForEach(r,(v:string,j:number)=>{
            Text(b.type==='habit'&&j>0?(v==='1'?'✓':'—'):v||'—').width(112).padding(6).fontColor(designTone(this.prefs.tone).ink)
          },(v:string,j:number):string=>String(j))}},(r:string[],i:number):string=>String(i))
        }.alignItems(HorizontalAlign.Start)}.width('100%').scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Auto)
      }else{
        ForEach(b.cells,(r:string[],i:number)=>{
          if(r[0])Text((b.type==='tree'?(r[1]?'↳ '+(r[2]||'分支')+' · ':''):'')+r[0]).width('100%').fontSize(designSize(this.prefs.size).body)
            .lineHeight(designSize(this.prefs.size).body+7).fontColor(designTone(this.prefs.tone).ink).padding({top:4,bottom:4})
        },(r:string[],i:number):string=>String(i))
      }
      if(nearComputed(b,dateKey(Date.now())))LifeHint({label:nearComputed(b,dateKey(Date.now()))})
      Row({space:6}){
        LifeAction({label:'编辑内容',controlId:'near-edit-block-'+b.id,action:()=>this.begin('cells','',b.id)})
        if(b.cells.some((r:string[]):boolean=>!!r[0]?.trim()))LifeAction({label:'摘为事项',action:()=>this.newTask('','','',b.cells.find((r:string[]):boolean=>!!r[0]?.trim())![0].trim().split('\n')[0].slice(0,80))})
      }
    }
  }
  @Builder editor(p:NearPlan){
    if(this.mode==='append'){
      NearTemplatePicker({journal:this.journal,append:true,dispatch:this.dispatch,scrollTo:this.scrollTo,cancel:()=>this.clear(),
        choose:(id:string)=>this.modify('append','','',id,'',true),add:(kind:string)=>this.modify('add','',kind,'','',true)})
    }else if(this.mode==='cells'&&this.block()){
      NearCells({block:this.block()!,cancel:()=>this.clear(),save:(cells:string[][],columns:string[]|undefined):boolean=>this.result({op:'write_near_plan_block',targetId:p.id,
        nearPlan:{revision:this.openingRevision,blockId:this.blockId,cells,columns}},true).code==='OK'})
    }else if(this.mode==='meta'){
      NearHeadingText({label:'计划信息'})
      TextInput({text:this.draft,placeholder:'计划名称'}).id('near-meta-title').maxLength(100).onChange((s:string)=>{this.draft=s;})
      if(p.period){LifeHint({label:'更改计划周期不会移动任何已排期的事项。'})
        this.timeFields(p.period.kind==='custom',false)}
      LifePanel({heading:'所属抽屉（选填）'}){
        LifeLine({label:(this.drawer?'':'✓ ')+'不归入抽屉',action:()=>{this.drawer='';}})
        ForEach(this.journal.drawers.filter((d:LifeDrawer):boolean=>d.id!=='u'&&(!d.archived||d.id===p.drawerId)),(d:LifeDrawer)=>{
          LifeLine({label:(this.drawer===d.id?'✓ ':'')+d.title,icon:'drawers',action:()=>{this.drawer=d.id;}})
        },(d:LifeDrawer):string=>d.id)
      }
      if(this.journal.tasks.some((t:LifeTask):boolean=>t.kind==='goal'))LifePanel({heading:'关联目标（可多选）'}){
        ForEach(this.journal.tasks.filter((t:LifeTask):boolean=>t.kind==='goal'),(t:LifeTask)=>{
          LifeLine({label:(this.goals.includes(t.id)?'✓ ':'')+t.title,icon:'star',action:()=>{
            this.goals=this.goals.includes(t.id)?this.goals.filter((id:string):boolean=>id!==t.id):this.goals.concat(t.id);
          }})
        },(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
      }
      this.saveBar('保存计划信息',()=>this.saveMeta(p))
    }else if(this.mode==='addTask'){
      NearHeadingText({label:'添加事项'})
      TextInput({text:this.draft,placeholder:'写下新事项，或查找已有事项'}).id('near-task-title').maxLength(80).onChange((s:string)=>{this.draft=s;})
      this.timeFields(true,true)
      if(this.boardSeed)LifeHint({label:'新事项将加入「'+this.boardSeed+'」。引用已有事项不会改变它的状态。'})
      this.saveBar('创建新事项',()=>this.createTask())
      LifePanel({heading:'引用已有事项'}){
        if(!this.matching().length)LifeHint({label:'没有匹配的事项。'})
        ForEach(this.matching(),(t:LifeTask)=>{
          LifeLine({label:t.title,detail:taskState(t)+(p.taskIds.includes(t.id)?' · 已关联此计划':''),controlId:'near-link-'+t.id,action:()=>this.linkTask(t)})
        },(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
      }
    }else if(this.mode==='schedule'&&this.item(this.taskId)){
      NearHeadingText({label:this.item(this.taskId)!.title})
      LifeHint({label:this.placement?'事项已关联。若也要安排到这一天，请保存排期。':'保存后，引用此事项的所有计划视图都将使用同一份排期。'})
      this.timeFields(true,true)
      this.saveBar('保存排期',()=>{
        this.result({op:'schedule_near_plan_task',targetId:p.id,taskId:this.taskId,nearPlan:{revision:this.openingRevision,
          taskUpdatedAt:this.scheduleRevision,start:this.start,end:this.end,time:this.clock}},true);
      })
      LifePanel({heading:'事项状态（点选保存状态并返回）'}){
        Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
          ForEach(nearBoardStates,(s:string)=>{LifeAction({label:s,primary:taskState(this.item(this.taskId)!)===s,action:()=>{
            this.result({op:'set_want_state',targetId:this.taskId,state:s},true);
          }})},(s:string):string=>s)
        }.width('100%')
      }
    }else if(this.mode==='remove'){
      NearHeadingText({label:'移除「'+(this.block()?.title??'')+'」？'})
      LifeHint({label:'将移除此栏及填写内容。原有事项仍保留在「关联事项」中，版式栏可撤销本次操作。'})
      this.saveBar('移除此栏',()=>this.modify('remove',this.blockId,'','','',true))
    }else if(this.mode==='finish'){
      NearHeadingText({label:'结束这个计划？'})
      LifeHint({label:'计划会移到「已经告一段落」。原事项、抽屉和时迹都不会随之关闭或删除。'})
      this.saveBar('结束计划',()=>this.result({op:'set_near_plan_state',targetId:p.id,state:'done',nearPlan:{revision:this.openingRevision}},true))
    }else if(this.mode==='unlink'&&this.item(this.taskId)){
      NearHeadingText({label:'解除「'+this.item(this.taskId)!.title+'」的关联？'})
      LifeHint({label:'只从这个计划及其视图移除。原事项与其他计划都不受影响。'})
      this.saveBar('解除关联',()=>this.result({op:'unlink_near_plan_task',targetId:p.id,taskId:this.taskId,nearPlan:{revision:this.openingRevision}},true))
    }else{
      NearHeadingText({label:this.mode==='checkpoint'?'下次从这里继续':this.mode==='note'?'随手记一笔':this.mode==='template'?'保存为我的模板':'重命名栏目'})
      if(this.mode==='template')LifeHint({label:'只保存版式，不复制任何填写内容或事项。'})
      if(this.mode==='checkpoint'||this.mode==='note'){
        TextArea({text:this.draft,placeholder:this.mode==='checkpoint'?'留一句给下次回来时的自己…':'记一点计划的变化…'}).id('near-editor-text')
          .maxLength(1600).constraintSize({minHeight:116}).onChange((s:string)=>{this.draft=s;})
        if(this.mode==='checkpoint'&&this.draft)LifeAction({label:'清空存档点',action:()=>{this.draft='';}})
      }else TextInput({text:this.draft,placeholder:'名称'}).id('near-editor-name').maxLength(this.mode==='template'?80:100).onChange((s:string)=>{this.draft=s;})
      this.saveBar('保存',()=>this.textSave())
    }
  }
  @Builder saveBar(label:string,save:()=>void){
    Row({space:8}){LifeAction({label:label,primary:true,controlId:'near-editor-save',action:save})
        LifeAction({label:'取消',action:()=>this.clear()})}.width('100%')
  }
  private format(p:NearPlan):string{if(!p.blocks.length)return '自由组合';return nearTemplates(this.journal).find((t:NearTemplate):boolean=>t.id===p.templateId)?.name??'自由计划';}
  private owners(p:NearPlan):string{return [this.journal.drawers.find((d:LifeDrawer):boolean=>d.id===p.drawerId)?.title??'',
    ...p.goalIds.map((id:string):string=>this.item(id)?.title??'')].filter((s:string):boolean=>!!s).join(' · ');}
  @Builder detail(){
    NearHeadingText({label:this.p()!.title,large:true})
    Text([nearHeading(this.p()!.state),this.format(this.p()!),this.owners(this.p()!)].filter((s:string):boolean=>!!s).join(' · ')).width('100%')
      .fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
    if(this.p()!.period)LifePanel(){LifeLine({label:'计划周期',detail:rangeLabel(this.p()!.period!),icon:'clock',action:()=>this.editMeta(this.p()!)})}
    Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
      if(this.p()!.state==='idea')LifeAction({label:'决定开始',primary:true,controlId:'near-begin',action:()=>this.setStatus('active')})
      if(this.p()!.state==='active')LifeAction({label:'暂时搁置',action:()=>this.setStatus('paused')})
      if(this.p()!.state==='paused')LifeAction({label:'继续推进',primary:true,action:()=>this.setStatus('active')})
      if(this.p()!.state!=='done')LifeAction({label:'结束计划',action:()=>this.begin('finish')})
      if(this.p()!.state==='done')LifeAction({label:'重新考虑',action:()=>this.setStatus('idea')})
      LifeAction({label:this.layout?'完成版式编辑':'调整版式',primary:this.layout,controlId:'near-layout',action:()=>{this.layout=!this.layout;}})
      LifeAction({label:'编辑计划信息',action:()=>this.editMeta(this.p()!)})
    }.width('100%')
    LifePanel(){
      LifeLine({label:'关联事项 · '+String(nearTasks(this.journal,this.p()!).length),detail:this.showPlanItems?'收起':'查看或引用已有事项',icon:'files',
        controlId:'near-plan-items',action:()=>{this.showPlanItems=!this.showPlanItems;}})
      if(this.showPlanItems){
        ForEach(nearTasks(this.journal,this.p()!),(t:LifeTask)=>{
          this.taskRow(t)
          LifeAction({label:'解除关联',action:()=>{this.begin('unlink');this.taskId=t.id;}})
        },(t:LifeTask):string=>t.id+':'+String(t.updatedAt??0)+':'+taskState(t))
        LifeAction({label:'＋ 关联事项',action:()=>this.newTask()})
      }
    }
    LifePanel(){LifeLine({label:'下次从这里继续',detail:this.p()!.checkpoint||'留一个存档点',icon:'clock',action:()=>this.begin('checkpoint',this.p()!.checkpoint)})}
    NearHeadingText({label:'计划正文'})
    if(!this.p()!.blocks.length)LifeHint({label:'正文还空着，可以补充一块内容。'})
    ForEach(this.p()!.blocks,(b:NearBlock,i:number)=>{
      Column({space:9}){
        NearHeadingText({label:b.title})
        if(this.layout){
          LifeHint({label:sectionName(b.type)})
          Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
            LifeAction({label:'上移',inactive:i===0,action:()=>this.modify('up',b.id)})
            LifeAction({label:'下移',inactive:i===this.p()!.blocks.length-1,action:()=>this.modify('down',b.id)})
            LifeAction({label:'重命名',action:()=>this.begin('rename',b.title,b.id)})
            LifeAction({label:'移除',action:()=>this.begin('remove','',b.id)})
          }.width('100%')
        }
        this.visualBlock(b)
      }.width('100%').padding(13).alignItems(HorizontalAlign.Start).borderRadius(22).backgroundColor(designTone(this.prefs.tone).surface).clip(true)
    },(b:NearBlock,i:number):string=>b.id+':'+String(i)+':'+b.title+':'+JSON.stringify(b.cells)+':'+b.taskIds.join(','))
    Flex({wrap:FlexWrap.Wrap,space:{main:wrapSpace,cross:wrapSpace}}){
      LifeAction({label:'＋ 补充内容',controlId:'near-append',action:()=>this.begin('append')})
      if(this.layout){
        LifeAction({label:'撤销版式修改',inactive:!this.p()!.layoutUndo,action:()=>{
          this.result({op:'undo_near_plan_layout',targetId:this.p()!.id,nearPlan:{revision:this.current()}});
        }})
        LifeAction({label:'保存为我的模板',action:()=>this.begin('template',this.p()!.title.slice(0,80))})
      }
    }.width('100%')
    LifePanel(){
      LifeLine({label:'相关记录 · '+String(this.p()!.entries.length),detail:this.openedRecords?'收起':'查看随手记与状态变化',icon:'note',action:()=>{this.openedRecords=!this.openedRecords;}})
      if(this.openedRecords){
        ForEach(this.p()!.entries.slice().reverse(),(e:NearEntry,i:number)=>{
          Text(e.text).fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink).width('100%')
          LifeHint({label:stamp(e.at)+' · '+e.kind})
        },(e:NearEntry,i:number):string=>String(e.at)+':'+String(i))
      }
      LifeAction({label:'＋ 随手记一笔',action:()=>this.begin('note')})
    }
  }
  build(){Column({space:13}){
    if(!this.p())LifeHint({label:'这个计划已不可用。'})
    else{
      if(this.message)LifeFormError({message:this.message})
      if(this.mode)this.editor(this.p()!)
      else this.detail()
    }
  }.width('100%').alignItems(HorizontalAlign.Start)}
}
