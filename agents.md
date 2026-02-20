# agents.md — StoryLex（情境化词汇学习系统）Agent 规范

> 目的：将「抽词 → 生成故事 → 学习 → SRS 复习」闭环拆成可实现、可测试、可扩展的 Agent 体系。
> 适用于：英语学习网站 StoryLex（基于单词书，每次提取 N 个单词生成含中英对照的小故事）。

---

## 0. 总览

系统由 5 类核心 Agent 组成：

1. **Wordbook Agent**：词书与单词数据管理  
2. **Picker Agent**：按策略抽取 N 个单词  
3. **Story Generator Agent**：生成故事（中英对照、单词高亮）  
4. **Quality Gate Agent**：校验故事是否满足约束（缺词/堆砌/格式）  
5. **Learning & SRS Agent**：学习记录、评分、间隔重复调度

建议的调用链：

```text
用户请求生成故事
  ↓
Wordbook Agent 获取候选词
  ↓ (Gate-1: 候选池健康度检查)
Picker Agent 抽取 N 个词
  ↓ (Gate-2: 抽词分布与策略一致性检查)
Story Generator Agent 生成故事（EN+ZH）
  ↓ (Gate-3: 结构与可读性初检)
Quality Gate Agent 校验（必要时回炉重写）
  ↓ (Gate-4: 缺词/格式/堆砌硬校验通过)
保存 Story / Paragraph / Story-Word 关系
  ↓
用户学习 → Learning & SRS Agent 更新进度与复习计划
  ↓
反馈事件写入（用户反馈 + 系统反馈）→ 下一轮抽词与生成策略调优
```

方向校准原则（新增）：
- 每个 Gate 都必须有可机读的 `pass/fail` 与失败原因
- 每次失败都必须有明确动作：`repair`、`regenerate` 或 `fallback`
- 每次学习会话都记录反馈信号，用于下一轮抽词与生成参数调整

---

## 1. Wordbook Agent（词书管理）

### 1.1 目标
- 提供系统词书（MVP：仅内置词书）
- 支持词书统计、查询、按等级/频率过滤
- 为抽词提供可控候选池

### 1.2 输入
- `wordbook_id`
- 过滤条件（可选）：`level`, `frequency_rank_range`, `part_of_speech`

### 1.3 输出
- `Word[]`（候选词列表）
- 统计信息（可选）：总词数、已掌握/未掌握数等

### 1.4 数据模型（逻辑）
- `Word`
- `WordBook`
- `WordBookWord`

### 1.5 反馈检查点（Gate-1）
- 检查项：
  - `candidate_count >= n * 3`（默认阈值，可配置）
  - 候选池包含三类词（到期/不熟/新词）的至少两类
  - 词书过滤条件命中率合理（避免过滤后近乎空池）
- 失败动作：
  - 放宽过滤条件（先放宽词性，再放宽频率）
  - 返回 `NO_ENOUGH_CANDIDATES` 并建议用户降低 `n`
- 输出补充：
  - `gate1_pass`
  - `candidate_stats`（各类别数量）

---

## 2. Picker Agent（抽词引擎）

### 2.1 目标
从词书中抽取 N 个单词，兼顾：
- 复习优先（next_review_date 到期）
- 不熟练优先（familiarity_score 低）
- 新词补充（进度未覆盖的词）

### 2.2 输入
- `user_id`
- `wordbook_id`
- `n`：抽词数量
- `strategy`：抽词策略（MVP：`random` / `weak_first`）
- 当前日期 `today`

### 2.3 候选池（推荐）
```text
candidates =
  words where next_review_date <= today
  + words with familiarity_score <= 2
  + new words
```

### 2.4 权重公式（推荐）
```text
weight =
  (6 - familiarity_score) * 2
  + wrong_count
  + days_since_last_review
```

### 2.5 抽样方式
- **加权随机抽样**（Weighted Random Sampling）
- 避免完全排序导致“永远那几个词”

