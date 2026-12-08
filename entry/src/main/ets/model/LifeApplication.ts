import { applyEnginePreset, onPresetTaskCompleted } from './EnginePresetApplication.ts';
import { applyLifeEngine, emptyLifeEngine, engineOnSession, isEngineOperation, queryEngineState } from './LifeEngine.ts';
import type { EngineState } from './LifeEngineTypes';
import { applyDelegations, emptyDelegations, isDelegationOperation } from './Delegations.ts';
import type { DelegationState } from './DelegationTypes';
import { HistoryAccess } from './History.ts';
import type { DiarySearchHit } from './MailTypes';
import { applyFuture, futureSessionSource } from './Future.ts';
import { applyNearPlan } from './NearPlans.ts';
import { applyWant, attachWantSessionReply, freezeWantTrace, habitCondition, wantSource, wantState } from './WantDo.ts';
import { canConnectRoom, roomHasDrawer, roomDefaultDrawer } from './ChatDrawers.ts';
import { applyChat, canLinkChatTask, chatTaskSessionSource, chatNoteLabel } from './Chat.ts';
import type { LifeBook, LifeNote, LifeClock } from './Journal.ts';
import { MAX_COUNTDOWN_MINUTES, begin, budgetOverage, copyBook, dateKey,
  diaryDayAt, diaryOn, diaryRevision, diaryWriteTime, duration, editNoteText, elapsed, finish, markLifeIntro, pause, periodStart, record, resume, spanTime, traceTime } from './Journal.ts';
import { applyMail, hasStructuredDiary, mailView, freezeInvitedDiary } from './Mail.ts';
import { defaultProactive, dueDiaryInvitation, dueGreeting, proactiveSettingsError, readProactive } from './Proactive.ts';
import type { LifeActorKind, LifeAgentGrant, LifeAuditEntry, LifeCode, LifeCommand, LifeEvent, LifeEventType,
  LifeMemoryHit, LifeOperation, LifeReply, LifeRepository, LifeRuntime, LifeStoredState } from './LifeContracts';

export const AGENT_OPERATIONS: LifeOperation[] = ['get_active_session', 'get_finished_session', 'search_memories', 'read_events', 'send_message',
  'edit_message', 'create_drawer', 'start_session', 'pause_session', 'resume_session', 'finish_session'];
export const EVENT_TYPES: LifeEventType[] = ['session.finished', 'session.anomaly_detected', 'task.completed'];

