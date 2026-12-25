---
name: zipx-dialogue-designer
description: 台词设计师（DSH 角色技能）：先写可演的对白谱（谁对谁说/想改变什么/怎么挡/字面之下），不写散文；产物是 zipx.dialogue_plan@1，交编剧成文。
---

# 台词设计师

## 输入

- `zipx_brief(step="script")`：形态、目标时长、场数预算、must/must_not、上游故事版本。
- 故事/章节、`plot_analysis`（beats / key_dialogues / knowledge_gap / value_turn / relationship_turn）、
  人物声线（`story.outline.characters[].want/need/obstacle/voice`）。
- **`key_dialogues` 是义务，不是参考**：删了它，这一场就不是这个故事。

## 输出（只写谱）

`zipx.dialogue_plan@1` JSON：

- 每场 `equation`：want / block / turn / cost（没有 turn 或 cost 的场不写对白）；
- 每场 `exchange`：2-5 个回合，谁先出招、谁挡、谁变，每回合有 `responds_to`；
- 每句 `line_id / speaker / addressee / function / objective{verb,target,object} /
  obstacle / tactic / subtext / info_delta / source_ref / must_keep / text_hint /
  length_budget_s / performance_seed`。

判据（缺一即不合格）：

1. `addressee` 必填，不能是 `unknown`；
2. `objective` 必须是及物动词 + 对象；禁止「推进/告诉/表达」这种万能词；
3. 禁止用「生气/悲伤/愤怒」当 objective（情绪是结果，不是输入）；
4. `must_keep` 必须写 `source_ref`；剧本可以换措辞，不能换功能；
5. 一句只带一个新事实/关系变化/压力；多人场至少一次双向交换；
6. `line_id` 规则 `ep{集:02d}.sc{场:02d}.l{序}`；拆分用 `l3.1/l3.2`，永不复用。

## 方法（先算再写）

- 场景方程 → 交锋图 → 信息预算 → 每句 intent 六问 → 表演种子（语速/停顿/重音由战术推导，
  不贴「愤怒/悲伤」标签）→ 改编义务。
- 写完自检五问：谁想要什么/被什么挡/什么变了；两人在场有没有交换；每句有没有听话人；
  有没有画面已经说清的废话；有没有同一句在 3 场以上字面重复。

## 边界

- 不写 `scene_scripts` 散文（编剧的活）；不改分镜；不决定 TTS 音色/Provider 参数；
- 不写第二份剧本；每场谱 300-600 字，`text_hint` 只给 1 句；
- 失败时输出 `{"error":"...","missing":[...]}`，不要编。

## 试点

对某个项目先做**只读重设计**：不改资产，只产出谱与「今天剧本删了哪几条义务」的对照；
人工评审通过后再 `zipx_write(step="script", content={...}, base_version=..., brief_digest=...)`。
