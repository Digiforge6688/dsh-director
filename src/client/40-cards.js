    /* ── native tool cards (keyed by wire name) ────────────────────── */
    function metaOf(block) {
      if (!block || !block.meta || typeof block.meta !== 'object') return null;
      return block.meta;
    }
    function argOf(block, name) {
      try { return block && block.args ? block.args.value(name) : undefined; } catch (e) { return undefined; }
    }
    function resultText(block, max) {
      if (!block || !Array.isArray(block.content)) return '';
      var out = [];
      for (var i = 0; i < block.content.length; i += 1) {
        var item = block.content[i];
        if (item && item.type === 'text') out.push(String(item.text || ''));
      }
      return textOf(out.join('\n').trim(), max || 600);
    }
    function phaseCard(t, block, title, children, opts) {
      var phase = (block && block.phase) || (block && block.kind === 'tool-result' ? 'result' : 'result');
      if (phase === 'preparing') {
        return h(Card, { title: title, kind: 'zipx-pending' }, h('div', { style: S.muted }, t('card.preparing')));
      }
      if (phase === 'start') {
        return h(Card, { title: title, kind: 'zipx-running' }, h('div', { style: S.muted }, t('card.running')));
      }
      if (block && block.isError) {
        var why = resultText(block, 600) || (block.error && (block.error.reason || block.error.code)) || t('status.fail');
        return h(Card, { title: title, kind: 'zipx-error' }, h(ErrLine, null, why));
      }
      return h(Card, Object.assign({ title: title, kind: opts && opts.kind }, opts || {}), children);
    }

    /* ── 六类卡的公共零件（R4 §6.3） ──────────────────────────────── */
    var CATEGORY = {
      project: function (t) { return t('card.category.project'); },
      trail: function (t) { return t('card.category.trail'); },
      artifact: function (t) { return t('card.category.artifact'); },
      decision: function (t) { return t('card.category.decision'); },
      failure: function (t) { return t('card.category.failure'); },
    };
    var CATEGORY_COLOR = {
      trail: 'var(--dsw-alias-state-done-primary, light-dark(#7c3aed, #b9a4ff))',
      decision: 'var(--dsw-alias-state-warn-primary, light-dark(#8a5c00, #f0b024))',
      failure: 'var(--dsw-alias-state-error-primary, light-dark(#b42318, #ff6b64))',
    };
    /** 每步事实：章 / 场 / 镜 / 帧 / 条 / 秒（有才写，不填 0 冒充已知）。 */
    var STAGE_FACT_UNITS = [
      ['chapters', 'unit.chapters'],
      ['scenes', 'unit.scenes'],
      ['shots', 'unit.shots'],
      ['frames', 'unit.frames'],
      ['videos', 'unit.videos'],
      ['duration_s', 'unit.seconds'],
    ];
    function stageFacts(t, counts) {
      var c = counts || {};
      var parts = [];
      for (var i = 0; i < STAGE_FACT_UNITS.length; i += 1) {
        var key = STAGE_FACT_UNITS[i][0];
        var n = Number(c[key]);
        if (isFinite(n) && n > 0) parts.push(t(STAGE_FACT_UNITS[i][1], { n: key === 'duration_s' ? Math.round(n) : n }));
      }
      return parts.join(' · ');
    }
    /** 产物媒介：文字 / 图片(帧) / 视频 / 音频 / 其他，同一张卡内可组合。 */
    function mediaKindSummary(t, media, hasText) {
      var out = [];
      if (hasText) out.push(t('media.text'));
      var seen = {};
      for (var i = 0; i < media.length; i += 1) {
        var kind = String((media[i] && media[i].kind) || 'other');
        if (seen[kind]) continue;
        seen[kind] = 1;
        out.push(t('media.' + kind));
      }
      return out.join(' · ');
    }
    function formLabel(t, form) {
      var kind = String((form && form.kind) || 'unknown');
      var key = 'projectCard.form.' + kind;
      var label = t(key);
      return label === key ? t('projectCard.form.unknown') : label;
    }
    function stageSegColor(stage, currentStep) {
      var gate = stage && stage.gate && stage.gate.state ? stage.gate.state : '';
      if (gate === 'fail' || (stage && stage.state === 'failed')) return C.fail;
      if (String((stage && stage.id) || '') === String(currentStep || '')) return C.accent;
      if (stage && stage.state === 'approved') return C.pass;
      return C.border;
    }
    function stageStateLabel(t, stage, currentStep) {
      if (String((stage && stage.id) || '') === String(currentStep || '')) return t('stage.current');
      if (stage && stage.state === 'approved') return t('stage.done');
      if (stage && stage.state === 'failed') return t('stage.failed');
      if (stage && stage.state === 'unknown') return t('stage.unknown');
      return t('stage.todo');
    }
    function stageCounts(stages, currentStep) {
      var out = { done: 0, current: 0, todo: 0 };
      for (var i = 0; i < stages.length; i += 1) {
        var st = stages[i];
        if (String(st.id || '') === String(currentStep || '')) out.current += 1;
        else if (st.state === 'approved') out.done += 1;
        else out.todo += 1;
      }
      return out;
    }
    /** 把 meta / 原始 overview 归一成同一张项目卡的数据（两种来源同一形状）。 */
    function overviewCardData(raw) {
      if (!raw || typeof raw !== 'object') return null;
      var project = raw.project || {};
      var state = raw.state || {};
      var stages = asArray(raw.stages || raw.stage_views);
      var episodes = raw.episodes === null || raw.episodes === undefined ? null : asArray(raw.episodes);
      var current = raw.current || state.current || {};
      var nextStep = String(raw.next_step || state.next_step || '');
      var nextLabel = String(raw.next_label || '');
      if (!nextLabel && nextStep) {
        for (var i = 0; i < stages.length; i += 1) {
          if (String(stages[i].id || '') === nextStep) { nextLabel = String(stages[i].label || nextStep); break; }
        }
      }
      return {
        kind: 'project_card',
        project: {
          id: String(project.id || raw.project_id || ''),
          title: String(project.title || ''),
          current_step: String(project.current_step || current.step || ''),
          poster: String(project.poster_url || project.cover_url || project.cover || ''),
        },
        form: raw.form || { kind: 'unknown' },
        episodes: episodes,
        budget: raw.budget || {},
        stages: stages,
        current: current,
        next_step: nextStep,
        next_label: nextLabel,
        next_suggestion: raw.next_suggestion || state.next_suggestion || null,
        delivery: raw.delivery || null,
      };
    }

    /**
     * 项目卡（R4 §6.3）：海报 / 标题 / 形态 / 集数 / 14 段状态条 / 预算 / 下一步。
     * 动作只有两个：在 Studio 审阅、切换集（不做「推进」——那是决定卡的事）。
     */
    function ProjectCard(props) {
      var t = props.t;
      var m = metaOf(props.block) || {};
      var preset = overviewCardData(props.overview || (m.kind === 'project_card' ? m : null));
      // bind 回执只带 project_id（没有 stages）：必须再读一次 overview，不能拿空壳冒充项目卡。
      var pid = String(props.projectId || (preset && preset.project.id) || m.project_id || '');
      var loaded = useState(null);
      var loadError = useState('');
      var showEpisodes = useState(false);
      useEffect(function () {
        if (preset || !pid) return;
        void call('/project/' + encodeURIComponent(pid) + '/overview').then(function (res) {
          if (res.ok && res.json) loaded[1](res.json);
          else loadError[1](apiErrorText(t, res));
        });
      }, [pid]);
      var data = preset || overviewCardData(loaded[0]);
      if (!data) {
        return phaseCard(t, props.block, t('projectCard.title'), h('div', { style: S.col },
          h(Empty, null, loadError[0] || t('loading'))),
          { kind: 'zipx-project', category: CATEGORY.project(t), categoryColor: C.accent });
      }
      var current = data.current || {};
      var currentStep = String(current.step || data.project.current_step || '');
      var stages = asArray(data.stages);
      var counts = stageCounts(stages, currentStep);
      var episodeCount = data.episodes === null ? null : data.episodes.length;
      var balance = data.budget ? data.budget.balance : null;
      var nextLabel = (data.next_suggestion && data.next_suggestion.label) || data.next_label || '';
      var form = formLabel(t, data.form);
      var poster = proxyMedia(data.project.poster || data.project.poster_url || '');
      var openReview = function () { openStudioLink(data.project.id || pid, currentStep, 'record'); };
      return phaseCard(t, props.block, data.project.title || shortId(data.project.id || pid), h('div', { style: S.col },
        h('div', { style: { display: 'flex', gap: 10, alignItems: 'stretch' } },
          h('div', {
            style: {
              width: 64, height: 84, flex: '0 0 auto', borderRadius: 8, overflow: 'hidden',
              border: '1px solid ' + C.border, background: C.inlineBg,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.accent,
            },
          }, poster
            ? h('img', { src: poster, alt: '', style: { width: '100%', height: '100%', objectFit: 'cover' } })
            : h(ZipxIcon, { size: 26 })),
          h('div', { style: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 } },
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
              h(Badge, { color: C.accent, tint: TINT.accent }, form),
              h(Badge, { color: C.muted }, episodeCount === null ? t('projectCard.episodesUnknown')
                : episodeCount ? t('projectCard.episodes', { n: episodeCount }) : t('projectCard.noEpisodes')),
              h(Badge, { color: C.accent, tint: TINT.accent }, current.is_complete ? t('stage.done') : t('stage.current'))),
            h('div', { style: S.stat }, t('projectCard.stepProgress', { step: current.label || currentStep || '—', no: (counts.done + Math.min(1, counts.current)) || 0, total: stages.length || 14 })))),
        h('div', { style: { display: 'flex', gap: 3, marginTop: 4, flexWrap: 'nowrap' } }, stages.map(function (st, i) {
          return h('span', {
            key: String(st.id || i), title: (st.label || st.id || '') + ' · ' + stageStateLabel(t, st, currentStep),
            style: Object.assign({}, S.seg, { background: stageSegColor(st, currentStep) }),
          });
        })),
        h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11.5, color: C.muted } },
          h('span', null, t('projectCard.stageSummary', { done: counts.done, current: counts.current, todo: counts.todo })),
          h('span', null, t('projectCard.budget') + '：' + (balance === null || balance === undefined
            ? t('projectCard.balanceUnknown') : t('projectCard.balanceKnown', { balance: balance, currency: 'credits' }))),
          h('span', null, t('projectCard.next') + '：' + (nextLabel || t('projectCard.noNext')))),
        showEpisodes[0] && data.episodes && data.episodes.length ? h('div', { style: S.scrollX }, data.episodes.map(function (ep, i) {
          var epId = String(ep.id || '');
          var no = ep.episode_number || ep.number || (i + 1);
          return h(Btn, {
            key: 'ep' + (epId || i), ghost: true, disabled: !epId,
            onClick: function () { openStudioLink(epId, ep.current_step || currentStep, 'record'); },
          }, t('projectCard.openEpisode', { n: no }));
        })) : null),
        {
          kind: 'zipx-project',
          category: CATEGORY.project(t),
          categoryColor: C.accent,
          footer: [
            h(Btn, { key: 'review', primary: true, onClick: openReview }, t('projectCard.review')),
            h(Btn, {
              key: 'ep', ghost: true,
              disabled: !data.episodes || !data.episodes.length,
              onClick: function () { showEpisodes[1](!showEpisodes[0]); },
            }, showEpisodes[0] ? t('projectCard.hideEpisodes') : t('projectCard.switchEpisode')),
          ],
        });
    }

    /**
     * 任务轨迹卡：本轮动作数 / 付费次数 / 用时 + 三步以内的动作行。
     * 「付费几次」只按**动作码**计数（展示用）；没有动作记录时如实说未知。
     */
    function TrailCard(props) {
      var t = props.t;
      var m = metaOf(props.block) || {};
      var expanded = useState(false);
      var actions = asArray(m.actions);
      var activities = asArray(m.activities);
      // 没有动作记录时付费次数是「不知道」，不是 0（唯一不变量：读不到 ≠ 0）。
      var paid = m.paid_count === null || m.paid_count === undefined
        ? (actions.length ? paidActionCount(actions) : null)
        : Number(m.paid_count);
      var duration = fmtDuration(m.duration_s);
      var rows = activities.slice(-3).reverse();
      var all = activities.slice(-12).reverse();
      var show = expanded[0] ? all : rows;
      return phaseCard(t, props.block, m.title || t('card.trail.title'), h('div', { style: S.col },
        h('div', { style: { fontSize: 12 } }, t('card.trail.summary', {
          actions: actions.length || activities.length,
          paid: paid === null || !isFinite(paid) ? '—' : paid,
          duration: duration || t('card.trail.durationUnknown'),
        })),
        m.state ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('card.trail.state', { state: m.state })) : null,
        show.length ? h('div', { style: S.list }, show.map(function (a, i) {
          var status = String(a.status || 'info');
          var color = status === 'fail' || status === 'failed' || status === 'blocked' ? C.fail
            : status === 'warn' ? C.warn : status === 'done' ? C.pass : C.flat;
          return h('div', { key: 'a' + i, style: { display: 'flex', gap: 7, alignItems: 'baseline', fontSize: 12 } },
            h('span', { style: Object.assign({}, S.stageDot, { background: color, alignSelf: 'center' }) }),
            h('span', { style: { flex: '1 1 auto', minWidth: 0 } }, textOf(a.title || a.kind || '', 160)),
            a.at ? h('span', { style: S.stat }, String(a.at).slice(5, 16)) : null);
        })) : h('div', { style: { fontSize: 11.5, color: C.muted } }, t('card.trail.empty')),
        m.reply ? h('pre', { style: S.excerpt }, textOf(m.reply, 400)) : null),
        {
          kind: 'zipx-trail',
          category: CATEGORY.trail(t),
          categoryColor: CATEGORY_COLOR.trail,
          footer: [
            activities.length > 3 ? h(Btn, { key: 'more', ghost: true, onClick: function () { expanded[1](!expanded[0]); } }, expanded[0] ? t('card.collapse') : t('card.expand')) : null,
            h(Btn, { key: 'record', onClick: function () { openStudioLink(m.project_id, m.step || '', 'record'); } }, t('card.trail.open')),
          ],
        });
    }

    /**
     * 失败卡：哪一层 / 人话原因 / 上次成功版本 / 最便宜修法 / 重试价。
     * 只陈述事实；重试本身仍是付费动作，由决定卡确认。
     */
    function FailureCard(props) {
      var t = props.t;
      var f = props.failure || {};
      var projectId = String(props.projectId || '');
      var step = String(props.step || '');
      var retry = f.retry_estimate || {};
      var credits = f.credits !== undefined && f.credits !== null ? f.credits : retry.credits;
      var kind = String(f.credits_kind || retry.kind || 'unknown');
      var quote = kind === 'precheck_threshold' ? t('card.decision.quotePrecheck')
        : kind === 'fixed' || kind === 'step_fixed' ? t('card.decision.quoteFixed') : t('card.decision.quoteUnknown');
      return h(Card, {
        title: t('card.failure.title'),
        kind: 'zipx-failure',
        category: CATEGORY.failure(t),
        categoryColor: CATEGORY_COLOR.failure,
        // 徽章必须跟着**真实状态**走：判不准（unchecked）不是"未通过"（2026-12-10 真机）。
        badge: (function () {
          var st = String(f.gate_status || 'fail');
          var key = st === 'unchecked' ? 'gate.indecisive' : st === 'warn' ? 'gate.warn'
            : st === 'pass' ? 'gate.pass' : 'gate.fail';
          return h(GateBadge, { status: st === 'unchecked' ? 'unchecked' : st, label: t(key) });
        })(),
        footer: [
          h(Btn, {
            key: 'fix', primary: true,
            onClick: function () { sendToDirector(props, t('card.failure.fixAsk', { reason: textOf(f.reason || '', 120) })); },
          }, t('card.failure.fix')),
          h(Btn, { key: 'record', onClick: function () { openStudioLink(projectId, step, 'record'); } }, t('card.trail.open')),
        ],
      },
        h('div', { style: S.col },
          h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.failure.layer')), h('span', { style: S.kvVal }, String(f.layer || 'unknown'))),
          h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.failure.reason')), h('span', { style: S.kvVal }, textOf(f.reason || '', 320))),
          h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.failure.lastGood')),
            h('span', { style: S.kvVal }, f.last_success_version ? String(f.last_success_version)
              : f.last_success_at ? String(f.last_success_at) : t('card.failure.lastGoodUnknown'))),
          h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.failure.cheapest')), h('span', { style: S.kvVal }, textOf(f.fix || '', 260) || t('card.failure.cheapestUnknown'))),
          h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.failure.retryCost')),
            h('span', { style: S.kvVal }, (credits === null || credits === undefined ? t('card.failure.retryUnknown') : credits + ' credits') + ' · ' + quote)),
          f.stop_loss ? h('div', { style: { fontSize: 11.5, color: C.fail } }, t('state.stopLoss') + '：' + textOf(f.stop_loss, 220)) : null));
    }

    function TaskExpertCard(props) {
      var t = props.t;
      var m = metaOf(props.block) || {};
      var failures = asArray(m.failures);
      if (failures.length) {
        var f = failures[0] || {};
        return h(FailureCard, {
          t: t, projectId: m.project_id, step: m.step,
          failure: {
            layer: f.stage || f.layer || 'expert',
            reason: f.error || f.reason || '',
            last_success_version: m.last_success_version || '',
            last_success_at: m.last_success_at || '',
            fix: m.fix || '',
            credits: f.cost_credits,
            stop_loss: m.stop_loss || '',
          },
        });
      }
      return GenericCard(props);
    }

    function StateCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'state') return h(GenericCard, props);
      var cur = m.current || {};
      var events = asArray(m.recent_events).slice(-3);
      var legal = asArray(m.legal_actions_human).slice(0, 6);
      // 当前步的门禁真值（分数/门槛/判词）与四锁状态：不再只有一个 overall 徽章。
      var rows = asArray(m.gate_rows);
      var gateRow = null;
      for (var gi = 0; gi < rows.length; gi += 1) {
        if (String(rows[gi].step || '') === String(cur.step || '')) { gateRow = rows[gi]; break; }
      }
      var lockLine = asArray(m.locks_summary).filter(function (l) { return l.applicable; }).map(function (l) {
        return l.lock + (l.stale ? '↻' : l.signed ? '✓' : '✗');
      }).join(' · ');
      var stateCard = phaseCard(t, props.block, t('state.title'), h('div', { style: S.col },
        h('div', { style: S.row }, h('span', { style: { fontWeight: 650 } }, m.title || shortId(m.project_id)), h('span', { style: Object.assign({}, S.mono, { color: C.muted }) }, shortId(m.project_id))),
        h(StepLine, { t: t, current: cur, gate: m.gate }),
        m.current && m.current.gate_stale ? h('div', { style: { fontSize: 11.5, color: C.warn } }, t('state.gateStale')) : null,
        m.current && m.current.gate_unverified && !m.current.gate_stale ? h('div', { style: { fontSize: 11.5, color: C.warn } }, t('state.gateUnverified')) : null,
        gateRow ? h('div', { style: { fontSize: 12 } }, gateScoreText(t, gateRow),
          asArray(gateRow.reasons).length ? h('span', { style: { color: C.fail } }, ' · ' + gateRow.reasons.join('；')) : null) : null,
        lockLine ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('locks.title') + '：' + lockLine) : null,
        m.current_scope && m.current_scope.kind === 'episode' ? h('div', { style: { fontSize: 11.5, color: C.muted } },
          t('state.scope', { label: m.current_scope.label || ('#' + m.current_scope.episode), note: m.current_scope.note || '' })) : null,
        m.next_suggestion ? h('div', { style: { fontSize: 12 } }, t('state.next') + '：' + textOf(m.next_suggestion.label || m.next_suggestion.action || '', 160)) : null,
        legal.length ? h('div', { style: S.scrollX }, legal.map(function (label, i) { return h(Badge, { key: i, color: C.muted }, label); })) : null,
        events.length ? h('div', { style: Object.assign({}, S.mono, { color: C.muted, lineHeight: 1.6 }) }, events.map(function (e, i) {
          return h('div', { key: i }, (e.type || '') + ' · ' + textOf(e.summary || '', 90));
        })) : null),
        { kind: 'zipx-state', badge: h(GateBadge, { status: m.gate, label: gateLabel(t, m.gate) }),
          footer: [
            h(Btn, { key: 'wb', onClick: function () { openRightTab('zipx-studio', { projectId: m.project_id }); } }, t('state.openWorkbench')),
            h(Btn, { key: 'adv', primary: true, onClick: function () { sendToDirector(props, '推进' + (cur.label ? '「' + cur.label + '」' : '当前步骤') + '，先预检再按批准执行。'); } }, t('state.advance')),
            h(Btn, { key: 'rf', ghost: true, icon: h(RefreshIcon, null), onClick: function () { void refreshState(); } }, t('state.refresh')),
          ] });
      // 失败单独一张卡（类别可辨），不再塞进状态大卡里面。
      return m.failure
        ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
          stateCard,
          h(FailureCard, { t: t, failure: m.failure, projectId: m.project_id, step: cur.step }))
        : stateCard;
    }

    /**
     * 决定卡（R4 §6.3 / E）：一句话问题 / 为什么 / 报价种类 / 影响 / 可中止。
     * 主操作 1（让导演执行）+ 次操作 1（在 Studio 审阅）。allowed=false 显示
     * reason_human；allowed=null 明确写「判不了」，按钮不可点——不假装能执行。
     */
    function DecisionCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      var status = m.allowed === true ? 'pass' : m.allowed === false ? 'fail' : 'unchecked';
      var label = m.allowed === true ? t('preview.allowed') : m.allowed === false ? t('preview.blocked') : t('preview.unknown');
      var paid = m.paid === true;
      var kind = String(m.cost_kind || (paid ? 'unknown' : 'free'));
      var quote = !paid ? t('preview.free')
        : kind === 'precheck_threshold' ? t('card.decision.quotePrecheck')
          : kind === 'fixed' || kind === 'step_fixed' ? t('card.decision.quoteFixed')
            : t('card.decision.quoteUnknown');
      var cost = paid
        ? (m.credits === null || m.credits === undefined ? t('composer.costUnknown') : t('preview.cost', { credits: m.credits, currency: m.currency || 'credits' }))
        : '';
      var downstream = asArray(m.downstream);
      var impact = downstream.length ? t('card.decision.impactNext', { step: downstream.slice(0, 3).join(' / ') }) : t('card.decision.impactNone');
      var why = String(m.reason_human || m.reason || '').trim();
      var canRun = m.allowed === true;
      return phaseCard(t, props.block, t('card.decision.title'), h('div', { style: S.col },
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
          h(GateBadge, { status: status, label: label }),
          h('span', { style: S.mono }, String(m.action || ''))),
        why ? h('div', { style: { fontSize: 12, color: m.allowed === false ? C.fail : C.muted } }, textOf(why, 420)) : null,
        h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.decision.quote')), h('span', { style: S.kvVal }, quote + (cost ? ' · ' + cost : ''))),
        h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.decision.impact')), h('span', { style: S.kvVal }, impact)),
        h('div', { style: S.kv }, h('span', { style: S.kvKey }, t('card.decision.stop')), h('span', { style: S.kvVal }, paid ? t('card.decision.canStop') : t('card.decision.free'))),
        m.note ? h('div', { style: { fontSize: 11.5, color: C.muted } }, textOf(m.note, 260)) : null,
        asArray(m.alternatives).length ? h('div', { style: S.scrollX }, asArray(m.alternatives).map(function (a, i) {
          return h(Badge, { key: i, color: C.muted }, a.label || a.action);
        })) : null),
        {
          kind: 'zipx-decision',
          category: CATEGORY.decision(t),
          categoryColor: CATEGORY_COLOR.decision,
          badge: h(GateBadge, { status: status, label: label }),
          footer: [
            h(Btn, {
              key: 'run', primary: true, disabled: !canRun,
              title: canRun ? '' : why,
              onClick: function () {
                sendToDirector(props, t('card.decision.runAsk', { action: m.action || 'advance_step', project: m.project_id || '' }));
              },
            }, t('preview.execute')),
            h(Btn, {
              key: 'studio',
              onClick: function () { openStudioLink(m.project_id, m.step || '', 'record'); },
            }, t('projectCard.review')),
          ],
        });
    }

    function DispatchCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'dispatch') return h(GenericCard, props);
      var ok = m.state !== 'blocked' && m.state !== 'failed';
      return phaseCard(t, props.block, t('dispatch.title'), h('div', { style: S.col },
        h('div', { style: S.row }, h(GateBadge, { status: ok ? 'pass' : 'fail', label: ok ? t('dispatch.dispatched') : t('dispatch.blocked') }), h('span', { style: S.mono }, String(m.action || m.tool || ''))),
        m.current_step ? h('div', { style: { fontSize: 12 } }, t('state.step') + '：' + m.current_step + (m.lifecycle ? ' · ' + m.lifecycle : '')) : null,
        m.reply ? h('div', { style: { fontSize: 12, color: C.muted } }, textOf(m.reply, 300)) : null,
        m.job_id ? h('div', { style: { fontSize: 12 } }, t('dispatch.job', { id: m.job_id })) : null),
        { kind: 'zipx-dispatch', footer: [h(Btn, { key: 'wb', onClick: function () { openRightTab('zipx-studio', { projectId: m.project_id }); } }, t('dispatch.progress'))] });
    }

    function stepsFromArtifacts(payload, filter) {
      var out = payload && payload.output ? payload.output : {};
      var keys = filter
        ? String(filter).split(',').map(function (s) { return s.trim(); }).filter(Boolean)
        : Object.keys(out);
      var steps = [];
      for (var i = 0; i < keys.length; i += 1) {
        var key = keys[i];
        var entry = out[key];
        if (!entry) continue;
        steps.push({
          step: key,
          status: entry.status || '',
          summary: entry.summary || entry.note || '',
          media: artifactItems(payload, key),
        });
      }
      return steps;
    }

    function ArtifactsCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'artifacts') return h(GenericCard, props);
      var live = useState(null);
      var busy = useState(false);
      var error = useState('');
      var refresh = function () {
        if (!m.project_id) return;
        busy[1](true); error[1]('');
        var q = '/project/' + encodeURIComponent(m.project_id) + '/artifacts?slim=1&media=1';
        if (m.steps_filter) q += '&steps=' + encodeURIComponent(m.steps_filter);
        void call(q).then(function (res) {
          busy[1](false);
          if (res.ok && res.json) live[1](res.json);
          else error[1](apiErrorText(t, res));
        });
      };
      var steps = live[0] ? stepsFromArtifacts(live[0], m.steps_filter) : asArray(m.steps);
      if (!steps.length) return phaseCard(t, props.block, t('artifacts.title'), h('div', { style: S.col }, error[0] ? h(ErrLine, null, error[0]) : null, h(Empty, null, t('artifacts.empty'))), { kind: 'zipx-artifacts' });
      return phaseCard(t, props.block, t('artifacts.title'), h('div', { style: S.col }, steps.map(function (step, i) {
        var media = asArray(step.media);
        return h('div', { key: i, style: S.col },
          h('div', { style: S.row }, h('span', { style: { fontWeight: 600 } }, step.step), step.status ? h(Badge, { color: C.muted }, step.status) : null, h('span', { style: { marginLeft: 'auto' } }, h('span', { style: Object.assign({}, S.mono, { color: C.muted }) }, String(media.length)))),
          step.summary ? h('div', { style: { fontSize: 12, color: C.muted } }, textOf(step.summary, 220)) : null,
          h(MediaGrid, { items: media, onOpen: function (item) { openRightTab('zipx-assets', { projectId: m.project_id, step: step.step, path: item.path, url: item.url, kind: item.kind }); } }));
      }), error[0] ? h(ErrLine, null, error[0]) : null), { kind: 'zipx-artifacts', footer: [h(Btn, { key: 'rf', ghost: true, disabled: busy[0], icon: h(RefreshIcon, null), onClick: refresh }, busy[0] ? t('loading') : t('artifacts.refresh'))] });
    }

    function CostCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'cost') return h(GenericCard, props);
      return phaseCard(t, props.block, t('cost.title'), h('div', { style: S.col },
        h('div', { style: { fontSize: 13, fontWeight: 600 } }, t('cost.balance', { balance: m.balance === null ? t('cost.unknown') : m.balance + ' ' + (m.currency || 'credits') })),
        h('div', { style: { fontSize: 12 } }, t('cost.estimate', { credits: m.estimate === null ? t('cost.unknown') : m.estimate + ' ' + (m.currency || 'credits') })),
        m.estimate_kind ? h('div', { style: { fontSize: 11.5, color: m.estimate_kind === 'precheck_threshold' ? C.warn : C.muted } }, m.estimate_kind === 'precheck_threshold' ? t('cost.precheck') : t('cost.estimateKind', { kind: m.estimate_kind })) : null,
        m.affordable === true ? h('div', { style: { color: C.pass, fontSize: 12 } }, t('cost.affordable')) : m.affordable === false ? h('div', { style: { color: C.fail, fontSize: 12 } }, t('cost.notAffordable')) : null,
        m.note ? h('div', { style: { fontSize: 11.5, color: C.muted } }, m.note) : null),
        { kind: 'zipx-cost' });
    }

    function WatchCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'watch') return h(GenericCard, props);
      var background = Boolean(m.job_id);
      // 2026-11-21（E2E 168d5d77）：终态预览早就被 metaWatch 投影出来了（正文节选/
      // 门禁分/媒体），但这张卡一行都没渲染 ⇒ 生成完了用户只看到「完成 · 1/1」，
      // 得再让模型补调 zipx_step_result 才看得见产物。现在完成即出预览。
      // 卡片自己盯这一步的产物（后台任务跑完不必等模型再调一次 zipx_step_result）：
      // 已有产物就换成本次预览，没有就每 5 秒看一眼，最多 5 分钟。
      var watched = useStepPreview(m.project_id, m.step, m.preview || null, { maxTries: 60, intervalMs: 5000 });
      var pv = watched[0] || null;
      var pvMedia = pv ? asArray(pv.media) : [];
      // 后台跑完 + 回执带回产物 => 自动打开该步工作台（同一版本只开一次）。
      useEffect(function () {
        if (pv) autoOpenReview(m.project_id, m.step, pv.updated_at);
      }, [pv && pv.updated_at, m.step]);
      return phaseCard(t, props.block, t('watch.title'), h('div', { style: S.col },
        h('div', { style: S.row }, h(GateBadge, { status: m.complete ? 'pass' : m.timed_out ? 'warn' : 'unchecked', label: m.complete ? t('watch.done') : m.timed_out ? t('watch.timeout') : t('watch.running') }),
          background ? h('span', { style: S.mono }, m.job_id) : null),
        h('div', { style: { fontSize: 12 } }, (m.current_step || m.step || '') + ' · ' + (m.lifecycle || '')),
        m.produced !== null || m.expected !== null ? h(Progress, { produced: m.produced, expected: m.expected }) : null,
        m.produced !== null && m.produced !== undefined && m.expected ? h('div', { style: { fontSize: 11.5, color: C.warn } }, t('card.artifact.partial', { done: m.produced, total: m.expected })) : null,
        background ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('watch.background')) : null,
        pv ? h('div', { style: S.col },
          h('div', { style: S.row, flexWrap: 'wrap' }, h(GateBadge, { status: pv.gate || 'unchecked', label: gateLabel(t, pv.gate) }),
            h('span', { style: { fontSize: 12 } }, gateScoreText(t, { score: pv.score, threshold: pv.threshold }))),
          pv.summary ? h('div', { style: { fontSize: 12, color: C.muted } }, textOf(pv.summary, 220)) : null,
          pv.excerpt ? h('pre', { style: S.excerpt }, pv.excerpt) : null,
          pv.media_count && pv.media_count > pvMedia.length ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('result.mediaMore', { shown: pvMedia.length, total: pv.media_count })) : null,
          pvMedia.length ? h(MediaGrid, { items: pvMedia, onOpen: function (item) { openRightTab('zipx-assets', { projectId: m.project_id, step: m.step, url: item.url, kind: item.kind }); } }) : null) : null,
        m.note ? h('div', { style: { fontSize: 11.5, color: C.muted } }, m.note) : null),
        { kind: 'zipx-watch', category: CATEGORY.artifact(t), categoryColor: C.accent, footer: [
          pv ? h(Btn, { key: 'full', onClick: function () { openRightTab('zipx-studio', { projectId: m.project_id, step: m.step }); } }, t('result.title')) : null,
          h(Btn, { key: 'wb', onClick: function () { openRightTab('zipx-studio', { projectId: m.project_id }); } }, t('workbench.title')),
        ] });
    }

    function DeliveryCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'delivery') return h(GenericCard, props);
      if (m.has_compose !== true) return phaseCard(t, props.block, t('delivery.title'), h(Empty, null, t('delivery.empty')), { kind: 'zipx-delivery' });
      var counts = m.counts || {};
      var bad = asArray(m.checklist).filter(function (it) { return it.status === 'fail' || it.status === 'warn'; }).slice(0, 6);
      var evidence = asArray(m.evidence);
      var f1Key = {
        duration: 'delivery.f1.duration', loudness: 'delivery.f1.loudness',
        dead_frames: 'delivery.f1.dead_frames', subtitle: 'delivery.f1.subtitle',
        edit_plan_sync: 'delivery.f1.edit_plan_sync', continuity: 'delivery.f1.continuity',
        release: 'delivery.f1.release', audio: 'delivery.f1.audio',
        film_gate: 'delivery.f1.film_gate',
      };
      return phaseCard(t, props.block, t('delivery.title'), h('div', { style: S.col },
        h('div', { style: S.row, flexWrap: 'wrap' }, h(GateBadge, { status: m.release_ok === true ? 'pass' : m.release_ok === false ? 'fail' : 'unchecked', label: m.release_ok === true ? t('delivery.ok') : m.release_ok === false ? t('delivery.notOk') : t('gate.unchecked') }),
          h(Badge, { color: C.pass }, t('delivery.pass', { n: counts.pass || 0 })),
          h(Badge, { color: C.warn }, t('delivery.warn', { n: counts.warn || 0 })),
          h(Badge, { color: C.fail }, t('delivery.fail', { n: counts.fail || 0 })),
          h(Badge, { color: C.muted }, t('delivery.pending', { n: counts.pending || 0 }))),
        evidence.length ? h('div', { style: S.list }, evidence.map(function (ev, i) {
          var rawLabel = ev.label;
          var label = f1Key[String(ev.id || '')] ? t(f1Key[String(ev.id || '')])
            : (rawLabel && typeof rawLabel === 'object' ? (rawLabel.zh || rawLabel.en || ev.id || '') : String(rawLabel || ev.id || ''));
          return h('div', { key: 'f1' + i, style: { fontSize: 12 } },
            h('span', { style: { fontWeight: 600 } }, label + '：'),
            h('span', { style: { color: gateColor(ev.state) } }, ev.value || (ev.state === 'unchecked' ? t('gate.unchecked') : t('gate.unknown'))),
            ev.detail ? h('span', { style: { color: C.muted } }, '（' + textOf(ev.detail, 140) + '）') : null);
        })) : null,
        bad.length ? h('div', { style: S.list }, bad.map(function (it, i) {
          return h('div', { key: i, style: { fontSize: 12 } }, h('span', { style: { color: gateColor(it.status) } }, (it.label || it.key) + '：' + it.status), it.note ? h('span', { style: { color: C.muted } }, '（' + textOf(it.note, 120) + '）') : null);
        })) : null,
        m.media_url ? h('video', { src: proxyMedia(m.media_url), controls: true, preload: 'metadata', style: S.video }) : null),
        { kind: 'zipx-delivery', footer: [
          m.media_url ? h(Btn, { key: 'play', primary: true, icon: h(PlayIcon, null), onClick: function () { openRightTab('zipx-assets', { projectId: m.project_id, url: m.media_url, kind: 'video', path: m.video_path || '' }); } }, t('delivery.play')) : null,
          h(Btn, { key: 'tab', onClick: function () { openRightTab('zipx-delivery', { projectId: m.project_id }); } }, t('workbench.delivery')),
        ] });
    }

    function LocksCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'locks') return h(GenericCard, props);
      // 2026-11-21：把 applicable / stale / subject / blockers 显示出来。
      // 旧卡片只有 signed/available 三态：旁白形态里 Story Lock 曾经永远签不上，
      // 卡片却只写「无产物」，用户不知道到底缺什么、该不该重签。
      return phaseCard(t, props.block, t('locks.title'), h('div', { style: S.col },
        h('div', { style: S.row, flexWrap: 'wrap' }, h(GateBadge, { status: m.all_signed ? 'pass' : 'warn', label: m.all_signed ? t('locks.allSigned') : t('locks.unsigned') })),
        h('div', { style: S.list }, asArray(m.locks).map(function (lock, i) {
          var applicable = lock.applicable !== false;
          var label = !applicable ? t('locks.notApplicable') : lock.stale ? t('locks.stale') : lock.signed ? t('locks.signed') : t('locks.unsigned');
          var status = !applicable ? 'unchecked' : lock.stale ? 'warn' : lock.signed ? 'pass' : 'warn';
          var why = asArray(lock.blockers).length ? textOf(lock.blockers[0], 80) : '';
          return h('div', { key: i, style: S.col },
            h('div', { style: S.row }, h('span', { style: { fontWeight: 600, width: 80 } }, lock.key), h(GateBadge, { status: status, label: label }),
              lock.subject ? h('span', { style: { fontSize: 11, color: C.muted } }, t('locks.subject') + ' ' + lock.subject) : null,
              applicable && (!lock.signed || lock.stale) ? h('span', { style: { marginLeft: 'auto' } }, h(Btn, { key: 's', ghost: true, onClick: function () { sendToDirector(props, (lock.stale ? '重签 ' : '签收 ') + lock.key + ' 锁。'); } }, lock.stale ? t('locks.signed') : t('locks.signed'))) : null),
            why ? h('div', { style: { fontSize: 11, color: C.muted } }, why) : null);
        }))),
        { kind: 'zipx-locks' });
    }

    // 2026-11-21：把『有哪些项可以精修』与『改过什么、能不能退回』搬进对话。
    // 此前这两样只有 Studio 有：zipx_regenerate_item 要求一个 item_index 却没有任何
    // 工具能给出它；zipx_repair_action 要求 repair_id 却没有来源（那条闭环实际不可用）。
    function RefineTargetsCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'refine_targets') return h(GenericCard, props);
      var steps = asArray(m.steps);
      if (!steps.length) return phaseCard(t, props.block, t('refine.title'), h(Empty, null, t('refine.empty')), { kind: 'zipx-refine' });
      return phaseCard(t, props.block, t('refine.title'), h('div', { style: S.col },
        h('div', { style: { fontSize: 12, color: C.muted } }, t('refine.total', { n: m.total || 0 })),
        h('div', { style: S.list }, steps.map(function (row, i) {
          var items = asArray(row.items);
          var labels = items.map(function (it) {
            return it.scene != null && it.shot != null ? ('场景' + (Number(it.scene) + 1) + '镜头' + (Number(it.shot) + 1)) : (it.label || ('#' + it.item_index));
          });
          return h('div', { key: i, style: S.col },
            h('div', { style: S.row }, h('span', { style: { fontWeight: 600 } }, String(row.step || '')), h(Badge, { color: C.muted }, String(row.count || 0))),
            labels.length ? h('div', { style: { fontSize: 11.5, color: C.muted } }, labels.join('、')) : null,
            row.note ? h('div', { style: { fontSize: 11, color: C.warn } }, textOf(row.note, 120)) : null);
        }))),
        { kind: 'zipx-refine', footer: [h(Btn, { key: 'wb', onClick: function () { openRightTab('zipx-studio', { projectId: m.project_id }); } }, t('workbench.title'))] });
    }

    function RepairListCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'repair_list') return h(GenericCard, props);
      var rows = asArray(m.attempts);
      var busy = useState('');
      var note = useState('');
      // 采纳/退回是**免费写动作**：直接调后端，不再让模型转述一遍。
      // 哪一行能点哪个由后端 actions 派生（面板不按 decision 前缀猜）。
      var run = function (row, action) {
        var id = String((row && row.id) || '');
        if (!id) return;
        busy[1](id + ':' + action);
        note[1]('');
        void repairAction(m.project_id, id, action).then(function (res) {
          busy[1]('');
          if (!res.ok) { note[1](apiErrorText(t, res)); return; }
          note[1](action === 'adopt' ? t('repair.doneAdopt')
            : action === 'rollback' ? t('repair.doneRollback') : t('repair.doneResync'));
          void refreshState();
        });
      };
      if (!rows.length) return phaseCard(t, props.block, t('repair.title'), h(Empty, null, t('repair.empty')), { kind: 'zipx-repair' });
      return phaseCard(t, props.block, t('repair.title'), h('div', { style: S.col },
        m.canonical_drift ? h('div', { style: { fontSize: 11.5, color: C.warn } }, t('repair.drift')) : null,
        note[0] ? h('div', { style: { fontSize: 11.5, color: C.muted } }, note[0]) : null,
        h('div', { style: S.list }, rows.slice(0, 8).map(function (r, i) {
          var decision = String(r.decision || '');
          var color = decision.indexOf('rejected') === 0 ? C.fail : decision.indexOf('accepted') === 0 ? C.pass : C.muted;
          var actions = asArray(r.actions);
          var working = busy[0].indexOf(String(r.id || '')) === 0;
          return h('div', { key: i, style: S.row, flexWrap: 'wrap' },
            h('span', { style: { fontSize: 11, color: C.muted } }, String(r.at || '').slice(5)),
            h('span', { style: { fontWeight: 600 } }, String(r.step || '')),
            h('span', { style: { fontSize: 11.5 } }, textOf(r.unit || '', 40)),
            h('span', { style: { color: color, fontSize: 11.5 } }, decision + (r.reason ? '（' + r.reason + '）' : '')),
            actions.length && r.id ? h('span', { style: { marginLeft: 'auto' } },
              actions.map(function (a) {
                var label = a === 'adopt' ? t('repair.adopt')
                  : a === 'rollback' ? t('repair.rollback') : t('repair.resync');
                return h(Btn, {
                  key: a, ghost: true, disabled: working,
                  onClick: function () { run(r, a); },
                }, working ? t('repair.working') : label);
              })) : null);
        }))),
        { kind: 'zipx-repair' });
    }

    function ProjectsCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'projects') return h(GenericCard, props);
      return phaseCard(t, props.block, t('projectsCard.title'), h('div', { style: S.list }, asArray(m.items).slice(0, 8).map(function (it, i) {
        return h('div', { key: i, style: S.item },
          h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { style: Object.assign({}, S.nowrap, { fontWeight: 600 }) }, it.title || shortId(it.id)),
            h('div', { style: Object.assign({}, S.mono, { color: C.muted }) }, (it.current_step || '') + ' · ' + (it.gates || 'unknown'))),
          h(Btn, { ghost: true, onClick: function () { void bindProject(props.sessionId, it.id); } }, t('projectsCard.bind')));
      })), { kind: 'zipx-projects' });
    }

    /**
     * 绑定回执的落点是一张**项目卡**（C）：绑定之后用户马上看到
     * 海报/标题/形态/集数/14 段状态条/预算/下一步，而不是一段通用 JSON。
     */
    function BindCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'bind') return h(GenericCard, props);
      if (m.note) {
        return phaseCard(t, props.block, t('bind.title'), h('div', { style: S.col },
          h('div', { style: S.row }, h(GateBadge, { status: 'warn', label: t('bind.fail') }), h('span', { style: S.mono }, shortId(m.project_id))),
          h('div', { style: { fontSize: 12, color: C.muted } }, m.note),
          h('div', { style: { fontSize: 11.5, color: C.muted } }, 'session ' + shortId(m.session_id) + (m.rebound ? ' · rebound' : ''))),
          { kind: 'zipx-bind' });
      }
      return h(ProjectCard, { t: t, projectId: m.project_id, overview: m.overview || null, block: props.block });
    }

    function ConnectCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'connect') return h(GenericCard, props);
      return phaseCard(t, props.block, t('connect.title'), h('div', { style: S.col },
        h('div', { style: { fontSize: 12 } }, t('connect.channel', { state: m.channel_state || 'unknown' })),
        h('div', { style: { fontSize: 12 } }, t('connect.account', { account: m.account || t('unknown') })),
        h('div', { style: { fontSize: 12 } }, t('connect.expires', { expires: m.expires_at || t('unknown') })),
        h('div', { style: { fontSize: 12 } }, t('connect.tools', { n: m.tools === null ? '?' : m.tools }))),
        { kind: 'zipx-connect' });
    }

    function GenericCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      var facts = m.facts && typeof m.facts === 'object' ? m.facts : {};
      var keys = Object.keys(facts);
      var body = keys.length
        ? h('div', { style: S.list }, keys.map(function (k) { return h('div', { key: k, style: { display: 'flex', gap: 8, fontSize: 12 } }, h('span', { style: Object.assign({}, S.mono, { color: C.muted, minWidth: 90 }) }, k), h('span', null, textOf(facts[k], 180))); }))
        : h('div', { style: { fontSize: 12, color: C.muted } }, resultText(props.block, 500) || t('card.noData'));
      return phaseCard(t, props.block, m.tool || t('card.generic'), body, { kind: 'zipx-generic' });
    }

    function ResultCard(props) {
      var t = props.t; var m = metaOf(props.block) || {};
      if (m.kind !== 'result') return h(GenericCard, props);
      var live = useState(null);
      var busy = useState(false);
      var error = useState('');
      // 签名媒体 15 分钟过期；卡片不重开也能重新取一次（同一读端点，无副作用）。
      var refresh = function () {
        if (!m.project_id || !m.step) return;
        busy[1](true); error[1]('');
        void call('/project/' + encodeURIComponent(m.project_id) + '/result?step=' + encodeURIComponent(m.step) + '&max_chars=2600&max_media=8').then(function (res) {
          busy[1](false);
          if (res.ok && res.json) live[1](res.json);
          else error[1](apiErrorText(t, res));
        });
      };
      var d = live[0] ? Object.assign({}, m, live[0]) : m;
      // 结果一落盘就把右侧「工作台」开到这一步：用户不用再点一次才看得到全文/门禁。
      useEffect(function () {
        if (d && d.has_content) autoOpenReview(d.project_id, d.step, d.updated_at);
      }, [d && d.updated_at, d && d.step]);
      var gate = d.gate || {};
      var media = asArray(d.media);
      var counts = d.counts || {};
      var countText = Object.keys(counts).filter(function (k) { return counts[k]; }).map(function (k) { return k + ' ' + counts[k]; }).join(' · ');
      var footer = [
        h(Btn, { key: 'wb', onClick: function () { openRightTab('zipx-studio', { projectId: d.project_id, step: d.step }); } }, t('workbench.title')),
      ];
      if (d.step && d.project_id) {
        footer.push(h(Btn, { key: 'st', onClick: function () { openStudioLink(d.project_id, d.step, 'record'); } }, t('result.openStudio')));
        footer.push(h(Btn, { key: 'rf', ghost: true, disabled: busy[0], onClick: refresh }, busy[0] ? t('loading') : t('refresh')));
      }
      if (!d.has_content) {
        return phaseCard(t, props.block, d.label || t('result.title'), h(Empty, null, d.empty_reason || t('result.empty')), {
          kind: 'zipx-result', category: CATEGORY.artifact(t), categoryColor: C.accent, footer: footer,
        });
      }
      var body = h('div', { style: S.col },
        error[0] ? h(ErrLine, null, error[0]) : null,
        h('div', { style: S.row, flexWrap: 'wrap' }, h(GateBadge, { status: gate.overall || 'unchecked', label: gateLabel(t, gate.overall) }), h('span', { style: S.mono }, String(d.step || '')),
          d.version !== null && d.version !== undefined ? h(Badge, { color: C.muted }, t('card.artifact.version', { version: d.version })) : null,
          media.length ? h(Badge, { color: C.muted }, t('card.artifact.media', { n: d.media_total || media.length })) : null),
        d.summary ? h('div', { style: { fontSize: 12, color: C.muted } }, textOf(d.summary, 220)) : null,
        countText ? h('div', { style: Object.assign({}, S.mono, { color: C.muted }) }, countText) : null,
        d.produced !== null && d.produced !== undefined && d.expected ? h('div', { style: { fontSize: 11.5, color: C.warn } }, t('card.artifact.partial', { done: d.produced, total: d.expected })) : null,
        gate.overall ? h('div', { style: { fontSize: 12 } }, gateScoreText(t, gate)) : null,
        mediaKindSummary(t, media, Boolean(d.text)) ? h('div', { style: S.stat }, t('card.artifact.medium') + '：' + mediaKindSummary(t, media, Boolean(d.text))) : null,
        gate.summary ? h('div', { style: { fontSize: 11.5, color: C.muted } }, textOf(gate.summary, 300)) : null,
        asArray(gate.reasons).length ? h('div', { style: { fontSize: 11.5, color: C.fail } }, asArray(gate.reasons).map(function (r) { return '· ' + textOf(r, 160); }).join('；')) : null,
        asArray(d.contracts).length ? h('div', { style: S.list }, asArray(d.contracts).slice(0, 8).map(function (c, i) {
          return h('div', { key: 'c' + i, style: { fontSize: 12 } },
            h(GateBadge, { status: c.status || 'unchecked', label: c.status || t('gate.unchecked') }),
            h('span', null, ' ' + (c.label || c.key || '')),
            c.summary ? h('span', { style: { color: C.muted } }, ' ' + textOf(c.summary, 120)) : null);
        })) : null,
        (function () {
          var review = d.review || {};
          var cues = asArray(review.cues);
          if (!cues.length) return null;
          var rest = Math.max(0, Number(review.cue_total || cues.length) - cues.length);
          return h('div', { style: S.col },
            review.director_source ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('result.director') + '：' + review.director_source) : null,
            h('div', { style: S.list }, cues.map(function (cue, i) {
              var bits = [cue.source, cue.space, cue.start_s != null ? Number(cue.start_s).toFixed(1) + 's' : ''].filter(Boolean).join(' · ');
              return h('div', { key: 'q' + i, style: { fontSize: 12 } },
                h('span', { style: { fontWeight: 600 } }, (cue.speaker || '') + '：'),
                h('span', null, textOf(cue.text, 120)),
                bits ? h('span', { style: { color: C.muted } }, ' ' + bits) : null);
            })),
            rest ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('result.cueMore', { n: rest })) : null);
        })(),
        d.text ? h('pre', { style: S.excerpt }, d.text) : null,
        d.truncated ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('result.truncated', { chars: d.text_chars == null ? '?' : d.text_chars })) : null,
        media.length ? h(MediaGrid, { items: media, onOpen: function (item) { openRightTab('zipx-assets', { projectId: d.project_id, step: d.step, path: item.path, url: item.url, kind: item.kind }); } }) : null,
        media.length && d.media_total > media.length ? h('div', { style: { fontSize: 11.5, color: C.muted } }, t('result.mediaMore', { shown: media.length, total: d.media_total })) : null);
      return phaseCard(t, props.block, d.label || t('result.title'), body, {
        kind: 'zipx-result',
        category: CATEGORY.artifact(t),
        categoryColor: C.accent,
        footer: footer,
      });
    }


    var SPECIFIC_CARDS = {
      // 2026-12-11（D2）：overview 并入 state(detail="full")。同一个工具会返回两种卡：
      // meta.kind === 'project_card' 走项目卡，否则走状态卡——按工具名分卡已经不够了。
      zipx_project_state: function (props) {
        var m = metaOf(props.block) || {};
        return m.kind === 'project_card' ? ProjectCard(props) : StateCard(props);
      },
      zipx_preview_action: DecisionCard,
      zipx_turn_receipt: TrailCard,
      zipx_progress: TrailCard,
      zipx_task_expert: TaskExpertCard,
      zipx_confirm_step: DispatchCard,
      zipx_abort: DispatchCard,
      zipx_watch_step: WatchCard,
      zipx_dispatch: DispatchCard,
      zipx_start: DispatchCard,
      zipx_start_episode: DispatchCard,
      zipx_regenerate_step: DispatchCard,
      zipx_regenerate_item: DispatchCard,
      zipx_resume_step: DispatchCard,
      zipx_artifacts: ArtifactsCard,
      zipx_step_result: ResultCard,
      zipx_read_asset: ResultCard,
      zipx_cost: CostCard,
      zipx_delivery: DeliveryCard,
      zipx_get_locks: LocksCard,
      zipx_refine_targets: RefineTargetsCard,
      zipx_repair_list: RepairListCard,
      zipx_list_projects: ProjectsCard,
      zipx_bind_project: BindCard,
      zipx_connect: ConnectCard,
    };