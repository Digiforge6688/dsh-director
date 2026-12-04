    /* ── slash commands and @project references ────────────────────── */
    function registerCommands(ctx, t) {
      if (typeof ctx.inject !== 'function') return;
      // commandUi 在 apply 时还没就绪：ctx.get() 会返回 undefined，整组 /zipx*
      // 命令会被静默跳过（2026-12-03 真机：输入 / 只有宿主命令）。等 service 可用再注册。
      ctx.inject(['commandUi'], function (scope) {
        var ui = scope && scope.commandUi;
        if (!ui || typeof ui.register !== 'function') return;
        function add(name, labelKey, descKey, run) {
          try {
            ctx.effect(function () {
              return ui.register({
                name: name,
                label: function () { return t(labelKey); },
                description: function () { return t(descKey); },
                available: function () { return true; },
                ui: { kind: 'action', run: run },
              });
            }, 'zipx:command:' + name);
          } catch (e) { /* a duplicate name must not break the plugin */ }
        }
        add('zipx', 'command.zipx', 'command.zipxDesc', function () { openLibrary(); });
        add('zipx-status', 'command.status', 'command.statusDesc', function () {
          if (!openRightTab('zipx-workbench', {})) openLibrary();
        });
        add('zipx-doctor', 'command.doctor', 'command.doctorDesc', function () {
          if (!openRightTab('zipx-workbench', { view: 'doctor' })) openLibrary();
        });
        // 一条命令一个入口，全部复用已有动作（不新造界面）：新建走创建向导，其余开右栏 tab。
        add('zipx-new', 'command.new', 'command.newDesc', function () {
          RUNTIME.pendingCreate = { mode: 'idea' };
          if (!openLibrary()) RUNTIME.pendingCreate = null;
        });
        add('zipx-assets', 'command.assets', 'command.assetsDesc', function () {
          if (!openRightTab('zipx-assets', {})) openLibrary();
        });
        // 右栏只剩 3 个 tab（导演台/资产/交付）：知识库入口统一回设置页，
        // 不再注册一个打不开的 /zipx-know 命令。
        add('zipx-deliver', 'command.deliver', 'command.deliverDesc', function () {
          if (!openRightTab('zipx-delivery', {})) openLibrary();
        });
        // 方案 §6.5 的 / 命令：每条只是把一句人话投进 composer，不新造写路径。
        // 付费（/next、/redo）也只说"先预检/先报价"，真正的执行仍走决定卡。
        add('state', 'command.state', 'command.stateDesc', function () {
          if (!openRightTab('zipx-workbench', {})) openLibrary();
        });
        add('review', 'command.review', 'command.reviewDesc', function () {
          sendToDirector(null, t('command.reviewAsk'));
        });
        add('next', 'command.next', 'command.nextDesc', function () {
          sendToDirector(null, t('command.nextAsk'));
        });
        add('redo', 'command.redo', 'command.redoDesc', function () {
          sendToDirector(null, t('command.redoAsk'));
        });
        add('fix', 'command.fix', 'command.fixDesc', function () {
          sendToDirector(null, t('command.fixAsk'));
        });
        add('cost', 'command.cost', 'command.costDesc', function () {
          sendToDirector(null, t('command.costAsk'));
        });
      });
    }

    function registerProjectTrigger(ctx, t) {
      if (typeof ctx.inject !== 'function') return;
      // inputTriggers 在 apply 时还没就绪：ctx.get() 会返回 undefined，静默跳过注册
      // （2026-12-03 真机：@ 里从来没有 ZipX 项目/镜头组）。等 service 可用再注册。
      ctx.inject(['inputTriggers'], function (scope) {
        var triggers = scope && scope.inputTriggers;
        if (!triggers || typeof triggers.registerSource !== 'function') return;
        try {
        ctx.effect(function () {
          return triggers.registerSource({
            trigger: '@',
            name: 'zipx-projects',
            order: 40,
            showGroupTitle: true,
            candidates: function () {
              return call('/projects?page=1&page_size=30&gates=1').then(function (res) {
                if (!res.ok || !res.json) return [];
                return asArray(res.json.items).map(function (item) {
                  return {
                    name: shortId(item.id),
                    label: item.title || shortId(item.id),
                    description: (item.current_step || '') + ' · ' + (item.gates || 'unknown'),
                    value: item.id,
                    hint: item.id,
                  };
                });
              });
            },
            onPick: function (pick) {
              var id = String((pick.candidate && pick.candidate.value) || '');
              var label = String((pick.candidate && pick.candidate.label) || id);
              try {
                if (pick.session && pick.session.sessionId && id) void bindProject(pick.session.sessionId, id);
              } catch (e) { /* binding is best-effort */ }
              return {
                insert: {
                  source: 'zipx-project',
                  ref: id,
                  label: label,
                  appearance: 'session',
                  clipboardText: '@' + label,
                },
              };
            },
            codec: {
              clipboardText: function (ref) { return '@' + String(ref || ''); },
              serialize: function (ref) { return Promise.resolve('<zipx_project id="' + String(ref || '') + '"/>'); },
            },
            lexicon: function () { return undefined; },
          });
          }, 'zipx:project trigger');
        } catch (e) { /* trigger is optional */ }
      });
    }
    /**
     * 方案 §6.5 / §4 P4：@ 不仅列项目，也列**当前项目**的镜头/场次/角色。
     *
     * 数据只读既有读端点（stage payload），不新造对象模型；选中后插入的是
     * `@S1-1` / `@3 场` / `@林舟`，真正的写动作仍走决定卡/工具。
     * 没绑定项目时返回空数组——不把“当前项目”猜成最近一个。
     */
    function registerObjectTrigger(ctx, t) {
      function rowsOf(stageRes) {
        var sb = stageRes && stageRes.ok && stageRes.json && stageRes.json.projection;
        return asArray(sb && sb.rows);
      }
      function appendCharacters(items, shared) {
        var groups = asArray(shared && shared.groups);
        for (var g = 0; g < groups.length; g += 1) {
          var group = groups[g] || {};
          if (group.id !== 'characters') continue;
          var chars = asArray(group.items);
          for (var c = 0; c < chars.length; c += 1) {
            var item = chars[c] || {};
            var name = String(item.label || item.id || '');
            if (!name) continue;
            items.push({
              name: name, label: name, description: textOf(item.note, 80),
              section: t('trigger.characters'), value: 'character:' + name, hint: 'character',
            });
          }
        }
      }
      function appendRows(items, rows, ep, epNo) {
        var seenScenes = {};
        var prefix = ep ? 'E' + String(epNo) + '-' : '';
        var epTitle = ep ? textOf(ep.title, 60) : '';
        for (var i = 0; i < rows.length && items.length < 180; i += 1) {
          var r = rows[i] || {};
          var sc = Number(r.scene);
          var sh = Number(r.shot);
          var label = prefix + 'S' + (isFinite(sc) ? sc + 1 : String(r.scene || ''))
            + '-' + (isFinite(sh) ? sh + 1 : String(r.shot || ''));
          items.push({
            name: label, label: label,
            description: (epTitle ? epTitle + ' · ' : '') + textOf(r.visual, 90),
            section: t('trigger.shots'), value: 'shot:' + String(r.id || label), hint: 'shot',
          });
          var sceneKey = (ep ? String(ep.id) + ':' : '') + String(r.scene);
          if (!seenScenes[sceneKey]) {
            seenScenes[sceneKey] = 1;
            items.push({
              name: 'scene:' + sceneKey,
              label: prefix + t('detail.scenes', { n: isFinite(sc) ? sc + 1 : String(r.scene || '') }),
              section: t('trigger.scenes'), value: 'scene:' + sceneKey, hint: 'scene',
            });
          }
        }
      }
      // 多集项目：分镜住在剧集子项目里，母项目的 storyboard_design 是空的
      // （2026-12-03 真机：绑定《第七分钟》后 @ 只有角色，没有镜头）。
      // 母项目没有分镜时，按 /episodes 顺序读子集，标签带 E<n>- 前缀避免跨集重名。
      function loadFromEpisodes(pid, sharedRes) {
        return call('/project/' + encodeURIComponent(pid) + '/episodes').then(function (res) {
          var eps = asArray(res && res.ok && res.json && res.json.episodes).slice(0, 8);
          if (!eps.length) {
            var empty = [];
            appendCharacters(empty, sharedRes && sharedRes.ok && sharedRes.json && sharedRes.json.projection);
            return empty;
          }
          return Promise.all(eps.map(function (ep) {
            return call('/project/' + encodeURIComponent(ep.id) + '/stage/storyboard_design');
          })).then(function (stages) {
            var items = [];
            for (var k = 0; k < eps.length && items.length < 180; k += 1) {
              appendRows(items, rowsOf(stages[k]), eps[k], k + 1);
            }
            appendCharacters(items, sharedRes && sharedRes.ok && sharedRes.json && sharedRes.json.projection);
            return items;
          });
        });
      }
      function load(pid) {
        var cached = RUNTIME.objectCache;
        if (cached && cached.pid === pid && Date.now() - cached.at < 15000) {
          return Promise.resolve(cached.items);
        }
        return Promise.all([
          call('/project/' + encodeURIComponent(pid) + '/stage/storyboard_design'),
          call('/project/' + encodeURIComponent(pid) + '/stage/shared_visual_assets'),
        ]).then(function (rs) {
          var rows = rowsOf(rs[0]);
          var pending = rows.length
            ? Promise.resolve(null)
            : loadFromEpisodes(pid, rs[1]);
          return pending.then(function (episodeItems) {
            var items = episodeItems || [];
            if (!episodeItems) {
              appendRows(items, rows, null, 0);
              appendCharacters(items, rs[1] && rs[1].ok && rs[1].json && rs[1].json.projection);
            }
            RUNTIME.objectCache = { pid: pid, at: Date.now(), items: items };
            return items;
          });
        });
      }

      if (typeof ctx.inject !== 'function') return;
      ctx.inject(['inputTriggers'], function (scope) {
        var triggers = scope && scope.inputTriggers;
        if (!triggers || typeof triggers.registerSource !== 'function') return;
        try {
          ctx.effect(function () {
            return triggers.registerSource({
              trigger: '@',
              name: 'zipx-objects',
            order: 41,
            showGroupTitle: false,
            candidates: function () {
              var pid = String(STORE.projectId || '');
              return pid ? load(pid) : Promise.resolve([]);
            },
            onPick: function (pick) {
              var ref = String((pick.candidate && pick.candidate.value) || '');
              // 菜单可能给可下钻项补一个尾斜杠；对象 chip 不需要（否则会显示「林舟/」）。
              var label = String((pick.candidate && pick.candidate.label) || ref).replace(/\/+$/, '');
              // 直接落成文本 @林舟：对象引用不需要宿主 chip（chip 会给可下钻项补尾斜杠）。
              return { text: '@' + label + ' ', continue: true };
            },
            codec: {
              clipboardText: function (ref) {
                return '@' + String(ref || '').replace(/^(shot|scene|character):/, '');
              },
              serialize: function (ref) {
                return Promise.resolve('<zipx_object ref="'
                  + String(ref || '').replace(/"/g, '&quot;') + '"/>');
              },
            },
            lexicon: function () { return undefined; },
          });
          }, 'zipx:object trigger');
        } catch (e) { /* trigger is optional */ }
      });
    }