function validText(value: string | undefined, max: number, allowEmpty: boolean = false): boolean {
  return typeof value === 'string' && value.length <= max && (allowEmpty || value.trim().length > 0);
}
function token(value: string | undefined): boolean {
  return typeof value === 'string' && /^[A-Za-z0-9_:-]{1,100}$/.test(value);
}
function integer(value: number, min: number, max: number): boolean {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
function sessionId(clock: LifeClock): string {
  // Older snapshots did not assign active sessions an ID. Their start is stable across pause/resume.
  return clock.id ?? ('legacy:' + String(clock.spans[0]?.from ?? clock.since));
}
function cloneState(state: LifeStoredState): LifeStoredState { return JSON.parse(JSON.stringify(state)) as LifeStoredState; }
function cloneReply(reply: LifeReply): LifeReply { return JSON.parse(JSON.stringify(reply)) as LifeReply; }
function result(code: LifeCode): LifeReply { return { code: code }; }
function changed(id: string = ''): LifeReply { return { code: 'OK', changed: true, entityId: id }; }
function pageSize(limit: number | undefined): number {
  return limit === undefined ? 30 : integer(limit, 1, 100) ? limit : 0;
}
function matchesNote(n: LifeNote, normalized: string, label:string=n.text): boolean {
  return !n.hidden && n.kind !== 'proactive' && n.kind !== 'future_invite' && n.kind !== 'diary_invite' && label.toLowerCase().includes(normalized);
}

// Synchronous single-writer application boundary. Only trusted adapters may bind an actor identity.
// External JSON, network transports and credentials do not enter this class directly.
export class LifeApplication {
  private state: LifeStoredState;
  private repository: LifeRepository;
  private runtime: LifeRuntime;
  constructor(repository: LifeRepository, runtime: LifeRuntime) {
    this.repository = repository;
    this.runtime = runtime;
    this.state = cloneState(repository.load());
  }

  ownerLifeEngine(): EngineState { return JSON.parse(JSON.stringify(this.state.lifeEngine??emptyLifeEngine())) as EngineState; }
  ownerView(): LifeBook { return copyBook(this.state.book); }
  ownerDelegations(): DelegationState {
    if (!this.state.delegations) return emptyDelegations();
    return JSON.parse(JSON.stringify(this.state.delegations)) as DelegationState;
  }
  ownerSearchNotes(query: string): LifeNote[] {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    // Owner results are detached. A linked card uses the current business object's title.
    const book=this.state.book;
    return book.notes.filter(n=>matchesNote(n,normalized,chatNoteLabel(book,n))).reverse()
      .map((n: LifeNote): LifeNote => ({ id: n.id, room: n.room, text: chatNoteLabel(book,n), at: n.at, kind: n.kind, ref: n.ref, seen: n.seen }));
  }
  ownerSearchDiaries(query: string): DiarySearchHit[] {
    const term=query.trim().toLowerCase();
    if (!term) return [];
    const results: DiarySearchHit[]=[];
    for (const p of mailView(this.ownerView(),this.runtime.now(),'').pages) {
      const d=p.saved;
      if (d && (p.day.includes(term) || p.template.name.toLowerCase().includes(term) || d.recipient.toLowerCase().includes(term) ||
        d.extraAnswer.toLowerCase().includes(term) || d.sections.some(s=>s.blocks.some(b=>
          [b.text,b.caption].some(x=>x?.toLowerCase().includes(term)) || b.sources?.some(x=>x.text.toLowerCase().includes(term)))))) {
        results.push({id:p.id,day:p.day,specialty:p.specialty,templateName:p.template.name,content:d});
      }
    }
    return results.sort((a,b)=>b.day.localeCompare(a.day)||b.id.localeCompare(a.id));
  }
  ownerAgentGrants(): LifeAgentGrant[] {
    return this.state.grants.map((g: LifeAgentGrant): LifeAgentGrant => ({id:g.id, label:g.label, expiresAt:g.expiresAt,
      operations:g.operations.slice(), roomIds:g.roomIds.slice(), drawerIds:g.drawerIds.slice(), eventTypes:g.eventTypes.slice()}));
  }
  authenticateAgent(hash: string): string {
    return /^[a-f0-9]{64}$/.test(hash) ? this.state.grants.find(g=>g.keyHash===hash)?.id ?? '' : '';
  }
  private clientReceipt(scope: string, requestId: string): LifeAuditEntry | undefined {
    if (!(scope.startsWith('web:') || scope.startsWith('harmony:')) || !token(scope) || !token(requestId)) return undefined;
    return this.state.audit.find(x => x.actor === 'owner' && x.actorId === scope && x.requestId === requestId && x.outcome === 'OK');
  }
  ownerClientReceipt(scope: string, requestId: string): LifeReply {
    const prior = this.clientReceipt(scope, requestId);
    return prior ? {code:'OK', entityId:prior.entityId} : result('NOT_FOUND');
  }
  runOwnerClient(scope: string, command: LifeCommand, requestId: string, intentDigest: string): LifeReply {
    if (!(scope.startsWith('web:') || scope.startsWith('harmony:')) || !token(scope) || !token(requestId) || !/^[a-f0-9]{64}$/.test(intentDigest)) return result('INVALID_ARGUMENT');
    if (command.op !== 'send_message' && command.op !== 'reply_message') return result('FORBIDDEN');
    return this.runScopedClient(scope, command, requestId, intentDigest);
  }
  // Only the explicitly paired phone adapter calls this after its scope checks.
  runPhoneWorkbench(scope: string, command: LifeCommand, requestId: string, intentDigest: string): LifeReply {
    if (!scope.startsWith('harmony:lan:') || !token(scope) || !token(requestId) || !/^[a-f0-9]{64}$/.test(intentDigest)) return result('INVALID_ARGUMENT');
    return this.runScopedClient(scope, command, requestId, intentDigest);
  }
  private runScopedClient(scope: string, command: LifeCommand, requestId: string, intentDigest: string): LifeReply {
    const prior = this.clientReceipt(scope, requestId);
    if (prior) return prior.operation === command.op && prior.intentDigest === intentDigest ? {code:'OK', entityId:prior.entityId} : result('CONFLICT');
    return this.execute('owner', scope, command, requestId, intentDigest);
  }
  ownerRecentAgentAudit(limit:number=40):LifeAuditEntry[] {
    const rows=this.state.audit.filter(x=>x.actor==='agent'||x.operation==='grant_agent'||x.operation==='revoke_agent').slice(-Math.min(100,limit));
    return rows.reverse().map((a:LifeAuditEntry):LifeAuditEntry=>({sequence:a.sequence,at:a.at,actor:a.actor,actorId:a.actorId,
      operation:a.operation,outcome:a.outcome,entityId:a.entityId,requestId:a.requestId,actorLabel:a.actorLabel}));
  }
  ownerAuditLast(): number { return this.state.audit.length; }
  ownerAudit(after: number = 0, limit: number = 30): LifeAuditEntry[] {
    return this.state.audit.slice(Math.max(0, after), Math.max(0, after) + pageSize(limit))
      .map((a: LifeAuditEntry): LifeAuditEntry => ({ sequence: a.sequence, at: a.at, actor: a.actor, actorId: a.actorId,
        operation: a.operation, outcome: a.outcome, entityId: a.entityId, requestId: a.requestId }));
  }
  runOwner(command: LifeCommand): LifeReply {
    if(command.op==='query_life_engine')return command.engineQuery?queryEngineState(this.state,this.state.lifeEngine??emptyLifeEngine(),command.engineQuery,this.runtime.now()):result('INVALID_ARGUMENT');
    if (command.op === 'refresh_greetings' || command.op === 'refresh_mail' || command.op === 'refresh_chat_rules' || command.op === 'refresh_want_reminders' || command.op === 'refresh_observation_invites') return result('FORBIDDEN');
    return this.execute('owner', 'local-owner', command, '');
  }
  refreshGreetings(viewingLife: boolean, webDefaults: boolean = false): LifeReply {
    return this.execute('system', 'life-greetings', { op: 'refresh_greetings', viewingLife: viewingLife, done:webDefaults }, '');
  }
  refreshLifeEngine(): LifeReply { return this.execute('system','life-engine',{op:'refresh_life_engine'},''); }
  ownerHasLifeEngineSchedule(): boolean { return this.state.lifeEngine?.policies.some(p=>p.enabled!==false && p.kind!=='session_start' && canConnectRoom(this.state.book,p.roomId))??false; }
  ownerHasDelegationSchedule(): boolean {
    const s=this.state.delegations;
    return s!==undefined&&(s.rules.some(r=>r.definition.kind==='monthly'&&r.archivedAt===undefined)||s.occurrences.some(o=>o.status==='open'&&(o.notice==='scheduled'||
      s.rules.some(r=>r.id===o.ruleId&&(r.definition.noticeDays?.length??0)>(o.stage??0)+1))));
  }
  refreshDelegations(): LifeReply { return this.execute('system','life-delegations',{op:'refresh_delegations'},''); }
  refreshChatRules(): LifeReply { return this.execute('system','life-chat',{ op:'refresh_chat_rules' },''); }
  refreshWantReminders(): LifeReply { return this.execute('system','life-want-do',{ op:'refresh_want_reminders' },''); }
  refreshObservationInvites(): LifeReply { return this.execute('system','life-future',{ op:'refresh_observation_invites' },''); }
  refreshMail(native: boolean = false): LifeReply { return this.execute('system', 'life-mail', { op:'refresh_mail', nativeMail:native }, ''); }
  runAgent(authenticatedAgentId: string, command: LifeCommand, requestId: string = ''): LifeReply {
    if (!token(authenticatedAgentId)) return result('FORBIDDEN');
    // The caller must have been authenticated by a trusted adapter, not by a field in tool arguments.
    return this.execute('agent', authenticatedAgentId, command, requestId);
  }

  rejectAgentInput(authenticatedAgentId: string, operation: LifeOperation | undefined): LifeReply {
    if (!token(authenticatedAgentId)) return result('FORBIDDEN');
    return this.execute('agent',authenticatedAgentId,{op:operation??'get_active_session'},'',undefined,true,operation===undefined);
  }

  private execute(actor: LifeActorKind, actorId: string, cmd: LifeCommand, requestId: string, intentDigest?: string, invalidInput: boolean = false, unknownOperation: boolean = false): LifeReply {
    const now = this.runtime.now();
    const copy = cloneState(this.state);
    const grant = actor === 'agent' ? copy.grants.find((g: LifeAgentGrant): boolean => g.id === actorId) : undefined;
    const readOnly = cmd.op === 'get_active_session' || cmd.op === 'get_finished_session' || cmd.op === 'search_memories' || cmd.op === 'read_events';
    let reply: LifeReply;
    if (isEngineOperation(cmd.op) && (cmd.op === 'refresh_life_engine' ? actor !== 'system' : actor !== 'owner' || actorId !== 'local-owner')) {
      reply = result('FORBIDDEN');
    } else if (isDelegationOperation(cmd.op) && (cmd.op === 'refresh_delegations' ? actor !== 'system' : actor !== 'owner' || actorId !== 'local-owner')) {
      reply = result('FORBIDDEN');
    } else if (actor === 'agent' && (!grant || (grant.expiresAt!==undefined&&now>=grant.expiresAt) || (!unknownOperation && (!AGENT_OPERATIONS.includes(cmd.op) || !grant.operations.includes(cmd.op))))) {
      reply = result('FORBIDDEN');
    } else if (invalidInput || (actor === 'agent' && ((!readOnly && !token(requestId)) || (requestId !== '' && !token(requestId))))) {
      reply = result('INVALID_ARGUMENT');
    } else if (actor === 'agent' && !readOnly && copy.audit.some((a: LifeAuditEntry): boolean =>
      a.actor === 'agent' && a.actorId === actorId && a.requestId === requestId && a.outcome === 'OK')) {
      reply = result('DUPLICATE_REQUEST');
    } else {
      reply = this.apply(copy, cmd, now, grant);
    }
    // Includes denied calls from authenticated agents; never stores note content or raw arguments.
    if (reply.changed || actor === 'agent' || (actor==='owner'&&requestId!==''&&reply.code==='OK')) {
      copy.audit.push({ sequence: copy.audit.length + 1, at: now, actor: actor, actorId: actorId,
        operation: !unknownOperation && validText(cmd.op, 64) && /^[a-z_]+$/.test(cmd.op) ? cmd.op : 'invalid_operation',
        outcome: reply.code, entityId: reply.code === 'OK' ? reply.entityId ?? '' : '',
        requestId: !readOnly && token(requestId) ? requestId : '', intentDigest: intentDigest, actorLabel:grant?.label });
      try { this.repository.save(copy); } catch { return result('STORAGE_ERROR'); }
      this.state = copy;
    }
    return cloneReply(reply);
  }

  private allows(grant: LifeAgentGrant | undefined, roomId: string, drawerId: string = ''): boolean {
    const b=this.state.book;
    return !grant || (roomId!=='daily'&&roomId!=='files'&&(!roomId||(grant.roomIds.includes(roomId)&&b.rooms.some(r=>r.id===roomId)&&
      !b.chat?.configs.some(c=>c.roomId===roomId&&c.hidden)&&!b.mail?.prefs.recallExcludedRooms.includes(roomId)&&!b.historyHiddenSources?.includes('room:'+roomId)))&&
      (!drawerId||(grant.drawerIds.includes(drawerId)&&b.drawers.some(d=>d.id===drawerId&&!d.archived))));
  }
  private eventVisible(s: LifeStoredState, grant: LifeAgentGrant, e: LifeEvent, access: HistoryAccess): boolean {
    if ((!e.roomId && !e.drawerId) || !this.allows(grant, e.roomId, e.drawerId)) return false;
    if (e.type === 'task.completed') {
      const task = s.book.tasks.find(t => t.id === e.entityId);
      return !!task && access.visible(task) && access.allowed('want') && this.allows(grant, e.roomId, task.drawer) && access.classAllowed([task.drawer]);
    }
    const trace = s.book.traces.find(t => t.id === e.entityId);
    const associated = s.book.notes.filter(n => n.kind === 'trace' && n.ref === e.entityId);
    return !!trace && !trace.futureVoid && access.classAllowed([trace.drawer]) && this.allows(grant, e.roomId, trace.drawer) &&
      (e.roomId ? associated.some(n => this.allows(grant, n.room) && !s.book.mail?.recallExcluded.includes(n.id) && access.noteAllowed(n)) :
        (associated.length === 0 && access.allowed(trace.drawer==='u'?'unassigned':'want')));
  }
  private event(s: LifeStoredState, type: LifeEventType, at: number, entityId: string,
    roomId: string, drawerId: string): void {
    s.events.push({ id: this.runtime.id(), type: type, at: at, entityId: entityId, roomId: roomId, drawerId: drawerId });
  }
  private validGrant(s: LifeStoredState, grant: LifeAgentGrant): boolean {
    return token(grant.id) && (grant.label===undefined||validText(grant.label,60)) &&
      (grant.expiresAt===undefined||integer(grant.expiresAt,this.runtime.now()+1,this.runtime.now()+30*86400000)) &&
      (grant.keyHash===undefined||(/^[a-f0-9]{64}$/.test(grant.keyHash)&&grant.label!==undefined&&grant.expiresAt!==undefined&&
        !s.grants.some(g=>g.keyHash===grant.keyHash&&g.id!==grant.id))) && Array.isArray(grant.operations) && grant.operations.length > 0 &&
      grant.operations.length <= AGENT_OPERATIONS.length &&
      grant.operations.every((op: LifeOperation): boolean => AGENT_OPERATIONS.includes(op)) &&
      Array.isArray(grant.roomIds) && grant.roomIds.length <= s.book.rooms.length &&
      grant.roomIds.every((id: string): boolean => id !== 'daily' && id!=='files' && s.book.rooms.some(r => r.id === id)) &&
      Array.isArray(grant.drawerIds) && grant.drawerIds.length <= s.book.drawers.length &&
      grant.drawerIds.every((id: string): boolean => s.book.drawers.some(d => d.id === id)) &&
      Array.isArray(grant.eventTypes) && grant.eventTypes.length <= EVENT_TYPES.length &&
      grant.eventTypes.every((type: LifeEventType): boolean => EVENT_TYPES.includes(type));
  }
  private changeWantState(s: LifeStoredState, c: LifeCommand, now: number, sessionRoom: string = '', sessionDrawer: string = ''): LifeReply {
    const requested=c.roomId??'', item=s.book.tasks.find(t=>t.id===c.targetId);
    if(requested&&(!item||!roomHasDrawer(s.book,requested,item.drawer)))return result('NOT_FOUND');
    const reply=applyWant(s.book,c,now,this.runtime);
    const task=c.state==='完成'&&reply.changed?s.book.tasks.find(t=>t.id===c.targetId):undefined;
    if(task){
      if(requested)record(s.book,requested,'完成了「'+task.title+'」',now,'task_completed',task.id,this.runtime.id());
      this.event(s,'task.completed',now,task.id,sessionRoom||requested,sessionDrawer||task.drawer);
      onPresetTaskCompleted(s,task.id,now,this.runtime);
    }
    return reply;
  }
  private pairDrawer(b: LifeBook, c: LifeCommand, entity: string, title: string, madeRoom: boolean, now: number): LifeReply {
    if(!c.linkMode)return changed(entity);
    let room=madeRoom?entity:c.linkedId??'', drawer=madeRoom?c.linkedId??'':entity;
    if(c.linkMode==='same_name'){
      if(madeRoom){
        const made=applyWant(b,{op:'save_want_drawer',title},now,this.runtime);
        if(made.code!=='OK'||!made.entityId)return made;
        drawer=made.entityId;
      }else{
        if(b.rooms.some(r=>r.title===title))return result('CONFLICT');
        room=this.runtime.id();b.rooms.push({id:room,title,art:'life'});
      }
    }else if(c.linkMode!=='existing')return result('INVALID_ARGUMENT');
    const set=applyChat(b,{op:'set_chat_drawer_link',roomId:room,drawerId:drawer,linkAction:madeRoom||c.linkMode==='same_name'?'default':'link'},now,this.runtime);
    return set.code==='OK'?changed(entity):set;
  }
  private apply(s: LifeStoredState, c: LifeCommand, now: number, grant: LifeAgentGrant | undefined): LifeReply {
    if(c.op==='install_engine_preset'||c.op==='act_on_engine_preset')return applyEnginePreset(s,JSON.parse(JSON.stringify(c)) as LifeCommand,now,this.runtime,
      (session:LifeCommand):LifeReply=>this.apply(s,session,now,grant));
    if (isEngineOperation(c.op)) return applyLifeEngine(s, JSON.parse(JSON.stringify(c)) as LifeCommand, now, this.runtime);
    if (isDelegationOperation(c.op)) return applyDelegations(s,c,now,this.runtime);
    const b = s.book;
    const room = c.roomId ?? '';
    const drawer = c.drawerId ?? '';
    const text = c.text ?? '';
    const id = c.targetId ?? '';
    const title = c.title ?? '';
    switch (c.op) {
      case 'create_observation': case 'add_observations': case 'manage_observation': case 'save_observation_draft': case 'save_observation_birth': case 'save_observation_answer': case 'bind_observation_source':
      case 'unbind_observation_source': case 'record_observation': case 'edit_observation_record': case 'undo_observation_record': case 'set_observation_invites':
      case 'set_observation_invite_budget': case 'add_observation_want': case 'refresh_observation_invites':
        return applyFuture(b,c,now,this.runtime);
      case 'set_want_state': return this.changeWantState(s,c,now);
      case 'create_near_plan': case 'edit_near_plan': case 'set_near_plan_state': case 'save_near_plan_checkpoint': case 'add_near_plan_note':
      case 'edit_near_plan_layout': case 'write_near_plan_block': case 'undo_near_plan_layout': case 'create_near_plan_task': case 'link_near_plan_task':
      case 'unlink_near_plan_task': case 'schedule_near_plan_task': case 'save_near_plan_template': case 'favorite_near_plan_template':
        return applyNearPlan(b,c,now,this.runtime);
      case 'skip_want_intro': case 'write_first_wishes': case 'save_want_dream':
      case 'save_want_drawer': {
        if(id&&c.linkMode)return result('INVALID_ARGUMENT');
        const made=applyWant(b,c,now,this.runtime);
        return made.code==='OK'&&made.entityId&&c.linkMode?this.pairDrawer(b,c,made.entityId,title.trim(),false,now):made;
      }
      case 'collect_dream_inspiration': case 'set_dream_atlas_choice': case 'set_dream_atlas_horizon':
      case 'record_dream_catalog_browse': case 'remove_want_dream':
      case 'link_want_dream': case 'save_want_item': case 'convert_want_item':
      case 'archive_want_drawer': case 'remove_empty_want_drawer': case 'classify_want_trace': case 'save_want_plan':
      case 'save_want_habit': case 'archive_want_habit': case 'record_want_habit': case 'save_want_goal_measure':
      case 'record_want_outcome': case 'undo_want_fact': case 'save_want_reminder': case 'refresh_want_reminders':
        return applyWant(b,c,now,this.runtime);

      case 'create_task_from_message': {
        const source=b.notes.find(n=>n.id===id&&n.room===room);
        if(!source||!canLinkChatTask(b,source))return result('NOT_FOUND');
        const existing=b.chat?.facts.find(f=>f.kind==='intent'&&f.sourceId===id&&f.taskId);
        if(existing?.taskId)return result('CONFLICT');
        if(!drawer||!b.drawers.some(d=>d.id===drawer&&!d.archived))return result('NOT_FOUND');
        const made=applyWant(b,{op:'save_want_item',title,drawerId:drawer,itemKind:'item'},now,this.runtime);
        if(made.code!=='OK'||!made.entityId)return made;
        const link=applyChat(b,{op:'link_chat_task',targetId:id,roomId:room,taskId:made.entityId},now,this.runtime);
        return link.code==='OK'?made:link;
      }
      case 'set_chat_drawer_link': case 'set_chat_counter':
      case 'configure_chat': case 'pin_chat': case 'mute_chat': case 'hide_chat': case 'remove_chat': case 'reply_message':
      case 'forward_message': case 'move_message': case 'remove_chat_message': case 'purge_chat_message':
      case 'favorite_message': case 'save_counter': case 'add_count_event': case 'undo_count_event':
      case 'capture_chat_record': case 'link_chat_task': case 'unlink_chat_task': case 'rename_chat_object': case 'clear_file_chat': case 'refresh_chat_rules':
        return applyChat(b,c,now,this.runtime);
      case 'purge_mail_source': {
        if(b.notes.some(n=>n.id===id&&n.room!=='daily')) {
          const purge: LifeCommand={ op:'purge_chat_message', targetId:id, done:c.done };
          return applyChat(b,purge,now,this.runtime);
        }
        return applyMail(b,c,now,this.runtime);
      }
      case 'open_diary': case 'create_special_diary': case 'update_diary_draft': case 'save_diary_page':
      case 'discard_diary_draft': case 'select_diary_template': case 'save_mail_preferences': case 'mark_diary_source':
      case 'exclude_recall_source': case 'remove_mail_source': case 'read_letter': case 'move_letter': case 'star_letter':
      case 'update_future_draft': case 'schedule_letter': case 'reschedule_letter': case 'cancel_letter': case 'refresh_mail':
        return applyMail(b,c,now,this.runtime);

      case 'send_message':
      case 'edit_message': {
        if (!token(room) || !validText(text, 4000) || (c.op === 'edit_message' && !token(id))) return result('INVALID_ARGUMENT');
        if (!this.allows(grant, room) || (room === 'daily' && c.op === 'send_message')) return result('FORBIDDEN');
        if (c.op === 'edit_message') {
          const n = b.notes.find((x: LifeNote): boolean => x.id === id && x.room === room && x.kind === 'text' && !x.hidden);
          if (!n || (grant && (b.mail?.recallExcluded.includes(n.id) || !new HistoryAccess(b,now).noteAllowed(n)))) return result('NOT_FOUND');
          editNoteText(n, text.trim());
          return changed(id);
        }
        const noteId = this.runtime.id();
        return record(b, room, text, now, 'text', '', noteId) ? changed(noteId) : result('NOT_FOUND');
      }
      case 'write_diary': {
        if (!validText(text, 4000)) return result('INVALID_ARGUMENT');
        let day = c.openedAt ?? now;
        if (c.diaryDay !== undefined) {
          const expected = c.expectedDiaryRevision;
          day = diaryDayAt(c.diaryDay);
          if (c.openedAt !== undefined || !Number.isFinite(day) || c.diaryDay > dateKey(now) ||
              expected === undefined || !integer(expected, 0, Number.MAX_SAFE_INTEGER)) return result('INVALID_ARGUMENT');
        } else if (!integer(day, 1, 8640000000000000) || c.expectedDiaryRevision !== undefined) return result('INVALID_ARGUMENT');
        const date = diaryWriteTime(day, now);
        if (hasStructuredDiary(b,date)) return result('CONFLICT');
        const existing = diaryOn(b, date);
        if (c.expectedDiaryRevision !== undefined && c.expectedDiaryRevision !== diaryRevision(existing)) return result('CONFLICT');
        const noteId = existing?.id ?? this.runtime.id();
        return record(b, 'daily', text, date, 'text', '', noteId) ? changed(noteId) : result('NOT_FOUND');
      }
      case 'send_photo': {
        if (!token(room) || room==='daily' || !validText(text,160) || this.runtime.mailImageExists?.(id)!==true) return result('INVALID_ARGUMENT');
        const noteId=this.runtime.id();
        return record(b,room,text,now,'photo',id,noteId)?changed(noteId):result('NOT_FOUND');
      }
      case 'attach_file':
      case 'record_count': {
        if (!token(room) || room === 'daily') return result('INVALID_ARGUMENT');
        const file = c.op === 'attach_file';
        if (file && (!token(id) || !validText(text, 4000) ||
            this.runtime.chatAssetExists?.(id)!==true ||
            b.chat?.configs.some(config=>config.roomId===room&&config.hidden))) return result('INVALID_ARGUMENT');
        const label = file ? text : room === 'books' ? '阅读页数 +1 页' : room === 'sport' ? '运动 +1 次' : '咖啡 +1 杯';
        const noteId = this.runtime.id();
        return record(b, room, label, now, file ? 'file' : 'count', file ? id : '', noteId) ? changed(noteId) : result('NOT_FOUND');
      }
      case 'create_room':
      case 'create_drawer': {
        if (grant&&c.linkMode)return result('FORBIDDEN');
        if (!validText(title, 80)) return result('INVALID_ARGUMENT');
        const name = title.trim();
        const newId = this.runtime.id();
        if (c.op === 'create_room') {
          if (b.rooms.some(r => r.title === name)) return result('CONFLICT');
          b.rooms.push({ id: newId, title: name, art: 'life' });
          if(c.chatConfig) {
            const initial: LifeCommand = { op:'configure_chat', roomId:newId, title:name, chatConfig:c.chatConfig, chatMaterial:true, chatRecall:false };
            const configured=applyChat(b,initial,now,this.runtime);
            if(configured.code!=='OK')return configured;
          }
        } else {
          if (b.drawers.some(d => d.title === name)) return result('CONFLICT');
          b.drawers.push({ id: newId, title: name, art: 'things' });
        }
        return this.pairDrawer(b,c,newId,name,c.op==='create_room',now);
      }
      case 'create_task': {
        if (!validText(title, 80) || !token(drawer)) return result('INVALID_ARGUMENT');
        if (!b.drawers.some(d => d.id === drawer&&!d.archived) || (room && !canConnectRoom(b,room))) return result('NOT_FOUND');
        const task = this.runtime.id();
        b.tasks.push({ id: task, title: title.trim(), drawer: drawer, done: false, bookmark: '', createdAt: now });
        if (room) record(b, room, title, now, 'task', task, this.runtime.id());
        return changed(task);
      }
      case 'set_task_done': {
        if (!token(id) || typeof c.done !== 'boolean') return result('INVALID_ARGUMENT');
        const task = b.tasks.find(t => t.id === id);
        if (!task) return result('NOT_FOUND');
        if (task.done === c.done) return result('OK');
        return this.changeWantState(s,{op:'set_want_state',targetId:id,state:c.done?'完成':'想做',roomId:c.done?c.roomId:undefined},now);
      }
      case 'get_active_session': {
        const clock = b.clock;
        if (!clock) return result('OK');
        const task = b.tasks.find(t => t.id === clock.task);
        const scope = clock.drawerId ?? task?.drawer ?? 'u';
        if (grant && (!clock.room || !this.allows(grant,clock.room,scope) || (task && !this.allows(grant,clock.room,task.drawer)))) return result('OK');
        return { code: 'OK', session: { id: sessionId(clock), roomId: clock.room, drawerId: scope,
          taskId: clock.task, taskTitle: task?.title ?? clock.title ?? '', running: clock.since > 0, elapsedMs: elapsed(clock, now), countdownMs:clock.countdownMs, habitId:clock.habitId } };
      }
      case 'start_session': {
        const taskId = c.taskId ?? '';
        if (!token(room) || (taskId !== '' && !token(taskId))) return result('INVALID_ARGUMENT');
        if (!this.allows(grant, room)) return result('FORBIDDEN');
        const task = taskId ? b.tasks.find(t => t.id === taskId) : undefined;
        if (grant && (c.drawerId!==undefined||c.title!==undefined||c.countdownMs!==undefined||c.habitId!==undefined||c.sourceId!==undefined)) return result('FORBIDDEN');
        if (!validText(title,80,true) || (c.countdownMs!==undefined && !integer(c.countdownMs,0,MAX_COUNTDOWN_MINUTES*60000))) return result('INVALID_ARGUMENT');
        const habit=c.habitId?wantState(b).habits.find(h=>h.id===c.habitId):undefined;
        if(c.habitId&&(!habit||habit.archived||habitCondition(habit,now).mode!=='time'||taskId))return result('NOT_FOUND');
        const source=c.sourceId??'';
        if(c.sourceId!==undefined){
          if(!token(source))return result('INVALID_ARGUMENT');
          const validSource=habit?wantSource(b,source,habit.id,now)&&b.notes.some(n=>n.id===source&&n.room===room):
            task ? c.drawerId===undefined&&c.title===undefined&&c.countdownMs===undefined&&chatTaskSessionSource(b,room,source,taskId) :
            !taskId&&c.drawerId!==undefined&&futureSessionSource(b,source,room,c.drawerId);
          if(!validSource)return result('INVALID_ARGUMENT');
        }
        const scope = task?.drawer ?? c.drawerId ?? (habit?habitCondition(habit,now).drawerId||'u':(!grant?roomDefaultDrawer(b,room,true):'')||'u');
        if (!b.drawers.some(d=>d.id===scope&&!d.archived))return result('NOT_FOUND');
        if (taskId && grant && (!task || !this.allows(grant, room, scope))) return result('NOT_FOUND');
        if (!this.allows(grant, room, scope)) return result('FORBIDDEN');
        if (!b.rooms.some(r => r.id === room && r.id !== 'daily') || (taskId && !task)) return result('NOT_FOUND');
        const newId = this.runtime.id();
        if(!begin(b,taskId,room,now,newId))return result('CONFLICT');
        const started=b.clock;
        if(started){started.title=habit?.title??title.trim();started.drawerId=scope;started.countdownMs=c.countdownMs;started.habitId=habit?.id;started.sourceId=source||undefined;}
        engineOnSession(s,newId,scope,now,this.runtime);
        return changed(newId);
      }
      case 'discard_session': {
        if (grant) return result('FORBIDDEN');
        if (!token(c.sessionId) || c.done !== true) return result('INVALID_ARGUMENT');
        if (!b.clock || c.sessionId !== sessionId(b.clock)) return result('NOT_FOUND');
        if (b.clock.since > 0) return result('CONFLICT');
        b.clock = null;
        return changed(c.sessionId);
      }
      case 'pause_session':
      case 'resume_session':
      case 'finish_session': {
        if ((grant && !token(c.sessionId)) || (c.op === 'finish_session' &&
          (!validText(text, 600, true) || (c.done !== undefined && typeof c.done !== 'boolean')))) return result('INVALID_ARGUMENT');
        if (grant && (c.done === true||c.correctedMs!==undefined)) return result('FORBIDDEN');
        const active = b.clock;
        if (!active || (c.sessionId !== undefined && c.sessionId !== sessionId(active))) return result('NOT_FOUND');
        const task=b.tasks.find(t=>t.id===active.task);
        const scope = active.drawerId ?? task?.drawer ?? 'u';
        if (!this.allows(grant,active.room,scope) || (grant && (!active.room || (task && !this.allows(grant,active.room,task.drawer))))) return result('NOT_FOUND');
        const activeId = sessionId(active);
        active.id = activeId;
        if (c.op === 'pause_session' && active.since > 0 && now >= active.since) {
          pause(b, now); return changed(activeId);
        }
        if (c.op === 'resume_session' && active.since === 0) {
          resume(b, now); return changed(activeId);
        }
        if (c.op !== 'finish_session' || (active.since > 0 && now < active.since)) return result('CONFLICT');
        const corrected=c.correctedMs;
        if(corrected!==undefined&&(!integer(corrected,0,elapsed(active,now))||active.since>0))return result('INVALID_ARGUMENT');
        const clear=c.clearCheckpoint===true, custom=c.title!==undefined||c.drawerId!==undefined||c.clearCheckpoint!==undefined;
        if(grant&&custom)return result('FORBIDDEN');
        if(custom&&(active.since>0||!validText(c.title??'',80,true)||c.drawerId!==undefined&&!b.drawers.some(d=>d.id===c.drawerId&&(!d.archived||d.id===scope))))return result('INVALID_ARGUMENT');
        const oldBookmark=task?.bookmark??'', noteId=this.runtime.id();
        const trace = finish(b, now, text, this.runtime.id(), noteId);
        if (!trace) return result('CONFLICT');
        trace.drawer=c.drawerId??scope;trace.habitId=active.habitId;
        if(c.title!==undefined)trace.title=c.title.trim()||'无名时迹';
        if(task){if(!text.trim()&&!clear&&c.done!==true)task.bookmark=oldBookmark;if(text.trim()||clear)task.updatedAt=now;}
        else if(text.trim()||clear){const d=b.drawers.find(x=>x.id===trace.drawer&&x.id!=='u');if(d){d.checkpoint=clear?'':text.trim();d.updatedAt=now;}}
        if(clear&&task)task.bookmark='';
        freezeWantTrace(b,trace);
        const emitted=b.notes.find(n=>n.id===noteId);
        if(emitted)emitted.text=trace.title+' · '+duration(traceTime(trace))+(trace.confirmed?'':' · 待核对');
        const source=active.sourceId??'';
        if(!active.task||chatTaskSessionSource(b,active.room,source,active.task))attachWantSessionReply(b,noteId,source);
        if(corrected!==undefined){trace.correctedMs=corrected;trace.confirmed=true;
          const note=b.notes.find(n=>n.kind==='trace'&&n.ref===trace.id);
          if(note)note.text=trace.title+' · '+duration(traceTime(trace));}
        this.event(s, 'session.finished', now, trace.id, active.room, trace.drawer);
        if (!trace.confirmed) {
          this.event(s, 'session.anomaly_detected', now, trace.id, active.room, trace.drawer);
          b.notes.push({id:'anomaly:'+trace.id,room:active.room,text:'这次计时比较久，先不计入统计。等你核对。',at:now,kind:'chat_rule',ref:'anomaly',sourceTrace:trace.id});
        }
        // Only explicit completion transitions the task. The trace already forms its chat receipt.
        if (task && c.done === true) {
          const completion = this.changeWantState(s, {op:'set_want_state',targetId:task.id,state:'完成'}, now, active.room, trace.drawer);
          if (completion.code !== 'OK') return completion;
        }
        return { code: 'OK', changed: true, entityId: trace.id, trace: grant ? undefined : trace };
      }
      case 'set_history_source': {
        if (grant) return result('FORBIDDEN');
        if (typeof c.done !== 'boolean' || !(['mail','future','want','unassigned'].includes(id) ||
          b.rooms.some(r => 'room:' + r.id === id))) return result('INVALID_ARGUMENT');
        const hidden = b.historyHiddenSources ?? [];
        if (hidden.includes(id) === !c.done) return result('OK');
        b.historyHiddenSources = c.done ? hidden.filter(source => source !== id) : hidden.concat([id]);
        return changed(id);
      }
      case 'add_history_trace':
      case 'revise_history_trace': {
        if (grant) return result('FORBIDDEN');
        const adding=c.op==='add_history_trace', existing=b.traces.find(t=>t.id===id&&!t.futureVoid);
        const when=c.historyOccurredAt??'', status=c.historyStatus??'';
        if(!adding&&!existing)return result('NOT_FOUND');
        const revisions=existing?.revisions??[];
        if(!adding&&c.historyRevision!==revisions.length)return result('CONFLICT');
        if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(when)||!['confirmed','pending','excluded'].includes(status)||
          !validText(c.title,80,true)||!validText(c.text,2000,true))return result('INVALID_ARGUMENT');
        const time=new Date(when), at=+time, normalized=dateKey(at)+'T'+time.toTimeString().slice(0,8);
        const newMs=c.correctedMs??-1;
        if(!Number.isFinite(at)||at>now||!normalized.startsWith(when)||status==='confirmed'&&(!integer(newMs,0,now-at)))return result('INVALID_ARGUMENT');
        if(adding){
          const room=c.roomId??'', drawer=c.drawerId??'';
          if(!b.rooms.some(r=>r.id===room&&r.id!=='daily')||!b.drawers.some(d=>d.id===drawer&&!d.archived)||b.chat?.configs.some(cfg=>cfg.roomId===room&&cfg.hidden))return result('INVALID_ARGUMENT');
          const traceId=this.runtime.id(), traceTitle=c.title?.trim()||'无名时迹';
          b.traces.push({id:traceId,title:traceTitle,drawer,task:'',at,spans:[],confirmed:status==='confirmed',bookmark:c.text?.trim()??'',
            correctedMs:status==='confirmed'?newMs:undefined,revisedTimingAt:at,revisedStatus:status});
          const classReply=applyWant(b,{op:'classify_want_trace',targetId:traceId,drawerId:drawer,title:traceTitle},now,this.runtime);
          if(classReply.code!=='OK')return result(classReply.code);
          const label=status==='confirmed'?duration(newMs):status==='excluded'?'已排除统计':'待核对';
          record(b,room,traceTitle+' · '+label,at,'trace',traceId,this.runtime.id());
          return changed(traceId);
        }
        if(!existing)return result('NOT_FOUND');
        const trace=existing,oldMs=trace.confirmed?traceTime(trace):undefined;
        const oldAt=trace.revisedTimingAt??trace.spans[0]?.from??trace.at;
        const sameMinuteOrSecond=when.length===16?Math.floor(oldAt/60000)===Math.floor(at/60000):Math.floor(oldAt/1000)===Math.floor(at/1000);
        const nextAt=sameMinuteOrSecond?oldAt:at;
        const oldTitle=trace.title, oldDrawer=trace.drawer, oldBookmark=trace.bookmark, oldStatus=trace.revisedStatus??(trace.confirmed?'confirmed':'pending');
        const classReply=applyWant(b,{op:'classify_want_trace',targetId:id,drawerId:c.drawerId,title:c.title,habitId:trace.habitId},now,this.runtime);
        if(!classReply||classReply.code!=='OK')return result(classReply?.code??'INVALID_ARGUMENT');
        trace.bookmark=c.text?.trim()??'';
        if(nextAt!==oldAt||status==='confirmed'&&newMs!==(oldMs??spanTime(trace.spans)))trace.revisedTimingAt=nextAt;
        trace.confirmed=status==='confirmed';trace.revisedStatus=status;
        if(trace.confirmed)trace.correctedMs=newMs;
        trace.revisions=revisions.concat([{at:now,occurredAt:oldAt,title:oldTitle,drawer:oldDrawer,status:oldStatus,bookmark:oldBookmark,elapsedMs:oldMs}]);
        const note = b.notes.find(n => n.kind === 'trace' && n.ref === id);
        if(note)note.text=trace.title+' · '+(trace.confirmed?duration(traceTime(trace)):status==='excluded'?'已排除统计':'待核对');
        return changed(id);
      }
      case 'confirm_trace': {
        const trace = b.traces.find(t => t.id === id && !t.futureVoid);
        if (!trace) return result('NOT_FOUND');
        if (trace.confirmed) return result('OK');
        if (trace.revisedStatus==='excluded') return result('CONFLICT');
        if(c.correctedMs!==undefined&&!integer(c.correctedMs,0,spanTime(trace.spans)))return result('INVALID_ARGUMENT');
        trace.confirmed = true;
        trace.correctedMs=c.correctedMs;
        if(trace.revisedStatus)trace.revisedStatus='confirmed';
        const note = b.notes.find(n => n.kind === 'trace' && n.ref === id);
        if (note) note.text = trace.title + ' · ' + duration(traceTime(trace));
        return changed(id);
      }
      case 'set_week_budget': {
        const numbers = c.amounts;
        const cap = c.capacity ?? NaN;
        if (!Array.isArray(numbers) || numbers.length !== b.drawers.length) return result('INVALID_ARGUMENT');
        const excess = budgetOverage(cap, numbers);
        if (excess === undefined) return result('INVALID_ARGUMENT');
        if (excess > 0) return { code: 'INVALID_ARGUMENT', budgetExcess: excess };
        const week = dateKey(periodStart('本周', now));
        b.budgets = b.budgets.filter(p => p.week !== week);
        b.budgets.push({ week: week, capacity: cap, allocations: numbers.slice() });
        return changed(week);
      }
      case 'submit_future_answer': {
        const n = c.answerFields;
        if (!Array.isArray(n) || n.length !== 7 || n.some(v => !integer(v, 0, 10000)) || n[1] <= n[0] ||
          n[1] > 150 || n[2] > 150 || n[4] > 366 || n[5] > 150 || !validText(text, 600, true)) return result('INVALID_ARGUMENT');
        const answer = this.runtime.id();
        b.answers.push({ id: answer, at: now, age: n[0], horizon: n[1], years: n[2], visits: n[3], visitDays: n[4],
          readYears: n[5], books: n[6], wish: text.trim() });
        return changed(answer);
      }
      case 'read_welcome':
        if (b.welcomeRead) return result('OK');
        b.welcomeRead = true;
        const welcome=b.mail?.letters.find(l=>l.id==='welcome');
        if (welcome) welcome.read=true;
        return changed('welcome');
      case 'mark_life_intro':
        return markLifeIntro(b) ? changed('life') : result('OK');
      case 'set_greetings': {
        const p = c.greetings;
        if (!p || !p.morning || !p.evening || typeof p.morning.enabled !== 'boolean' || typeof p.evening.enabled !== 'boolean' ||
          (p.notifications !== undefined && typeof p.notifications !== 'boolean') || (p.diaryInvitation!==undefined&&typeof p.diaryInvitation!=='boolean') || proactiveSettingsError(p)) return result('INVALID_ARGUMENT');
        b.proactive = { morning: { enabled: p.morning.enabled, start: p.morning.start, end: p.morning.end },
          evening: { enabled: p.evening.enabled, start: p.evening.start, end: p.evening.end }, notifications: p.notifications, diaryInvitation: p.diaryInvitation??b.proactive?.diaryInvitation };
        return changed('greetings');
      }
      case 'refresh_greetings': {
        const reading = c.viewingLife === true;
        if(c.done===true&&!b.proactive){const settings=defaultProactive();settings.morning.enabled=true;settings.evening.enabled=true;b.proactive=settings;}
        const greeting = dueGreeting(b, now, reading, this.runtime.roll());
        const marked = reading && readProactive(b);
        const diary = c.done===true?undefined:dueDiaryInvitation(b,now);
        if(greeting)b.notes.push(greeting);
        if(diary){ freezeInvitedDiary(b,diary.ref,this.runtime); b.notes.push(diary); }
        if (!greeting&&!diary) return marked ? changed('life') : result('OK');
        return { code: 'OK', changed: true, entityId: greeting?.id??diary?.id, greeting: greeting };
      }
      case 'get_finished_session': {
        if (!token(id)) return result('INVALID_ARGUMENT');
        const trace = b.traces.find(t => t.id === id);
        if (!trace) return result('NOT_FOUND');
        if (grant) {
          // Only records tied to an authoritative completion event can be shared in v1.
          const source = s.events.find(e => e.entityId === id && e.type === 'session.finished');
          if (!source || !this.eventVisible(s, grant, source, new HistoryAccess(b, now))) return result('NOT_FOUND');
        }
        return { code: 'OK', entityId: id, sessionRecord: { id: trace.id, title: trace.title, drawerId: trace.drawer,
          taskId: trace.task, finishedAt: trace.at, confirmed: trace.confirmed,
          confirmedElapsedMs: trace.confirmed ? traceTime(trace) : undefined, bookmark: trace.bookmark } };
      }
      case 'search_memories': {
        const limit = pageSize(c.limit);
        if (!token(room) || !validText(c.query, 200) || !limit) return result('INVALID_ARGUMENT');
        if (!this.allows(grant, room)) return result('FORBIDDEN');
        if(grant&&(room==='files'||b.mail?.prefs.recallExcludedRooms.includes(room)))return result('FORBIDDEN');
        const query = (c.query ?? '').trim().toLowerCase();
        const matches: LifeMemoryHit[] = [];
        const access = grant ? new HistoryAccess(b, now) : undefined;
        for (let i = b.notes.length - 1; i >= 0 && matches.length < limit; i--) {
          const n = b.notes[i];
          if (n.room === room && (!access || (n.kind === 'text' && !b.mail?.recallExcluded.includes(n.id) && access.noteAllowed(n))) && matchesNote(n, query)) {
            matches.push({ id: n.id, roomId: n.room, text: n.text, at: n.at });
          }
        }
        return { code: 'OK', memories: matches };
      }
      case 'read_events': {
        const limit = pageSize(c.limit);
        if (!limit || (c.afterEventId !== undefined && !token(c.afterEventId))) return result('INVALID_ARGUMENT');
        const cursor = c.afterEventId ?? '';
        const from = cursor ? s.events.findIndex(e => e.id === cursor) + 1 : 0;
        if (cursor && (from === 0 || (grant && (!grant.eventTypes.includes(s.events[from-1].type) ||
          (!!s.events[from-1].roomId && !grant.roomIds.includes(s.events[from-1].roomId)) ||
          (!!s.events[from-1].drawerId && !grant.drawerIds.includes(s.events[from-1].drawerId)))))) return result('INVALID_ARGUMENT');
        const access = new HistoryAccess(b, now);
        // Resume even if the earlier event became private after the client saw it.
        const events = s.events.slice(from).filter(e => !grant || (grant.eventTypes.includes(e.type) && this.eventVisible(s, grant, e, access))).slice(0, limit);
        return { code: 'OK', events: events, cursor: events[events.length - 1]?.id || (cursor || undefined) };
      }
      case 'grant_agent': {
        const g = c.grant;
        if (!g || !this.validGrant(s, g)) return result('INVALID_ARGUMENT');
        s.grants = s.grants.filter(x => x.id !== g.id);
        s.grants.push({ id: g.id, operations: g.operations.slice(), roomIds: g.roomIds.slice(),
          drawerIds: g.drawerIds.slice(), eventTypes: g.eventTypes.slice(), label:g.label, expiresAt:g.expiresAt, keyHash:g.keyHash });
        return changed(g.id);
      }
      case 'revoke_agent': {
        if (!token(id)) return result('INVALID_ARGUMENT');
        if (!s.grants.some(g => g.id === id)) return result('NOT_FOUND');
        s.grants = s.grants.filter(g => g.id !== id);
        return changed(id);
      }
      default: return result('INVALID_ARGUMENT');
    }
  }
}