### 2.6 输出
- `picked_words: Word[]`（长度 N）
- `picked_meta`（可选）：各词权重、来源类别（到期/不熟/新词）

### 2.7 反馈检查点（Gate-2）
- 检查项：
  - 抽词结果长度是否等于 `n`
  - 重复词比例是否为 0
  - `weak_first` 策略下，低熟练词占比是否达到阈值（如 >= 60%）
- 失败动作：
  - 重采样（最多 2 次）
  - 回退 `random` 并打标 `strategy_degraded=true`
- 输出补充：
  - `gate2_pass`
  - `picked_distribution`（到期/不熟/新词占比）
  - `strategy_used`（可能与请求策略不同）

---

## 3. Story Generator Agent（故事生成）

### 3.1 目标
生成包含 N 个目标词的**连贯短故事**，并提供**逐段中文对照**：
- 每个单词至少出现一次
- 自然语境，不堆砌
- 句子清晰适配学习者
- 3–5 段结构（可配置）
- 目标词高亮（如 `**word**`）

### 3.2 输入（最小集合）
- `level`: A2 / B1 / B2（或自定义）
- `words`: string[]（目标词列表）
- `length`: short / medium / long（映射为字数区间）
- `paragraph_count`: 3–5
- `style`: neutral（MVP）

### 3.3 输出（结构化）
- `Story`
  - `paragraphs[]`: `{ en, zh, highlightedWords[] }`
  - `word_list`: `words`
  - `level`, `created_at`

### 3.4 Prompt 模板（第一版：标准）
```text
Role:
You are an English textbook writer.

Task:
Write a coherent short story for English learners.

Requirements:
- Level: {{level}}
- Length: 300-500 words
- Must naturally include the following words:
{{word_list}}

Rules:
1. Each word must appear at least once.
2. Use natural context.
3. Do not force unnatural phrasing.
4. Keep sentences short and clear.
5. Divide into 3-5 paragraphs.
6. After each paragraph, provide a fluent Chinese translation.

Format:
[Paragraph 1 EN]
[Paragraph 1 ZH]

[Paragraph 2 EN]
[Paragraph 2 ZH]
...
```

### 3.5 约束强化（防堆砌）
```text
- Do not list words mechanically.
- The story must have a clear plot.
- Words must be distributed naturally across paragraphs.
- Avoid unnatural textbook-like wording.
```

### 3.6 反馈检查点（Gate-3）
- 检查项：
  - 是否返回 3–5 段
  - 每段是否都有 EN+ZH
  - 平均句长是否落在可读范围（例如 8–20 词）
- 失败动作：
  - 先执行 `repair`（补齐段落或翻译）
  - `repair` 失败再 `regenerate`
- 输出补充：
  - `gate3_pass`
  - `generation_meta`：`prompt_version`, `model`, `latency_ms`, `attempt`
  - `readability_meta`：平均句长、段落数

---

## 4. Quality Gate Agent（质量验证与回炉）

### 4.1 目标
对生成结果做“硬校验”，避免上线后质量波动：
- 目标词是否全部出现（含大小写/词形变化策略）
- 是否按段落输出 EN+ZH
- 是否存在明显堆砌（可用启发式规则）
- 失败则触发：补写 / 重写 / 返工 prompt

### 4.2 输入
- `target_words`
- `story_text` 或 `paragraphs[]`

### 4.3 输出
- `pass: boolean`
- `missing_words: string[]`
- `issues: string[]`
- `action`: `accept` / `regenerate` / `repair`

### 4.4 校验 Prompt（可选）
```text
Task:
Check if the following story includes all target words.

Input:
- Target words: {{word_list}}
- Story: {{story_text}}

Output:
- Missing words list
- If missing words exist, regenerate a corrected story.
```

### 4.5 反馈检查点（Gate-4）
- 硬校验规则（必须）：
  - 目标词覆盖率 = 100%
  - EN/ZH 对照完整
  - 段落格式合法
