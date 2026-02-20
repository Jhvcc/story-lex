# agents.md — StoryLex Agent 规范（当前实现版）

> 目的：把 StoryLex 目前已经落地的能力（生成闭环 + 词典 + 邀请制登录）用 Agent 视角统一描述，作为后续迭代基线。
> 基于代码：Next.js App Router + Prisma + Postgres + 多 Provider LLM + next-intl。

---

## 0. 当前系统总览

当前系统由 9 个核心 Agent/服务域组成：

1. `Auth & Session Agent`：魔法链接登录、会话签发与校验。
2. `Admin Invite Agent`：邀请发放、撤销、访问请求审批。
3. `Wordbook Agent`：词书候选词池构建与 Gate-1。
4. `Picker Agent`：按策略抽词与 Gate-2。
5. `Story Generator Agent`：LLM 生成 EN+ZH 故事与 Gate-3。
6. `Quality Gate Agent`：缺词/格式/分布校验与 Gate-4。
7. `Learning & SRS Agent`：学习提交、熟练度更新、今日复习。
8. `Dictionary Agent`：离线词典主数据 + 免费音标音频补全 + 主记录选择。
9. `Feedback & Trace Agent`：Gate 事件、生成尝试、用户反馈链路追踪。

当前默认调用链（生成故事）：

```text
登录态请求 /api/story/generate
  -> Auth 校验（session required）
  -> Wordbook Agent（Gate-1）
  -> Picker Agent（Gate-2）
  -> Story Generator Agent（Gate-3）
  -> Quality Gate Agent（Gate-4）
  -> 不通过时同轮 repair，再次 Gate-3/Gate-4
  -> 最多 3 次尝试，成功落库或 degraded fallback
  -> 写入 story_generation_runs + feedback_events
```

---

## 1. Auth & Session Agent（邀请制登录）

### 1.1 目标
- 邀请制登录（默认）+ 魔法链接验证。
- 创建 30 天会话 cookie（`storylex_session`）。
- 拦截未登录访问受保护页面和业务 API。

### 1.2 当前行为
- `POST /api/auth/request-link`
  - 已邀请/已激活/管理员邮箱/公开注册开关开启：生成 magic link。
  - 未受邀：创建或更新 `pending` 用户，并创建 `AccessRequest(pending)`。
- `GET /api/auth/verify?token=...`
  - 一次性校验 token，过期或复用会失败。
  - 成功后激活用户并签发会话 cookie。
- `POST /api/auth/logout`：撤销会话并清 cookie。
- `GET /api/auth/session`：返回当前登录态。

### 1.3 关键约束
- magic link 默认 15 分钟有效。
- session 默认 30 天有效。
- 邀请默认 7 天有效。
- `ALLOW_PUBLIC_SIGNUP=false` 时保持邀请制。

---

## 2. Admin Invite Agent（管理员审批）

### 2.1 目标
- 管理员创建邀请、撤销邀请。
- 审批或拒绝访问请求。

### 2.2 API
- `GET/POST /api/admin/invitations`
- `POST /api/admin/invitations/:id/revoke`
- `GET /api/admin/access-requests`
- `POST /api/admin/access-requests/:id/approve`
- `POST /api/admin/access-requests/:id/reject`

### 2.3 权限
- 全部 admin API 需 `role=admin`，否则返回 `ADMIN_REQUIRED`。

---

## 3. Wordbook Agent（候选池）

### 3.1 输入
- `userId`, `wordBookId`, `n`, `today`, `level`

### 3.2 Gate-1（当前实现）
- 候选池阈值：`candidate_count >= n * 3`。
- 候选来源：到期词 + 低熟练词 + 新词。
- 失败返回：`NO_ENOUGH_CANDIDATES`。

### 3.3 输出
- `candidates`
- `candidateStats`（`total/dueCount/weakCount/newCount`）
- `gate1`（`pass/action/issues/metadata`）

---

## 4. Picker Agent（抽词）

### 4.1 输入
- `candidates`, `n`, `strategy(random|weak_first)`

### 4.2 Gate-2（当前实现）
- 长度正确、无重复。
- `weak_first` 最低占比阈值：`0.6`（`GATE2_WEAK_FIRST_MIN_RATIO`）。
- 失败时重采样，必要时策略降级。

### 4.3 输出
- `pickedWords`
- `pickedMeta`（词权重与来源）
- `pickedDistribution`
- `gate2`

---

## 5. Story Generator Agent（生成与结构检查）

### 5.1 输入
- `level(A2|B1|B2)`
- `words[]`
- `length(short|medium|long)`
- `paragraphCount`（当前流程固定传 4）
- `style`（默认 `neutral`）

### 5.2 Gate-3（当前实现）
- 段落数 3-5。
- 每段 EN+ZH 均存在。
- 平均句长 8-20 词。

### 5.3 Provider
- `mock` / `zhipu` / `openai`（通过 `LLM_PROVIDER` 选择）。
- `LLM_TIMEOUT_MS` 下限 30s，超时记 `GENERATION_TIMEOUT`。

---

## 6. Quality Gate Agent（硬校验）

### 6.1 校验项（当前实现）
- 目标词覆盖检查（支持 normalize + 词形扩展）。
- EN/ZH 对齐完整性。
- 目标词跨段分布检查。
- 堆砌风险比率检查（启发式）。

### 6.2 修复策略（当前实现）
- 每个 attempt 内先跑 Gate-4。
- 若未通过，触发同轮 `repairStoryDraft`，再跑一次 Gate-3 与 Gate-4。
- 整体最多 3 次 attempt（`MAX_GENERATION_ATTEMPTS=3`）。
- 超限后返回 `degraded=true` + fallback（今日复习 + 最近故事）。

---

