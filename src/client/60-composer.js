    /* ── composer status strip ─────────────────────────────────────── */
    function ComposerStatus(props) {
      var t = props.t;
      var store = useZipxStore();
      var sid = String(props.sessionId || '');
      useEffect(function () {
        rememberInputActions(props);
        if (!sid) return;
        RUNTIME.lastSessionId = sid;
        void loadSession(sid);
      }, [sid]);
      // 2026-12-04：母项目绑定后，真正在跑的是某一集（《坐井观天》第1集 keyframes）。
      // 只显示母项目 current=episodes 等于「右侧栏没有创作过程」；这里按 current_scope
      // 打开右栏工作台并落到那一集/那一步。每个 project+scope+step 只自动开一次，
      // 用户关掉后不抢焦点。
      useEffect(function () {
        if (!store.projectId || !store.state) return;
        var sc = store.state.current_scope || {};
        var scStep = String(sc.current_step || '');
        if (sc.kind !== 'episode' || !sc.project_id) return;
        if (EPISODE_STEPS.indexOf(scStep) < 0) return;
        var key = String(store.projectId) + '|' + String(sc.project_id) + '|' + scStep;
        if (RUNTIME.autoWorkbenchKey === key) return;
        var opened = openRightTab('zipx-studio', { projectId: String(sc.project_id), step: scStep });
        if (opened) RUNTIME.autoWorkbenchKey = key;
      }, [store.projectId, store.state]);
      if (!store.projectId || !store.state) return null;
      var current = store.state.current || {};
      var gate = store.state.gates ? store.state.gates.overall : 'unchecked';
      var cost = store.cost || {};
      var credits = cost.estimate_calls;
      var paid = cost.paid === true || credits !== null && credits !== undefined;
      var generating = current.is_locked === true;
      var advance = function () {
        sendToDirector(props, '推进' + (current.label ? '「' + current.label + '」' : '当前步骤') + '，先预检再按批准执行。');
      };
      return h('div', {
        style: { display: 'flex', alignItems: 'center', gap: 8, padding: '2px 2px 4px', fontSize: 11.5, color: C.muted, flexWrap: 'wrap' },
        'data-zipx-composer': 'status',
      },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, color: C.text, fontWeight: 600 } },
          h(ZipxIcon, { size: 12 }), current.label || current.step || t('composer.noProject')),
        h(GateBadge, { status: gate, label: gateLabel(t, gate) }),
        generating
          ? h(Badge, { color: C.warn, tint: TINT.warn, dot: true }, t('composer.generating', { produced: current.produced ?? '?', expected: current.expected ?? '?' }))
          : h('span', null, t('composer.idle')),
        h('span', null, paid ? (credits === null || credits === undefined ? t('composer.costUnknown') : t('composer.cost', { credits: credits })) : t('preview.free')),
        h('span', { style: S.spacer }),
        h(Btn, { primary: true, disabled: generating, onClick: advance }, t('composer.advance')));
    }
