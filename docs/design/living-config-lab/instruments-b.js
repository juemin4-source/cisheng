/* 场景 11–19：Stage 02 初次配置(1次) 与 Stage 03/04 日常运行组件 分离实现 */
(function () {
  const H = window.LAB_HELPERS;
  const esc = H.esc;

  window.INIT_STATES_B = {
    /* 11 冰箱与常备品临期巡视（废除+3/+7假保质期快贴，严格区分日期来源） */
    fridge: () => ({
      scopeName: '厨房冰箱与常备区',
      inspectEveryDays: 3,
      warnLeadDays: 3,
      newBatchName: '新买鲜牛奶',
      newDateKind: 'printed', // printed | self_check | unknown
      newDateVal: '2026-12-10',
      nowDate: '2026-12-07',
      nextSeq: 5,
      batches: [
        { id: 'B-01', name: '明治鲜牛奶（周二买）', kind: 'printed', date: '2026-12-09', status: 'active' },
        { id: 'B-02', name: '明治鲜牛奶（周六新买）', kind: 'printed', date: '2026-12-15', status: 'active' },
        { id: 'B-03', name: '周日分装熟牛肉', kind: 'self_check', date: '2026-12-09', status: 'active' },
        { id: 'B-04', name: '散装木耳干货罐', kind: 'unknown', date: null, status: 'active' }
      ]
    }),

    /* 12 未来 30 天财务简报 */
    findigest: () => ({
      windowDays: 30,
      cadence: 'weekly_mon', // weekly_mon | monthly_1
      formatStyle: 'net_plus_unknown', // net_plus_unknown | detailed_list
      nowDate: '2026-12-08',
      sources: [
        { id: 's_mortgage', name: '房贷固定还款', cur: 'CNY', dir: 'out', amt: 18600, settled: 0, on: true },
        { id: 's_cc1', name: '招行信用卡（已还部分）', cur: 'CNY', dir: 'out', amt: 12800, settled: 3000, on: true },
        { id: 's_cc2', name: '工行卡（12月未出账）', cur: 'CNY', dir: 'out', amt: null, settled: 0, on: true },
        { id: 's_cloud', name: '海外云工具续费', cur: 'USD', dir: 'out', amt: 20, settled: 0, on: true },
        { id: 's_income', name: '设计项目预计尾款', cur: 'CNY', dir: 'in', amt: 15000, settled: 0, on: true }
      ]
    }),

    /* 13 阅读进度（总页数非必填，支持自由断点/章节/百分比/页码） */
    reading: () => ({
      bookTitle: '看不见的城市',
      progressMode: 'pages_opt', // free_note | percent | chapter | pages_opt
      totalPages: '', // 演示默认留空！证明总页数非必填
      currentPos: 58,
      maxPos: 58,
      checkpoint: '停在「城市与记忆·之三」，喜欢关于楼梯那段描写。',
      totalMinutes: 95,
      round: 1,
      finished: false,
      pastRounds: [],
      nowDate: '2026-12-07'
    }),

    /* 14 自定义测量记录：血压（多字段同组录入 + 缺失不补0 + 原位更正） */
    measure: () => ({
      recordTitle: '晨起血压与心率',
      sameDayRule: 'latest', // latest | all
      windowDays: 7,
      draftSys: 118,
      draftDia: 76,
      draftHr: 68,
      nowDate: '2026-12-07',
      entries: [
        { id: 'M-1', date: '12-03', sys: 120, dia: 78, hr: 70, rev: 1 },
        { id: 'M-2', date: '12-04', sys: null, dia: null, hr: null, missing: true },
        { id: 'M-3', date: '12-05', sys: 218, dia: 80, hr: 72, rev: 1, typoHint: true },
        { id: 'M-4', date: '12-06', sys: 119, dia: 77, hr: 69, rev: 1 }
      ]
    }),

    /* 15 历史灵感召回 */
    recall: () => ({
      rooms: [
        { id: 'idea', name: '创作随想', allowed: true, locked: false },
        { id: 'clip', name: '读书摘录', allowed: true, locked: false },
        { id: 'daily', name: '日常杂记', allowed: false, locked: false },
        { id: 'diary', name: '私密日记与信箱', allowed: false, locked: true }
      ],
      minAgeDays: 180,
      cadenceDays: 7,
      cooldownDays: 90,
      nowDate: '2026-12-07',
      currentCardIdx: 0,
      pool: [
        { id: 'n1', room: 'idea', date: '2025-11-14', text: '做一个只有雨声和翻书声的离线小房间，不放排行榜。', cooledUntil: null, adopted: false },
        { id: 'n2', room: 'clip', date: '2026-03-02', text: '「人对器物的信任，来自它不在你沉默时大惊小怪。」', cooledUntil: null, adopted: false }
      ]
    }),

    /* 16 联系妈妈 */
    mom: () => ({
      person: '妈妈',
      spanDays: 14,
      cooldownDays: 7,
      windowLabel: '周末傍晚 19:00–21:00',
      lastValidContact: '2026-11-22',
      lastContactKind: '视频通话 25 分钟',
      pausedUntil: null,
      cooldownUntil: null,
      nowDate: '2026-12-07'
    }),

    /* 17 借出物品（配置仅定默认偏好 vs 日常填写借物凭条建单） */
    lend: () => ({
      defaultTone: 'gentle', // gentle | memo | due
      defaultGentleDays: 14,
      draftItem: '露营天幕',
      draftQty: 1,
      draftPerson: '阿泽',
      draftTone: 'gentle',
      nowDate: '2026-12-07',
      slips: [
        { id: 'L-01', item: '富士 35mm 镜头与滤镜', qty: 2, returned: 0, person: '林澄', date: '2026-12-04', tone: 'gentle', open: true }
      ]
    }),

    /* 18 更换主力电脑（04维护态一次性交接） */
    pc: () => ({
      oldName: '2021款 书房工作机',
      newName: '2026款 新主力 MacBook',
      newWarranty: '2028-12-07',
      transferred: false,
      nowDate: '2026-12-07',
      rules: [
        { id: 'r1', title: '重要项目冷备份', schedule: '完成后 14 天', inherit: true },
        { id: 'r2', title: '整理下载目录缓存', schedule: '每 30 天检查', inherit: true },
        { id: 'r3', title: '旧机独显散热清灰', schedule: '每 180 天', inherit: false }
      ]
    }),

    /* 19 离家 / 旅行生活模式（临时覆盖层，返程不撤销旅途中用户主动修改！） */
    away: () => ({
      fromDate: '2026-12-08',
      untilDate: '2026-12-18',
      active: false,
      handoffPerson: '好友阿泽',
      handoffConfirmed: false,
      midTripUserEditedRule: false,
      ccAdvanceDays: 3, // 旅途中用户可能主动改为 5 天
      nowDate: '2026-12-07',
      rules: [
        { id: 'm1', name: '厨房与客厅清洁', lane: 'mute' },
        { id: 'm2', name: '周三晚倒垃圾', lane: 'mute' },
        { id: 'm3', name: '猫咪早晚喂食铲砂', lane: 'handoff' },
        { id: 'm4', name: '招行信用卡还款提醒', lane: 'allow' }
      ]
    })
  };

  window.CONTRACTS_B = {
    fridge(s) {
      return `对<strong>「${esc(s.scopeName)}」</strong>每 <b>${s.inspectEveryDays} 天</b>发送唯一一张合并清点卡（包装标注日提前 ${s.warnLeadDays} 天提示）。严格区分「包装标注保质期」「个人自定检查日（非食品安全结论）」与「未记日期待核」。`;
    },
    findigest(s) {
      const cnt = s.sources.filter((x) => x.on).length;
      return `汇总已勾选的 <b>${cnt} 项已授权财务来源</b>在未来 <b>${s.windowDays} 天</b>内的应收应付净额：按币种独立分列，未出账的未知金额笔数单独统计（≠0），只生成只读简报，不产生重复付款待办。`;
    },
    reading(s) {
      const modeMap = { free_note: '纯自由文字断点', percent: '电子书百分比(%)', chapter: '章节号', pages_opt: s.totalPages ? `页码(共${s.totalPages}页)` : '页码(总页数留空)' };
      return `《${esc(s.bookTitle)}》采用<strong>「${modeMap[s.progressMode]}」</strong>建立书签，总页数无需强填；日常在右侧挪书签与记时长，回翻重读只增时长不扣进度。`;
    },
    measure(s) {
      return `每次成组记录<strong>「收缩压(mmHg) + 舒张压(mmHg) + 心率(bpm)」</strong>，同日多次按<b>${s.sameDayRule === 'latest' ? '当日末次' : '全部逐条'}</b>纳入最近 ${s.windowDays} 天均值；缺失日留空绝不填 0，录错数据支持原位更正修订。`;
    },
    recall(s) {
      const allowed = s.rooms.filter((r) => r.allowed && !r.locked).map((r) => r.name).join('、');
      return `仅在白名单空间（<b>${allowed || '未选'}</b>）抽取满 <b>${s.minAgeDays} 天</b>的旧记录，每 ${s.cadenceDays} 天送一张零待办偶遇明信片；私密日记物理锁死，空池彻底沉默。`;
    },
    mom(s) {
      return `手帐连续 <b>${s.spanDays} 天</b>无「${esc(s.person)}」的有效通话/见面记录时，于 <b>${s.windowLabel}</b> 轻拍一次（冷却 ${s.cooldownDays} 天）。无记录只代表「未知」，严禁计算人际完成率。`;
    },
    lend(s) {
      const pref = s.defaultTone === 'gentle' ? `未约归还日时默认每 ${s.defaultGentleDays} 天私下轻问我` : s.defaultTone === 'memo' ? '默认仅留底备忘、不发提醒' : '默认按约定归还日提醒';
      return `借物簿默认偏好设为：<b>${pref}</b>。平时真正发生借出时，使用右侧高频「借物凭条」随时建单与分批核销。`;
    },
    pc(s) {
      const n = s.rules.filter((r) => r.inherit).length;
      return `【04 维护态一次性交接】勾选 <b>${n} 条规则</b>随「主力电脑」角色过户给新机并重设周期起点；旧机历史时迹、保修与未结屏幕售后永久保留在旧机名下。`;
    },
    away(s) {
      return `离家期间叠加<strong>临时作用域覆盖层</strong>（非快照回滚！）：家务暂静默、猫咪照护需确认交接、账单照常穿透。<b>返程退出时仅移除该临时覆盖，旅行期间你主动修改过的任何规则参数永久保留！</b>`;
    }
  };

  /* ==================== STAGE 02: 初次配置（1 次） ==================== */
  window.RENDER_SETUP_B = {
    fridge(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:10px">
          初次配置仅设定<strong>「合并巡视频率与临期提前量」</strong>（不预设粗略保质期估算）：
        </div>
        <div style="display:grid;gap:10px">
          <div>
            <span style="font-size:12px;color:var(--ink-secondary)">每隔几天发送一张合并清点卡？</span>
            <div style="display:flex;gap:6px;margin-top:5px">
              ${[1, 3, 7].map((d) => `<button type="button" class="btn sm ${s.inspectEveryDays === d ? 'primary' : ''}" data-act="fridge-every" data-val="${d}">每 ${d} 天合并看一次</button>`).join('')}
            </div>
          </div>
          <div>
            <span style="font-size:12px;color:var(--ink-secondary)">对有「包装标注保质期」的批次，提前几天标出临期？</span>
            <div style="display:flex;gap:6px;margin-top:5px">
              ${[2, 3, 5].map((d) => `<button type="button" class="btn sm ${s.warnLeadDays === d ? 'soft' : ''}" data-act="fridge-lead" data-val="${d}">提前 ${d} 天</button>`).join('')}
            </div>
          </div>
        </div>
      `;
    },

    findigest(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">① 勾选允许简报读取汇总的数据源（只读引用，不复制账单）：</div>
        <div style="display:grid;gap:5px;margin-bottom:10px">
          ${s.sources.map((src, idx) => `
            <label style="display:flex;justify-content:space-between;align-items:center;padding:6px 9px;background:var(--desk-paper);border-radius:8px;font-size:12px;cursor:pointer">
              <span>${esc(src.name)} <small class="mono" style="color:var(--ink-muted)">(${src.cur})</small></span>
              <input type="checkbox" ${src.on ? 'checked' : ''} data-act="fin-src" data-val="${idx}">
            </label>
          `).join('')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <span style="font-size:12px;color:var(--ink-secondary)">② 统计窗口：</span>
          ${[7, 14, 30].map((w) => `<button type="button" class="btn sm ${s.windowDays === w ? 'primary' : ''}" data-act="fin-win" data-val="${w}">未来 ${w} 天</button>`).join('')}
        </div>
      `;
    },

    reading(s) {
      return `
        <div style="display:grid;gap:10px">
          <label style="font-size:12px;color:var(--ink-secondary)">
            作品名称：
            <input class="clean-input" style="width:100%;font-weight:700;margin-top:3px" data-bind="bookTitle" value="${esc(s.bookTitle)}">
          </label>
          <div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:5px">选择适合这本书载体的书签方式（<strong>总页数非必填！</strong>）：</div>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
              ${[
                ['pages_opt', '📖 纸书页码（总页数可留空）'],
                ['percent', '📱 电子书百分比 (0–100%)'],
                ['chapter', '📑 按章节号记录'],
                ['free_note', '✍️ 纯自由文字断点']
              ].map(([k, l]) => `<button type="button" class="btn sm ${s.progressMode === k ? 'primary' : ''}" data-act="read-mode" data-val="${k}">${l}</button>`).join('')}
            </div>
          </div>
          ${s.progressMode === 'pages_opt' ? `
            <label style="font-size:12px;color:var(--ink-secondary)">
              纸书总页数（选填，散文集/不想看末页可直接留空）：
              <input type="number" class="clean-input mono" style="width:140px;margin-left:6px" placeholder="留空即不限总页" value="${s.totalPages}" data-bind="totalPages">
            </label>
          ` : ''}
        </div>
      `;
    },

    measure(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:8px">① 成组测量字段结构（同一次测量原子保存，保留原始单位）：</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          <span class="lab-pill-badge olive mono">收缩压 · mmHg</span>
          <span class="lab-pill-badge olive mono">舒张压 · mmHg</span>
          <span class="lab-pill-badge olive mono">心率 · bpm</span>
        </div>
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:5px">② 同一天如果连测了两次，滚动趋势按哪种口径算？</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn sm ${s.sameDayRule === 'latest' ? 'primary' : ''}" data-act="meas-rule" data-val="latest">按同日末次稳定值</button>
          <button type="button" class="btn sm ${s.sameDayRule === 'all' ? 'primary' : ''}" data-act="meas-rule" data-val="all">同日逐条全部计入</button>
        </div>
      `;
    },

    recall(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">① 勾选允许偶遇采样的白名单空间（私密空间物理锁死）：</div>
        <div class="room-chip-list">
          ${s.rooms.map((r, idx) => `
            <button type="button" class="btn sm ${r.locked ? '' : r.allowed ? 'amber' : ''}" data-act="recall-room" data-val="${idx}" ${r.locked ? 'disabled' : ''}>
              ${r.locked ? '🔒 ' : r.allowed ? '✓ ' : '○ '}${esc(r.name)}
            </button>
          `).join('')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <span style="font-size:12px;color:var(--ink-secondary)">② 最小陈酿期：</span>
          ${[90, 180, 365].map((d) => `<button type="button" class="btn sm ${s.minAgeDays === d ? 'soft' : ''}" data-act="recall-age" data-val="${d}">≥ ${d} 天前</button>`).join('')}
        </div>
      `;
    },

    mom(s) {
      return `
        <div style="display:grid;gap:10px">
          <div style="display:flex;gap:8px;align-items:center">
            <span style="font-size:12.5px">牵挂的人：</span>
            <input class="clean-input" style="width:120px;font-weight:700" data-bind="person" value="${esc(s.person)}">
          </div>
          <div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:5px">手帐连续多久无有效联系记录时，轻声提醒我？</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${[[7, '7天'], [14, '14天（约半月）'], [30, '30天']].map(([d, l]) => `<button type="button" class="btn sm ${s.spanDays === d ? 'primary' : ''}" data-act="mom-span" data-val="${d}">${l}</button>`).join('')}
            </div>
          </div>
          <div style="font-size:11.5px;color:var(--plum-warm)">♥ 承诺：无记录仅代表「未知」，绝不展示完成率或逾期天数。</div>
        </div>
      `;
    },

    lend(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:8px">
          <strong>这是只设 1 次的借物簿默认偏好</strong>（具体借出某件物品时，请在右侧日常「借物凭条」中随时登记）：
        </div>
        <div style="display:grid;gap:6px">
          ${[
            ['gentle', `💬 未约归还日时，默认每隔 ${s.defaultGentleDays} 天私下轻问我一声（绝不标逾期）`],
            ['memo', '📌 未约归还日时，默认仅记入物品簿备查，绝不发消息催问'],
            ['due', '📅 默认优先提示我填写约定归还日期']
          ].map(([k, l]) => `
            <button type="button" class="btn sm ${s.defaultTone === k ? 'primary' : ''}" style="justify-content:flex-start;text-align:left" data-act="lend-def-tone" data-val="${k}">${l}</button>
          `).join('')}
        </div>
      `;
    },

    pc(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:8px">
          勾选原主力电脑「${esc(s.oldName)}」上需要随角色继承给新电脑的维护规则（旧机维修史与未结售后不迁移）：
        </div>
        <div style="display:grid;gap:6px">
          ${s.rules.map((r, idx) => `
            <label style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;background:var(--desk-paper);border-radius:8px;font-size:12.5px;cursor:pointer">
              <span><strong>${esc(r.title)}</strong> <small style="color:var(--ink-muted)">(${r.schedule})</small></span>
              <input type="checkbox" ${r.inherit ? 'checked' : ''} data-act="pc-rule" data-val="${idx}">
            </label>
          `).join('')}
        </div>
      `;
    },

    away(s) {
      const lanes = [
        ['mute', '🔇 临时静默覆盖'],
        ['handoff', '🤝 需确认托付'],
        ['allow', '🔔 刚性穿透']
      ];
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">点击规则筹码分配离家期间的<strong>临时覆盖动作</strong>（不改写底层规则本身）：</div>
        <div class="lanes-board">
          ${lanes.map(([k, title]) => `
            <div class="lane-col">
              <h4>${title}</h4>
              ${s.rules.filter((r) => r.lane === k).map((r) => `
                <button type="button" class="rule-chip-move" data-act="away-cycle-lane" data-val="${r.id}">
                  <strong>${esc(r.name)}</strong>
                  <small style="display:block;color:var(--ink-muted);font-size:10px">点此换道 ⇄</small>
                </button>
              `).join('')}
            </div>
          `).join('')}
        </div>
      `;
    }
  };

  /* ==================== STAGE 03/04: 日常高频运行组件 ==================== */
  window.RENDER_DAILY_B = {
    fridge(s) {
      const active = s.batches.filter((b) => b.status === 'active');
      return `
        <div style="background:#fff;border:1px solid var(--rule-hairline);border-radius:9px;padding:9px 10px;margin-bottom:8px">
          <div style="font-size:11.5px;font-weight:700;margin-bottom:6px">➕ 新物品诚实入篮（严禁粗略估计冒充食品安全保质期）：</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <input class="clean-input" style="width:118px;min-height:30px;padding:2px 7px;font-size:12px" data-bind="newBatchName" value="${esc(s.newBatchName)}">
            <select class="clean-select" style="min-height:30px;padding:2px 6px;font-size:12px" data-bind="newDateKind">
              <option value="printed" ${s.newDateKind === 'printed' ? 'selected' : ''}>包装印刷保质期</option>
              <option value="self_check" ${s.newDateKind === 'self_check' ? 'selected' : ''}>自定查看提醒日(非保质期)</option>
              <option value="unknown" ${s.newDateKind === 'unknown' ? 'selected' : ''}>未看日期·列入待核实</option>
            </select>
            ${s.newDateKind !== 'unknown' ? `<input type="date" class="clean-input mono" style="min-height:30px;padding:2px 6px;font-size:12px" data-bind="newDateVal" value="${s.newDateVal}">` : ''}
            <button type="button" class="btn sm primary" data-act="fridge-honest-add">登记入篮</button>
          </div>
        </div>
        <div style="display:grid;gap:5px;max-height:132px;overflow-y:auto">
          ${active.map((b) => {
            const tag = b.kind === 'printed' ? `包装保质期 ${b.date.slice(5)}` : b.kind === 'self_check' ? `自定检查 ${b.date.slice(5)}(非保质期)` : '未记日期·待核实';
            const cls = b.kind === 'printed' ? 'olive' : b.kind === 'self_check' ? 'amber' : 'slate';
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 8px;background:#fff;border:1px solid var(--rule-hairline);border-radius:7px;font-size:12px">
                <span><small class="mono" style="color:var(--ink-muted)">#${b.id}</small> <strong>${esc(b.name)}</strong></span>
                <span style="display:flex;align-items:center;gap:5px">
                  <span class="lab-pill-badge ${cls}">${tag}</span>
                  <button type="button" class="btn sm ghost" data-act="fridge-eat" data-val="${b.id}">用完</button>
                </span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    },

    findigest(s) {
      const enabled = s.sources.filter((x) => x.on);
      let cnyOut = 0, cnyIn = 0, usdOut = 0, unknownCnt = 0;
      enabled.forEach((x) => {
        if (x.amt === null) { unknownCnt += 1; return; }
        const net = Math.max(0, x.amt - x.settled);
        if (x.cur === 'CNY' && x.dir === 'out') cnyOut += net;
        else if (x.cur === 'CNY' && x.dir === 'in') cnyIn += net;
        else if (x.cur === 'USD' && x.dir === 'out') usdOut += net;
      });
      return `
        <div style="background:#fff;border:1px solid var(--olive-border);border-radius:10px;padding:10px 12px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong>📊 未来 ${s.windowDays} 天只读财务对账简报</strong>
            <span class="mono" style="font-size:11px;color:var(--ink-muted)">分币种净额 · 不代扣不重复建单</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:7px">
            <div class="xray-cell"><small>CNY 待付净额</small><strong class="mono">¥${cnyOut.toLocaleString()}</strong></div>
            <div class="xray-cell"><small>CNY 预计回款</small><strong class="mono" style="color:var(--olive-trust)">+¥${cnyIn.toLocaleString()}</strong></div>
            <div class="xray-cell"><small>USD 待付净额</small><strong class="mono">$${usdOut}</strong></div>
            <div class="xray-cell" style="background:var(--amber-soft)"><small>金额未知笔数(≠0)</small><strong class="mono" style="color:var(--amber-craft)">${unknownCnt} 笔待出账</strong></div>
          </div>
        </div>
      `;
    },

    reading(s) {
      const unitLabel = { pages_opt: '页', percent: '%', chapter: '章', free_note: '' }[s.progressMode];
      return `
        <div style="display:grid;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px">
            ${s.progressMode !== 'free_note' ? `
              <label style="display:flex;align-items:center;gap:5px">
                🔖 当前读到：
                <input type="number" class="clean-input mono" style="width:76px;min-height:30px;padding:2px 6px" value="${s.currentPos}" data-num="currentPos">
                <span>${unitLabel}${s.progressMode === 'pages_opt' ? (s.totalPages ? ` / 共 ${s.totalPages} 页` : '（未设总页数）') : ''}</span>
              </label>
            ` : `<span>🔖 纯自由断点模式（无需填任何页码数字）</span>`}
            <span class="mono" style="color:var(--olive-trust);font-weight:700">本轮累计沉浸：${s.totalMinutes} 分钟</span>
          </div>
          <input class="clean-input" style="width:100%;font-size:12.5px" data-bind="checkpoint" value="${esc(s.checkpoint)}" placeholder="随手记一句停在哪里...">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm primary" data-sim="sim-read-forward">＋ 读了 25 分钟并推进书签</button>
            <button type="button" class="btn sm soft" data-sim="sim-read-back">↺ 往回翻看前文 20 分钟（回读不扣进度）</button>
            <button type="button" class="btn sm" data-sim="sim-read-confirm-finish">📕 合上书页·确认读完第${s.round}遍</button>
          </div>
        </div>
      `;
    },

    measure(s) {
      const valid = s.entries.filter((e) => !e.missing && e.sys !== null);
      const avgSys = valid.length ? Math.round(valid.reduce((a, b) => a + b.sys, 0) / valid.length) : '—';
      const avgDia = valid.length ? Math.round(valid.reduce((a, b) => a + b.dia, 0) / valid.length) : '—';
      return `
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:9px;font-size:12px">
          <strong>⚡ 今日速记：</strong>
          <label>高压 <input type="number" class="clean-input mono" style="width:66px;min-height:29px;padding:2px 5px" data-num="draftSys" value="${s.draftSys}"></label>
          <label>低压 <input type="number" class="clean-input mono" style="width:62px;min-height:29px;padding:2px 5px" data-num="draftDia" value="${s.draftDia}"></label>
          <label>心率 <input type="number" class="clean-input mono" style="width:62px;min-height:29px;padding:2px 5px" data-num="draftHr" value="${s.draftHr}"></label>
          <button type="button" class="btn sm primary" data-sim="sim-meas-add">一次提交三项</button>
          <span class="mono" style="margin-left:auto;color:var(--olive-trust)">近7日均值：<b>${avgSys}/${avgDia}</b> mmHg</span>
        </div>
        <div style="display:grid;gap:4px">
          ${s.entries.map((e) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;background:#fff;border:1px solid ${e.typoHint ? 'var(--amber-border)' : 'var(--rule-hairline)'};border-radius:7px;font-size:12px">
              <span class="mono">${e.date} · ${e.missing ? '<em style="color:var(--ink-muted)">未测留空（绝不填 0）</em>' : `<b>${e.sys}/${e.dia}</b> mmHg · 心率 ${e.hr} <small style="color:var(--ink-muted)">(v${e.rev})</small>`}</span>
              ${e.typoHint ? `<button type="button" class="btn sm amber" data-sim="sim-meas-fix">原位更正手误 218→118</button>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    },

    recall(s) {
      const card = s.pool[s.currentCardIdx] || s.pool[0];
      return `
        <div style="background:var(--paper-warm);border:1px solid var(--amber-border);border-radius:10px;padding:10px 12px;font-family:var(--font-serif)">
          <div style="font-size:11px;color:var(--amber-craft);margin-bottom:4px">📮 偶遇旧便签（${card.date} · 无待办角标）</div>
          <div style="font-size:14px">“${esc(card.text)}”</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;font-family:var(--font-sans)">
            <button type="button" class="btn sm soft" data-sim="sim-recall-adopt">✨ 采纳进「想做」梦想</button>
            <button type="button" class="btn sm ghost" data-sim="sim-recall-keep">轻轻合上（入90天冷却）</button>
          </div>
        </div>
      `;
    },

    mom(s) {
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-size:12px;color:var(--ink-secondary)">最近有效记录：<b class="mono">${s.lastValidContact}</b>（${esc(s.lastContactKind)}）</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm primary" data-sim="sim-mom-call">📞 刚通了电话</button>
            <button type="button" class="btn sm soft" data-sim="sim-mom-backfill">前几天微信聊过了（补记）</button>
            <button type="button" class="btn sm" data-sim="sim-mom-missed">刚拨未接通（如实记）</button>
          </div>
        </div>
      `;
    },

    lend(s) {
      return `
        <div style="background:#FFFDF8;border:1px solid #D9D2C3;border-left:4px solid var(--slate-honest);border-radius:9px;padding:9px 11px;margin-bottom:8px;font-size:12.5px">
          <div style="font-weight:700;margin-bottom:5px">📝 新填一张「借物凭条」（具体事实建单界面）：</div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span>把</span>
            <input class="inline-input" style="width:105px" data-bind="draftItem" value="${esc(s.draftItem)}">
            <span>×</span>
            <input type="number" class="inline-input mono" style="width:46px;text-align:center" min="1" data-num="draftQty" value="${s.draftQty}">
            <span>借给</span>
            <input class="inline-input" style="width:72px" data-bind="draftPerson" value="${esc(s.draftPerson)}">
            <button type="button" class="btn sm primary" data-sim="sim-lend-create">＋ 记入借物簿</button>
          </div>
        </div>
        <div style="display:grid;gap:5px">
          ${s.slips.map((sl) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 9px;background:#fff;border:1px solid var(--rule-hairline);border-radius:8px;font-size:12px">
              <span><strong>${esc(sl.person)}</strong> · ${esc(sl.item)}（待还 <b class="mono">${sl.qty - sl.returned}/${sl.qty}</b>）</span>
              ${sl.open ? `
                <span style="display:flex;gap:4px">
                  <button type="button" class="btn sm soft" data-sim="sim-lend-partial" data-slip="${sl.id}">收回1件</button>
                  <button type="button" class="btn sm" data-sim="sim-lend-all" data-slip="${sl.id}">全清结案</button>
                </span>
              ` : `<span class="lab-pill-badge olive">已结案</span>`}
            </div>
          `).join('')}
        </div>
      `;
    },

    pc(s) {
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12.5px">
            <span>新主机名：</span>
            <input class="clean-input" style="width:170px;font-weight:700;min-height:31px" data-bind="newName" value="${esc(s.newName)}">
          </div>
          <button type="button" class="btn sm primary" data-sim="sim-pc-apply" ${s.transferred ? 'disabled' : ''}>
            ${s.transferred ? '✓ 已完成一次性角色交接' : '⚡ 执行一次性换机角色交接'}
          </button>
        </div>
      `;
    },

    away(s) {
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="font-size:12px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span>离家：<b class="mono">${s.fromDate} ~ ${s.untilDate}</b></span>
            <button type="button" class="btn sm ${s.handoffConfirmed ? 'soft' : 'amber'}" data-act="away-confirm-handoff">
              ${s.handoffConfirmed ? `✓ 猫咪已托付${esc(s.handoffPerson)}` : `⚠ 确认猫咪已托付${esc(s.handoffPerson)}`}
            </button>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button type="button" class="btn sm slate" data-sim="sim-away-midedit">① 旅途中主动改信用卡提前5天</button>
            <button type="button" class="btn sm primary" data-sim="sim-away-return">② 返程解除覆盖（验证不回滚修改！）</button>
          </div>
        </div>
      `;
    }
  };
})();
