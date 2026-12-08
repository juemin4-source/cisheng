/* 场景 01–10：Stage 02 初次配置(1次) 与 Stage 03 日常运行组件(高频) 分离实现 */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  window.LAB_HELPERS = {
    esc,
    addDays(isoDate, days) {
      const ms = Date.parse(isoDate + 'T00:00:00Z') + days * 86400000;
      return new Date(ms).toISOString().slice(0, 10);
    }
  };
  const H = window.LAB_HELPERS;

  window.INIT_STATES_A = {
    /* 01 更换床单（10秒极简对照组） */
    bedsheet: () => ({
      intervalDays: 14,
      startMode: 'first_remind', // first_remind | known_last | wait_first_do
      firstRemindDate: '2026-12-12',
      lastDoneDate: null,
      nextRemindDate: '2026-12-12',
      prevSnapshot: null,
      myTraceMin: 0,
      nowDate: '2026-12-07'
    }),

    /* 02 家庭清洁（破除首次启动死锁） */
    clean: () => ({
      nowDate: '2026-12-07',
      unknownStartMode: 'first_remind', // first_remind | known_last | passive_wait
      defaultFirstDate: '2026-12-12',
      sharedTraceMinutes: 0,
      rooms: [
        { id: 'kitchen', icon: '🍳', name: '厨房灶台', days: 7, on: true, lastDone: '2026-11-30', firstRemind: null },
        { id: 'bath', icon: '🚿', name: '卫生间', days: 7, on: true, lastDone: '2026-12-02', firstRemind: null },
        { id: 'balcony', icon: '🌿', name: '阳台纱窗地漏', days: 30, on: true, lastDone: null, firstRemind: '2026-12-12' },
        { id: 'filter', icon: '❄️', name: '空调滤网', days: 60, on: false, lastDone: null, firstRemind: '2026-12-12' }
      ]
    }),

    /* 03 信用卡还款（不擅自推算短月付款死线，允许单期核实修正） */
    cc: () => ({
      cardName: '招行生活卡',
      refBillDay: 10,
      refDueDay: 30,
      remindAdvance: 3,
      nowDate: '2027-02-10',
      activeCycleId: '2027-02',
      cycles: [
        { id: '2027-01', label: '2027年1月账期', actualDue: '2027-01-30', dueVerified: true, amount: 3600, paid: 2000, status: 'open' },
        { id: '2027-02', label: '2027年2月账期（短月）', actualDue: '2027-02-28', dueVerified: false, amount: null, paid: 0, status: 'open' }
      ],
      unansweredRounds: 0
    }),

    /* 04 轮班工作 */
    shift: () => ({
      activeBrush: 'D',
      templates: {
        D: { code: 'D', name: '早班', from: '08:00', to: '16:00', cross: false, cls: 'shift-badge-d' },
        E: { code: 'E', name: '中班', from: '14:00', to: '22:00', cross: false, cls: 'shift-badge-e' },
        N: { code: 'N', name: '夜班', from: '22:00', to: '06:00', cross: true, cls: 'shift-badge-n' },
        O: { code: 'O', name: '休息', from: '', to: '', cross: false, cls: 'shift-badge-off' }
      },
      cycle: ['D', 'D', 'N', 'N', 'O', 'O'],
      todayIndex: 0,
      anchorMode: 'planned_end',
      swaps: { '2026-12-10': 'O' },
      nowDate: '2026-12-07',
      actualOffLogged: false
    }),

    /* 05 按既定计划服药（允许记录已确定药名与既定剂量备忘，禁止系统推断调整） */
    meds: () => ({
      medName: '阿莫西林胶囊',
      prescribedDose: '医嘱既定：每次 2 粒（0.5g），餐后温水',
      durationMode: '7d',
      startDate: '2026-12-07',
      slots: [
        { id: 'morn', label: '晨间餐后', time: '08:30', on: true },
        { id: 'noon', label: '午间餐后', time: '12:30', on: false },
        { id: 'eve', label: '晚间餐后', time: '19:30', on: true },
        { id: 'bed', label: '睡前时段', time: '22:00', on: false }
      ],
      nowDate: '2026-12-07',
      records: { '2026-12-07|morn': 'confirmed' }
    }),

    /* 06 寻找空闲时段（时间窗口 + 冲突避让 + 机会发现） */
    freeslot: () => ({
      activityName: '水彩写生 / 练琴',
      windowPref: 'weeknight', // weeknight | weekend_pm | both
      minMinutes: 90,
      avoidShift: true,
      avoidAppt: true,
      nowDate: '2026-12-07',
      candidates: [
        { day: '12-08 周二晚', span: '19:00–22:00', freeMin: 40, conflict: '19:30 牙科复诊预约', ok: false },
        { day: '12-09 周三晚', span: '19:00–22:00', freeMin: 0, conflict: '22:00 夜班出门准备', ok: false },
        { day: '12-10 周四晚', span: '19:30–22:00', freeMin: 150, conflict: null, ok: true }
      ],
      acceptedSlot: null
    }),

    /* 07 洗衣服（配置仅选常用档位 vs 日常一键启动旋钮） */
    laundry: () => ({
      presets: [
        { id: 'quick', name: '快洗轻柔', min: 20, enabled: true },
        { id: 'std', name: '标准混洗', min: 45, enabled: true },
        { id: 'bed', name: '床品高温', min: 90, enabled: false },
        { id: 'dry', name: '洗烘一体', min: 150, enabled: true }
      ],
      recordPrepTrace: true,
      activePresetId: 'std',
      phase: 'idle', // idle | spinning | waiting_confirm | done
      focusTaskRunning: false,
      performer: null,
      personalTraceMin: 0,
      nowDate: '2026-12-07'
    }),

    /* 08 汽车保养（明确标注示例参数非通用标准，依手册配置） */
    car: () => ({
      carName: '我的代步车',
      specPreset: 'synthetic', // mineral_ex | synthetic | ev_check
      lastDate: '2026-04-15',
      lastKm: 22000,
      intervalMonths: 12,
      intervalKm: 10000,
      combineMode: 'any',
      knowCurrentKm: false,
      currentKm: 29600,
      nowDate: '2026-12-07',
      openTicket: false,
      serviceCount: 1
    }),

    /* 09 猫粮库存（配置精度与阈值 vs 日常盘点/收货组件） */
    catfood: () => ({
      petName: '糯米',
      fidelity: 'bag', // rough | bag | weight
      threshold: 1,
      level: 1.5,
      unknownNow: false,
      inTransit: 0,
      freshnessDaysLeft: 28,
      nowDate: '2026-12-07'
    }),

    /* 10 旅行准备 */
    travel: () => ({
      tripName: '京都冬日看雪',
      departDate: '2026-12-20',
      departTime: '09:30',
      nowDate: '2026-12-12',
      canceled: false,
      items: [
        { id: 't1', title: '核对护照与签证页', leadDays: 7, on: true, doneAt: '2026-12-11' },
        { id: 't2', title: '确认交通卡与住宿单', leadDays: 3, on: true, doneAt: null },
        { id: 't3', title: '装充电器与转换插头', leadDays: 1, on: true, doneAt: null },
        { id: 't4', title: '拔电源、关水气门窗', leadDays: 0, on: true, doneAt: null }
      ]
    })
  };

  window.CONTRACTS_A = {
    bedsheet(s) {
      const startTxt = s.startMode === 'first_remind'
        ? `在 <b>${s.firstRemindDate}</b> 发出第一次提醒（不伪造历史完成）`
        : s.startMode === 'known_last'
        ? `依据已知上次更换日 ${s.lastDoneDate || '2026-11-28'} 推算首次提醒`
        : '暂不排首次日期，等哪天顺手换完点一次后起算';
      return `${startTxt}；之后每次确认实际换好，自动往后推 <b>${s.intervalDays} 天</b>。全程 2 次点击即可设完。`;
    },
    clean(s) {
      const onRooms = s.rooms.filter((r) => r.on);
      const noHist = onRooms.filter((r) => !r.lastDone);
      const bootTxt = s.unknownStartMode === 'first_remind'
        ? `指定在 <b>${s.defaultFirstDate}</b> 发出第一次提醒（破除遗忘死锁！）`
        : '可选顺手做完第一次后再起算';
      return `已纳入 <b>${onRooms.length} 个空间</b>按实际完成重算；其中 ${noHist.length} 个无历史记录空间采用「${bootTxt}」，绝不编造假上次日期。`;
    },
    cc(s) {
      return `<strong>「${esc(s.cardName)}」</strong>参考出账日 <b>${s.refBillDay} 日</b>、参考还款日 <b>${s.refDueDay} 日</b>。<b>系统绝不擅自把短月推算结果当作银行实际付款期限</b>——每期出账后可在右侧账单卡核实/修正本期真实截止日与应还金额。属 A 级重要义务，未回应绝不静默消失。`;
    },
    shift(s) {
      const seq = s.cycle.map((k) => s.templates[k].name).join('-');
      return `母循环定为 <strong>「${seq}」</strong>（${s.cycle.length}天一轮），提醒锚定 <b>${s.anchorMode === 'actual_off' ? '手动实际收工后（未按不瞎猜）' : '计划下班后'}</b>；日常临时换班在右侧排班条贴单日贴纸，不改动母循环。`;
    },
    meds(s) {
      const slots = s.slots.filter((x) => x.on).map((x) => `${x.label}(${x.time})`).join('、');
      return `执行你既定的<strong>「${esc(s.medName || '服药计划')}」</strong>（备忘原文：${esc(s.prescribedDose || '未填')}），每日于 <b>${slots || '未选时段'}</b> 独立提醒。仅原样展示你的医嘱备忘，严禁系统自行推算剂量或建议补服。`;
    },
    freeslot(s) {
      return `在 <b>${s.windowPref === 'weeknight' ? '工作日晚间' : s.windowPref === 'weekend_pm' ? '周末下午' : '工作日晚+周末下午'}</b> 寻找连续 ≥ <b>${s.minMinutes} 分钟</b>且避开已知排班与预约的整块空档，为你提议「${esc(s.activityName)}」机会，绝不强制排成死板待办。`;
    },
    laundry(s) {
      const en = s.presets.filter((p) => p.enabled).map((p) => `${p.name}(${p.min}′)`).join(' / ');
      return `已在聊天快捷栏配置 <b>${en}</b> 档位按钮。日常每次洗衣只需在右侧点一下档位即启动被动等待倒计时，停机后由人确认晾晒完结。`;
    },
    car(s) {
      return `按您根据车辆手册设定的 <b>${s.intervalMonths} 个月</b> 或 <b>+${Number(s.intervalKm).toLocaleString()} km</b>（${s.combineMode === 'any' ? '先到为准' : '两项都到'}）监测，同周期只开唯一一张保养单；${s.knowCurrentKm ? `当前已录 ${s.currentKm} km` : '当前里程暂留空，待日常上车顺手补记'}。`;
    },
    catfood(s) {
      const u = { rough: '天预估余量', bag: '袋整装', weight: 'kg净重' }[s.fidelity];
      return `配置为按<strong>「${u}」</strong>管理，低于或等于 <b>${s.threshold}</b> 时预警补货；日常盘点、下单在途与拆箱入库均在右侧高频储粮罐组件顺手操作。`;
    },
    travel(s) {
      const en = s.items.filter((i) => i.on).length;
      return `锚定 <b>${s.departDate} ${s.departTime}</b> 出发，启用 ${en} 个倒数准备节点；日常勾选进度与机票改期平移均在右侧清单组件完成。`;
    }
  };

  /* ==================== STAGE 02: 初次配置（1 次） ==================== */
  window.RENDER_SETUP_A = {
    bedsheet(s) {
      return `
        <div style="padding:12px;background:var(--desk-paper);border-radius:11px;border:1px solid var(--rule-hairline)">
          <div style="font-size:12.5px;font-weight:700;margin-bottom:7px">① 每次实际换好后，隔多久再提醒？</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
            ${[7, 14, 21, 30].map((d) => `<button type="button" class="btn sm ${s.intervalDays === d ? 'primary' : ''}" data-act="bs-days" data-val="${d}">${d} 天${d === 14 ? '（常用）' : ''}</button>`).join('')}
          </div>

          <div style="font-size:12.5px;font-weight:700;margin-bottom:7px">② 第一次怎么开始？（破除“忘了换所以永不开始”的死锁）</div>
          <div style="display:grid;gap:6px">
            ${[
              ['first_remind', `📅 指定第一次提醒日（推荐）：${s.firstRemindDate} 周六喊我换`],
              ['known_last', '📝 我记得上次哪天换的（按上次日期推算）'],
              ['wait_first_do', '🍃 暂不排首次日期（等哪天顺手换完点一次再起算）']
            ].map(([k, lbl]) => `
              <button type="button" class="btn sm ${s.startMode === k ? 'soft' : ''}" style="justify-content:flex-start;text-align:left" data-act="bs-startmode" data-val="${k}">${lbl}</button>
            `).join('')}
          </div>
          ${s.startMode === 'first_remind' ? `
            <div style="margin-top:8px;display:flex;align-items:center;gap:8px;font-size:12.5px">
              <span>首次提醒日：</span>
              <input type="date" class="clean-input mono" value="${s.firstRemindDate}" data-bind="firstRemindDate">
            </div>
          ` : s.startMode === 'known_last' ? `
            <div style="margin-top:8px;display:flex;align-items:center;gap:8px;font-size:12.5px">
              <span>上次更换日：</span>
              <input type="date" class="clean-input mono" value="${s.lastDoneDate || '2026-11-28'}" data-bind="lastDoneDate">
            </div>
          ` : ''}
        </div>
      `;
    },

    clean(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:8px">① 点选要纳入管理的区域与完成后间隔：</div>
        <div class="floorplan-grid">
          ${s.rooms.map((r, idx) => `
            <div class="room-tile ${r.on ? 'on' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <button type="button" style="border:0;background:none;padding:0;font-weight:700;font-size:12.8px;text-align:left" data-act="clean-toggle" data-val="${idx}">${r.icon} ${esc(r.name)}</button>
                <span class="mono" style="font-size:10.5px;color:${r.on ? 'var(--olive-trust)' : 'var(--ink-muted)'}">${r.on ? '纳入' : '不管'}</span>
              </div>
              ${r.on ? `
                <div style="display:flex;gap:4px;margin-top:5px;flex-wrap:wrap">
                  ${[7, 14, 30, 60].map((d) => `<button type="button" class="btn sm ${r.days === d ? 'soft' : ''}" style="padding:2px 6px;min-height:24px;font-size:11px" data-act="clean-days" data-val="${idx}:${d}">${d}天</button>`).join('')}
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>

        <div style="margin-top:11px;padding:10px 12px;background:var(--amber-soft);border:1px solid var(--amber-border);border-radius:10px">
          <div style="font-size:12px;font-weight:700;color:var(--amber-craft);margin-bottom:6px">② 对「阳台」这类记不清上次打扫日的区域，怎样启动第一次？</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm ${s.unknownStartMode === 'first_remind' ? 'primary' : ''}" data-act="clean-boot" data-val="first_remind">📅 指定首次提醒日 (${s.defaultFirstDate}) · 防遗忘死锁</button>
            <button type="button" class="btn sm ${s.unknownStartMode === 'passive_wait' ? 'amber' : ''}" data-act="clean-boot" data-val="passive_wait">🍃 暂不排期，顺手做完再激活（可选）</button>
          </div>
        </div>
      `;
    },

    cc(s) {
      return `
        <div class="cc-ledger">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <input class="clean-input" style="background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.25);font-weight:700;width:160px" data-bind="cardName" value="${esc(s.cardName)}" aria-label="卡片名称">
            <span style="font-size:11.5px;opacity:.85">初次建立免填金额</span>
          </div>
          <div class="cc-sliders">
            <label class="cc-slider-box">
              <div style="display:flex;justify-content:space-between;font-size:12px"><span>参考出账日</span><b class="mono">${s.refBillDay} 日</b></div>
              <input type="range" min="1" max="31" value="${s.refBillDay}" data-range="refBillDay">
            </label>
            <label class="cc-slider-box">
              <div style="display:flex;justify-content:space-between;font-size:12px"><span>参考还款日</span><b class="mono">${s.refDueDay} 日</b></div>
              <input type="range" min="1" max="31" value="${s.refDueDay}" data-range="refDueDay">
            </label>
          </div>
        </div>
        <div style="padding:9px 11px;background:var(--slate-soft);border:1px solid var(--slate-border);border-radius:9px;font-size:12px;color:var(--slate-honest)">
          <strong>⚠ 账期诚实原则：</strong>若参考日设在 29–31 日或遇节假日，各家银行真实还款截止日规则不同（可能顺延至月初或提前至月末）。<b>软件绝不擅自推算冒充实际付款死线</b>，请在右侧当期账单组件中核实修正实际截止日。
        </div>
      `;
    },

    shift(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">① 选择印章点击循环格，拼出你的基本倒班规律（只配1次）：</div>
        <div class="shift-palette">
          ${Object.values(s.templates).map((t) => `
            <button type="button" class="shift-stamp ${t.cls} ${s.activeBrush === t.code ? 'active' : ''}" data-act="shift-brush" data-val="${t.code}">
              ● ${esc(t.name)} ${t.from ? `<small class="mono">${t.from}-${t.to}${t.cross ? '+1' : ''}</small>` : ''}
            </button>
          `).join('')}
        </div>
        <div class="shift-cycle-slots">
          ${s.cycle.map((code, i) => `
            <button type="button" class="shift-slot-cell ${s.templates[code].cls} ${i === s.todayIndex ? 'today-ring' : ''}" data-act="shift-paint" data-val="${i}">
              <div class="mono" style="font-size:10px">D${i + 1}</div>
              <div style="font-weight:700;font-size:13px">${esc(s.templates[code].name)}</div>
            </button>
          `).join('')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn sm ${s.anchorMode === 'planned_end' ? 'soft' : ''}" data-act="shift-anchor" data-val="planned_end">按计划下班 +30m</button>
          <button type="button" class="btn sm ${s.anchorMode === 'actual_off' ? 'soft' : ''}" data-act="shift-anchor" data-val="actual_off">按手动「实际收工」+30m</button>
        </div>
      `;
    },

    meds(s) {
      return `
        <div style="display:grid;gap:8px;margin-bottom:10px">
          <label style="font-size:12px;color:var(--ink-secondary)">
            已确定的药品名称（选填，按既有医嘱如实记录）：
            <input class="clean-input" style="width:100%;font-weight:700;margin-top:3px" data-bind="medName" value="${esc(s.medName)}" placeholder="如：阿莫西林 / 维生素D">
          </label>
          <label style="font-size:12px;color:var(--ink-secondary)">
            既定剂量与医嘱备忘（选填原样展示，系统绝不自行计算或调整）：
            <input class="clean-input" style="width:100%;margin-top:3px" data-bind="prescribedDose" value="${esc(s.prescribedDose)}" placeholder="如：每次 2 粒，饭后温水">
          </label>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px">
          <span style="font-size:12px;color:var(--ink-secondary)">开启每日提醒槽位：</span>
          <div style="display:flex;gap:5px">
            ${[['7d', '7天计划'], ['14d', '14天'], ['ongoing', '长期']].map(([k, l]) => `<button type="button" class="btn sm ${s.durationMode === k ? 'soft' : ''}" data-act="meds-dur" data-val="${k}">${l}</button>`).join('')}
          </div>
        </div>

        <div class="pillbox-compartments">
          ${s.slots.map((sl, i) => `
            <div class="pill-slot ${sl.on ? 'enabled' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
                <button type="button" style="border:0;background:none;padding:0;font-weight:700;font-size:12.5px" data-act="meds-toggle-slot" data-val="${i}">${sl.on ? '●' : '○'} ${esc(sl.label)}</button>
                ${sl.on ? `<input type="time" class="clean-input mono" style="padding:2px 5px;min-height:28px;font-size:12px" value="${sl.time}" data-slot-time="${i}">` : `<small style="color:var(--ink-muted)">关闭</small>`}
              </div>
            </div>
          `).join('')}
        </div>
      `;
    },

    freeslot(s) {
      return `
        <div style="display:grid;gap:10px">
          <label style="font-size:12px;color:var(--ink-secondary)">
            想为哪件事寻找整块空闲时间？
            <input class="clean-input" style="width:100%;font-weight:700;margin-top:3px" data-bind="activityName" value="${esc(s.activityName)}">
          </label>
          <div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:5px">偏好寻找的时段窗口：</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${[['weeknight', '工作日晚 19:00–22:00'], ['weekend_pm', '周末下午 14:00–18:00'], ['both', '两者皆可']].map(([k, l]) => `<button type="button" class="btn sm ${s.windowPref === k ? 'soft' : ''}" data-act="fs-win" data-val="${k}">${l}</button>`).join('')}
            </div>
          </div>
          <div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:5px">至少需要连续多久才值得动工？</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${[60, 90, 120].map((m) => `<button type="button" class="btn sm ${s.minMinutes === m ? 'primary' : ''}" data-act="fs-min" data-val="${m}">≥ ${m} 分钟</button>`).join('')}
            </div>
          </div>
          <div style="font-size:12px;color:var(--ink-secondary);display:flex;gap:12px;flex-wrap:wrap">
            <label><input type="checkbox" ${s.avoidShift ? 'checked' : ''} data-act="fs-avoid-shift"> 自动避开已知轮班</label>
            <label><input type="checkbox" ${s.avoidAppt ? 'checked' : ''} data-act="fs-avoid-appt"> 自动避开已记预约</label>
          </div>
        </div>
      `;
    },

    laundry(s) {
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:8px">
          <strong>这是只设 1 次的配置页：</strong>勾选自家洗衣机常用的档位时长，它们会出现在右侧的日常快捷旋钮盘上（这里不放启动键）：
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px">
          ${s.presets.map((p, idx) => `
            <label style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid ${p.enabled ? 'var(--olive-trust)' : 'var(--rule-hairline)'};background:${p.enabled ? 'var(--olive-soft)' : '#fff'};border-radius:9px;cursor:pointer;font-size:12.5px">
              <span><strong>${esc(p.name)}</strong> (<span class="mono">${p.min}′</span>)</span>
              <input type="checkbox" ${p.enabled ? 'checked' : ''} data-act="laundry-cfg-preset" data-val="${idx}" style="accent-color:var(--olive-trust)">
            </label>
          `).join('')}
        </div>
        <label style="display:flex;align-items:center;gap:7px;margin-top:10px;font-size:12px;color:var(--ink-secondary);cursor:pointer">
          <input type="checkbox" ${s.recordPrepTrace ? 'checked' : ''} data-act="laundry-toggle-trace" style="accent-color:var(--olive-trust)">
          本人确认晾晒时，顺手记 5 分钟主动家务时迹（机器等待时长绝不混入）
        </label>
      `;
    },

    car(s) {
      return `
        <div style="padding:8px 11px;background:var(--amber-soft);border:1px solid var(--amber-border);border-radius:9px;font-size:12px;color:var(--amber-craft);margin-bottom:10px">
          <strong>📋 请依车辆保养手册配置：</strong>下方数字仅为常见填写示例（非通用标准），不同机油、混动或纯电车型的维护要求差异很大，请按您的维保手册填写：
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px">
          <span style="font-size:11.5px;color:var(--ink-muted);align-self:center">快速填入示例：</span>
          <button type="button" class="btn sm ${s.specPreset === 'synthetic' ? 'soft' : ''}" data-act="car-spec" data-val="synthetic">示例A：12个月 / 10,000km</button>
          <button type="button" class="btn sm ${s.specPreset === 'mineral_ex' ? 'soft' : ''}" data-act="car-spec" data-val="mineral_ex">示例B：6个月 / 5,000km</button>
          <button type="button" class="btn sm ${s.specPreset === 'ev_check' ? 'soft' : ''}" data-act="car-spec" data-val="ev_check">示例C：12个月 / 20,000km</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;font-size:12px">
          <label>保养间隔（月）：<input type="number" class="clean-input mono" style="width:100%;margin-top:3px" data-num="intervalMonths" value="${s.intervalMonths}"></label>
          <label>保养间隔（km）：<input type="number" class="clean-input mono" style="width:100%;margin-top:3px" step="1000" data-num="intervalKm" value="${s.intervalKm}"></label>
          <label>上次保养日期：<input type="date" class="clean-input mono" style="width:100%;margin-top:3px" data-bind="lastDate" value="${s.lastDate}"></label>
          <label>上次保养总里程：<input type="number" class="clean-input mono" style="width:100%;margin-top:3px" step="500" data-num="lastKm" value="${s.lastKm}"></label>
        </div>
      `;
    },

    catfood(s) {
      const thChoices = { rough: [3, 5, 7], bag: [0.5, 1, 2], weight: [0.5, 1.0, 1.5] }[s.fidelity];
      const unit = { rough: '天', bag: '袋', weight: 'kg' }[s.fidelity];
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">① 选择你愿意长期维护的管理精度（初次选定）：</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${[['rough', '👀 粗估够吃几天'], ['bag', '🛍 数未拆封整袋'], ['weight', '⚖️ 千克净重']].map(([k, l]) => `<button type="button" class="btn sm ${s.fidelity === k ? 'primary' : ''}" data-act="cat-fidelity" data-val="${k}">${l}</button>`).join('')}
        </div>
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">② 低于或等于多少时提醒补货？</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${thChoices.map((th) => `<button type="button" class="btn sm ${s.threshold === th ? 'amber' : ''}" data-act="cat-th" data-val="${th}">≤ ${th} ${unit}</button>`).join('')}
        </div>
      `;
    },

    travel(s) {
      return `
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;font-size:12px">
          <label>行程名称：<input class="clean-input" style="width:100%;font-weight:700;margin-top:3px" data-bind="tripName" value="${esc(s.tripName)}"></label>
          <label>预计出发日：<input type="date" class="clean-input mono" style="width:100%;margin-top:3px" data-bind="departDate" value="${s.departDate}"></label>
        </div>
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:6px">勾选本次行程需要开启的倒数准备阶段：</div>
        <div style="display:grid;gap:5px">
          ${s.items.map((it, idx) => `
            <label style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:var(--desk-paper);border-radius:8px;font-size:12.5px;cursor:pointer">
              <span>${esc(it.title)}</span>
              <span style="display:flex;align-items:center;gap:6px"><small class="mono" style="color:var(--ink-muted)">T-${it.leadDays}天</small><input type="checkbox" ${it.on ? 'checked' : ''} data-act="travel-cfg-on" data-val="${idx}"></span>
            </label>
          `).join('')}
        </div>
      `;
    }
  };

  /* ==================== STAGE 03: 日常高频运行组件（1000 次） ==================== */
  window.RENDER_DAILY_A = {
    bedsheet(s) {
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <span style="font-size:12px;color:var(--ink-secondary)">下次提醒：<b class="mono">${s.nextRemindDate || '待首次顺手打卡后生成'}</b></span>
            ${s.lastDoneDate ? `<span style="font-size:12px;color:var(--olive-trust);margin-left:8px">（上次实际完成：${s.lastDoneDate}）</span>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm primary" data-sim="sim-bs-today">✓ 今天刚换好</button>
            <button type="button" class="btn sm soft" data-sim="sim-bs-yesterday">补录昨天换的</button>
            <button type="button" class="btn sm" data-sim="sim-bs-family">家人换好了</button>
            ${s.prevSnapshot ? `<button type="button" class="btn sm ghost" data-sim="sim-bs-undo">↶ 撤回刚才确认</button>` : ''}
          </div>
        </div>
      `;
    },

    clean(s) {
      const active = s.rooms.filter((r) => r.on);
      return `
        <div style="font-size:12px;color:var(--ink-secondary);margin-bottom:7px">日常打扫完随手一点，立即从真实完成日起算下一轮：</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${active.map((r) => {
            const next = r.lastDone ? H.addDays(r.lastDone, r.days) : (s.unknownStartMode === 'first_remind' ? s.defaultFirstDate : '待激活');
            return `<button type="button" class="btn sm ${r.lastDone ? 'soft' : 'amber'}" data-sim="sim-clean-room" data-room="${r.id}">${r.icon} ${esc(r.name)}（下次 ${next.slice ? next.slice(5) : next}）· 点此打卡</button>`;
          }).join('')}
          <button type="button" class="btn sm primary" data-sim="sim-clean-me">✨ 厨房+卫生间一起扫完（共用25m时迹）</button>
        </div>
      `;
    },

    cc(s) {
      const cyc = s.cycles.find((c) => c.id === s.activeCycleId) || s.cycles[s.cycles.length - 1];
      return `
        <div style="background:#fff;border:1px solid var(--olive-border);border-radius:10px;padding:10px 12px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px">
            <strong>💳 当期运行卡：${esc(cyc.label)}</strong>
            <span class="lab-pill-badge ${cyc.dueVerified ? 'olive' : 'amber'}">${cyc.dueVerified ? '✓ 本期还款日已核实' : '⚠ 2月短月：请依银行账单核实实际还款日'}</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12.5px;margin-bottom:8px">
            <label>本期银行实际还款日：
              <input type="date" class="clean-input mono" style="min-height:30px;padding:2px 6px" value="${cyc.actualDue}" data-cc-due="${cyc.id}">
            </label>
            <button type="button" class="btn sm soft" data-sim="sim-cc-fixdue-mar1">核实顺延至 03-01</button>
            <button type="button" class="btn sm" data-sim="sim-cc-setamt">录本期账单 ¥4,280</button>
            <button type="button" class="btn sm" data-sim="sim-cc-part">分笔还 ¥1,500</button>
            <button type="button" class="btn sm primary" data-sim="sim-cc-full">确认本期还清</button>
          </div>
          <div style="font-size:11.5px;color:var(--ink-secondary)">
            当前账期状态：应还 <b>${cyc.amount === null ? '金额待核实（未知≠¥0）' : '¥' + cyc.amount}</b> · 已还 <b>¥${cyc.paid}</b> · 往期未结清：<b>${s.cycles.filter((c) => c.id !== cyc.id && c.status !== 'settled').length} 期独立保留</b>
          </div>
        </div>
      `;
    },

    shift(s) {
      const days7 = Array.from({ length: 7 }, (_, idx) => {
        const d = H.addDays(s.nowDate, idx);
        const swapped = s.swaps[d];
        const code = swapped || s.cycle[(s.todayIndex + idx) % s.cycle.length];
        return { date: d, isSwap: Boolean(swapped), tpl: s.templates[code] };
      });
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px">
          <span style="font-size:12px;color:var(--ink-secondary)">点击某天贴/撕「临时换班贴纸」（用左侧当前印章），或点下班打卡：</span>
          <button type="button" class="btn sm primary" data-sim="sim-shift-clockout">⏱ 我现在实际下班了</button>
        </div>
        <div class="shift-strip-7">
          ${days7.map((d) => `
            <button type="button" class="shift-cal-day ${d.isSwap ? 'swapped' : ''}" data-act="shift-swap-day" data-val="${d.date}">
              <div class="mono" style="font-size:10px;color:var(--ink-muted)">${d.date.slice(5)}${d.isSwap ? '·调' : ''}</div>
              <div style="font-weight:700;margin-top:2px">${esc(d.tpl.name)}</div>
            </button>
          `).join('')}
        </div>
      `;
    },

    meds(s) {
      const active = s.slots.filter((x) => x.on);
      return `
        <div style="margin-bottom:7px;font-size:12px;color:var(--ink-secondary)">
          💊 <strong>${esc(s.medName || '今日药盒')}</strong> · <span style="color:var(--plum-warm)">${esc(s.prescribedDose || '按既定计划')}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${active.map((sl) => {
            const done = s.records[`${s.nowDate}|${sl.id}`] === 'confirmed';
            return `
              <button type="button" class="btn sm ${done ? 'primary' : ''}" data-act="meds-check-daily" data-val="${sl.id}">
                ${done ? '✓ ' : '○ '}${esc(sl.label)} (${sl.time}) ${done ? '已确认' : '点此确认已服'}
              </button>
            `;
          }).join('')}
        </div>
      `;
    },

    freeslot(s) {
      return `
        <div style="display:grid;gap:6px">
          ${s.candidates.map((c, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border-radius:8px;background:${c.ok ? '#fff' : 'var(--paper-inset)'};border:1px solid ${c.ok ? 'var(--olive-trust)' : 'var(--rule-hairline)'};font-size:12.5px">
              <div>
                <strong>${esc(c.day)} ${c.span}</strong>
                <small style="margin-left:6px;color:${c.ok ? 'var(--olive-trust)' : 'var(--ink-muted)'}">
                  ${c.ok ? `★ 可用整块 ${c.freeMin} 分钟（满足 ≥${s.minMinutes}m）` : `已排除：${esc(c.conflict)}`}
                </small>
              </div>
              ${c.ok ? `<button type="button" class="btn sm primary" data-sim="sim-fs-take" data-val="${idx}">留给「${esc(s.activityName)}」</button>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    },

    laundry(s) {
      const enabledPresets = s.presets.filter((p) => p.enabled);
      const cur = s.presets.find((p) => p.id === s.activePresetId) || enabledPresets[0] || s.presets[0];
      return `
        <div class="washer-dial-row">
          <div class="washer-drum ${s.phase === 'spinning' ? 'spinning' : ''}">
            <div>
              <div class="mono" style="font-size:18px;font-weight:700">${cur.min}′</div>
              <div style="font-size:10.5px;color:var(--ink-secondary)">${s.phase === 'idle' ? '一键开洗' : s.phase === 'spinning' ? '等待中' : s.phase === 'waiting_confirm' ? '待晾晒' : '已晾好'}</div>
            </div>
          </div>
          <div style="flex:1;min-width:180px;display:grid;gap:8px">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${enabledPresets.map((p) => `
                <button type="button" class="btn sm ${s.phase === 'spinning' && s.activePresetId === p.id ? 'primary' : 'soft'}" data-act="laundry-quick-spin" data-val="${p.id}">
                  ▶ ${esc(p.name)} ${p.min}′
                </button>
              `).join('')}
            </div>
            ${s.phase !== 'idle' ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn sm primary" data-sim="sim-laundry-me">我刚晾好了</button>
                <button type="button" class="btn sm" data-sim="sim-laundry-helper">家人晾好了（不计我时迹）</button>
              </div>
            ` : `<small style="color:var(--ink-muted);font-size:11.5px">这就是你平时用1000次的快捷组件：塞进衣服点一下档位即开始倒计时。</small>`}
          </div>
        </div>
      `;
    },

    car(s) {
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px">
            <span>🛣 上车瞄一眼补记总里程：</span>
            <input type="number" class="clean-input mono" style="width:110px;min-height:31px;padding:2px 7px" step="200" value="${s.currentKm}" data-num="currentKm">
            <button type="button" class="btn sm soft" data-act="car-save-reading">核实录入读数</button>
            <button type="button" class="btn sm ghost" data-act="car-toggle-unknown">${s.knowCurrentKm ? '置为暂不清楚' : '当前为未知待核'}</button>
          </div>
          <button type="button" class="btn sm primary" data-sim="sim-car-done">🔧 保养完工 · 更新下轮基线</button>
        </div>
      `;
    },

    catfood(s) {
      const unit = { rough: '天', bag: '袋', weight: 'kg' }[s.fidelity];
      const max = { rough: 25, bag: 5, weight: 5 }[s.fidelity];
      const pct = s.unknownNow ? 0 : Math.min(100, Math.max(10, Math.round((s.level / max) * 100)));
      const thPct = Math.min(85, Math.max(12, Math.round((s.threshold / max) * 100)));
      return `
        <div class="pantry-row">
          <div class="pantry-jar">
            <div class="pantry-threshold-line" style="bottom:${thPct}%">阈值 ${s.threshold}${unit}</div>
            ${s.unknownNow ? `<div style="margin:auto;font-size:11px;color:var(--slate-honest);text-align:center">待瞄一眼</div>` : `<div class="pantry-kibble" style="height:${pct}%">${s.level}${unit}</div>`}
          </div>
          <div style="display:grid;gap:7px;align-content:center">
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button type="button" class="btn sm" data-sim="sim-cat-low">盘点：剩 ${s.threshold}${unit}（见底）</button>
              <button type="button" class="btn sm slate" data-sim="sim-cat-order">🛒 刚网购 +2（在途：${s.inTransit}）</button>
              <button type="button" class="btn sm primary" data-sim="sim-cat-receive">📦 快递拆箱入库</button>
            </div>
            <small style="font-size:11.5px;color:var(--ink-secondary)">在途订单：<b>${s.inTransit} ${unit}</b>（收货拆箱前绝不混入左侧储粮桶余量！）</small>
          </div>
        </div>
      `;
    },

    travel(s) {
      const activeItems = s.items.filter((i) => i.on);
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px">
          <span style="font-size:12px;color:var(--ink-secondary)">当前出发日：<b class="mono">${s.departDate}</b></span>
          <div style="display:flex;gap:5px">
            <button type="button" class="btn sm amber" data-sim="sim-travel-delay">✈ 改签推迟 +5 天</button>
          </div>
        </div>
        <div style="display:grid;gap:5px">
          ${activeItems.map((it, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 9px;background:#fff;border:1px solid var(--rule-hairline);border-radius:8px;font-size:12px">
              <span style="${it.doneAt ? 'text-decoration:line-through;color:var(--ink-muted)' : 'font-weight:600'}">
                ${esc(it.title)} · <small class="mono">${it.doneAt ? `已完成于 ${it.doneAt}` : `提醒日 ${H.addDays(s.departDate, -it.leadDays)}`}</small>
              </span>
              <button type="button" class="btn sm ${it.doneAt ? 'ghost' : 'soft'}" data-act="travel-toggle-done" data-val="${it.id}">${it.doneAt ? '撤销' : '打勾'}</button>
            </div>
          `).join('')}
        </div>
      `;
    }
  };
})();