## 7. Learning & SRS Agent

### 7.1 API
- `POST /api/learn/submit`
- `GET /api/review/today?wordbookId=...`

### 7.2 当前规则
- `score >= 3`：间隔乘 `easeFactor`，`easeFactor + 0.1`。
- `score < 3`：间隔置 1，`easeFactor - 0.2`（最低 1.3），`wrongCount + 1`。
- 完成学习后可把故事状态更新为 `learned`。

### 7.3 输出
- `updatedProgress`
- `todayReviewList`
- `feedbackApplied/policyAdjustments`

---

## 8. Dictionary Agent（离线词典 + 补全）

### 8.1 数据策略
- 主体来源：`kaikki_open`（离线/词表字段兜底）。
- 补全来源：`dictionaryapi_free`（音标/音频）。
- 预留：`oxford_licensed`、`cambridge_licensed`。

### 8.2 主词条选择
- source 优先级：`cambridge > oxford > kaikki > dictionaryapi`。
- 同优先级按丰富度（音标/音频/释义）与同步时间排序。
- 每词仅 1 条 `isPrimary=true`。

### 8.3 API
- `GET /api/dictionary/search?q=&limit=`
- `GET /api/dictionary/entry?word=`
- `POST /api/internal/dictionary/sync`（需 `x-sync-secret`）

### 8.4 同步调度
- GitHub Actions 每日定时调用内部同步接口。
- 工作流文件：`.github/workflows/dictionary-sync.yml`。

---

## 9. Feedback & Trace Agent

### 9.1 记录内容
- `FeedbackEvent`：Gate 结果、issue、action、metadata。
- `StoryGenerationRun`：每次尝试、模型、延迟、gate pass、errorCode。
- `UserStoryFeedback`：用户难度/自然度/趣味性评分。

### 9.2 查询接口
- `GET /api/story/:id/feedback-trace`（需故事归属当前用户）。

---

## 10. 数据模型（Prisma 当前）

### 10.1 学习主链
- `User`, `Word`, `WordBook`, `WordBookWord`
- `Story`, `StoryParagraph`, `StoryWord`
- `UserWordProgress`, `UserStoryRecord`, `UserStoryFeedback`
- `StoryGenerationRun`, `FeedbackEvent`

### 10.2 认证与邀请
- `Invitation`, `AccessRequest`, `MagicLinkToken`, `AuthSession`
- `User.role`：`user|admin`
- `User.status`：`pending|active|blocked`

### 10.3 词典
- `DictionaryEntry`
- `DictionarySyncRun`

---

## 11. API 清单（当前代码）

### 11.1 业务
- `POST /api/story/generate`
- `POST /api/learn/submit`
- `GET /api/review/today`
- `GET /api/wordbooks`
- `POST /api/story/feedback`
- `GET /api/story/:id/feedback-trace`

### 11.2 认证
- `POST /api/auth/request-link`
- `GET /api/auth/verify`
- `POST /api/auth/logout`
- `GET /api/auth/session`

### 11.3 词典
- `GET /api/dictionary/search`
- `GET /api/dictionary/entry`
- `POST /api/internal/dictionary/sync`

### 11.4 管理
- `/api/admin/invitations*`
- `/api/admin/access-requests*`

备注：API 路由不带 locale 前缀，统一使用 `/api/...`。

---

## 12. 前端页面（当前）

- `/{locale}` 首页
- `/{locale}/generate`
- `/{locale}/story/:id`
- `/{locale}/review`
- `/{locale}/progress`
- `/{locale}/dictionary`
- `/{locale}/login`
- `/{locale}/admin/invites`（管理员）

语言：`zh` / `en`（`next-intl`）。

---

## 13. 错误码（当前实现）

- `INVALID_INPUT`
- `NO_ENOUGH_CANDIDATES`
- `PICKER_DISTRIBUTION_FAIL`
- `GENERATION_TIMEOUT`
- `QUALITY_GATE_FAIL`
- `MAX_ATTEMPTS_EXCEEDED`
- `PROVIDER_UNAVAILABLE`
- `NOT_FOUND`
- `INVITE_REQUIRED`
- `INVITE_EXPIRED`
- `MAGIC_LINK_INVALID`
- `MAGIC_LINK_EXPIRED`
- `SESSION_REQUIRED`
- `ADMIN_REQUIRED`
- `DICTIONARY_SYNC_UNAUTHORIZED`
- `DICTIONARY_ENTRY_NOT_FOUND`
- `INTERNAL_ERROR`

---

## 14. 运行参数（默认值）

- `MAX_GENERATION_ATTEMPTS=3`
- `GATE1_MIN_CANDIDATE_MULTIPLIER=3`
- `GATE2_WEAK_FIRST_MIN_RATIO=0.6`
- `LLM_TIMEOUT_MS>=30000`
- `MAGIC_LINK_TTL_MIN=15`
- `SESSION_TTL_DAYS=30`
- `INVITE_TTL_DAYS=7`
- `ALLOW_PUBLIC_SIGNUP=false`

---

## 15. 当前已知边界

1. 魔法链接当前为控制台/页面预览链接，不含 SMTP 发信链路。
2. 生成流程为同步请求模型调用，未引入异步任务队列。
3. 商业词典（牛津/剑桥）仅保留 source 与优先级，未接入授权数据。
4. `SEED_USER_ID` 仅作为少量服务兜底常量，主链路已基于真实会话用户。

---

## 16. 文档维护规则（建议）

1. 每次新增 API 或 Prisma 模型，必须同步更新本文件第 10/11 节。
2. 每次修改 Gate 规则，必须同步更新第 3-6 节与第 14 节默认参数。
3. 每次认证策略变化，必须同步更新第 1/2/13 节。