- 软校验规则（建议）：
  - 堆砌风险分（启发式）低于阈值
  - 词分布均衡（避免全部集中在首段）
- 回炉策略：
  - 首选 `repair`
  - `repair` 无法满足硬校验则 `regenerate`
  - 最大尝试次数 `max_attempts=3`，超限触发 `fallback`
- 输出补充：
  - `gate4_pass`
  - `quality_score`
  - `attempt_count`
  - `final_action`（`accept` / `fallback`）

---

## 5. Learning & SRS Agent（学习闭环 + 间隔重复）

### 5.1 目标
- 记录用户学习行为（故事完成、耗时、点击、填空结果）
- 更新单词熟练度与复习计划（SRS）
- 提供“今日复习列表”

### 5.2 用户评分映射（MVP）
| 用户选择 | score |
|---|---|
| 记住 | 5 |
| 模糊 | 3 |
| 忘记 | 1 |

### 5.3 SRS（改良 SM-2）更新规则
核心字段：
- `ease_factor`（默认 2.5）
- `interval_days`
- `next_review_date`

当 `score >= 3`：
```text
interval_days = interval_days * ease_factor
ease_factor = ease_factor + 0.1
```

当 `score < 3`：
```text
interval_days = 1
ease_factor = max(1.3, ease_factor - 0.2)
```

下次复习时间：
```text
next_review_date = today + interval_days
```

### 5.4 输出
- 更新后的 `UserWordProgress[]`
- `today_review_list`（可选）

### 5.5 学习反馈回流（新增）
- 用户反馈信号：
  - 单词评分（记住/模糊/忘记）
  - 故事反馈（难度、自然度、趣味性）
  - 学习行为（停留时长、是否完成、是否重复阅读）
- 系统回流动作：
  - 下轮抽词动态调整 `weak_first` 权重
  - 下轮生成动态调整 `level` 与句长
  - 对“连续低分词”提高复习频率并降级难度
- 输出补充：
  - `feedback_applied: boolean`
  - `policy_adjustments[]`

---

## 6. 数据库（逻辑 ER 对应）

> MVP 推荐表：跑通闭环即可。

### 6.1 核心表
- `users`
- `words`
- `word_books`
- `word_book_words`（多对多）
- `stories`
- `story_paragraphs`
- `user_word_progress`（核心）
- `user_story_records`
- `story_generation_runs`（每次生成与回炉轨迹）
- `feedback_events`（各 Gate 的 pass/fail 与原因）
- `user_story_feedback`（用户对故事质量的主观反馈）

### 6.2 关键字段（UserWordProgress）
- `familiarity_score`（0–5）
- `ease_factor`
- `interval_days`
- `next_review_date`
- `wrong_count`
- `review_count`
- `last_reviewed_at`

### 6.3 关键字段（新增建议）
- `story_generation_runs`
  - `story_id`, `request_id`, `attempt`, `model`, `prompt_version`, `latency_ms`
  - `gate1_pass`, `gate2_pass`, `gate3_pass`, `gate4_pass`
  - `final_action`, `error_code`
- `feedback_events`
  - `request_id`, `gate_name`, `pass`, `issues`, `action`, `created_at`
- `user_story_feedback`
  - `story_id`, `user_id`, `difficulty_score`, `naturalness_score`, `interest_score`, `comment`

---

## 7. MVP 范围（必须 / 不做）

### 7.1 MVP 必须包含
- 系统词书（仅内置）
- 抽词：随机 + 未掌握优先
- 故事生成：中英对照 + 高亮
- 学习记录：熟练度 0–5
- 基础 SRS：复习调度
- 故事历史记录

### 7.2 MVP 不做
- 听力朗读与评分
- 游戏化（积分/徽章）
- 多风格主题故事
- 用户自定义词书（上传/导入）
- 成就系统 / 社交分享

