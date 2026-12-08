/* 19 场景 · Stage 03/04 聊天互动流、长期演进触发器与底层单一事实透视 */
(function () {
  const H = window.LAB_HELPERS;
  const esc = H.esc;

  window.INIT_CHATS = {
    bedsheet: (s) => [
      { kind: 'stamp', text: `${s.nowDate} · 10秒完成建立（首次提醒定于 ${s.firstRemindDate}）` },
      { kind: 'bot', kicker: '女仆 · 极简完成后循环已就绪', text: `好嘞，${s.firstRemindDate} 第一次提醒你换床单；之后每次按你真正换好的那天往后推 ${s.intervalDays} 天。` }
    ],
    clean: (s) => [
      { kind: 'stamp', text: `${s.nowDate} · 全屋 ${s.rooms.filter((r) => r.on).length} 个区域已编排` },
      { kind: 'bot', kicker: '女仆 · 无历史区域已设首次提醒（无死锁）', text: `记不清上次日期的「阳台」已定于 ${s.defaultFirstDate} 发出第一次提醒，不会陷入“等你先想起来打扫才激活”的死锁，也没有编造假历史日期。` }
    ],
    cc: () => [
      { kind: 'stamp', text: '2027-02-10 · 2月短月出账参考日到达' },
      { kind: 'bot', kicker: '管家 · 请核实本期账单与银行实际还款日', text: '招行卡参考还款日为每月 30 日，本月是 2 月短月——各银行实际截止日可能为 02-28 或顺延至 03-01。我不会擅自替银行推算死线，请核对账单后在上方运行卡确认实际日期与金额。' }
    ],
    shift: (s) => [
      { kind: 'stamp', text: `${s.nowDate} · 母循环已建立` },
      { kind: 'bot', kicker: '秘书 · 排班与单日调班分离', text: `母循环「${s.cycle.map((c) => s.templates[c].name).join('-')}」已生效。12-10 已贴单日调休贴纸，仅跳过当天，后面的班次不变。` }
    ],
    meds: (s) => [
      { kind: 'stamp', text: `${s.nowDate} 08:30 · 晨间槽已确认` },
      { kind: 'bot', kicker: '妈妈 · 原样展示既定医嘱备忘', text: `「${s.medName}」（${s.prescribedDose}）晨间 08:30 格已确认。晚间 19:30 将独立提醒。` }
    ],
    freeslot: (s) => [
      { kind: 'stamp', text: `${s.nowDate} · 本周窗口扫描完成` },
      { kind: 'bot', kicker: '秘书 · 发现一整块无冲突空闲', text: `避开周二牙科预约和周三夜班后，周四晚 19:30–22:00 有连续 150 分钟空档（满足 ≥${s.minMinutes} 分钟），要留给「${s.activityName}」吗？` }
    ],
    laundry: () => [
      { kind: 'stamp', text: '日常就绪 · 点击上方常用档位旋钮即可开洗' },
      { kind: 'sys', text: '配置页只设常用档位；上方旋钮才是每天真正按下的高频运行组件。' }
    ],
    car: () => [
      { kind: 'stamp', text: '2026-12-07 · 双轨监测中（当前里程暂留空）' },
      { kind: 'bot', kicker: '管家 · 依车辆手册双轨守护', text: '当前总里程暂未填（记为待核实，绝不当作 0 km）。下次坐进驾驶座瞄一眼仪表盘，在上方填个数就行。' }
    ],
    catfood: () => [
      { kind: 'stamp', text: '2026-12-07 · 按「整袋数」监测中' },
      { kind: 'bot', kicker: '管家 · 在途与入库严格区分', text: '目前桶内 1.5 袋，剩 ≤1 袋时提醒补货。网上下单记在「在途」，快递拆箱才算入库。' }
    ],
    travel: (s) => [
      { kind: 'stamp', text: `${s.nowDate} · 距出发还有 8 天` },
      { kind: 'bot', kicker: '秘书 · 行前倒数清单', text: '「核对护照与签证页」已在 12-11 完成锁定。若点击改签推迟，仅未完成的 3 项自动顺延。' }
    ],
    fridge: () => [
      { kind: 'stamp', text: '2026-12-07 18:00 · 合并清点单（单卡不刷屏）' },
      { kind: 'bot', kicker: '管家 · 诚实区分包装保质期与自定检查日', text: '今日合并查看：\n• 【接近包装标注保质期】#B-01 明治鲜牛奶 (12-09)\n• 【到达个人自定查看日】#B-03 分装熟牛肉 (12-09 · 仅提醒查看，非食品安全结论)\n• 【未记日期·待核实】#B-04 散装木耳罐' }
    ],
    findigest: () => [
      { kind: 'stamp', text: '2026-12-08 周一早 · 未来30天财务简报投递' },
      { kind: 'bot', kicker: '管家 · 只读聚合报告（LC11）', text: '未来 30 天汇总已生成在上方卡片：招行卡已自动按扣除部分还款后的净额（¥9,800）计入，工行未出账单单独记为「1 笔金额待核实（≠0元）」，美元订阅独立分列。' }
    ],
    reading: (s) => [
      { kind: 'stamp', text: `${s.nowDate} · 伴读书签（总页数留空亦可用）` },
      { kind: 'bot', kicker: `秘书 · 《${s.bookTitle}》第 ${s.round} 遍`, text: `上次停在：“${s.checkpoint}” · 累计沉浸 ${s.totalMinutes} 分钟。随时切换百分比、章节或自由断点。` }
    ],
    measure: () => [
      { kind: 'stamp', text: '2026-12-07 · 成组血压记录' },
      { kind: 'bot', kicker: '妈妈 · 缺失不补0，手误可原位更正', text: '12-04 未测已诚实留空（不填0拉低均值）。发现 12-05 高压误输成了 218？点上方橙色按钮即可原位更正并重算7日均值。' }
    ],
    recall: () => [
      { kind: 'stamp', text: '2026-12-07 · 偶遇时刻（C级纯柔性，无未办负担）' },
      { kind: 'sys', text: '上方展示了今日偶遇的旧便签；私密日记已物理锁死排除。' }
    ],
    mom: (s) => [
      { kind: 'stamp', text: `${s.nowDate} 周日 19:30 · 距上次记录 15 天` },
      { kind: 'bot', kicker: '妈妈 · 轻声牵挂（非任务打卡）', text: `手帐里好像半个月没记和${s.person}的联系啦，最近微信或电话聊过吗？` }
    ],
    lend: () => [
      { kind: 'stamp', text: '借物簿运行中 · 上方可随时新建借物凭条' },
      { kind: 'bot', kicker: '管家 · 凭条与跟进偏好分离', text: '林澄借走的镜头与滤镜（2件）未约死日期，不会标任何“逾期”红字；分批收回1件时自动保留尾数继续跟进。' }
    ],
    pc: (s) => [
      { kind: 'stamp', text: '04 维护阶段 · 设备角色交接准备就绪' },
      { kind: 'bot', kicker: '管家 · 换机影响范围预览', text: `点击上方「执行一次性换机角色交接」后，勾选的规则将指向「${s.newName}」，旧机的 1,420h 时迹与未结屏幕售后留在旧机不动。` }
    ],
    away: () => [
      { kind: 'stamp', text: '离家临时覆盖层就绪（非快照回滚模型！）' },
      { kind: 'bot', kicker: '管家 · 验证旅途中改规则不被回滚', text: '请依次点击上方「① 旅途中主动改信用卡提前5天」与「② 返程解除覆盖」，验证返程只撤除临时静默遮罩，绝不撤销你在旅途中主动改好的规则！' }
    ]
  };

  window.SIM_TRIGGERS = {
    bedsheet: [
      ['sim-bs-remind', '⏭ 推进到首次提醒日 (12-12)'],
      ['sim-bs-silence', '🔕 模拟连续3轮未回应（B级弹性询问调疏）']
    ],
    clean: [
      ['sim-clean-firstfire', '⏭ 推进到 12-12（验证无记录阳台首次提醒触发！）']
    ],
    cc: [
      ['sim-cc-nextmonth', '⏭ 上期未结清，跨入3月新账期'],
      ['sim-cc-silence', '🚨 模拟连续3轮不回应（验证A级重要义务绝不静默消失！）']
    ],
    shift: [
      ['sim-shift-night', '🌙 推进到跨日夜班次日 06:30'],
      ['sim-shift-actual-wait', '⏱ 验证未按「实际收工」绝不偷用计划时间']
    ],
    meds: [
      ['sim-meds-eve', '🌆 推进到 19:30 晚间槽提醒'],
      ['sim-meds-miss', '⏭ 模拟漏点今晚跨入次日（验证严禁补服建议）']
    ],
    freeslot: [
      ['sim-fs-busyweek', '📅 模拟全周排满无 90m 空档（安静不添乱）']
    ],
    laundry: [
      ['sim-laundry-focus', '💻 等待中并行开启「写作专注计时」'],
      ['sim-laundry-finish', '🔔 推进到洗衣机停机询问'],
      ['sim-laundry-timeout', '⏳ 停机4小时不理（绝不自动标为已晾好）']
    ],
    car: [
      ['sim-car-kmhit', '🛣 补记表显 32,200 km（里程先达标开单）'],
      ['sim-car-bothhit', '⏱ 再推进到满12个月（验证同周期不发第2单）']
    ],
    catfood: [
      ['sim-cat-stale', '🕰 模拟 35 天未盘点（转待核实，绝不扣成负数）']
    ],
    travel: [
      ['sim-travel-cancel', '✕ 模拟行程取消（关未完提醒，留已办签证历史）']
    ],
    fridge: [
      ['sim-fridge-digest', '📋 触发下一轮合并清点单'],
      ['sim-fridge-empty', '🍃 清空临期与未知项后巡视（0条废话静默）']
    ],
    findigest: [
      ['sim-fin-settleicbc', '💳 模拟工行出账 ¥2,100（动态更新简报未知数）']
    ],
    reading: [
      ['sim-read-reread', '🔄 开启一年后的「第 2 遍重读」']
    ],
    measure: [
      ['sim-meas-twice', '✌ 模拟同日连测第二次（验证按末次/逐条切换）']
    ],
    recall: [
      ['sim-recall-empty', '🍃 模拟合格池全部进入冷却期（彻底沉默）']
    ],
    mom: [
      ['sim-mom-silence', '🔕 模拟未点回应（C级7天冷却，零愧疚感）']
    ],
    lend: [
      ['sim-lend-gentleask', '💬 推进 14 天触发私下轻问（无逾期红字）']
    ],
    pc: [
      ['sim-pc-oldrepair', '🔧 模拟旧电脑寄修屏幕收回结案（记回旧机）']
    ],
    away: [
      ['sim-away-mid', '🏝 模拟旅途中第5天（家务被遮罩拦截，账单穿透）']
    ]
  };

  window.BUILD_XRAY = function (id, s) {
    switch (id) {
      case 'bedsheet':
        return [
          ['配置操作步数', '2 次点击（<10 秒极简基准）'],
          ['上次完成事实', s.lastDoneDate || '无（用首次提醒日破冰，不编造）'],
          ['下次提醒日期', s.nextRemindDate || '待首次顺手完成'],
          ['沉默响应分级', 'B级弹性维护（不静默删，仅轻询调疏）']
        ];
      case 'clean':
        return [
          ['纳入管理空间', `${s.rooms.filter((r) => r.on).length} 间`],
          ['无历史房间启动', s.unknownStartMode === 'first_remind' ? `首次提醒 ${s.defaultFirstDate}` : '顺手打卡激活'],
          ['共享家务时迹', `${s.sharedTraceMinutes} 分钟（多区一次扫完零翻倍）`],
          ['死锁检查', '已破除（默认主动排首次提醒）']
        ];
      case 'cc': {
        const cur = s.cycles.find((c) => c.id === s.activeCycleId) || s.cycles[0];
        return [
          ['本期实际还款日', `${cur.actualDue} (${cur.dueVerified ? '已核实' : '待依账单核实'})`],
          ['本期应还 / 已还', `${cur.amount === null ? 'UNKNOWN(≠¥0)' : '¥' + cur.amount} / ¥${cur.paid}`],
          ['并存未结账期数', `${s.cycles.filter((c) => c.status !== 'settled').length} 期独立不覆盖`],
          ['沉默响应分级', 'A级刚性义务（未回应绝不静默消失！）']
        ];
      }
      case 'shift':
        return [
          ['母循环序列', s.cycle.join('-')],
          ['单日换班贴纸', `${Object.keys(s.swaps).length} 天（母循环完好）`],
          ['收工锚点事实', s.anchorMode === 'actual_off' ? (s.actualOffLogged ? '已录实际下班' : '未录（不拿计划点冒充）') : '按计划点'],
          ['跨午夜归属', '夜班 +1d 落次日清晨']
        ];
      case 'meds':
        return [
          ['既定医嘱记录', `${s.medName || '未填'} · ${s.prescribedDose ? '原样备忘' : '无'}`],
          ['系统剂量推断', 'FORBIDDEN（严禁算剂量/劝补服）'],
          ['今日晨间 / 晚间', `${s.records[s.nowDate + '|morn'] || '空白'} / ${s.records[s.nowDate + '|eve'] || '空白'}`],
          ['多槽位隔离', 'date + slotId 独立存证']
        ];
      case 'freeslot':
        return [
          ['目标最小整块时长', `≥ ${s.minMinutes} 分钟`],
          ['本机冲突排除', `${s.avoidShift ? '轮班 ' : ''}${s.avoidAppt ? '已记预约' : ''}`],
          ['本周命中机会', `${s.candidates.filter((c) => c.ok).length} 个无冲突窗口`],
          ['任务强制性', '纯机会提议，跳过零逾期']
        ];
      case 'laundry':
        return [
          ['配置态 vs 运行态', `${s.presets.filter((p) => p.enabled).length}个常用档 / 快捷旋钮`],
          ['当前滚筒状态', s.phase],
          ['个人主动时迹', `${s.personalTraceMin} 分钟（等待期不混入）`],
          ['专注计时器并行', s.focusTaskRunning ? '写作计时同步运行中' : '互不抢占']
        ];
      case 'car':
        return [
          ['手册配置间隔', `${s.intervalMonths}个月 或 +${s.intervalKm}km`],
          ['当前表显读数', s.knowCurrentKm ? `${s.currentKm} km` : 'UNKNOWN（待上车补记≠0）'],
          ['本周期开放工单', s.openTicket ? '1 张（双轨幂等单工单）' : '0 张'],
          ['累计保养轮次', `第 ${s.serviceCount} 轮（总里程不清零）`]
        ];
      case 'catfood':
        return [
          ['所选管理精度', s.fidelity],
          ['储粮桶确认余量', s.unknownNow ? 'UNKNOWN(陈旧待核)' : String(s.level)],
          ['快递在途未收货', `${s.inTransit}（严禁提前计入桶内！）`],
          ['防负数保护', '过期转待核，永不扣出负数']
        ];
      case 'travel':
        return [
          ['当前出发锚点', s.canceled ? '已取消' : s.departDate],
          ['已完成锁定项', `${s.items.filter((i) => i.doneAt).length} 项（改期不挪动）`],
          ['待跟随平移项', `${s.items.filter((i) => i.on && !i.doneAt).length} 项`],
          ['单一事实引用', '清单挂于原行程主体']
        ];
      case 'fridge': {
        const act = s.batches.filter((b) => b.status === 'active');
        return [
          ['包装标注保质期批', `${act.filter((b) => b.kind === 'printed').length} 批（同名独立ID）`],
          ['个人自定检查日批', `${act.filter((b) => b.kind === 'self_check').length} 批（非保质期结论）`],
          ['未记日期待核批', `${act.filter((b) => b.kind === 'unknown').length} 批（不当过期）`],
          ['单轮通知上限', '最多 1 张合并清点卡']
        ];
      }
      case 'findigest':
        return [
          ['汇总数据源数', `${s.sources.filter((x) => x.on).length} 项只读投影`],
          ['币种隔离策略', 'CNY / USD 严格分列不混加'],
          ['未知金额义务', `${s.sources.filter((x) => x.on && x.amt === null).length} 笔单列（≠0元）`],
          ['副作用检查', '0 新增付款事实、0 重复待办']
        ];
      case 'reading':
        return [
          ['书签计量模式', `${s.progressMode}（总页数:${s.totalPages || '留空未设'}）`],
          ['当前位置 / 最高位', `${s.currentPos} / Max ${s.maxPos}`],
          ['累计沉浸时迹', `${s.totalMinutes} 分钟（回读不倒扣）`],
          ['阅读轮次封存', `第 ${s.round} 遍（已封存 ${s.pastRounds.length} 遍）`]
        ];
      case 'measure':
        return [
          ['同组原子字段', '收缩压 + 舒张压 + 心率'],
          ['缺失未测日处理', '12-04 留空 NULL（严禁补 0）'],
          ['错录更正机制', `原位修订版本号 v${s.entries[2].rev}（非差量冲抵）`],
          ['同日多笔口径', s.sameDayRule === 'latest' ? '取同日末次' : '同日逐条均值']
        ];
      case 'recall':
        return [
          ['授权采样白名单', `${s.rooms.filter((r) => r.allowed && !r.locked).length} 个（日记锁死）`],
          ['生成待办数', '0（C级偶遇明信片）'],
          ['显式采纳梦想数', `${s.pool.filter((p) => p.adopted).length} 个`],
          ['空池行为', '宁缺毋滥，彻底沉默']
        ];
      case 'mom':
        return [
          ['最近有效联系日', s.lastValidContact],
          ['无记录语义', 'UNKNOWN（未知 ≠ 未联系）'],
          ['完成率统计', 'FORBIDDEN（反绩效红线）'],
          ['沉默保护', 'C级冷却限频，不连催']
        ];
      case 'lend':
        return [
          ['默认分寸偏好', s.defaultTone],
          ['开放借物凭条数', `${s.slips.filter((x) => x.open).length} 张`],
          ['逾期红字标签', '无（未约期绝不标逾期）'],
          ['分批归还支持', '收回部分自动留尾数']
        ];
      case 'pc':
        return [
          ['生命周期阶段', '04 维护态 · 一次性交接'],
          ['当前主力电脑指向', s.transferred ? s.newName : s.oldName],
          ['旧机历史与售后', '1,420h 时迹 + 屏幕寄修留原机'],
          ['新机继承规则数', `${s.rules.filter((r) => r.inherit).length} 条`]
        ];
      case 'away':
        return [
          ['覆盖层状态', s.active ? '临时覆盖生效中' : '已解除临时覆盖'],
          ['旅途中主动改规则', s.midTripUserEditedRule ? `信用卡已改为提前 ${s.ccAdvanceDays} 天（永久保留！）` : '尚未修改'],
          ['返程恢复机制', '仅撤除临时遮罩，绝不回滚快照！'],
          ['压制家务补发数', '0 条（错过的倒垃圾翻篇不刷屏）']
        ];
      default:
        return [];
    }
  };

  window.HANDLE_SIM_ACTION = function (scenId, act, state, chatLog, dataset = {}) {
    const bot = (kicker, text) => chatLog.push({ kind: 'bot', kicker, text });
    const user = (text) => chatLog.push({ kind: 'user', text });
    const sys = (text) => chatLog.push({ kind: 'sys', text });
    const stamp = (text) => chatLog.push({ kind: 'stamp', text });

    switch (act) {
      /* 01 BEDSHEET */
      case 'sim-bs-remind':
        state.nowDate = state.firstRemindDate;
        stamp(`${state.nowDate} · 首次提醒到达`);
        bot('女仆 · 换床单提醒', '到你设定的周六啦，今天有空换一下床单吗？换好点上方「今天刚换好」即可起算下一轮 14 天。');
        break;
      case 'sim-bs-today':
        state.prevSnapshot = { last: state.lastDoneDate, next: state.nextRemindDate, min: state.myTraceMin };
        state.lastDoneDate = state.nowDate;
        state.nextRemindDate = H.addDays(state.nowDate, state.intervalDays);
        state.myTraceMin += 10;
        user('刚把床单换好啦！');
        bot('女仆 · 已按今天重算下次', `干净舒服！已记录 ${state.nowDate} 完成，下一次将在 ${state.nextRemindDate}（+${state.intervalDays}天）提醒。`);
        break;
      case 'sim-bs-yesterday': {
        state.prevSnapshot = { last: state.lastDoneDate, next: state.nextRemindDate, min: state.myTraceMin };
        const yest = H.addDays(state.nowDate, -1);
        state.lastDoneDate = yest;
        state.nextRemindDate = H.addDays(yest, state.intervalDays);
        user(`其实是昨天（${yest}）换的，刚补记一下`);
        bot('女仆 · 已按真实发生日重算', `已按昨天实际更换日 ${yest} 起算，下次提醒定在 ${state.nextRemindDate}！`);
        break;
      }
      case 'sim-bs-family':
        state.prevSnapshot = { last: state.lastDoneDate, next: state.nextRemindDate, min: state.myTraceMin };
        state.lastDoneDate = state.nowDate;
        state.nextRemindDate = H.addDays(state.nowDate, state.intervalDays);
        user('家里人今天换过了');
        bot('女仆 · 周期已更新（个人时迹 +0m）', `下次换床单已推至 ${state.nextRemindDate}，且未计入你的个人家务时长。`);
        break;
      case 'sim-bs-undo':
        if (state.prevSnapshot) {
          state.lastDoneDate = state.prevSnapshot.last;
          state.nextRemindDate = state.prevSnapshot.next;
          state.myTraceMin = state.prevSnapshot.min;
          state.prevSnapshot = null;
          sys('已撤回刚才的完成确认，恢复原提醒排期，不残留脏数据。');
        }
        break;
      case 'sim-bs-silence':
        stamp('连续 3 轮未回应 · B级弹性维护策略');
        bot('女仆 · 温和询问（绝不擅自删除规则）', '换床单提醒好几次没顾上点啦，规则仍正常保留——最近比较忙吗？要不要把间隔从 14 天调宽到 21 天？');
        break;

      /* 02 CLEAN */
      case 'sim-clean-firstfire':
        state.nowDate = state.defaultFirstDate;
        stamp(`${state.nowDate} · 无历史记录的「阳台」首次提醒准时触发`);
        bot('女仆 · 破除遗忘死锁验证', `「阳台纱窗地漏」虽然之前没记过上次打扫日期，但按你指定的首次提醒日（${state.nowDate}）今天准时叫你啦！打扫完点上方打卡即进入每 30 天循环。`);
        break;
      case 'sim-clean-room': {
        const rm = state.rooms.find((r) => r.id === dataset.room);
        if (rm) {
          rm.lastDone = state.nowDate;
          user(`刚把「${rm.name}」打扫干净了`);
          bot('女仆 · 单区周期已更新', `「${rm.name}」下次将在 ${H.addDays(state.nowDate, rm.days)} 提醒。`);
        }
        break;
      }
      case 'sim-clean-me':
        state.rooms[0].lastDone = state.nowDate;
        state.rooms[1].lastDone = state.nowDate;
        state.sharedTraceMinutes += 25;
        user('花 25 分钟把厨房和卫生间一起刷干净了');
        bot('女仆 · 多空间共享同一条时迹', '厨房和卫生间均已从今天重算下轮，且共用同一条 25 分钟家务时迹（绝不重复记成 50 分钟！）。');
        break;

      /* 03 CC */
      case 'sim-cc-fixdue-mar1': {
        const c = state.cycles.find((x) => x.id === state.activeCycleId);
        c.actualDue = '2027-03-01';
        c.dueVerified = true;
        user('刚看了招行账单，今年2月这期银行实际顺延到了 03-01 还款');
        bot('管家 · 已按真实银行账单修正本期截止日', '已将 2027-02 账期的实际最后还款日核实修正为 2027-03-01（不擅自臆测，亦不影响其他月份）。');
        break;
      }
      case 'sim-cc-setamt': {
        const c = state.cycles.find((x) => x.id === state.activeCycleId);
        c.amount = 4280;
        user('本期账单总额是 ¥4,280');
        bot('管家 · 本期金额已录入', `已记录应还 ¥4,280（当前待还 ¥${4280 - c.paid}，截止日 ${c.actualDue}）。`);
        break;
      }
      case 'sim-cc-part': {
        const c = state.cycles.find((x) => x.id === state.activeCycleId);
        if (c.amount === null) c.amount = 4280;
        c.paid = Math.min(c.amount, c.paid + 1500);
        user('先分笔还了 ¥1,500');
        bot('管家 · 分笔冲抵已记录', `本期已还 ¥${c.paid}，尚余 ¥${c.amount - c.paid} 待还（1月旧账期未结尾款仍独立保留，互不冲混）。`);
        break;
      }
      case 'sim-cc-full': {
        const c = state.cycles.find((x) => x.id === state.activeCycleId);
        if (c.amount === null) c.amount = 4280;
        c.paid = c.amount;
        c.status = 'settled';
        user('本期全部还清了！');
        bot('管家 · 本期结清', `✓ ${c.label}已结清！`);
        break;
      }
      case 'sim-cc-nextmonth':
        state.nowDate = '2027-03-10';
        if (!state.cycles.some((x) => x.id === '2027-03')) {
          state.cycles.push({ id: '2027-03', label: '2027年3月账期', actualDue: '2027-03-30', dueVerified: true, amount: null, paid: 0, status: 'open' });
        }
        state.activeCycleId = '2027-03';
        stamp('2027-03-10 · 跨入3月新账期');
        bot('管家 · 往期未结与新账期独立并存', '3月新账期已开启；此前未还清的旧账期原样保留在待处理账本中，绝不被新账单覆盖！');
        break;
      case 'sim-cc-silence':
        state.unansweredRounds += 3;
        stamp('连续 3 轮未点击回应 · A级重要财务义务策略验证');
        bot('管家 · 重要义务绝不静默消失！', '【分层沉默保护】信用卡还款属 A 级刚性财务义务：即便前几次提醒你忙着没点回应，我也绝不会擅自把还款规则静默挂起或停用！未结账期会一直醒目保留在待核实栏，下月新账期也将照常提醒。');
        break;

      /* 04 SHIFT */
      case 'sim-shift-clockout':
        state.actualOffLogged = true;
        user('交接完班，现在刚实际下班！');
        bot('秘书 · 已记录真实下班锚点', '收到，30 分钟后提醒你顺路取干洗衣服。');
        break;
      case 'sim-shift-night':
        stamp('次日清晨 06:30 · 跨午夜夜班结束');
        bot('秘书 · 夜班收工关怀', '昨晚 22:00 的夜班跨日结束啦，早点回家拉窗帘休息，白天琐事已避让。');
        break;
      case 'sim-shift-actual-wait':
        state.anchorMode = 'actual_off';
        state.actualOffLogged = false;
        sys('LC15 诚实边界：当前设为「按实际收工提醒」，排班表时间虽过但你未点收工，系统绝不拿计划下班时间假冒收工事实！');
        break;

      /* 05 MEDS */
      case 'sim-meds-eve':
        stamp(`${state.nowDate} 19:30 · 晚间槽提醒`);
        bot('妈妈 · 晚间服药时段', `到了 19:30 晚间槽：${state.medName}（你记录的既定备忘：${state.prescribedDose}）。服完点上方药格即可。`);
        break;
      case 'sim-meds-miss': {
        const prev = state.nowDate;
        state.nowDate = H.addDays(prev, 1);
        stamp(`${state.nowDate} 08:30 · 跨入次日`);
        sys(`医疗边界验证：昨晚 ${prev} 晚间槽未确认，记录诚实保留为空白（未记录），系统严格禁止推送任何“漏服请补吃/加倍”或擅自改剂量的医疗决策建议！`);
        break;
      }

      /* 06 FREESLOT */
      case 'sim-fs-take':
        user(`把周四晚这段 150 分钟空档留给「${state.activityName}」！`);
        bot('秘书 · 空档已留好', '好呀，周四晚 19:30 轻声叫你开启专注计时。要是到时累了想休息也随时跳过，不算违约。');
        break;
      case 'sim-fs-busyweek':
        stamp('下周排班与预约扫描 · 无 ≥90m 空档');
        sys('克制原则：检测到下周晚间均有排班或预约冲突，凑不出 90 分钟整块时间——本周安静不发打扰提议！');
        break;

      /* 07 LAUNDRY */
      case 'laundry-started': {
        const p = state.presets.find((x) => x.id === state.activePresetId) || state.presets[0];
        stamp(`已启动「${p.name} · ${p.min}分钟」`);
        bot('女仆 · 滚筒被动等待中', `洗衣机开始转啦（预计 ${p.min} 分钟），不占用你的个人专注计时器。`);
        break;
      }
      case 'sim-laundry-focus':
        state.phase = 'spinning';
        state.focusTaskRunning = true;
        sys('并行验证：已同步开启「想做 → 阅读专注计时」，洗衣被动等待与个人主动时迹互不冲突！');
        break;
      case 'sim-laundry-finish':
        state.phase = 'waiting_confirm';
        stamp('预计时间到 · 停机询问（不自动完结）');
        bot('女仆 · 衣服晾好了吗？', '洗衣机差不多停了，请在上方运行组件点「我刚晾好了」或「家人晾好了」。');
        break;
      case 'sim-laundry-me':
        state.phase = 'done';
        state.performer = '我本人';
        if (state.recordPrepTrace) state.personalTraceMin += 5;
        user('我刚拿出来晾好啦');
        bot('女仆 · 已收尾', `本桶洗衣完结${state.recordPrepTrace ? '（已记 5m 主动家务时迹，机器等待未混入）' : ''}。`);
        break;
      case 'sim-laundry-helper':
        state.phase = 'done';
        state.performer = '家人代劳';
        user('家人顺手帮我晾了');
        bot('女仆 · 职责分离确认', '本桶已结案，且因家人代劳，个人家务时迹 +0 分钟。');
        break;
      case 'sim-laundry-timeout':
        state.phase = 'waiting_confirm';
        sys('超时 4 小时无人回应：系统绝不因为倒计时走完就假装衣服已晾好！保持待取出核实态且不再连环响铃。');
        break;

      /* 08 CAR */
      case 'sim-car-kmhit':
        state.knowCurrentKm = true;
        state.currentKm = Number(state.lastKm) + Number(state.intervalKm) + 200;
        state.openTicket = true;
        stamp(`录入表显 ${state.currentKm.toLocaleString()} km · 里程轨达标`);
        bot('管家 · 生成唯一保养单', `距上次保养已行驶 ${(state.currentKm - state.lastKm).toLocaleString()} km，达到您按手册设定的里程间隔，已开立本轮唯一保养单。`);
        break;
      case 'sim-car-bothhit':
        if (state.openTicket) {
          sys('同周期幂等验证（LC07）：时间轨随后也满期了，但本轮保养单已存在，绝不重复开第二张工单！');
        } else {
          state.openTicket = true;
          bot('管家 · 时间轨满期达标', '距上次保养已满设定月数，已开立保养待办单。');
        }
        break;
      case 'sim-car-done': {
        const km = Math.max(Number(state.currentKm) || 0, Number(state.lastKm) + Number(state.intervalKm));
        state.lastDate = state.nowDate;
        state.lastKm = km;
        state.currentKm = km;
        state.knowCurrentKm = true;
        state.openTicket = false;
        state.serviceCount += 1;
        user(`保养做完了，完工表显 ${km.toLocaleString()} km`);
        bot('管家 · 新双轨基线已建立', `总里程保留为 ${km.toLocaleString()} km（不清零），下轮将在 +${state.intervalMonths}个月 或 ${(km + Number(state.intervalKm)).toLocaleString()} km 时提醒。`);
        break;
      }

      /* 09 CATFOOD */
      case 'sim-cat-low':
        state.unknownNow = false;
        state.level = state.threshold;
        bot('管家 · 达到补货阈值', `口粮目前剩 ${state.level}，记得网购补货哦。`);
        break;
      case 'sim-cat-order':
        state.inTransit += 2;
        user('刚网上下单买了 2 单位');
        bot('管家 · 已记入在途（粮桶余量不变！）', `在途 +2，快递路上我不再催买；但桶内现有余量仍为 ${state.level}，等拆箱收货再点入库。`);
        break;
      case 'sim-cat-receive': {
        const add = state.inTransit > 0 ? state.inTransit : 2;
        state.inTransit = 0;
        state.unknownNow = false;
        state.level = Math.round((Number(state.level) + add) * 10) / 10;
        state.freshnessDaysLeft = 30;
        user(`快递拆箱入库 +${add}`);
        bot('管家 · 入库完成', `储粮桶水位已更新为 ${state.level}！`);
        break;
      }
      case 'sim-cat-stale':
        state.unknownNow = true;
        state.freshnessDaysLeft = 0;
        sys('35天未盘点：自动转为「待核实（UNKNOWN）」，绝不按估算消耗扣成负数！');
        break;

      /* 10 TRAVEL */
      case 'sim-travel-delay':
        state.departDate = H.addDays(state.departDate, 5);
        stamp(`改签推迟 · 新出发日 ${state.departDate}`);
        bot('秘书 · 弹性平移完成', `未完成的准备项提醒已同步顺延至新出发日前；12-11 已打勾的「核对护照签证」锁死在原完成日不动！`);
        break;
      case 'sim-travel-cancel':
        state.canceled = true;
        sys('行程已取消：未到期提醒全部关闭，已完成签证记录作为真实历史保留。');
        break;

      /* 11 FRIDGE */
      case 'sim-fridge-digest':
        stamp('合并巡检日到达');
        bot('管家 · 单卡合并清点（声明边界）', '已按您录入的「包装标注日」与「个人自定查看日」合并列示上方批次。提醒：自定查看日仅作检查提示，不代表保质期或可安全食用结论，请以实物状态为准。');
        break;
      case 'sim-fridge-empty':
        state.batches.forEach((b) => { if (!b.date || b.date <= '2026-12-10') b.status = 'done'; });
        sys('空集静默验证：当前篮内仅剩远未到期的 #B-02，无临期或未知批次，今日巡视 0 消息打扰！');
        break;

      /* 12 FINDIGEST */
      case 'sim-fin-settleicbc': {
        const icbc = state.sources.find((x) => x.id === 's_cc2');
        if (icbc) icbc.amt = 2100;
        user('工行12月账单出来了，是 ¥2,100');
        bot('管家 · 简报投影已实时同步', '工行账单录入后，上方只读简报中「未知金额笔数」已归零，CNY 待付净额自动更新为 ¥30,500，无需在简报里重复记第二遍账。');
        break;
      }

      /* 13 READING */
      case 'sim-read-forward':
        if (state.progressMode !== 'free_note') state.currentPos = Number(state.currentPos) + 15;
        state.maxPos = Math.max(state.maxPos, Number(state.currentPos) || 0);
        state.totalMinutes += 25;
        user('安静读了 25 分钟，往前推进了书签');
        bot('秘书 · 书签已挪动', `累计沉浸已达 ${state.totalMinutes} 分钟（无需总页数亦可顺畅记录）。`);
        break;
      case 'sim-read-back':
        if (state.progressMode !== 'free_note') state.currentPos = Math.max(1, Number(state.currentPos) - 12);
        state.totalMinutes += 20;
        user('往回翻看前文细品了 20 分钟');
        bot('秘书 · 回读包容', `累计沉浸时长 +20 分钟（共 ${state.totalMinutes} 分钟），历史最高位置保留为 ${state.maxPos}，绝不倒扣！`);
        break;
      case 'sim-read-confirm-finish':
        state.finished = true;
        user(`合上书页，第 ${state.round} 遍读完啦！`);
        bot('秘书 · 本轮阅读封存', `已记录读完《${state.bookTitle}》第 ${state.round} 遍！`);
        break;
      case 'sim-read-reread':
        state.pastRounds.push({ round: state.round, minutes: state.totalMinutes });
        state.round += 1;
        state.currentPos = 1;
        state.maxPos = 1;
        state.totalMinutes = 0;
        state.finished = false;
        stamp(`开启第 ${state.round} 遍重读`);
        bot('秘书 · 新轮次独立开启', `第 1 遍的时迹与断点已完整封存，现在开始全新的第 ${state.round} 遍书签。`);
        break;

      /* 14 MEASURE */
      case 'sim-meas-add':
        state.entries.push({ id: 'M-' + (state.entries.length + 1), date: '12-07', sys: state.draftSys, dia: state.draftDia, hr: state.draftHr, rev: 1 });
        user(`记录今日晨起：${state.draftSys}/${state.draftDia} mmHg，心率 ${state.draftHr}`);
        bot('妈妈 · 成组读数已保存', '三项关联读数已作为同一次观测原子写入，7日滚动均值已同步更新。');
        break;
      case 'sim-meas-fix': {
        const bad = state.entries.find((e) => e.id === 'M-3');
        if (bad) { bad.sys = 118; bad.rev = 2; bad.typoHint = false; }
        user('把 12-05 手抖输错的高压 218 原位更正为 118');
        bot('妈妈 · 原位修订生效（LC19）', '已将 12-05 记录修订为 118/80 mmHg (v2)，保留原始录入审计，不做“-100差量”错误冲抵，近7日均值已回归真实正常值！');
        break;
      }
      case 'sim-meas-twice':
        state.entries.push({ id: 'M-9', date: '12-06', sys: 114, dia: 74, hr: 66, rev: 1 });
        sys(`已录入 12-06 同日第二次测量 (114/74)：当前按「${state.sameDayRule === 'latest' ? '同日末次' : '逐条全部'}」口径自动重算窗口统计。`);
        break;

      /* 15 RECALL */
      case 'sim-recall-adopt':
        state.pool[0].adopted = true;
        user('把这张旧灵感采纳进「想做」梦想！');
        bot('秘书 · 已创建梦想', '已显式生成新梦想，原便签进入 90 天冷却。');
        break;
      case 'sim-recall-keep':
        sys('已合上便签：零待办、零角标，90天内不再重复翻出。');
        break;
      case 'sim-recall-empty':
        sys('空池静默验证：合格旧笔记均在冷却期且私密日记禁止读取，本轮保持彻底安静。');
        break;

      /* 16 MOM */
      case 'sim-mom-call':
        state.lastValidContact = state.nowDate;
        state.lastContactKind = '电话聊家常 20 分钟';
        user('刚给妈妈打了电话！');
        bot('妈妈 · 温暖留痕', `已记在 ${state.nowDate}。`);
        break;
      case 'sim-mom-backfill':
        state.lastValidContact = '2026-12-04';
        state.lastContactKind = '微信语音通话';
        user('其实周五微信聊过了，补记一下');
        bot('妈妈 · 免审问补记完成', '好呀，已补记在 12-04，下次从 12-04 起温和计算牵挂跨度。');
        break;
      case 'sim-mom-missed':
        user('刚打过去没接通');
        bot('妈妈 · 如实区分（未接通 ≠ 已联系）', `记下拨过未接通啦，最近有效联系仍保留为 ${state.lastValidContact}，我先冷却 ${state.cooldownDays} 天再看。`);
        break;
      case 'sim-mom-silence':
        sys('C级柔性关怀：未点击回应自动进入 7 天冷却，绝不连催，零完成率统计。');
        break;

      /* 17 LEND */
      case 'sim-lend-create':
        state.slips.unshift({
          id: 'L-0' + (state.slips.length + 1),
          item: state.draftItem || '借出物品',
          qty: Number(state.draftQty) || 1,
          returned: 0,
          person: state.draftPerson || '朋友',
          date: state.nowDate,
          tone: state.defaultTone,
          open: true
        });
        user(`新建借物凭条：把「${state.draftItem}」×${state.draftQty} 借给了${state.draftPerson}`);
        bot('管家 · 借物凭条已入账', `已套用你的默认偏好（${state.defaultTone === 'memo' ? '仅留底不催' : '温和私下询问，绝不标逾期'}）独立建单。`);
        break;
      case 'sim-lend-partial': {
        const sl = state.slips.find((x) => x.id === (dataset.slip || 'L-01')) || state.slips[0];
        if (sl && sl.returned < sl.qty) {
          sl.returned += 1;
          if (sl.returned >= sl.qty) sl.open = false;
          user(`${sl.person}先还了 1 件`);
          bot('管家 · 分批核销', sl.open ? `已记收回 1 件，尚余 ${sl.qty - sl.returned} 件未还，凭条保持开放。` : '全部件数已收回结案！');
        }
        break;
      }
      case 'sim-lend-all': {
        const sl = state.slips.find((x) => x.id === (dataset.slip || 'L-01')) || state.slips[0];
        if (sl) {
          sl.returned = sl.qty;
          sl.open = false;
          user(`${sl.person}把「${sl.item}」全部还清啦`);
          bot('管家 · 凭条结案', '已全部核销归档，停止后续跟进。');
        }
        break;
      }
      case 'sim-lend-gentleask':
        bot('管家 · 私下温和询问（无逾期红标）', '林澄借走的器材最近还在用吗？问过了还在用就点顺延，不伤朋友和气。');
        break;

      /* 18 PC */
      case 'sim-pc-apply':
        state.transferred = true;
        user(`确认将主力电脑角色切换至「${state.newName}」`);
        bot('管家 · 一次性角色交接完成（LC17）', `「主力电脑」现已指向「${state.newName}」，继承的 ${state.rules.filter((r) => r.inherit).length} 条规则从今日起按新机计周期；旧机的历史时迹与未结售后原封不动留在旧机。`);
        break;
      case 'sim-pc-oldrepair':
        bot('管家 · 旧机遗留售后独立结案（LC20）', `「${state.oldName}」寄修屏幕已收回结案，费用 ¥680 准确记在旧机实体下，未污染新电脑档案！`);
        break;

      /* 19 AWAY */
      case 'sim-away-mid':
        state.active = true;
        stamp('2026-12-12 · 旅途中');
        sys('临时覆盖层生效中：倒垃圾与清洁已被临时遮罩压制；信用卡账单照常刚性穿透。');
        break;
      case 'sim-away-midedit':
        state.active = true;
        state.midTripUserEditedRule = true;
        state.ccAdvanceDays = 5;
        user('（人在旅途中）我刚主动把招行卡的还款提醒从提前3天改成了提前5天！');
        bot('管家 · 旅途主动修改已直接写入底层规则', '已将招行卡规则修改为「提前 5 天提醒」。请接着点「② 返程解除覆盖」，验证返程绝不会用旧快照把这项修改冲掉！');
        break;
      case 'sim-away-return':
        state.active = false;
        state.nowDate = state.untilDate;
        stamp(`${state.untilDate} · 返程解除离家临时覆盖`);
        bot('管家 · 仅解除临时覆盖（绝不回滚旅途修改！）', `欢迎回家！\n1. 离家临时覆盖已解除，期间错过的日常倒垃圾与清洁翻篇不补发刷屏\n2. ${state.midTripUserEditedRule ? '★ 旅途中你主动改为「提前 5 天」的招行卡设置 100% 完好保留，绝未被快照覆盖回滚！' : '底层规则如常运行'}\n3. 记得从${state.handoffPerson}处接回猫咪日常照护哦。`);
        break;
    }
  };
})();
