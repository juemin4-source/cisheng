/* 主应用壳层 · 四阶段生命周期呈现、无损输入绑定与 19 场景事件编排 */
(function () {
  const H = window.LAB_HELPERS;
  const esc = H.esc;

  const INIT_ALL = Object.assign({}, window.INIT_STATES_A, window.INIT_STATES_B);
  const CONTRACTS_ALL = Object.assign({}, window.CONTRACTS_A, window.CONTRACTS_B);
  const SETUP_ALL = Object.assign({}, window.RENDER_SETUP_A, window.RENDER_SETUP_B);
  const DAILY_ALL = Object.assign({}, window.RENDER_DAILY_A, window.RENDER_DAILY_B);

  const store = {
    mode: 'lab', // lab | matrix | system
    currentId: 'bedsheet',
    matrixFilter: 'all',
    activeSysDemo: 'LS-425',
    states: {},
    chats: {}
  };

  window.LAB_SCENARIOS.forEach((sc) => {
    store.states[sc.id] = INIT_ALL[sc.id]();
    store.chats[sc.id] = window.INIT_CHATS[sc.id](store.states[sc.id]);
  });

  function currentScenario() {
    return window.LAB_SCENARIOS.find((x) => x.id === store.currentId) || window.LAB_SCENARIOS[0];
  }

  function renderContractHtml(sc, st) {
    return `
      <div class="contract-head">
        <span>📜 初次建立结果预览（普通用户可读契约）</span>
        <span class="mono" style="font-weight:500">V1 确定性规则</span>
      </div>
      <div class="contract-text">${CONTRACTS_ALL[sc.id](st)}</div>
      <div class="contract-omitted">
        <strong>边界与减法：</strong>
        ${sc.omitted.map((o) => `<span>• ${esc(o)}</span>`).join('')}
      </div>
    `;
  }

  function renderChatStreamHtml(sc, chatList) {
    const avatarChar = { '管家': '管', '秘书': '秘', '妈妈': '妈', '女仆': '仆' }[sc.role] || '助';
    return chatList.map((m) => {
      if (m.kind === 'stamp') return `<div class="chat-stamp">${esc(m.text)}</div>`;
      if (m.kind === 'sys') return `<div class="chat-sys-note">${esc(m.text)}</div>`;
      if (m.kind === 'user') return `<div class="chat-row user"><div class="chat-bubble">${esc(m.text)}</div></div>`;
      return `
        <div class="chat-row">
          <div class="role-avatar ${sc.roleCls}" aria-hidden="true">${avatarChar}</div>
          <div class="chat-bubble">
            ${m.kicker ? `<div class="bubble-kicker"><span>${esc(m.kicker)}</span><span class="mono">${esc(sc.ls)}</span></div>` : ''}
            <div style="white-space:pre-line">${esc(m.text)}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderXrayHtml(sc, st) {
    const cells = window.BUILD_XRAY(sc.id, st);
    return `
      <div class="xray-title">
        <span>🔬 底层单一事实源透视（同一事实零重复 · 未知 ≠ 0 · 无记录 ≠ 未发生）</span>
        <span class="lab-pill-badge ${sc.engineReady ? 'olive' : 'amber'}">${esc(sc.engineBadge)}</span>
      </div>
      <div class="xray-grid">
        ${cells.map(([k, v]) => `<div class="xray-cell"><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`).join('')}
      </div>
      <div class="engine-honesty-bar">
        <span>${sc.engineReady ? '🟢' : '🟠'}</span>
        <div><strong>工程与原型边界：</strong>${esc(sc.engineDetail)}</div>
      </div>
    `;
  }

  function renderLabMode() {
    const sc = currentScenario();
    const st = store.states[sc.id];
    const idx = window.LAB_SCENARIOS.findIndex((x) => x.id === sc.id);
    const prevSc = window.LAB_SCENARIOS[idx - 1];
    const nextSc = window.LAB_SCENARIOS[idx + 1];
    const triggers = window.SIM_TRIGGERS[sc.id] || [];

    return `
      <div class="lifecycle-banner" aria-label="四阶段交互生命周期">
        <div class="lc-step">
          <small>STAGE 01 · 发现</small>
          <strong>我需要软件帮什么？</strong>
          <span>角色建议与自然场景入口</span>
        </div>
        <div class="lc-step">
          <small>STAGE 02 · 建立（1 次）</small>
          <strong>初次交代职责</strong>
          <span>极简骨架，简单提醒10秒设完</span>
        </div>
        <div class="lc-step priority">
          <small>STAGE 03 · 日常使用（1000 次 · 最高优先级）</small>
          <strong>高频顺手运行组件</strong>
          <span>旋钮、书签、凭条、速记板独立设计</span>
        </div>
        <div class="lc-step">
          <small>STAGE 04 · 维护与演进</small>
          <strong>调整、交接与分层沉默</strong>
          <span>重要义务不消失 · 覆盖退场不回滚</span>
        </div>
      </div>

      <div class="mobile-picker-bar">
        <label for="mobile-sc-select" style="font-size:12.5px;font-weight:700;white-space:nowrap">场景：</label>
        <select id="mobile-sc-select">
          ${window.LAB_SCENARIOS.map((item) => `<option value="${item.id}" ${item.id === sc.id ? 'selected' : ''}>${item.num} · ${esc(item.title)}</option>`).join('')}
        </select>
      </div>

      <div class="lab-workbench">
        <aside class="nav-rail" aria-label="19种定性代表性场景">
          ${window.LAB_GROUPS.map((g) => `
            <div class="nav-group">
              <div class="nav-group-label">${esc(g.label)}</div>
              ${window.LAB_SCENARIOS.filter((x) => x.group === g.id).map((item) => `
                <button type="button" class="nav-item" data-pick-sc="${item.id}" aria-current="${item.id === sc.id ? 'true' : 'false'}">
                  <span class="nav-num">${item.num}</span>
                  <span class="nav-title-wrap">
                    <span class="nav-title">${esc(item.title)}</span>
                    <span class="nav-paradigm">${esc(item.paradigm)}</span>
                  </span>
                  <span class="nav-dot ${item.engineReady ? 'ready' : 'explore'}" title="${esc(item.engineBadge)}"></span>
                </button>
              `).join('')}
            </div>
          `).join('')}
        </aside>

        <div class="stage-wrap">
          <section class="stage-header">
            <div style="min-width:0;flex:1">
              <div class="stage-title-row">
                <span class="lab-pill-badge olive mono">${esc(sc.num)} / 19 · ${esc(sc.ls)}</span>
                <span class="lab-pill-badge slate">${esc(sc.decision)}</span>
                <span class="lab-pill-badge">角色：${esc(sc.role)}</span>
                <span class="lab-pill-badge ${sc.engineReady ? 'olive' : 'amber'}">${sc.engineReady ? '🟢 引擎核心已就绪' : '🟠 含原型探索扩展'}</span>
              </div>
              <h1 class="stage-h1">${esc(sc.title)} <span style="font-weight:400;font-size:0.62em;color:var(--ink-secondary)">— ${esc(sc.paradigm)}</span></h1>
              <p class="stage-subtitle">${esc(sc.subtitle)}</p>
              <div class="discover-strip">
                <span><strong>01 发现入口：</strong>${esc(sc.discover)}</span>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn sm" data-reset-sc="${sc.id}">↺ 重置本场景</button>
              ${prevSc ? `<button type="button" class="btn sm" data-pick-sc="${prevSc.id}">← ${esc(prevSc.title)}</button>` : ''}
              ${nextSc ? `<button type="button" class="btn sm primary" data-pick-sc="${nextSc.id}">下一项：${esc(nextSc.title)} →</button>` : ''}
            </div>
          </section>

          <div class="stage-theater">
            <!-- Left: STAGE 02 Initial Configuration (Used Once) -->
            <section class="panel-card setup-card" aria-label="初次配置界面">
              <div class="panel-topbar">
                <div>
                  <div class="panel-step-tag slate">STAGE 02 · 初次配置（仅做 1 次）</div>
                  <h2>${esc(sc.setupRole)}</h2>
                </div>
              </div>
              <div class="panel-body">
                <div id="setup-mount">${SETUP_ALL[sc.id](st)}</div>
                <div id="contract-mount" class="contract-box">${renderContractHtml(sc, st)}</div>
              </div>
            </section>

            <!-- Right: STAGE 03 High-Frequency Runtime Widget (Used 1000x) + STAGE 04 Evolution -->
            <section class="panel-card daily-card" aria-label="日常运行组件与长期维护模拟">
              <div class="daily-widget-surface">
                <div class="daily-widget-head">
                  <strong>★ STAGE 03 · 日常高频运行组件（使用 1,000 次 · 最高设计优先级）</strong>
                  <span class="lab-pill-badge olive">${esc(sc.dailyRole)}</span>
                </div>
                <div id="daily-mount">${DAILY_ALL[sc.id](st)}</div>
              </div>

              <div class="sim-clock-bar">
                <span>🕒 模拟日期：<strong id="clock-label" class="mono">${esc(st.nowDate || '2026-12-07')}</strong></span>
                <span style="opacity:.8">STAGE 04 · 长期维护、变化与沉默演进</span>
              </div>

              <div class="sim-triggers">
                <span class="sim-triggers-label">模拟时间与异常变化：</span>
                ${triggers.map(([act, lbl]) => `<button type="button" class="btn sm" data-sim="${act}">${esc(lbl)}</button>`).join('')}
              </div>

              <div id="chat-mount" class="sim-chat-stream" role="log" aria-live="polite">
                ${renderChatStreamHtml(sc, store.chats[sc.id])}
              </div>

              <div id="xray-mount" class="xray-strip">
                ${renderXrayHtml(sc, st)}
              </div>
            </section>
          </div>

          <!-- 6 Research Questions -->
          <section class="panel-card" aria-label="场景六问拆解">
            <div class="panel-topbar">
              <div>
                <div class="panel-step-tag">DESIGN RESEARCH · 六问拆解</div>
                <h2>「${esc(sc.title)}」现实逻辑、信息减法与长期演进</h2>
              </div>
            </div>
            <div class="res-grid">
              ${sc.q6.map(([q, a]) => `
                <div class="res-item">
                  <div class="res-q">${esc(q)}</div>
                  <div class="res-a">${esc(a)}</div>
                </div>
              `).join('')}
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function renderMatrixMode() {
    return `
      <div class="mat-summary-cards">
        <div class="mat-stat-card">
          <small style="color:var(--ink-muted)">总库构成</small>
          <div class="mat-stat-num">462 + 9</div>
          <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px">462 条用户生活需求 + 9 条系统后台自检（不放入新建入口）。</p>
        </div>
        <div class="mat-stat-card">
          <small style="color:var(--ink-muted)">定性代表母型</small>
          <div class="mat-stat-num">19 <span style="font-size:13px;font-weight:500">项</span></div>
          <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px">含「换床单」10秒效率对照组、「找空闲时间」、「财务简报」与「多字段测量」。</p>
        </div>
        <div class="mat-stat-card">
          <small style="color:var(--ink-muted)">关键结构分离</small>
          <div class="mat-stat-num">1× vs 1000×</div>
          <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px">初次配置页与日常高频运行组件（旋钮/凭条/书签/速记）彻底拆开设计。</p>
        </div>
        <div class="mat-stat-card">
          <small style="color:var(--ink-muted)">覆盖率口径声明</small>
          <div class="mat-stat-num" style="font-size:20px;line-height:1.4">定性探索阶段</div>
          <p style="font-size:12px;color:var(--ink-secondary);margin-top:4px">场景间存在复合机制交叠；在逐条映射与配置验收完成前，不宣称未经实测的覆盖率数字。</p>
        </div>
      </div>

      <div class="mat-table-wrap">
        <h2 style="font-family:var(--font-serif);font-size:20px;margin-bottom:10px">19 个代表性场景：「02 初次配置」与「03 日常运行组件」分离对照表</h2>
        <table class="mat-table">
          <thead>
            <tr>
              <th>#</th>
              <th>场景</th>
              <th>02 初次配置（1 次）</th>
              <th>03 日常高频运行组件（1000 次）/ 04 维护</th>
              <th>引擎状态</th>
              <th>进入</th>
            </tr>
          </thead>
          <tbody>
            ${window.LAB_SCENARIOS.map((s) => `
              <tr>
                <td class="mono"><b>${s.num}</b><br><small style="color:var(--ink-muted)">${esc(s.ls)}</small></td>
                <td><strong>${esc(s.title)}</strong><br><small style="color:var(--ink-muted)">${esc(s.decision)}</small></td>
                <td>${esc(s.setupRole)}</td>
                <td><strong>${esc(s.dailyRole)}</strong></td>
                <td><span class="lab-pill-badge ${s.engineReady ? 'olive' : 'amber'}">${s.engineReady ? '核心就绪' : '含探索扩展'}</span></td>
                <td><button type="button" class="btn sm soft" data-jump-sc="${s.id}">体验 ↗</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderSystemMode() {
    const activeItem = window.LAB_SYSTEM_MAINTENANCE.find((x) => x.ls === store.activeSysDemo) || window.LAB_SYSTEM_MAINTENANCE[0];
    const demoCards = {
      'LS-425': {
        role: '管家 · 按事务性质三级分层处理沉默（绝不一刀切挂起！）',
        text: '• 【A级重要义务 · 招行信用卡还款】连续未回应 → 绝不静默消失！未结旧账常驻顶部待核实，下月新账期照常提醒。\n• 【B级弹性维护 · 更换床单】连续3轮未回应 → 保持规则有效，温和附问「要不要把14天调宽到21天？」\n• 【C级柔性偶遇 · 灵感召回/联系妈妈】未回应 → 自然冷却翻篇，零积压红点。'
      },
      'LS-424': { role: '管家 · 半年度委托盘点', text: '半年到了，这是你目前启用中的主动规则摘要清单。系统不会自动替你关停任何一项，不再需要的可手动归档。' },
      'LS-426': { role: '妈妈 · 暂停到期轻询', text: '你手动设置的「暂停联系提醒一个月」今天到期啦，要恢复周末傍晚轻拍还是继续暂停？' },
      'LS-427': { role: '管家 · 数据陈旧转待核（未知≠0）', text: '里程读数已超 90 天未更新，现标为「待核实（不作0km算）」，避免失真推算。' },
      'LS-428': { role: '管家 · 依赖异常原地挂起', text: '关联抽屉已归档，规则原地安全挂起待重指派，绝不擅自改投其他聊天。' },
      'LS-429': { role: '系统边界 · 通知能力诚实告知', text: '站内消息与角标可靠写入；系统级后台代理提醒受操作系统配额约束，不作虚假锁屏必达承诺。' },
      'LS-430': { role: '系统边界 · 局域网单权威端执行', text: '仅在手机主本执行一次规则调度，扫码电脑端同步只读回执，绝不双发。' },
      'LS-431': { role: '管家 · 旧备份恢复防洪峰', text: '从半年前备份恢复：错过的40余条普通日常提醒已静默归档免刷屏，2笔未结清账单与借物完整保留呈现！' },
      'LS-432': { role: '系统边界 · 同周期幂等去重', text: '保养的时间轨与里程轨先后达标，已按周期键合并为唯一一张保养工单，零重复事实。' }
    }[activeItem.ls];

    return `
      <div class="stage-header" style="margin-bottom:16px">
        <div>
          <h2 style="font-family:var(--font-serif);font-size:21px">系统自身维护 9 项（LS-424 ~ LS-432）与分层沉默准则</h2>
          <p class="stage-subtitle">这 9 项不出现在用户的「新建预设」列表里，而是作为系统底层守护运行。重点修正：长期无回应严格按事务性质分级，重要义务绝不静默消失。</p>
        </div>
      </div>

      <div class="stage-theater">
        <div class="sys-grid">
          ${window.LAB_SYSTEM_MAINTENANCE.map((m) => `
            <button type="button" class="sys-card" style="border-color:${m.ls === activeItem.ls ? 'var(--olive-trust)' : 'var(--rule-hairline)'};background:${m.ls === activeItem.ls ? 'var(--olive-soft)' : '#fff'}" data-sys-pick="${m.ls}">
              <span class="mono" style="font-size:11px;color:var(--olive-trust);font-weight:700">${m.ls} · ${m.p}</span>
              <strong style="font-size:13.5px">${esc(m.title)}</strong>
              <p style="font-size:12px;color:var(--ink-secondary)">${esc(m.desc)}</p>
            </button>
          `).join('')}
        </div>

        <section class="panel-card daily-card">
          <div class="panel-topbar">
            <div>
              <div class="panel-step-tag">${activeItem.ls} · 守护行为示意</div>
              <h2>${esc(activeItem.title)}</h2>
            </div>
            <span class="lab-pill-badge amber">原型探索协议</span>
          </div>
          <div class="sim-chat-stream" style="min-height:220px">
            <div class="chat-row">
              <div class="role-avatar">管</div>
              <div class="chat-bubble">
                <div class="bubble-kicker"><span>${esc(demoCards.role)}</span><span class="mono">${activeItem.ls}</span></div>
                <div style="white-space:pre-line">${esc(demoCards.text)}</div>
              </div>
            </div>
            <div class="chat-sys-note">核心保证：${esc(activeItem.action)}</div>
          </div>
        </section>
      </div>
    `;
  }

  function renderApp() {
    const root = document.getElementById('lab-root');
    document.querySelectorAll('[data-mode-tab]').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.dataset.modeTab === store.mode ? 'true' : 'false');
    });
    if (store.mode === 'lab') root.innerHTML = renderLabMode();
    else if (store.mode === 'matrix') root.innerHTML = renderMatrixMode();
    else root.innerHTML = renderSystemMode();
  }

  function refreshPanels(preserveInputs) {
    if (store.mode !== 'lab') { renderApp(); return; }
    const sc = currentScenario();
    const st = store.states[sc.id];
    if (!preserveInputs) {
      const sEl = document.getElementById('setup-mount');
      if (sEl) sEl.innerHTML = SETUP_ALL[sc.id](st);
      const dEl = document.getElementById('daily-mount');
      if (dEl) dEl.innerHTML = DAILY_ALL[sc.id](st);
    }
    const cEl = document.getElementById('contract-mount');
    if (cEl) cEl.innerHTML = renderContractHtml(sc, st);
    const chEl = document.getElementById('chat-mount');
    if (chEl) {
      chEl.innerHTML = renderChatStreamHtml(sc, store.chats[sc.id]);
      chEl.scrollTop = chEl.scrollHeight;
    }
    const xEl = document.getElementById('xray-mount');
    if (xEl) xEl.innerHTML = renderXrayHtml(sc, st);
    const clk = document.getElementById('clock-label');
    if (clk) clk.textContent = st.nowDate || '2026-12-07';
  }

  document.addEventListener('click', (ev) => {
    const modeBtn = ev.target.closest('[data-mode-tab]');
    if (modeBtn) { store.mode = modeBtn.dataset.modeTab; renderApp(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }

    const pickBtn = ev.target.closest('[data-pick-sc]');
    if (pickBtn) { store.currentId = pickBtn.dataset.pickSc; renderApp(); return; }

    const jumpBtn = ev.target.closest('[data-jump-sc]');
    if (jumpBtn) { store.currentId = jumpBtn.dataset.jumpSc; store.mode = 'lab'; renderApp(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }

    const sysBtn = ev.target.closest('[data-sys-pick]');
    if (sysBtn) { store.activeSysDemo = sysBtn.dataset.sysPick; renderApp(); return; }

    const resetBtn = ev.target.closest('[data-reset-sc]');
    if (resetBtn) {
      const id = resetBtn.dataset.resetSc;
      store.states[id] = INIT_ALL[id]();
      store.chats[id] = window.INIT_CHATS[id](store.states[id]);
      refreshPanels(false);
      return;
    }

    const simBtn = ev.target.closest('[data-sim]');
    if (simBtn) {
      const sc = currentScenario();
      window.HANDLE_SIM_ACTION(sc.id, simBtn.dataset.sim, store.states[sc.id], store.chats[sc.id], simBtn.dataset);
      refreshPanels(false);
      return;
    }

    const actEl = ev.target.closest('[data-act]');
    if (actEl) {
      const sc = currentScenario();
      const st = store.states[sc.id];
      const act = actEl.dataset.act;
      const val = actEl.dataset.val;

      switch (act) {
        case 'bs-days':
          st.intervalDays = Number(val);
          if (st.lastDoneDate) st.nextRemindDate = H.addDays(st.lastDoneDate, st.intervalDays);
          break;
        case 'bs-startmode':
          st.startMode = val;
          if (val === 'first_remind') st.nextRemindDate = st.firstRemindDate;
          else if (val === 'known_last') { st.lastDoneDate = st.lastDoneDate || '2026-11-28'; st.nextRemindDate = H.addDays(st.lastDoneDate, st.intervalDays); }
          else { st.lastDoneDate = null; st.nextRemindDate = null; }
          break;

        case 'clean-toggle': st.rooms[Number(val)].on = !st.rooms[Number(val)].on; break;
        case 'clean-days': { const [ri, d] = val.split(':').map(Number); st.rooms[ri].days = d; break; }
        case 'clean-boot': st.unknownStartMode = val; break;

        case 'shift-brush': st.activeBrush = val; break;
        case 'shift-paint': st.cycle[Number(val)] = st.activeBrush; break;
        case 'shift-anchor': st.anchorMode = val; break;
        case 'shift-swap-day':
          if (st.swaps[val]) delete st.swaps[val];
          else st.swaps[val] = st.activeBrush;
          break;

        case 'meds-dur': st.durationMode = val; break;
        case 'meds-toggle-slot': st.slots[Number(val)].on = !st.slots[Number(val)].on; break;
        case 'meds-check-daily': {
          const k = `${st.nowDate}|${val}`;
          st.records[k] = st.records[k] === 'confirmed' ? null : 'confirmed';
          break;
        }

        case 'fs-win': st.windowPref = val; break;
        case 'fs-min':
          st.minMinutes = Number(val);
          st.candidates.forEach((c) => { if (!c.conflict) c.ok = c.freeMin >= st.minMinutes; });
          break;
        case 'fs-avoid-shift': st.avoidShift = actEl.checked; break;
        case 'fs-avoid-appt': st.avoidAppt = actEl.checked; break;

        case 'laundry-cfg-preset':
          if (st.presets.filter((p) => p.enabled).length > 1 || !st.presets[Number(val)].enabled) {
            st.presets[Number(val)].enabled = !st.presets[Number(val)].enabled;
          }
          break;
        case 'laundry-toggle-trace': st.recordPrepTrace = actEl.checked; break;
        case 'laundry-quick-spin':
          st.activePresetId = val;
          st.phase = 'spinning';
          window.HANDLE_SIM_ACTION('laundry', 'laundry-started', st, store.chats.laundry);
          break;

        case 'car-spec':
          st.specPreset = val;
          if (val === 'synthetic') { st.intervalMonths = 12; st.intervalKm = 10000; }
          else if (val === 'mineral_ex') { st.intervalMonths = 6; st.intervalKm = 5000; }
          else { st.intervalMonths = 12; st.intervalKm = 20000; }
          break;
        case 'car-save-reading':
          st.knowCurrentKm = true;
          if (Number(st.currentKm) >= Number(st.lastKm) + Number(st.intervalKm)) st.openTicket = true;
          break;
        case 'car-toggle-unknown': st.knowCurrentKm = !st.knowCurrentKm; break;

        case 'cat-fidelity':
          st.fidelity = val;
          if (val === 'rough') { st.level = 10; st.threshold = 5; }
          else if (val === 'bag') { st.level = 1.5; st.threshold = 1; }
          else { st.level = 1.8; st.threshold = 0.5; }
          break;
        case 'cat-th': st.threshold = Number(val); break;

        case 'travel-cfg-on': st.items[Number(val)].on = actEl.checked; break;
        case 'travel-toggle-done': {
          const it = st.items.find((x) => x.id === val);
          if (it) it.doneAt = it.doneAt ? null : st.nowDate;
          break;
        }

        case 'fridge-every': st.inspectEveryDays = Number(val); break;
        case 'fridge-lead': st.warnLeadDays = Number(val); break;
        case 'fridge-honest-add':
          st.batches.unshift({
            id: 'B-0' + (st.nextSeq++),
            name: st.newBatchName || '新入篮物品',
            kind: st.newDateKind,
            date: st.newDateKind === 'unknown' ? null : st.newDateVal,
            status: 'active'
          });
          break;
        case 'fridge-eat': {
          const b = st.batches.find((x) => x.id === val);
          if (b) b.status = 'done';
          break;
        }

        case 'fin-src': st.sources[Number(val)].on = actEl.checked; break;
        case 'fin-win': st.windowDays = Number(val); break;

        case 'read-mode':
          st.progressMode = val;
          if (val === 'percent') { st.currentPos = 36; st.maxPos = 36; }
          else if (val === 'chapter') { st.currentPos = 8; st.maxPos = 8; }
          else if (val === 'pages_opt') { st.currentPos = 58; st.maxPos = 58; }
          break;

        case 'meas-rule': st.sameDayRule = val; break;
        case 'recall-room': st.rooms[Number(val)].allowed = !st.rooms[Number(val)].allowed; break;
        case 'recall-age': st.minAgeDays = Number(val); break;
        case 'mom-span': st.spanDays = Number(val); break;
        case 'lend-def-tone': st.defaultTone = val; break;
        case 'pc-rule': st.rules[Number(val)].inherit = actEl.checked; break;

        case 'away-confirm-handoff': st.handoffConfirmed = !st.handoffConfirmed; break;
        case 'away-cycle-lane': {
          const order = ['mute', 'handoff', 'allow'];
          const r = st.rules.find((x) => x.id === val);
          if (r) r.lane = order[(order.indexOf(r.lane) + 1) % 3];
          break;
        }
      }
      refreshPanels(false);
    }
  });

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'mobile-sc-select') { store.currentId = t.value; renderApp(); return; }

    const sc = currentScenario();
    const st = store.states[sc.id];

    if (t.dataset.bind) {
      st[t.dataset.bind] = t.value;
      if (sc.id === 'bedsheet' && t.dataset.bind === 'firstRemindDate') st.nextRemindDate = t.value;
      refreshPanels(true);
    } else if (t.dataset.num) {
      const n = Number(t.value);
      if (Number.isFinite(n) && n >= 0) {
        st[t.dataset.num] = n;
        if (sc.id === 'reading' && t.dataset.num === 'currentPos') st.maxPos = Math.max(st.maxPos, n);
        refreshPanels(true);
      }
    } else if (t.dataset.slotTime !== undefined) {
      st.slots[Number(t.dataset.slotTime)].time = t.value;
      refreshPanels(true);
    } else if (t.dataset.ccDue) {
      const cyc = st.cycles.find((c) => c.id === t.dataset.ccDue);
      if (cyc) { cyc.actualDue = t.value; cyc.dueVerified = true; }
      refreshPanels(true);
    } else if (t.dataset.range) {
      const key = t.dataset.range;
      st[key] = Number(t.value);
      const lbl = t.closest('.cc-slider-box')?.querySelector('b.mono');
      if (lbl) lbl.textContent = `${st[key]} 日`;
      refreshPanels(true);
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.dataset.bind || t.dataset.num || t.dataset.range || t.dataset.ccDue) {
      refreshPanels(false);
    }
  });

  renderApp();
})();