### 7.3 MVP 成功标准
- 用户每天可生成故事
- 可提交掌握情况
- 系统可生成复习计划与今日复习列表

---

## 8. API 合同（建议）

### 8.1 生成故事
- `POST /api/story/generate`
```json
{
  "wordbookId": "wb_001",
  "n": 10,
  "level": "B1",
  "strategy": "weak_first",
  "length": "medium"
}
```

### 8.2 提交学习结果
- `POST /api/learn/submit`
```json
{
  "storyId": "st_001",
  "wordScores": [
    { "wordId": "w_001", "score": 5 },
    { "wordId": "w_002", "score": 3 }
  ],
  "timeSpentSec": 420,
  "completed": true
}
```

### 8.3 今日复习
- `GET /api/review/today?wordbookId=wb_001`

### 8.4 提交故事体验反馈（新增）
- `POST /api/story/feedback`
```json
{
  "storyId": "st_001",
  "difficultyScore": 3,
  "naturalnessScore": 4,
  "interestScore": 5,
  "comment": "故事自然，但有两个词偏难。"
}
```

### 8.5 获取一次生成链路反馈（新增，调试/运营）
- `GET /api/story/:storyId/feedback-trace`

---

## 9. 质量与风控（上线前必须）

- **硬校验**：缺词直接回炉
- **缓存与限流**：故事保存，避免重复生成成本
- **可观测性**：记录缺词率、回炉次数、完成率
- **降级策略**：AI 服务不可用时返回“复习列表 + 旧故事”
- **反馈闭环**：记录 Gate 失败原因与用户体验分，驱动策略自动调优

建议监控阈值（MVP）：
- `gate4_pass_rate < 95%` 触发报警
- 平均回炉次数 `> 1.5` 触发 prompt 版本复盘
- 用户自然度评分均值 `< 3.5/5` 触发生成策略调优

---

## 10. 附：页面信息架构（MVP）

- `/` 首页：今日复习 + 生成入口
- `/generate` 生成页：选择词书、N、难度、策略
- `/story/:id` 学习页：中英对照、隐藏中文、评分提交
- `/review` 复习页：今日到期单词列表
- `/progress` 进度页：掌握度分布、错词统计（可简化）

---

## 11. 反馈机制（新增，保证每一步方向正确）

### 11.1 三层反馈闭环
- 运行时反馈（系统）：4 个 Gate 的自动校验与纠偏
- 学习态反馈（用户）：学习评分 + 故事体验评分
- 运营反馈（团队）：日报/周报查看失败分布与质量趋势

### 11.2 单次请求反馈流程
```text
请求进入 -> Gate-1 -> Gate-2 -> Gate-3 -> Gate-4
  -> 成功发布 Story
  -> 用户学习与打分
  -> 写入 feedback_events / user_story_feedback
  -> 策略调优器更新参数（抽词权重、提示词版本、难度映射）
```

### 11.3 纠偏优先级
- P0（阻断）：缺词、格式不合法、无中文对照 -> 必须回炉
- P1（严重）：明显堆砌、可读性差 -> 优先 repair，必要时 regenerate
- P2（优化）：用户主观评分偏低 -> 进入下一轮策略调优，不阻断发布

### 11.4 反馈驱动的配置更新（MVP）
- 每日批处理更新：
  - `weak_first` 权重系数
  - 不同 `level` 的目标句长区间
  - Prompt 版本灰度比例
- 更新原则：
  - 小步迭代（每天最多调整 10%）
  - 保留回滚点（上一个稳定参数集）
  - 新参数先灰度 10%，通过后全量

### 11.5 验收标准（方向正确判据）
- 过程正确：
  - 每次生成都有完整 feedback trace
  - Gate 失败均有明确 action 与 error_code
- 结果正确：
  - 缺词率持续下降
  - 用户完成率与复习回访率逐步提升
  - 用户自然度评分稳定在目标阈值以上

---
