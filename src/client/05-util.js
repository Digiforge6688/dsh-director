    /* ── small helpers ─────────────────────────────────────────────── */
    function fill(text, params) {
      if (!params) return String(text);
      return String(text).replace(/\{(\w+)\}/g, function (m, k) {
        return params[k] === undefined || params[k] === null ? m : String(params[k]);
      });
    }
    function isObj(value) { return value !== null && typeof value === 'object'; }
    function asArray(value) { return Array.isArray(value) ? value : []; }
    function textOf(value, max) {
      if (value === null || value === undefined) return '';
      var raw = typeof value === 'string' ? value : String(value);
      return raw.length > (max || 240) ? raw.slice(0, max || 240) + '…' : raw;
    }
    function shortId(value) { return String(value || '').slice(0, 8); }

    /**
     * DSH 的主题变量是 **--dsw-alias-***（ui-theme 的语义别名），不是旧的 --dsh 颜色变量。
     * 旧值全库 0 命中：深色主题下卡片拿不到背景/文字色，落成宿主默认的白块。
     *
     * 每个值都是「token → light-dark(亮, 暗)」两级：宿主注入了 token 就跟宿主；
     * 没有注入（旧版/独立渲染/测试）时，亮暗两套回退都成立，不再写死单一颜色。
     * 颜色只在这里定义，卡片/面板/按钮/代码块都从这里取。
     */
    var C = {
      bg: 'var(--dsw-alias-bg-base, light-dark(#fbfbfc, #151517))',
      raised: 'var(--dsw-alias-bg-layer-2, light-dark(#f7f7f8, #232326))',
      border: 'var(--dsw-alias-border-l3, light-dark(rgba(0,0,0,0.12), rgba(255,255,255,0.16)))',
      text: 'var(--dsw-alias-label-primary, light-dark(#1f2328, #ececf0))',
      muted: 'var(--dsw-alias-label-tertiary, light-dark(#6b7280, #a3a7b0))',
      accent: 'var(--dsw-alias-link, light-dark(#2563eb, #6aa7ff))',
      pass: 'var(--dsw-alias-state-success-primary, light-dark(#0f7b58, #4ec98a))',
      warn: 'var(--dsw-alias-state-warn-primary, light-dark(#8a5c00, #f0b024))',
      fail: 'var(--dsw-alias-state-error-primary, light-dark(#b42318, #ff6b64))',
      // unchecked / unknown 一律走 idle（灰），绝不落成 pass 绿。
      flat: 'var(--dsw-alias-state-idle-primary, light-dark(#6b7280, #8b909a))',
      onAccent: 'var(--dsw-alias-label-primary-foreground, light-dark(#fbfbfc, #151517))',
      codeBg: 'var(--dsw-alias-markdown-code-block, light-dark(rgba(0,0,0,0.06), rgba(255,255,255,0.08)))',
      inlineBg: 'var(--dsw-alias-markdown-inline-code, light-dark(rgba(0,0,0,0.05), rgba(255,255,255,0.07)))',
      mediaBg: 'var(--dsw-alias-bg-mask-photo, #000)',
    };
    var TINT = {
      accent: 'var(--dsw-alias-state-business-tertiary, light-dark(rgba(37,99,235,0.10), rgba(106,167,255,0.18)))',
      pass: 'var(--dsw-alias-state-success-tertiary, light-dark(rgba(15,123,88,0.10), rgba(78,201,138,0.18)))',
      warn: 'var(--dsw-alias-state-warn-tertiary, light-dark(rgba(138,92,0,0.10), rgba(240,176,36,0.18)))',
      fail: 'light-dark(rgba(180,35,24,0.10), rgba(255,107,100,0.18))',
      flat: 'light-dark(rgba(107,114,128,0.10), rgba(139,144,154,0.18))',
    };
    var MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    var S = {
      root: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, background: C.bg, color: C.text, fontSize: 13, lineHeight: 1.5, fontFamily: 'inherit' },
      header: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', minHeight: 48, flex: '0 0 auto', flexWrap: 'wrap', borderBottom: '1px solid ' + C.border },
      title: { fontSize: 14, fontWeight: 650, margin: 0 },
      sub: { fontSize: 11.5, color: C.muted },
      spacer: { flex: '1 1 auto' },
      body: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: 16 },
      row: { display: 'flex', alignItems: 'center', gap: 8 },
      col: { display: 'flex', flexDirection: 'column', gap: 8 },
      btn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 8, border: '1px solid ' + C.border, background: C.bg, color: C.text, cursor: 'pointer', font: 'inherit', fontSize: 12 },
      primary: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 28, padding: '0 12px', borderRadius: 8, border: '1px solid transparent', background: 'var(--dsw-alias-button-primary-fill, light-dark(#1f2328, #f2f2f4))', color: C.onAccent, cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 600 },
      ghost: { display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 9px', borderRadius: 999, border: '1px solid ' + C.border, background: 'transparent', color: C.muted, cursor: 'pointer', font: 'inherit', fontSize: 11.5 },
      pill: { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 8px', borderRadius: 999, fontSize: 11, border: '1px solid currentColor', whiteSpace: 'nowrap' },
      dot: { width: 6, height: 6, borderRadius: 999, background: 'currentColor', flex: '0 0 auto' },
      input: { height: 30, padding: '0 9px', borderRadius: 8, border: '1px solid ' + C.border, background: C.bg, color: 'inherit', font: 'inherit', fontSize: 12.5, outline: 'none' },
      card: { border: '1px solid ' + C.border, borderRadius: 10, background: C.raised, padding: '10px 12px' },
      cardHead: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 },
      cardTitle: { fontSize: 12.5, fontWeight: 650 },
      category: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 },
      categoryBar: { width: 3, height: 12, borderRadius: 999, flex: '0 0 auto' },
      stageRow: { display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '4px 6px', borderRadius: 7, border: '1px solid transparent', background: 'transparent', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' },
      stageRowOn: { background: TINT.accent, borderColor: C.accent },
      stageDot: { width: 7, height: 7, borderRadius: 999, flex: '0 0 auto' },
      seg: { flex: '1 1 0', height: 6, borderRadius: 999, minWidth: 3 },
      stat: { fontSize: 11.5, color: C.muted, whiteSpace: 'nowrap' },
      kv: { display: 'flex', gap: 8, fontSize: 12, alignItems: 'baseline' },
      kvKey: { color: C.muted, minWidth: 64, flex: '0 0 auto', fontSize: 11.5 },
      kvVal: { flex: '1 1 auto', minWidth: 0, wordBreak: 'break-word' },
      muted: { color: C.muted },
      err: { color: C.fail },
      mono: { fontFamily: MONO, fontSize: 11 },
      code: { display: 'block', padding: '5px 7px', borderRadius: 7, background: C.codeBg, fontFamily: MONO, fontSize: 11, wordBreak: 'break-all' },
      bar: { height: 6, borderRadius: 999, background: TINT.flat, overflow: 'hidden' },
      barFill: { height: '100%', background: C.accent, transition: 'width .2s ease' },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 },
      thumb: { border: '1px solid ' + C.border, borderRadius: 8, overflow: 'hidden', background: C.mediaBg, cursor: 'pointer' },
      thumbImg: { display: 'block', width: '100%', height: 90, objectFit: 'cover' },
      video: { width: '100%', maxHeight: 260, background: C.mediaBg, borderRadius: 8, display: 'block' },
      list: { display: 'flex', flexDirection: 'column', gap: 6 },
      item: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 9, border: '1px solid ' + C.border, background: C.bg, cursor: 'pointer', color: 'inherit', font: 'inherit', textAlign: 'left', width: '100%' },
      itemOn: { background: TINT.accent, borderColor: C.accent },
      badge: { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '0 7px', height: 18, borderRadius: 999, fontSize: 10.5, fontWeight: 600 },
      empty: { padding: 24, textAlign: 'center', color: C.muted, fontSize: 12.5 },
      sep: { height: 1, background: C.border, margin: '8px 0' },
      link: { color: C.accent, cursor: 'pointer', textDecoration: 'none', fontSize: 12 },
      nowrap: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      scrollX: { display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 },
      // 2026-11-17：产物正文节选（保留换行、限高滚动，不把整章塞爆卡片）。
      excerpt: { margin: 0, maxHeight: 220, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', padding: '6px 8px', borderRadius: 7, background: C.inlineBg, fontFamily: 'inherit', fontSize: 12, lineHeight: 1.6 },
    };

    function gateColor(status) {
      if (status === 'pass') return C.pass;
      if (status === 'warn') return C.warn;
      if (status === 'fail') return C.fail;
      return C.flat;
    }
    function gateLabel(t, status) {
      if (status === 'pass' || status === 'warn' || status === 'fail' || status === 'unchecked') return t('gate.' + status);
      if (status === 'not_applicable') return t('gate.notApplicable');
      return t('gate.unknown');
    }
    /**
     * 门禁四态共用的分数口径（F）：没评就写「未评分」，绝不画 0。
     * 返回空串表示「这一版根本没有门禁记录」，由调用方决定是否显示。
     */
    function gateScoreText(t, gate) {
      if (!gate || typeof gate !== 'object') return '';
      var raw = gate.score;
      if (raw === null || raw === undefined || raw === '') return t('gate.unscored');
      var score = Number(raw);
      if (!isFinite(score)) return t('gate.unscored');
      return t('result.score', { score: score.toFixed(2), threshold: gate.threshold === null || gate.threshold === undefined ? '?' : gate.threshold });
    }
    /** 每步状态 → 语义色（完成/当前/未开始/失败/未知），卡片与右栏共用。 */
    function stageTone(stage, currentStep) {
      if (!stage) return C.flat;
      var gate = stage.gate && stage.gate.state ? stage.gate.state : (stage.gate || '');
      if (gate === 'fail' || stage.state === 'failed') return C.fail;
      if (stage.state === 'approved') return C.pass;
      if (String(stage.id || '') === String(currentStep || '')) return C.accent;
      if (stage.state === 'generating') return C.warn;
      if (stage.state === 'unknown') return C.flat;
      return C.flat;
    }
    /** 付费动作集合：只用于「本轮付费几次」的展示计数，不参与放行判断。 */
    var PAID_ACTIONS = {
      advance_step: 1, confirm_step: 1, regenerate: 1, regenerate_step: 1, regenerate_item: 1,
      resume: 1, resume_step: 1, start: 1, start_workflow: 1, start_episode: 1,
      modify: 1, style_adjust: 1, batch_modify: 1, restart: 1, render: 1,
    };
    function paidActionCount(actions) {
      var list = asArray(actions);
      var n = 0;
      for (var i = 0; i < list.length; i += 1) {
        var key = typeof list[i] === 'string' ? list[i] : String((list[i] && (list[i].type || list[i].action)) || '');
        if (PAID_ACTIONS[key]) n += 1;
      }
      return n;
    }
    function fmtDuration(seconds) {
      var value = Number(seconds);
      if (!isFinite(value) || value < 0) return '';
      if (value < 60) return Math.round(value) + 's';
      var min = Math.floor(value / 60);
      var sec = Math.round(value % 60);
      return min + 'm' + (sec ? ' ' + sec + 's' : '');
    }
    /** Studio 深链的唯一拼法：/studio/{id}?tab={step}&panel={panel}。 */
    function studioLink(projectId, step, panel) {
      if (!projectId) return '';
      var base = String(RUNTIME.studioUrl || '').replace(/\/+$/, '');
      if (!base) return '';
      var q = [];
      if (step) q.push('tab=' + encodeURIComponent(String(step)));
      q.push('panel=' + encodeURIComponent(String(panel || 'record')));
      return base + '/studio/' + encodeURIComponent(String(projectId)) + '?' + q.join('&');
    }
    function openStudioLink(projectId, step, panel) {
      var url = studioLink(projectId, step, panel);
      if (!url) return false;
      try {
        if (typeof window !== 'undefined' && typeof window.open === 'function') {
          window.open(url, '_blank', 'noopener');
          return true;
        }
      } catch (e) { /* fall through */ }
      try {
        if (typeof window !== 'undefined' && window.location) { window.location.href = url; return true; }
      } catch (e) { /* fall through */ }
      return false;
    }
    /** 幂等键：一次「确认」= 一个键；重放不会二次扣费。 */
    function idempotencyKey(projectId, action) {
      return 'dsh-' + String(projectId || '').slice(0, 12) + '-' + String(action || 'run').replace(/[^a-z0-9_]/gi, '')
        + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }
    function fmtTime(iso) {
      if (!iso) return '—';
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      try { return d.toLocaleString(); } catch (e) { return String(iso); }
    }
    function pct(produced, expected) {
      var p = Number(produced), e = Number(expected);
      if (!isFinite(p) || !isFinite(e) || e <= 0) return null;
      return Math.max(0, Math.min(100, Math.round((p / e) * 100)));
    }

    /* ── same-origin calls (token stays on the Host) ───────────────── */
    function call(path, init) {
      var options = init || {};
      var url = path.indexOf('/zipx-') === 0 ? path : API + path;
      return fetch(url, {
        method: options.method || 'GET',
        headers: Object.assign({ Accept: 'application/json' }, options.headers || {}),
        body: options.body,
        signal: options.signal,
      }).then(function (res) {
        return res.text().then(function (text) {
          var json = null;
          try { json = JSON.parse(text); } catch (e) { json = null; }
          return { ok: res.ok, status: res.status, json: json, text: text };
        });
      }).catch(function (error) {
        return { ok: false, status: 0, json: null, text: String(error && error.message ? error.message : error), network: true };
      });
    }
    /**
     * 面板里的**免费写动作**（采纳 / 退回 / 重同步）直接落到后端。
     *
     * 它们不生成任何东西、不花 credits，让模型转述一遍只会多一次误读：用户在面板点了
     * "采纳"，却要等模型理解这句话再调 `zipx_repair_action`，中间任何一步没对上，
     * 面板就静默地什么都没发生。付费动作（推进 / 重做）不在这里——那是唯一带确认的路径。
     */
    function repairAction(projectId, repairId, action) {
      if (!projectId || !repairId || !action) {
        return Promise.resolve({ ok: false, status: 0, json: null, text: 'missing repair args' });
      }
      return call('/project/' + encodeURIComponent(projectId) + '/repair/'
        + encodeURIComponent(repairId) + '/' + encodeURIComponent(action),
        { method: 'POST', headers: { Accept: 'application/json' } });
    }

    /** 产物版本的判据（工作台与卡片共用）：不是"节选变了没有"。 */
    function stepResultKey(json) {
      return [
        json && json.updated_at ? json.updated_at : '',
        json && json.status ? json.status : '',
        json && json.has_content === true ? '1' : '0',
        json && json.text_chars != null ? json.text_chars : '',
      ].join('|');
    }

    /**
     * 卡片自己盯产物：这一步落盘了就把预览换成真产物。
     *
     * 后台任务结束时 DSH 只回一条完成通知（文本），没有"job → 卡片"的宿主写接口；
     * 若模型没按纪律补调 zipx_step_result，会话里就永远停在「运行中」。所以卡片
     * 自己读一次 /result（brief，几 KB）：已经有产物 ⇒ 拉一次完整预览并停；
     * 还没有 ⇒ 每 5 秒看一次，最多 5 分钟。停止条件都是真实事实（has_content /
     * 版本换了 / 超时），不看节选文本。
     */
    function useStepPreview(projectId, step, initial, opts) {
      var preview = useState(initial || null);
      var state = useRef({ key: initial ? stepResultKey(initial) : '', tries: 0, done: false });
      useEffect(function () {
        if (!projectId || !step) return;
        var timer = null;
        var poll = function () {
          if (typeof document !== 'undefined' && document.hidden) return;
          void call('/project/' + encodeURIComponent(projectId) + '/result?step=' + encodeURIComponent(step)
            + '&brief=1').then(function (res) {
            if (!res.ok || !res.json) return;
            var json = res.json;
            var key = stepResultKey(json);
            if (json.has_content === true && key !== state.current.key) {
              state.current.key = key;
              void call('/project/' + encodeURIComponent(projectId) + '/result?step=' + encodeURIComponent(step)
                + '&full=1&max_media=6').then(function (fullRes) {
                if (!fullRes.ok || !fullRes.json) return;
                state.current.done = true;
                if (timer) { clearInterval(timer); timer = null; }
                preview[1](fullRes.json);
              });
              return;
            }
            if (json.has_content === true) { state.current.done = true; if (timer) { clearInterval(timer); timer = null; } }
          });
        };
        // 首次立刻看一眼（历史卡片：产物早就在了，一次请求就复原，不必等 5 秒）。
        poll();
        if (state.current.done) return;
        var max = (opts && opts.maxTries) || 60;
        timer = setInterval(function () {
          if (state.current.done) { clearInterval(timer); timer = null; return; }
          state.current.tries += 1;
          if (state.current.tries > max) { clearInterval(timer); timer = null; return; }
          poll();
        }, (opts && opts.intervalMs) || 5000);
        return function () { if (timer) clearInterval(timer); };
      }, [projectId, step]);
      return preview;
    }

    function apiErrorText(t, res) {
      if (!res) return t('error.http', { status: '?' });
      if (res.status === 0) return t('error.network') + (res.text ? ' · ' + textOf(res.text, 160) : '');
      var body = res.json;
      var code = body && (body.code || (body.detail && body.detail.code));
      var message = body && (body.message || (body.detail && body.detail.message) || body.detail);
      var head = t('error.http', { status: res.status });
      if (code) head += ' · ' + code;
      if (message && typeof message === 'string') head += ' · ' + message.slice(0, 200);
      return head;
    }

    /* ── host navigation helpers ───────────────────────────────────── */
    function openLibrary() {
      try {
        var layout = RUNTIME.ctx && RUNTIME.ctx.get('layout');
        if (layout && typeof layout.selectPanel === 'function') { layout.selectPanel('zipx'); return true; }
      } catch (e) { /* no layout service */ }
      return false;
    }
    function closeLibrary() {
      try {
        var layout = RUNTIME.ctx && RUNTIME.ctx.get('layout');
        if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null);
      } catch (e) { /* no layout service */ }
    }
    function openRightTab(kind, params) {
      try {
        var sidebar = RUNTIME.ctx && RUNTIME.ctx.get('sidebarRight');
        if (sidebar && typeof sidebar.openTab === 'function') { sidebar.openTab(kind, { params: params }); return true; }
      } catch (e) { /* no right sidebar */ }
      return false;
    }
    // 右栏只保留 3 个 tab（导演台/资产/交付），连接设置不再有右栏挂载点。
    // 配对/账号仍然只有一处：DSH 全局设置 →「DSH导演」（settings.section 同一组件）。
    /**
     * 产物落盘后把审查面板打开到这一步（2026-11-21，业主「成果返回后直接在右侧栏看全文」）。
     *
     * 同一 (project, step, updated_at) 只自动开一次：会话回放/刷页时历史卡片也会挂载，
     * 没有这道闸门就会反复抢焦点。有新版（updated_at 变了）才再开。
     */
    var REVIEW_TIMER = null;
    function autoOpenReview(projectId, step, updatedAt) {
      if (!projectId || !step) return false;
      var key = String(projectId) + '|' + String(step) + '|' + String(updatedAt || '');
      try {
        if (window.sessionStorage) {
          if (window.sessionStorage.getItem('zipx_review_opened') === key) return false;
          window.sessionStorage.setItem('zipx_review_opened', key);
        }
      } catch (e) { /* 无 storage 时按本次挂载为准 */ }
      // 会话回放时多张历史卡会在同一帧挂载：只让**最后**一张真正打开，
      // 否则右侧栏会按历史顺序被反复导航一遍。
      if (REVIEW_TIMER) clearTimeout(REVIEW_TIMER);
      REVIEW_TIMER = setTimeout(function () {
        REVIEW_TIMER = null;
        openRightTab('zipx-workbench', { projectId: String(projectId), step: String(step) });
      }, 350);
      return true;
    }
    /**
     * 面板按钮从不说"我做了"：它们只把意图变成用户自己的一条消息，由对话与批准卡决定。
     *
     * 关键事实（2026-11-17 查明）：`inputActions` 只发给**会话作用域**的 slot
     * （header / composer dock / hero）；`main` 面板与右栏 tab 拿不到，而且打开 main 面板时
     * 对话会被替换卸载 —— 所以面板按钮此前是"点了没反应"。这里做两件事：
     *   1. 会话作用域组件把 inputActions 记到 RUNTIME（面板可从那里取）；
     *   2. 取不到就先回对话，等它挂载后再投递（最多约 1.4 秒）。
     */
    function rememberInputActions(props) {
      try {
        if (props && props.inputActions && typeof props.inputActions.setDraft === 'function') {
          RUNTIME.inputActions = props.inputActions;
        }
      } catch (e) { /* input locked */ }
    }
    function deliverToComposer(actions, text) {
      if (!actions || typeof actions.setDraft !== 'function') return false;
      try {
        actions.setDraft(String(text || ''));
        if (typeof actions.submit !== 'function') return false;
        actions.submit();
        return true;
      } catch (e) { return false; }
    }
    function currentInputActions(props) {
      var direct = props && props.inputActions;
      if (direct && typeof direct.setDraft === 'function') return direct;
      return RUNTIME.inputActions && typeof RUNTIME.inputActions.setDraft === 'function' ? RUNTIME.inputActions : null;
    }
    function sendToDirector(props, text) {
      if (deliverToComposer(currentInputActions(props), text)) return true;
      if (typeof setInterval !== 'function') return false;
      // 面板里点按钮 = 想对导演说一句话：先把画面切回对话，再等输入框挂载后投递。
      closeLibrary();
      var tries = 0;
      var timer = setInterval(function () {
        tries += 1;
        if (deliverToComposer(currentInputActions(null), text)) { clearInterval(timer); return; }
        if (tries >= 12) {
          clearInterval(timer);
          // 不说"已发送"：投递失败要让用户看见，而不是以为点坏了。
          pushNotice('没找到对话输入框：请直接在对话里说这句话 — ' + String(text || '').slice(0, 80));
        }
      }, 120);
      return false;
    }

    /* ── icons ─────────────────────────────────────────────────────── */
    function ZipxIcon(props) {
      var size = (props && props.size) || 16;
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 1.7, y: 3.2, width: 12.6, height: 9.6, rx: 1.6 }),
        h('path', { d: 'M1.7 6.2h12.6' }),
        h('path', { d: 'M5.2 3.2 3.9 6.2M9.4 3.2 8.1 6.2M13.4 3.2 12.1 6.2' }));
    }
    function ChevronIcon() {
      return h('svg', { width: 10, height: 10, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': 'true' }, h('path', { d: 'M4 6l4 4 4-4' }));
    }
    function PlayIcon() {
      return h('svg', { width: 11, height: 11, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': 'true' }, h('path', { d: 'M4 2.5v11l9-5.5-9-5.5Z' }));
    }
    function RefreshIcon() {
      return h('svg', { width: 11, height: 11, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M13 8a5 5 0 1 1-1.5-3.6' }), h('path', { d: 'M13 2v3.4h-3.4' }));
    }
