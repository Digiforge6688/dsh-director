    /* ── registrations ─────────────────────────────────────────────── */
    var ZIPX_TOOLS = [
      'zipx_abort', 'zipx_advance_preflight', 'zipx_artifacts', 'zipx_bind_project', 'zipx_chat', 'zipx_confirm_step',
      'zipx_connect', 'zipx_cost', 'zipx_create_project', 'zipx_delivery', 'zipx_dispatch', 'zipx_events',
      'zipx_get_blueprint', 'zipx_get_locks', 'zipx_list_episodes', 'zipx_list_projects', 'zipx_preview_action',
      'zipx_progress', 'zipx_project_overview', 'zipx_project_state', 'zipx_read_asset', 'zipx_regenerate_item',
      // 2026-11-21：这两张卡早就写好了（SPECIFIC_CARDS），但没登记进 toolview ⇒ 运行时一直
      // 落到 GenericCard。工具数一致性门禁（check-panel）把它抓出来了。
      'zipx_refine_targets', 'zipx_repair_list',
      'zipx_step_result', 'zipx_run_gate', 'zipx_update_project_input', 'zipx_update_story_outline',
      'zipx_regenerate_step', 'zipx_repair_action', 'zipx_resume_step', 'zipx_review_project', 'zipx_rollback_step',
      'zipx_sign_lock', 'zipx_start', 'zipx_start_episode', 'zipx_timeline', 'zipx_turn_receipt',
      'zipx_unbind_project', 'zipx_update_blueprint', 'zipx_watch_step', 'zipx_watch_turn',
      'zipx_update_project', 'zipx_creator_kb', 'zipx_collab', 'zipx_task_expert',
      // P0/P1（2026-11-23）：导演原语 —— spec/brief/write/review/ready/plan/approve/run/render/compare。
      'zipx_spec', 'zipx_brief', 'zipx_write', 'zipx_review', 'zipx_ready',
      'zipx_plan', 'zipx_approve', 'zipx_run', 'zipx_render', 'zipx_compare',
      // P2（2026-11-23）：连续性圣经只读视图（MCP 已有同名原语，插件侧补上同一入口）。
      'zipx_continuity',
    ];

    function slot(ctx, name, options, component) {
      try {
        ctx.slots.inject(name, function () {
          return ctx.slots.register(options, component);
        });
      } catch (error) {
        try { console.warn('[zipx] slot ' + name + ' unavailable: ' + String(error && error.message ? error.message : error)); } catch (e) { /* no console */ }
      }
    }

    exports.inject = ['slots', 'locale', 'timer'];
    exports.apply = function apply(ctx) {
      RUNTIME.ctx = ctx;
      try {
        var here = new URL(window.location.href);
        RUNTIME.studioUrl = (here.searchParams.get('zipx_studio') || (here.protocol + '//' + here.hostname + ':3000')).replace(/\/+$/, '');
        // 2026-11-23（B16）：默认就是薄壳（项目 Chip + 工作台 + 产物 + 交付），
        // ?zipx_shell=full 才恢复旧导航；?zipx_shell=legacy 仍可打开整页 Studio。
        RUNTIME.shell = here.searchParams.get('zipx_shell') || (window.__ZIPX_DSH_SHELL__ || 'thin');
        RUNTIME.thinShell = RUNTIME.shell !== 'full' && RUNTIME.shell !== 'legacy';
        RUNTIME.lastSessionId = '';
        // Studio → DSH 反向进入（DshProjectHandoff 生成的链接带 zipx_project）：
        // 打开页面即绑定到该会话，用户不必再选一次。绑定仍是 ProjectChip 的职责。
        var handoff = here.searchParams.get('zipx_project') || '';
        if (/^[0-9a-fA-F-]{8,40}$/.test(handoff)) RUNTIME.pendingProject = handoff;
        // 深链：?zipx_new=idea|novel|script 直接打开对应模式的创建向导（hero 三入口同一条路径）。
        var newMode = here.searchParams.get('zipx_new') || '';
        if (newMode === 'idea' || newMode === 'novel' || newMode === 'script') RUNTIME.pendingCreate = { mode: newMode };
      } catch (e) {
        RUNTIME.studioUrl = 'http://localhost:3000';
        RUNTIME.shell = 'conversation';
      }
      var t = ctx.locale.bind(NS);
      ctx.effect(function () { return ctx.locale.register(NS, { zh: ZH, en: EN }); }, 'zipx: dictionaries');

      // The only full-screen panel: project library (or the explicit legacy shell).
      // 薄壳模式不注册第二套导航：项目仍可通过会话头部 Chip / hero 入口打开。
      if (!RUNTIME.thinShell) {
        slot(ctx, 'sidebar.panellist', {
          name: 'sidebar.panellist', id: 'zipx', order: 20, locale: NS,
          label: function () { return t('panel'); },
        }, ZipxIcon);
        slot(ctx, 'main', {
          name: 'main', key: 'zipx', locale: NS,
          inject: function () { return { studioUrl: RUNTIME.studioUrl }; },
        }, RUNTIME.shell === 'legacy' ? LegacyStudio : ProjectLibrary);
      }

      // Conversation-first surfaces.
      slot(ctx, 'conversation.session.header.actions', {
        name: 'conversation.session.header.actions', id: 'zipx-project', order: 100, locale: NS,
      }, ProjectChip);
      slot(ctx, 'conversation.composer.dock', {
        name: 'conversation.composer.dock', id: 'zipx-status', order: 50, locale: NS,
      }, ComposerStatus);
      slot(ctx, 'conversation.hero.options', {
        name: 'conversation.hero.options', id: 'zipx-hero', order: 30, locale: NS,
      }, HeroOptions);

      // Native cards: one keyed view per tool, specific where it matters.
      for (var i = 0; i < ZIPX_TOOLS.length; i += 1) {
        var toolName = ZIPX_TOOLS[i];
        slot(ctx, 'tool.call.toolview', {
          name: 'tool.call.toolview', key: toolName, order: 10, locale: NS,
        }, SPECIFIC_CARDS[toolName] || GenericCard);
      }

      // Settings page: connection, account, credits, budget, diagnosis.
      slot(ctx, 'settings.section', {
        name: 'settings.section', id: 'zipx', order: 60, locale: NS,
        label: function () { return t('settings.nav'); },
      }, SettingsSection);

      // Right-side workbench tabs: **only three**, in both shells (R4 §6.4).
      // 导演台 / 资产 / 交付 取代了原来的 thin 3 + full 8。未注册的 tab 组件
      // （ArtifactTab / KnowledgeTab / ReviewTab / LegacyStudioTab / SettingsTab）
      // 代码保留，但不再挂到右栏；知识库与连接设置仍在全局设置那一页里。
      // The seat keys on the tab type's registration id, not on the openTab kind.
      slot(ctx, 'sidebar.right.pane.tab', { name: 'sidebar.right.pane.tab', key: 'dsh-director/workbench', locale: NS }, WorkbenchTab);
      slot(ctx, 'sidebar.right.pane.tab', { name: 'sidebar.right.pane.tab', key: 'dsh-director/assets', locale: NS }, AssetsTab);
      slot(ctx, 'sidebar.right.pane.tab', { name: 'sidebar.right.pane.tab', key: 'dsh-director/delivery', locale: NS }, DeliveryTab);
      if (typeof ctx.inject === 'function') ctx.inject(['sidebarRightTabs'], function (scope) {
        var tabs = scope.sidebarRightTabs;
        var defs = [
          { id: 'dsh-director/workbench', kind: 'zipx-workbench', title: 'workbench.tabTitle', guide: [{ id: 'open', order: 10, title: 'workbench.open', description: 'panel.hint' }] },
          { id: 'dsh-director/assets', kind: 'zipx-assets', title: 'assets.title' },
          { id: 'dsh-director/delivery', kind: 'zipx-delivery', title: 'deliveryTab.title' },
        ];
        for (var d = 0; d < defs.length; d += 1) {
          (function (def) {
            ctx.effect(function () {
              return tabs.register({
                id: def.id,
                kind: def.kind,
                multiple: false,
                priority: 'builtin',
                title: function () { return t(def.title); },
                guide: def.guide ? def.guide.map(function (g) {
                  return {
                    id: g.id, order: g.order,
                    title: function () { return t(g.title); },
                    description: function () { return t(g.description); },
                  };
                }) : undefined,
              });
            }, 'zipx:tab:' + def.kind);
          })(defs[d]);
        }
      });

      registerCommands(ctx, t);
      registerProjectTrigger(ctx, t);
      registerObjectTrigger(ctx, t);
    };
