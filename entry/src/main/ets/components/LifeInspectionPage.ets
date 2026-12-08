import { LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { LifeOpen, dateKey, key } from '../model/Journal';
import { EngineState, EngineSubject } from '../model/LifeEngineTypes';
import { emptyLifeEngine } from '../model/LifeEngine';
import { InspectionConfirmation, InspectionFact, InspectionField, InspectionFieldKind, InspectionHistoryRow,
  InspectionRule, InspectionRun, InspectionState, InspectionValue } from '../model/LifeInspectionTypes';
import { emptyInspection, inspectionObjectGroup, inspectionRunPending, inspectionSubject } from '../model/LifeInspection';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';

function feedback(reply:LifeReply):string {
  if(reply.code==='STORAGE_ERROR')return '保存失败。没有写入，稍后可以重试。';
  if(reply.code==='CONFLICT')return '状态已有变化，或名称已被使用。请检查最新状态后操作。';
  if(reply.code==='NOT_FOUND')return '所选对象、字段或聊天已不可用。';
  if(reply.code==='FORBIDDEN')return '这项操作不在当前授权范围内。';
  return '填写内容不符合要求，请检查日期、数值范围或必填项。';
}
function kindName(kind:InspectionFieldKind):string {
  switch(kind){case 'date':return '日期';case 'number':return '数值';case 'choice':return '单选';default:return '文字';}
}
function recordedLabel(at:number):string {
  const d=new Date(at);return dateKey(at)+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
}

@Component
export struct LifeInspectionPage {
  @Prop mode:string='home';
  @Prop target:string='';
  @Prop engine:EngineState=emptyLifeEngine();
  dispatch:LifeDispatch=unavailableLife;
  open:LifeOpen=()=>{};
  @State private ruleTitle:string='';
  @State private subjectTitle:string='';
  @State private fieldTitle:string='';
  @State private fieldKind:InspectionFieldKind='text';
  @State private fieldUnit:string='';
  @State private fieldMin:string='';
  @State private fieldMax:string='';
  @State private fieldChoices:string='';
  @State private subjectFilter:string='';
  @State private selectedSubjects:string[]=[];
  @State private selectedFields:string[]=[];
  @State private extraForm:string='';
  @State private formTarget:string='';
  @State private formRevision:number=-1;
  @State private formRun:string='';
  @State private draft:Record<string,string>={};
  @State private pendingAction:string='';
  @State private notice:string='';
  @State private renameTitle:string='';
  @State private renameRevision:number=-1;
  private state():InspectionState{return this.engine.inspection??emptyInspection();}
  private subject(id:string):EngineSubject|undefined{return this.engine.subjects.find((s:EngineSubject):boolean=>s.id===id);}
  private subjectName(id:string):string{return this.subject(id)?.title??'对象不可用';}
  private subjectTag(s:EngineSubject):string{return (s.archived?'已归档 · ':'')+'编号 '+s.id.slice(-8);}
  private subjects(activeOnly:boolean):EngineSubject[]{
    const term=this.subjectFilter.trim().toLowerCase();
    return this.engine.subjects.filter((s:EngineSubject):boolean=>(!activeOnly?!s.archived||s.group===inspectionObjectGroup||this.state().facts.some((f:InspectionFact):boolean=>f.subjectId===s.id):!s.archived)&&
      (!term||s.title.toLowerCase().includes(term)||s.id.toLowerCase().includes(term)));
  }
  private roomRules():InspectionRule[]{return this.state().rules.filter((r:InspectionRule):boolean=>r.roomId===this.target);}
  private rule():InspectionRule|undefined{return this.state().rules.find((r:InspectionRule):boolean=>r.id===this.target);}
  private latestRun():InspectionRun|undefined{
    const runs=this.state().runs;
    for(let i=runs.length-1;i>=0;i--){if(runs[i].ruleId===this.target)return runs[i];}
    return undefined;
  }
  private fieldsInRule():InspectionField[]{
    const ids=this.rule()?.fieldIds??[];return this.state().fields.filter((f:InspectionField):boolean=>ids.includes(f.id));
  }
  private toggle(id:string,field:boolean):void {
    const list=field?this.selectedFields:this.selectedSubjects;
    if(!list.includes(id)&&list.length>=(field?8:40)){this.notice=field?'每条规则最多 8 个字段。':'每条规则最多 40 个对象。';return;}
    const next=list.includes(id)?list.filter((v:string):boolean=>v!==id):list.concat([id]);
    if(field)this.selectedFields=next;else this.selectedSubjects=next;
    this.notice='';
  }
  private addSubject():void {
    const id='inspection-'+key();
    const reply=this.dispatch({op:'define_life_subject',engineSubject:{id,title:this.subjectTitle.trim(),group:inspectionObjectGroup,revision:0}});
    if(reply.code!=='OK'){this.notice=feedback(reply);return;}
    this.subjectTitle='';this.extraForm='';this.subjectFilter='';
    if(this.mode==='new'&&this.selectedSubjects.length<40)this.selectedSubjects=this.selectedSubjects.concat([id]);
    this.notice='对象已建立。以后可引用同一个对象。';
  }
  private addField():void {
    const field:InspectionField={id:'field-'+key(),title:this.fieldTitle.trim(),kind:this.fieldKind};
    if(this.fieldKind==='choice')field.choices=this.fieldChoices.split(/[,，、\n]/).map((s:string):string=>s.trim()).filter((s:string):boolean=>!!s);
    if(this.fieldKind==='number'){
      field.unit=this.fieldUnit.trim();
      if(this.fieldMin.trim())field.min=Number(this.fieldMin);
      if(this.fieldMax.trim())field.max=Number(this.fieldMax);
      if(field.min!==undefined&&!Number.isFinite(field.min)||field.max!==undefined&&!Number.isFinite(field.max)){
        this.notice='请填写有效的数值上下限。';return;
      }
    }
    const reply=this.dispatch({op:'define_life_inspection_field',inspectionField:field});
    if(reply.code!=='OK'){this.notice=feedback(reply);return;}
    this.fieldTitle='';this.fieldUnit='';this.fieldMin='';this.fieldMax='';this.fieldChoices='';this.extraForm='';
    if(this.selectedFields.length<8)this.selectedFields=this.selectedFields.concat([field.id]);
    this.notice='字段已建立，其他规则也可使用。';
  }
  private saveRule():void {
    const rule:InspectionRule={id:'inspection-rule-'+key(),title:this.ruleTitle.trim(),roomId:this.target,subjectIds:this.selectedSubjects,fieldIds:this.selectedFields};
    if(!rule.title||!rule.subjectIds.length||!rule.fieldIds.length){this.notice='请输入规则名称，并选择对象和字段。';return;}
    const reply=this.dispatch({op:'define_life_inspection',inspectionRule:rule});
    if(reply.code==='OK'){this.open('inspectionRule',rule.id);return;}
    this.notice=feedback(reply);
  }
  private startRun():void {
    const reply=this.dispatch({op:'start_life_inspection',targetId:this.target,inspectionRunId:'inspection-run-'+key()});
    this.resetForm();this.notice=reply.code==='OK'?'本轮已开始，逐项确认即可。':feedback(reply);
  }
  private activeIds(run:InspectionRun):string[]{return inspectionRunPending(this.state(),run);}
  private isOpen(run:InspectionRun):boolean{return run.closedAt===undefined&&this.activeIds(run).length>0;}
  private fact(run:InspectionRun,subjectId:string):InspectionFact|undefined{
    return this.state().facts.find((x:InspectionFact):boolean=>x.runId===run.id&&x.subjectId===subjectId);
  }
  private rowLabel(run:InspectionRun,id:string):string {
    const fact=this.fact(run,id),subject=this.subject(id);
    if(fact)return fact.outcome==='archived'?'本轮归档':'本轮已核实';
    if(run.closedAt!==undefined)return '本轮未核实';
    if(!subject||subject.archived)return '原对象已不可用';
    return '待核实 · '+this.subjectTag(subject);
  }
  private edit(id:string,run:InspectionRun):void {
    const reply=this.dispatch({op:'read_life_inspection_subject',targetId:id});
    if(!reply.inspectionSubject||reply.inspectionSubject.archived){this.notice='该对象已经不可核实。';return;}
    const draft:Record<string,string>={};
    for(const v of reply.inspectionSubject.values)draft[v.fieldId]=String(v.number??v.text??'');
    this.draft=draft;this.formTarget=id;this.formRun=run.id;this.formRevision=reply.inspectionSubject.revision;
    this.pendingAction='';this.notice='';
  }
  private setDraft(id:string,text:string):void {
    const next:Record<string,string>={};
    for(const k of Object.keys(this.draft))next[k]=this.draft[k];
    next[id]=text;this.draft=next;this.pendingAction='';this.notice='';
  }
  private resetForm():void {this.formTarget='';this.formRun='';this.formRevision=-1;this.pendingAction='';this.draft={};}
  private confirmItem(archive:boolean):void {
    if(archive&&this.pendingAction!=='archive'){
      this.pendingAction='archive';this.notice='归档后不再进入新一轮；旧记录保留，未确认的输入不会写入。';return;
    }
    const values:InspectionValue[]=[];
    if(!archive){
      for(const field of this.fieldsInRule()){
        const text=(this.draft[field.id]??'').trim();
        if(!text){this.notice='请填写「'+field.title+'」，也可以暂缓。';return;}
        if(field.kind==='number'){
          if(!/^[+-]?\d+(\.\d+)?$/.test(text)){this.notice='请填写「'+field.title+'」的有效数字。';return;}
          values.push({fieldId:field.id,number:Number(text)});
        }else values.push({fieldId:field.id,text});
      }
    }
    const confirmation:InspectionConfirmation={subjectId:this.formTarget,subjectRevision:this.formRevision,outcome:archive?'archived':'confirmed',values};
    const reply=this.dispatch({op:'confirm_life_inspection_item',targetId:this.formRun,inspectionConfirmation:confirmation});
    if(reply.code==='OK'){
      this.resetForm();this.notice=archive?'该对象已归档，历史保留。':'已记回原对象。';return;
    }
    this.notice=reply.code==='CONFLICT'?'这项记录已经变化。此草稿未写入；请重新打开本项核对。':feedback(reply);
    this.pendingAction='';
  }
  private closeRun(run:InspectionRun):void {
    if(this.pendingAction!=='close'){this.pendingAction='close';this.notice='结束本轮后，保留已确认结果，其他项不会写入。';return;}
    const reply=this.dispatch({op:'close_life_inspection',targetId:run.id});
    if(reply.code==='OK'){this.resetForm();this.notice='本轮已结束。';return;}
    this.notice=feedback(reply);
  }
  private pretty(v:InspectionValue):string {
    const f=this.state().fields.find((x:InspectionField):boolean=>x.id===v.fieldId);
    return (f?.title??'字段')+'：'+String(v.number??v.text??'')+(f?.unit?' '+f.unit:'');
  }
  private objectValues():InspectionValue[]{
    const s=this.subject(this.target);return s?inspectionSubject(this.state(),s).values:[];
  }
  private historyRows():InspectionHistoryRow[]{
    const s=this.subject(this.target);return s?inspectionSubject(this.state(),s).history:[];
  }
  private rename():void {
    const reply=this.dispatch({op:'transition_life_subject',targetId:this.target,engineRevision:this.renameRevision,engineChange:{title:this.renameTitle}});
    if(reply.code==='OK'){this.extraForm='';this.notice='已改名；旧引用和历史保留。';return;}
    this.notice=feedback(reply);
  }

  @Builder objectCreator(){
    LifePanel({heading:'新建对象'}){
      Column({space:8}){
        TextInput({text:this.subjectTitle,placeholder:'对象名称，可用规格或批次区分'}).maxLength(100).id('inspection-object-title').onChange((x:string)=>{this.subjectTitle=x;})
        Row({space:8}){
          LifeAction({label:'取消',action:()=>{this.extraForm='';}})
          LifeAction({label:'建立对象',primary:true,controlId:'inspection-create-object',action:()=>this.addSubject()})
        }
      }.width('100%').padding(12).alignItems(HorizontalAlign.Start)
    }
  }
  @Builder fieldCreator(){
    LifePanel({heading:'新建可复用字段'}){
      Column({space:8}){
        TextInput({text:this.fieldTitle,placeholder:'字段名称，例如标注有效期'}).maxLength(50).id('inspection-field-title').onChange((x:string)=>{this.fieldTitle=x;})
        Row({space:8}){
          LifeAction({label:'文字',primary:this.fieldKind==='text',action:()=>{this.fieldKind='text';}})
          LifeAction({label:'日期',primary:this.fieldKind==='date',action:()=>{this.fieldKind='date';}})
          LifeAction({label:'数值',primary:this.fieldKind==='number',action:()=>{this.fieldKind='number';}})
          LifeAction({label:'单选',primary:this.fieldKind==='choice',action:()=>{this.fieldKind='choice';}})
        }
        if(this.fieldKind==='number'){
          TextInput({text:this.fieldUnit,placeholder:'单位（必填）'}).maxLength(20).onChange((x:string)=>{this.fieldUnit=x;})
          TextInput({text:this.fieldMin,placeholder:'最小值（选填）'}).maxLength(20).onChange((x:string)=>{this.fieldMin=x;})
          TextInput({text:this.fieldMax,placeholder:'最大值（选填）'}).maxLength(20).onChange((x:string)=>{this.fieldMax=x;})
        }
        if(this.fieldKind==='choice')TextInput({text:this.fieldChoices,placeholder:'输入 2–10 个选项，以逗号分开'}).maxLength(280).onChange((x:string)=>{this.fieldChoices=x;})
        Row({space:8}){
          LifeAction({label:'取消',action:()=>{this.extraForm='';}})
          LifeAction({label:'建立字段',primary:true,controlId:'inspection-create-field',action:()=>this.addField()})
        }
      }.width('100%').padding(12).alignItems(HorizontalAlign.Start)
    }
  }
  @Builder home(){
    LifeLine({label:'新建核实规则',detail:'引用已有对象，选择要核实的字段',controlId:'inspection-new-rule',action:()=>this.open('inspectionNew',this.target)})
    LifePanel({heading:'这个聊天的核实规则'}){
      Column(){
        if(!this.roomRules().length)LifeHint({label:'还没有核实规则。可以先新建一条，不会自动发提醒。'})
        ForEach(this.roomRules(),(rule:InspectionRule)=>{
          LifeLine({label:rule.title,detail:rule.subjectIds.length+' 个对象 · '+rule.fieldIds.length+' 个字段',
            controlId:'inspection-rule-'+rule.id,action:()=>this.open('inspectionRule',rule.id)})
        },(rule:InspectionRule):string=>rule.id)
      }.width('100%')
    }
    LifePanel({heading:'原对象和记录'}){
      Column(){
        LifeLine({label:'新建对象',controlId:'inspection-new-object',action:()=>{this.extraForm='object';}})
        if(this.extraForm==='object')this.objectCreator()
        TextInput({text:this.subjectFilter,placeholder:'搜索对象名称或编号'}).padding(12).onChange((x:string)=>{this.subjectFilter=x;})
        if(!this.subjects(false).length)LifeHint({label:'没有匹配的对象'})
        ForEach(this.subjects(false),(s:EngineSubject)=>{
          LifeLine({label:s.title,detail:this.subjectTag(s),controlId:'inspection-object-'+s.id,action:()=>this.open('inspectionObject',s.id)})
        },(s:EngineSubject):string=>s.id)
      }.width('100%')
    }
  }
  @Builder newRule(){
    LifePanel({heading:'核实规则'}){
      TextInput({text:this.ruleTitle,placeholder:'规则名称，例如摄影器材位置核实'}).padding(12).id('inspection-rule-title').maxLength(80).onChange((x:string)=>{this.ruleTitle=x;})
    }
    LifePanel({heading:'选已有对象 · 已选 '+this.selectedSubjects.length+' 项'}){
      Column(){
        LifeLine({label:'新建对象',detail:'保存后会选入这条规则',controlId:'inspection-new-object',action:()=>{this.extraForm='object';}})
        if(this.extraForm==='object')this.objectCreator()
        TextInput({text:this.subjectFilter,placeholder:'搜索对象名称或编号'}).padding(12).onChange((x:string)=>{this.subjectFilter=x;})
        ForEach(this.subjects(true),(s:EngineSubject)=>{
          LifeLine({label:s.title,detail:(this.selectedSubjects.includes(s.id)?'已选 · ':'未选 · ')+this.subjectTag(s),
            controlId:'inspection-pick-'+s.id,action:()=>this.toggle(s.id,false)})
        },(s:EngineSubject):string=>s.id)
      }.width('100%')
    }
    LifePanel({heading:'选核实字段 · 已选 '+this.selectedFields.length+' 项'}){
      Column(){
        LifeLine({label:'新建字段',detail:'文字、日期、数值或单选',controlId:'inspection-new-field',action:()=>{this.extraForm='field';}})
        if(this.extraForm==='field')this.fieldCreator()
        ForEach(this.state().fields,(f:InspectionField)=>{
          LifeLine({label:f.title,detail:(this.selectedFields.includes(f.id)?'已选 · ':'未选 · ')+kindName(f.kind)+(f.unit?' · '+f.unit:''),
            controlId:'inspection-pick-field-'+f.id,action:()=>this.toggle(f.id,true)})
        },(f:InspectionField):string=>f.id)
      }.width('100%')
    }
    LifeAction({label:'保存核实规则',primary:true,controlId:'inspection-save-rule',action:()=>this.saveRule()})
  }
  @Builder editor(id:string){
    Column({space:8}){
      LifeHint({label:'已带入原对象的现有值。确认前不写入，填不上的可以暂缓。'})
      ForEach(this.fieldsInRule(),(f:InspectionField)=>{
        Column({space:5}){
          LifeHint({label:f.title+(f.unit?' · '+f.unit:'')})
          if(f.kind==='choice'){
            ForEach(f.choices??[],(choice:string)=>{
              LifeAction({label:choice,primary:this.draft[f.id]===choice,action:()=>this.setDraft(f.id,choice)})
            },(choice:string):string=>choice)
          }else{
            TextInput({text:this.draft[f.id]??'',placeholder:f.kind==='date'?'YYYY-MM-DD':f.title}).maxLength(f.kind==='date'?10:160)
              .id('inspection-value-'+f.id).onChange((x:string)=>this.setDraft(f.id,x))
          }
        }.alignItems(HorizontalAlign.Start).width('100%')
      },(f:InspectionField):string=>f.id)
      LifeAction({label:'确认并记回原对象',primary:true,controlId:'inspection-confirm-item',action:()=>this.confirmItem(false)})
      Row({space:8}){
        LifeAction({label:'暂缓，不记录',controlId:'inspection-defer-item',action:()=>{this.resetForm();this.notice='本项仍待核实。';}})
        if(this.subject(id)?.group===inspectionObjectGroup)LifeAction({label:this.pendingAction==='archive'?'确认归档':'归档…',
          controlId:'inspection-archive-item',action:()=>this.confirmItem(true)})
      }
    }.width('100%').padding(12).alignItems(HorizontalAlign.Start)
  }
  @Builder round(run:InspectionRun){
    LifePanel({heading:'本轮 · '+(run.subjectIds.length-this.activeIds(run).length)+' / '+run.subjectIds.length+' 项已记录'}){
      Column({space:6}){
        LifeHint({label:recordedLabel(run.startedAt)+(this.isOpen(run)?' · 进行中':this.activeIds(run).length>0?' · 已提前结束':' · 已完成')})
        ForEach(run.subjectIds,(subjectId:string)=>{
          Column(){
            LifeLine({label:this.subjectName(subjectId),detail:this.rowLabel(run,subjectId),controlId:'inspection-view-'+subjectId,
              action:()=>this.open('inspectionObject',subjectId)})
            if(this.isOpen(run)&&!this.fact(run,subjectId)&&!this.subject(subjectId)?.archived){
              if(this.formTarget===subjectId&&this.formRun===run.id)this.editor(subjectId)
              else LifeAction({label:'填写本项',controlId:'inspection-fill-'+subjectId,action:()=>this.edit(subjectId,run)})
            }
          }.width('100%').alignItems(HorizontalAlign.Start)
        },(subjectId:string):string=>subjectId)
        if(this.isOpen(run))LifeAction({label:this.pendingAction==='close'?'确认结束本轮':'结束本轮…',controlId:'inspection-close-run',action:()=>this.closeRun(run)})
      }.width('100%').padding({left:10,right:10,bottom:10}).alignItems(HorizontalAlign.Start)
    }
  }
  @Builder rulePage(){
    if(this.rule()){
      LifeHint({label:(this.rule()?.title??'')+' · 手动启动，不自动发送通知。'})
      if(this.latestRun())this.round(this.latestRun()!)
      if(!this.latestRun()||!this.isOpen(this.latestRun()!)){
        LifeAction({label:this.latestRun()?'开始新一轮':'开始这一轮',primary:true,controlId:'inspection-start-run',action:()=>this.startRun()})
      }
    }else LifeHint({label:'这条规则已不可用。'})
  }
  @Builder objectPage(){
    if(this.subject(this.target)){
      LifePanel({heading:this.subjectName(this.target)}){
        Column(){
          LifeHint({label:this.subjectTag(this.subject(this.target)!)})
          if(this.subject(this.target)?.group===inspectionObjectGroup&&!this.subject(this.target)?.archived){
            if(this.extraForm==='rename'){
              TextInput({text:this.renameTitle,placeholder:'对象名称'}).padding(12).maxLength(100).onChange((x:string)=>{this.renameTitle=x;})
              LifeAction({label:'保存名称',primary:true,action:()=>this.rename()})
            }else LifeAction({label:'修改名称',action:()=>{
              this.renameTitle=this.subjectName(this.target);this.renameRevision=this.subject(this.target)?.revision??-1;this.extraForm='rename';
            }})
          }
        }.width('100%').padding({bottom:8}).alignItems(HorizontalAlign.Start)
      }
      LifePanel({heading:'当前结果'}){
        Column(){
          if(!this.objectValues().length)LifeHint({label:'还没有核实结果。'})
          ForEach(this.objectValues(),(v:InspectionValue)=>{LifeHint({label:this.pretty(v)})},(v:InspectionValue):string=>v.fieldId)
        }.width('100%')
      }
      LifePanel({heading:'核实历史'}){
        Column(){
          if(!this.historyRows().length)LifeHint({label:'还没有历史记录。'})
          ForEach(this.historyRows(),(row:InspectionHistoryRow)=>{
            Column(){
              LifeHint({label:(row.outcome==='archived'?'归档':'确认')+' · '+recordedLabel(row.recordedAt)+'\n来源：'+row.ruleTitle})
              ForEach(row.values,(item:InspectionValue)=>{LifeHint({label:this.pretty(item)})},(item:InspectionValue):string=>item.fieldId)
            }.width('100%')
          },(row:InspectionHistoryRow):string=>row.id)
        }.width('100%')
      }
    }else LifeHint({label:'找不到该对象。'})
  }
  build(){
    Column({space:12}){
      if(this.mode==='home'){
        this.home()
      }else if(this.mode==='new')this.newRule()
      else if(this.mode==='rule')this.rulePage()
      else this.objectPage()
      if(this.notice)LifeHint({label:this.notice})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
