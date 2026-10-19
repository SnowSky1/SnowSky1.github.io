# Codex 源码深入走读：请求视图、上下文变化与异步一致性

基线：`8c0f7011674145da7e10627769fb221c74fbf7a0`。日期：2026-10-11，Asia/Hong_Kong。  
前篇：[从输入到任务结束的主数据流与 22 类场景](2026-10-11_codex-end-to-end-dataflow.md)。

本篇把主数据流进一步拆到数据字段、生效时机、对象身份、异步等待、存储与展示顺序。阅读目标是回答：“状态在什么时候被谁读到？后来发生变化，会不会影响已经开始的工作？”

证据口径：实际阅读实现、相关测试断言和仓库保存的快照；没有运行 Rust 测试、真实模型请求或权限实验。本轮环境未发现 Cargo、rustc、Bazel，所执行的 Python 脚本只检查文档引用与解析已有快照。下文明确区分实现事实、仓库测试意图和架构推论。

## 1. 对前篇三处概括作精确补充

### 1.1 StepContext 固定请求视图，但不冻结整个世界

已固定的内容包括本次采样的模型元数据、解析后的设置、环境视图、工具计划和 MCP 描述绑定。外部文件仍可能变化；session/turn 额外权限通过原 turn 查询；MCP 执行前还会刷新并取得当前调用绑定。[R01][R02][R16][R17]

因此应写成：

> 模型根据某份 step 工具计划发起调用；该调用保留其原始请求身份与上下文，同时在具体执行边界接受适用的实时校验。

不能写成“只要模型当时看到了工具，以后就永远能照原权限调用”，也不能写成“执行时所有字段都改用最新值”。

### 1.2 设置更新至少有三个入口，不能混为一个热更新

- `thread/settings/update`：修改持久线程设置，发 ThreadSettingsApplied 等事件。
- `turn/settings/update`：针对指定运行任务发布后续 step 的设置，受功能开关与安全兼容检查约束。
- `turn/steer`：追加输入，不通过它传递模型、cwd、sandbox 等 turn 设置覆盖。[R03][R04][R05][W01]

Core 的 TurnSettingsUpdate 支持的字段不等于外部 RPC 暴露的字段。例如本基线外部 `turn_settings_update` 映射里 `environments: None`，且 `effort` 的 JSON null 不映射为清除。这是具体适配层契约，不能仅阅读内部 struct 就得出公共 API 用法。[R05]

### 1.3 先后顺序要按数据类型分别说明

用户输入、assistant 完整消息、工具调用、工具输出、WorldState、turn 终态各有不同顺序。不能画一条适用于所有数据的“先落盘再显示”流水线。[R10][R22][R23]

## 2. 按状态寿命拆开对象

| 对象 | 谁持有 | 主要内容 | 更新与失效 |
|---|---|---|---|
| SessionConfiguration | 已加载 Session | 线程默认配置与管理要求等 | 线程设置更新；后续工作使用相应版本 |
| TurnContext | 活动或保留的 turn | 初始配置、来源、输出 schema、权限关联、扩展状态 | 保留 admitted/initial 信息，同时持有 next_step_settings |
| ResolvedStepSettings | 不可变 Arc 快照 | selected 值、固定模型元数据、有效 summary/tier | 更新时创建新快照，不原地修改旧快照 |
| StepContext | 一次请求及其工具 | settings、环境、MCP、tool_router、AGENTS.md 等 | 新采样重新捕获；已开始工具保留原 Arc |
| PreparedMcpCall | 一次实际 MCP 调用 | 当前连接、catalog、schema、approval 元数据 | 执行前从最新发布的 MCP runtime 准备 |
| session/turn grants | 原会话与原回合 | 按 environment ID 保存额外授予 | 访问时合并；不能按另一个 turn 任意取代 |
| WorldStateSnapshot | ContextManager/检查点 | 各区段用于比较的状态 | 区段变化时更新；恢复时重建 |
| ResponseItemEnvelope | 历史/存储边界 | ResponseItem + 来源、保留、截断等宿主元数据 | 记录、压缩、重放产生不同视图 |
| reply handle | 接收服务端请求的客户端 | 原连接 handle、request ID、单次 claim 状态 | 不随当前 UI 选择转移；不自动重连或重试 |

该表由 StepSettings、StepContext、MCP runtime、历史与客户端回复实现归纳，表示责任范围，不是说每个对象都具备独立数据库表。[R01][R02][R06][R16][R17][R18][R24]

## 3. 一次 StepContext 捕获到底做了什么

入口：`Session::capture_step_context_inner`。[R02]

### 3.1 在同一个短锁区间取得模型设置与环境选择

代码先取得 `active_turn` 锁，同时读取：

```text
turn_context.next_step_settings.load_full()
self.services.turn_environments.snapshot()
```

这样可以避免得到“新模型 + 旧环境”这样的半次发布视图。环境初始化的异步等待在释放该锁后进行。

这不是在锁里完成全部环境和 MCP 启动：长时间工作在锁外运行，只有必须一致的读取/发布在短临界区完成。

### 3.2 基于这份 settings 解析预算与观测信息

token budget 由原 turn 的配置选择与当前 step 模型元数据共同解析。遥测也带上本次实际模型信息，避免所有采样都误归到初始模型。

子 Agent 还存在继承根层 service tier 的特定处理分支，说明“设置来自哪里”不能只看当前工具参数。

### 3.3 并行准备指令与工具能力

随后并行进行：

1. 基于已捕获环境刷新 AGENTS.md，并交付相关 warning。
2. 解析选中的 capability roots。
3. 读取执行器提供的能力发现结果。
4. 建立当前 step 的 ExtensionData。
5. 准备 MCP runtime 与工具建议候选。
6. 捕获相应插件，防止共享运行时稍后切换环境导致当前 step 的技能/工具描述混用。
7. 用模型、环境、MCP、扩展等构造最终 ToolRouter。

取消可以发生在这些等待处；代码还特别处理警告交付，避免某一路失败后悄悄吞掉已有诊断。[R02]

### 3.4 形成请求对象，留给后续链路使用

得到的 StepContext 包含：

```text
turn
preempt
realtime
settings
token_budget
session_telemetry
environments
selected_capability_roots
executor_capability_discovery
extension_data
mcp
tool_router
loaded_agents_md
```

它被传入 WorldState 构造、Prompt 构造和工具执行。推测性 capture 可先构造候选，但只有选定执行后才更新 last_known_step_context。[R01][R02]

**不变量 I01：上下文、模型可见工具与实际调用都必须能追溯到对应的 step。** 这是从接口传递提炼出的检查目标，不表示每个子系统都只有快照读取。

## 4. 上下文装配实际上有四种坐标

这里可以用“上下文编译过程”作为解释性类比：输入是结构化来源和状态，输出是有 role、顺序、内容标注的模型消息。源码并没有把所有这些机制合称为一个编译器。

### 4.1 Role：消息在模型协议中的角色

例如 `developer`、`user`、`assistant`。角色不能单独回答这段内容是不是用户本人提供。

AGENTS.md、环境信息和某些运行时片段可以用 user role 表达，宿主仍需区分其实际来源。[R07][R19]

### 4.2 ContentItemKind：内容的宿主分类

RenderedFragment 同时保存 role 和 AnnotatedContent。形成 Message 时，content 的每一项可与 `content_item_kinds` 对应。

这使宿主可以在恢复、授权证据、提示片段识别等环节区分内容来源；不是仅凭文本长得像 `<INSTRUCTIONS>` 就能证明来源。[R08][R19]

### 4.3 PromptSlot：扩展给主机的装配位置提示

线程级 ContextContributor 返回的 PromptFragment 按 slot 分流：

- ContextWindow → 收集为窗口提示，适用的 TokenBudget 路径使用。
- DeveloperPolicy/DeveloperCapabilities → 开发者片段集合。

turn 级贡献另有调用路径，初始上下文与后续 turn 更新时的处理也不同。不要把一个 slot 误解成必然存在的一条独立系统消息。[R09]

### 4.4 Placement：WorldState 更新怎样放入消息序列

WorldStateUpdate 的位置包括：

- Prefix：初始装配时单独前置的 item。
- Standalone：保持单独消息。
- Mergeable：可与同 role 的相邻片段合并。

`merge_world_state_updates` 遇到显式 ResponseItem、独立片段或 role 改变时，会先输出此前累计片段。它不会跨越这些边界随意拼接。[R08][R11]

因此四个维度应分别记录：

> 谁的消息（role） → 什么来源类型（content kind） → 扩展希望装到哪里（slot） → 与其他片段如何组合（placement）。

## 5. WorldState：变化怎样进入下一次模型请求

### 5.1 它维护的是“应该告知模型的状态”

`build_world_state_for_step` 从当前 step 建立多个区段，包括：

- 基础指令与模型变化。
- 上下文窗口/预算提示。
- realtime 状态。
- AGENTS.md。
- 权限说明或压缩形式的权限规则。
- collaboration mode、持续执行模式。
- 执行环境、cwd、日期、子 Agent 信息。
- Apps/Plugins 使用说明。
- 延迟工具目录与扩展区段。
- 多 Agent 使用提示、模式、模型目录。
- 管理方附加开发者指令。[R07]

其中一些是给模型的说明，真正的权限强制仍发生在执行策略和隔离层。修改“权限说明文字”不等于改变操作系统访问权限。

### 5.2 前态有 Absent、Unknown、Known 三种

```text
Absent：没有对应的历史/状态
Unknown：历史可能有该片段，但没有精确的类型化快照
Known：有精确的上一次状态
```

区段通过 `render_diff(previous)` 返回：

1. 可选的新比较状态。
2. 有序的模型可见更新。

这两个输出可以不同时发生。例如状态快照变化，未必需要让模型多读一段文字。[R11][R12]

### 5.3 AGENTS.md 的变化是明确通知，而非只改本地缓存

实现行为如下：

| 之前 | 当前 | 模型侧更新 |
|---|---|---|
| 没有 | 有指令 | 注入当前指令 |
| 指令相同 | 相同 | 无更新 |
| 有旧指令 | 有新指令 | 注入明确的替换说明和新指令 |
| 有指令 | 没有指令 | 注入原指令不再适用的说明 |
| Unknown | 有指令 | 按可能存在旧内容处理，明确替换 |
| Unknown | 没有指令 | 明确旧内容不再适用 |

这些分支可同时在实现与八种转换的 snapshot 测试中核对。[R13][R32]

这很重要：只从宿主内存删除旧 AGENTS.md，无法让模型“忘掉”已经在历史里出现的旧要求。运行时需要在其后续可见内容中说明更新。

### 5.4 工具目录也有增加、变化和删除

TopLevelToolsState 对 namespace 和工具定义计算比较值。变化时可以生成：

- 增量工具更新说明。
- 新增或变化的 AdditionalTools 声明。
- namespace 说明变化。
- RemovedTools 通知。

Known empty catalog 与没有已知 catalog 不同，空 map 也会保存为状态。[R14]

“删除工具说明”与“删除执行能力”仍是两个层面：模型收到变更提示；实际 registry、policy、MCP 准备调用等路径决定能否执行。[R14][R15][R17]

### 5.5 初始装配与后续更新是两条相关路径

初始没有参考上下文时：

```text
WorldState.render_full
  → 拆 Prefix 与剩余片段
  → 汇总开发者片段
  → 保留独立角色/模式/策略消息
  → 汇总上下文 user 片段
  → 形成初始消息
  → 保存完整 WorldState baseline
```

后续：

```text
当前 step 的 WorldState
  → 与 baseline / retained history 比较
  → 生成模型可见的变化
  → 先记录这些变化
  → 再记录 WorldState 的持久化 patch
```

初始装配还包含特殊顺序：模型切换指令靠前，角色指令保持独立，多 Agent 当前模式放在使用提示之后，管理方指令和 Guardian 专用块有明确位置。这些是装配顺序事实，不能直接推广为“最后出现的消息就覆盖一切”。[R09][R10]

```mermaid
flowchart LR
    S["StepContext"] --> W["WorldState 各区段"]
    B["上次 baseline / retained history"] --> D["render_diff"]
    W --> D
    E["扩展 PromptFragment"] --> P["slot 分流"]
    D --> U["WorldStateUpdate：placement + content"]
    P --> A["消息装配"]
    U --> A
    A --> M["ResponseItem + content kinds"]
    M --> H["模型历史"]
    D --> K["新比较状态"]
    K --> R["WorldState checkpoint / patch"]
    H --> Q["for_prompt → Prompt → 请求"]
```

## 6. 线程更新、turn 更新和已捕获 step 的精确关系

### 6.1 线程更新保存的是后续默认状态

线程设置更新通过 `thread_settings::update/apply_update` 修改 Session 配置，并用专门的 persistence permit 串行化相关保存。

独立线程设置更新还会清理待自动恢复的 `last_started_turn_id`。提交循环中存在“先给请求方回复，再发设置事件”的顺序，注释说明是为了避免调用方所持锁与事件消费者发生等待问题。[R03][R41]

这不是一个全局“所有消费者瞬间切到新值”的广播。当前 turn 保留其初始状态，step 更新也有单独发布通路。

### 6.2 turn 更新分成准备和发布两个阶段

`apply_turn_settings`：

1. 检查是否需要 StepModelSwitching 功能。
2. 找到指定 turn 的活动任务。
3. 保存原 TurnContext、原任务的 `done` 对象和原 settings Arc。
4. 在锁外解析目标模型、合并稀疏字段、准备候选值。
5. 再次获取活动任务。
6. 检查它仍是原来的任务，且未取消。
7. 在最终发布前重新验证当前管理要求和环境条件。
8. 检查与旧 turn 权限、reviewer 等消费者的兼容性。
9. 发布新的 `next_step_settings` 和必要的环境选择。
10. 返回 Applied、TargetUnavailable 或 Rejected。[R04]

为何不只比较 turn ID？

因为代码允许某些任务复用相同上下文/ID。异步模型查找期间原任务可能结束，后续任务恰好复用了上下文。实现同时比较原 `done` 和 TurnContext 的 Arc 身份，避免把晚到的设置应用到替换任务。[R04][R30]

### 6.3 已经开始 capture 的 step 仍保持旧版本

仓库测试特意制造这个时序：

```text
capture before：模型 A
开始一次 capture during，先取得模型 A，再阻塞能力准备
提交模型 B、effort、service tier 的连续更新
等待这些更新发布
放开 capture during
capture after：取得模型 B 和后续字段
```

断言检查 before/during 的 settings 仍相同，after 使用新配置；原 turn 初始模型仍然是 A，线程默认选择没有被 turn 更新直接改写。[R29]

这是已读测试断言，不是本机执行结果。

### 6.4 生效时机矩阵

| 变化 | 已发出的模型请求 | 已捕获的工具上下文 | 下一 step / 后续工作 |
|---|---|---|---|
| 普通用户 steer | 不把旧请求直接改写成新 prompt；支持的抢占有单独路径 | 已发生副作用不回滚 | 到允许边界进入后续输入 |
| 线程默认模型设置 | 当前 turn 不统一改用线程最新值 | 保留其原 step 关联 | 后续工作按更新路径采用 |
| 指定 turn 的模型设置更新 | 已有 settings Arc 不原地修改 | 旧 step 保留旧 settings | Applied 后新捕获 step 使用新快照 |
| AGENTS.md 文件变化 | 不修改已发出的请求 | 不是对原调用的撤销 | 下次 refresh/diff 可以产生替换或移除说明 |
| session/turn 额外权限 | prompt 本身不会追溯改写 | 操作边界可通过原 turn 查询当前 grants | 按环境和授予作用域继续生效 |
| MCP 目录/策略变化 | 模型按原描述已生成调用 | 执行前用当前目录准备匹配调用 | 未来 step 的目录按捕获流程更新 |
| 账户身份所有权变化 | 需由实际客户端/传输路径处理 | 不可推定外部调用已经撤销 | 缓存连接/响应状态存在身份代次失效机制 |

表中“下一 step”也不保证一定会发生：任务可能已经结束或取消。[R02][R03][R04][R16][R17][R25]

```mermaid
sequenceDiagram
    participant U as 设置更新请求
    participant C as Core
    participant L as 模型元数据解析
    participant S as 正在运行的任务
    participant N as 下一 Step
    U->>C: 指定 turn 的稀疏更新
    C->>C: 捕获原 task.done、TurnContext、settings
    C->>L: 异步准备候选
    S->>S: 原 step 继续运行
    L-->>C: 候选 settings
    C->>C: 复查原任务身份与当前授权
    alt 原任务仍有效且允许更新
        C->>C: 发布 next_step_settings
        C-->>U: Applied
        N->>C: 捕获请求视图
        C-->>N: 新 settings 与匹配环境
    else 任务已结束或被替换
        C-->>U: TargetUnavailable
    else 违反约束
        C-->>U: Rejected
    end
```

## 7. 工具描述快照和执行授权在哪里相遇

### 7.1 工具计划先决定注册与暴露

`build_tool_router` 汇合内建、MCP、扩展、dynamic runtime 和托管工具描述，再应用模型能力和 exposure 策略。

工具的四个问题应分别回答：

1. 是否有实现？
2. 是否注册在当前 registry？
3. 通过 direct/deferred/Code Mode 哪种方式向模型暴露？
4. 当前具体操作是否获准执行？

工具注册指标的注释也说明，注册不等于模型可见或可达；托管工具不计在同一组 runtime 注册里。[R15]

### 7.2 原 step 负责保持调用归属

ToolRouter 将 session、原 step、call ID、payload、source、取消 token 和 diff tracker 包装成 ToolInvocation，再交给 registry。

PreToolUse 可先阻断或改写参数；具体 handler 再进入相应执行边界。这里不应只检查工具名字，而应追踪整个调用来源。[R15][R21]

### 7.3 MCP 是“原命名身份 + 当前执行元数据”

实际链路：

```text
McpHandler 持有模型当时看到的 ToolInfo
  → Session.prepare_mcp_call
  → refresh_mcp_if_dirty
  → McpRuntime.prepare_call
  → 当前连接的 prepare_call_for_tool
```

当前 catalog 匹配检查：

- server name。
- 原工具 name。
- connector ID。
- 当前 tool filter。
- 当前模型可见性/插件准备。

匹配后保留原先全局规范化的 callable namespace/name，但 schema、annotations 和 approval metadata 来自当前 catalog。若当前服务、过滤或匹配不成立，可返回没有 PreparedMcpCall。[R16][R17]

**由此得出的限度：原始工具描述只证明模型根据什么生成调用，不能独自证明执行时的能力和权限仍然有效。**

### 7.4 grants 绑定原 turn 和具体环境

`TurnContext::granted_permissions(environment_id)` 读取 session grants 和 turn grants，再合并得到额外权限。

调用获取环境 filesystem accessor 时会读取这些授予，因此一份旧 step 并非完全看不到同一授权作用域中新授予的权限。[R01][R18]

### 7.5 Sandbox fallback 不是“失败就关闭沙箱”

ToolOrchestrator 对初次结果判断：

- 不是相应 sandbox denied：沿其错误路径返回。
- 工具不允许 escalation：返回拒绝。
- 当前审批模式、网络拒绝类型、可用权限不满足条件：不重试。
- 符合重试条件：根据需要重新审批，再选择第二次尝试的实际策略。
- strict auto-review 下，初次 sandbox 尝试的批准不自动覆盖后续无沙箱尝试。[R20]

这是实现中的条件分支。不能由注释里的“retry”推导任意工具都具备权限提升路径，也不能由已获一次批准推导以后无需审查。

## 8. 授权来源为什么必须独立于聊天文字

### 8.1 user role 不等于真人授权

`is_user_authorization_message` 使用宿主 `content_item_kinds` 等标注识别 user 类输入变化；AGENTS.md、环境和运行时片段有另外的分类。

这个函数对未知、不完整和旧消息有保守兼容分支，因此不能声称所有旧历史都具有完美的来源证明。[R19]

可推导的工程原则是：**保存输入来源和授权证据，不能只保存拼接后的文字。**

### 8.2 压缩摘要不能自动升级成原始用户要求

retained context 的记录路径会排除标记为 compaction output 的条目，并保留相关原始消息的：

- turn ID、message ID。
- origin。
- 是否继承。
- 是否完整。
- 来源版本或 revision。

输入包含媒体、内容被截断、来源不完整等情况会影响 complete 标记。某些工具已向用户成功交付的 assistant 文本，还会在 PostToolUse 之前记录的实际交付证据基础上保留，避免后来工具结果被拒绝导致丢失“用户已经看到了什么”。[R38]

这是一条独立于普通模型窗口摘要的证据路径；它不代表所有正文永远完整保留，也不是通用的注入检测器。

## 9. 历史规范化：缺失结果怎样处理

生成模型请求前，ContextManager 对副本执行：

1. 补齐需要对应输出的调用。
2. 移除无对应调用的成对结果，保留允许独立存在的具名外部输出。
3. 按模型输入能力处理图像。
4. 按模型输入能力处理音频。[R26]

具体例子：

```text
原历史：
  FunctionCall(call_id=C1, name=exec_command, ...)
  没有 C1 的结果

模型请求的规范化视图：
  FunctionCall(call_id=C1, ...)
  FunctionCallOutput(call_id=C1, output="aborted")
```

工具搜索缺结果会补其特定空结果；自定义工具等有自己的诊断分支，不是所有工具统一套一个字符串。

合成输出可以有由原 item 身份派生的稳定 ID，目的包括多次构造请求、恢复和缓存时保持身份稳定。它们可能只是 prompt-only 规范化结果，不能一律当作真实持久化执行事件。[R26]

**不变量 I07：协议上的调用/结果配对，与实际外部操作是否发生，必须分开判断。** `aborted` 占位只说明缺少可用结果，不能证明磁盘或外部服务未被修改。

### 工具输出还有两份不同的内容尺度

`record_item_with_metadata` 复制 ResponseItem 后，对进入内存模型历史的 FunctionCallOutput/CustomToolCallOutput 应用截断预算。原始 envelope 与 processed 模型项并非必然逐字相同。

metadata 可以提供该工具历史预算覆盖，恢复时也需要它保持一致。准确分析必须分别观察工具原结果、持久化项和模型视图。[R27]

## 10. 三种“增量”不能混淆

| 增量 | 作用层 | 判断依据 |
|---|---|---|
| WorldState 增量 | 上下文内容 | 哪些环境、指令、权限或工具说明改变 |
| 工具声明增量 | 模型工具目录 | namespace/工具定义的新增、变化、删除 |
| WebSocket 请求增量 | 传输与请求续接 | 当前输入是否延续上次已知基线，相关请求属性是否一致 |

WebSocket 的 `get_incremental_items` 使用：

```text
baseline = previous_request.input + last_response.items_added
```

只有当前 input 以 baseline 为前缀，且参与比较的请求属性没有变化，才截取剩余 items。它检查模型、tools、tool_choice、并行工具设置、reasoning、service tier、输出格式等属性；某些纯交付或内部元数据则有不同处理。[R25]

取得有效 response ID 后，构造 continuation。条件不成立说明不能走这次增量优化，不等于任务本身失败。

账户 owner generation 变化时，客户端会丢弃旧连接/增量缓存；turn routing 状态也有自己的生命周期。缓存复用不能越过身份边界。[R25]

**注意：测试快照为了阅读只显示新增历史项，是第四种“展示上的增量”。它本身不能证明网络只发送了这些项。**

## 11. 一份真实仓库快照：8 次请求怎样演变

来源：`scenarios_incremental_tools_resume.rs` 中的 `legacy_resume_switches_only_after_window_replacement`，以及该测试保存的 remote-compaction 快照。[R33][R34]

证据性质：

- 测试使用 mock SSE 服务。
- 模型名称来自 fixture，不能据此推断用户当前模型。
- 快照经 formatter 替换已知指令块、规范化动态字段，并按历史前缀展示新增项。
- 本轮读取和解析快照，未重新运行该 Rust 测试。

测试流程是：

```text
以 legacy 工具前缀开始
→ 开启增量工具设置并 restart
→ 原窗口保留原布局
→ 压缩切换窗口
→ 再次 restart
→ 开启 update_plan、禁用 shell
→ 再提交同配置任务
→ 再次 restart
```

| 请求 | 窗口 | 类型 | 快照中展示的新增内容 | 可支持的解释 |
|---|---|---|---|---|
| 1 | 1 | turn | AdditionalTools、模型指令、权限、环境、用户输入 | 初始完整声明 |
| 2 | 1 | turn | 环境、用户输入 | restart 后保留原窗口工具前缀 |
| 3 | 1 | compaction | compaction_trigger | 进入压缩流程 |
| 4 | 2 | turn | 新窗口的完整可见布局，含 compaction item | 窗口重建后重组前缀与保留历史 |
| 5 | 2 | turn | 环境、用户输入 | 未变化的工具无需再次声明 |
| 6 | 2 | turn | 更新说明、update_plan 定义、移除 shell 工具通知、环境、用户输入 | 一个请求同时表达增加和删除 |
| 7 | 2 | turn | 用户输入 | 同一工具状态没有重复追加通知 |
| 8 | 2 | turn | 环境、用户输入 | 再次恢复保持已有工具更新状态 |

请求 6 的可读形态大致为：

```text
10 developer message：增量工具说明
11 additional_tools/developer：新增 update_plan
12 developer message：exec_command、write_stdin 不再可用
13 user-context：环境
14 user message：用户本次要求
```

这组数字是快照的 item 编号，不是工具 call ID 或 RPC ID。请求 7、8 展示更少，不代表完整输入丢掉了前面的历史，而是 formatter 省略了共同前缀。

本轮脚本把各请求的窗口、类型、源文件行号和展示项解析成 [结构化快照记录](evidence/runtime-snapshot-walkthrough.json)，方便逐项对照。

## 12. 事件、模型历史和存储的先后关系

以下是源码可确认的局部顺序，不把它扩展成整个异步系统的全局总顺序。

### 12.1 用户输入

```text
UserInput
  → 转 ResponseItem、准备图像和来源
  → 更新模型历史/追加记录
  → 从原 UserInput 构造 UserMessageItem
  → emit started/completed
  → ensure_rollout_materialized
```

UI 使用原 UserInput 是为了保留 text_elements 等只在 UI 使用的跨度信息。[R22]

### 12.2 完整 assistant 消息

通用非工具输出分支：

```text
完整模型 ResponseItem
  → TurnItem 转换/贡献者处理
  → emit item/completed
  → record_completed_response_item_with_finalized_facts
  → 模型 ResponseItem 的历史记录
```

所以这里可以先发 item 完成事件，再记录对应的原始模型消息。事件本身仍走自己的持久化策略；“原始 ResponseItem 尚未记录”和“完全没有任何记录”也不是同一句话。[R23]

### 12.3 工具调用与工具结果

```text
完整工具调用
  → 记录调用
  → spawn 执行
  → handler 可发出开始/进度/完成事件
  → 真实副作用
  → PostToolUse
  → 结果 future 就绪
  → response 流结束后的有序收集
  → 工具结果进入模型历史
```

不同工具的 UI 终态由各自 handler/emitter 决定，不能在图中强制把所有 item/completed 都排到 PostToolUse 之后。[R21]

### 12.4 WorldState

当前 step 的模型可见变化先写入历史，随后推进比较 baseline 并追加 WorldState patch。thread/初始路径还维护 TurnContextItem 参考基线。[R10]

### 12.5 turn 终态

外层 task finish 有任务返回前后的 flush、错误/usage 收尾、生命周期、终态发送与 idle 回调。普通路径的终态事件还会经过后置 flush。

不要把通知发送、存储 append、writer ack、文件 flush 和所有持久化副本同步完成画成一个原子动作。[R35][R36]

### 12.6 flush 的保证必须以实现为限

本地 RolloutRecorder 向 writer 发送带 ack 的 Flush 命令。writer 写 pending items，并调用文件 `flush()`；错误时有重开文件并重试的处理。

在本次已读 recorder 路径中没有发现 `sync_all`/`sync_data` 调用。因此只能陈述该 writer 的 flush/ack 行为，不能据此增加“突然断电时所有数据也绝不丢失”的保证。整个机器/文件系统级持久性不在本轮验证范围。[R36]

```mermaid
sequenceDiagram
    participant M as 模型流
    participant C as Core
    participant T as 工具运行时
    participant F as 文件或外部服务
    participant U as 事件/UI
    participant H as 模型历史
    M->>C: 完整工具调用
    C->>H: 记录调用
    C->>T: spawn 并传入原 StepContext
    T->>T: readiness / 并发 / PreToolUse
    T->>F: 通过策略后执行
    F-->>T: 结果与已发生的副作用
    T-->>U: 适用的工具事件
    T->>T: PostToolUse / 结果处理
    M-->>C: response completed
    C->>T: 按调用序收集 future
    T-->>C: ResponseItemEnvelope
    C->>H: 记录工具输出
    C->>M: 下一次请求携带输出
```

## 13. 出错时，究竟哪一层“失败”

| 出错位置 | 已发生的数据变化 | 合理的解释边界 |
|---|---|---|
| 输入准入拒绝 | 可能尚未创建任务 | 不把它当作已经执行失败 |
| 用户 Hook 阻断 | 先前请求可以已被准入 | 准入成功不代表最终进入采样 |
| PreToolUse 阻断 | 调用可能已记录 | handler 可尚未执行 |
| 审批拒绝 | 存在等待与回复事件 | 不应自动等同模型服务故障 |
| 命令非零退出 | 进程已经运行 | 错误输出可反馈模型；副作用需检查 |
| patch 失败 | 可能有部分已提交 delta | 不能假定自动回滚 |
| PostToolUse 阻断 | 工具动作已经执行 | 拦截的是结果处理 |
| 模型连接断开 | 可能已有输出和工具 | 传输重试与副作用重试分开 |
| 工具结果缺失 | 历史有调用但无配对结果 | 规范化占位不能判断外部动作成败 |
| 元数据/历史保存错误 | 内存、UI、磁盘可能进度不同 | 不能统一显示为“所有状态都保存了” |
| 回复发送失败 | 远端接收结果可能不明 | 禁止从失败返回推断绝对未交付 |

**特别补充 Fatal 的层次：** ToolCallRuntime 对 FunctionCallError::Fatal 返回 CodexErr，但本基线 `drain_in_flight` 对错误分支调用 `error_or_panic`。后者在 debug 中 panic，在非 debug 构建中记 error。因而不能只看到 Fatal 名称就推断所有调用点都会立即结束整个 turn；还要看错误在哪一层被消费。[R37]

这是实际分支观察，不是本轮运行过的缺陷复现。测试与生产构建的差异值得列入后续故障验证。

## 14. 慢客户端、队列过载与审批回复

### 14.1 入站队列对 Request 和 Response 区别处理

当前 transport 模块定义一个容量常量 128；不能据此声称全系统所有队列都是 128，线程 listener 等其他地方还有不同通道。

`enqueue_incoming_message`：

- 队列有空间：立即入队。
- 队列已关闭：返回失败。
- 队列满且是新 Request：尝试向客户端返回 overload 错误。
- overload 回复自己的 writer 队列也满：记录日志，不能保证错误回复送达。
- 队列满而是 Response 等其他消息：等待空间再发送。[R28]

相关测试用容量 1 的队列断言，已有工作占满时，回复仍等待并最终转发，而不是被按新工作丢弃。[R31]

架构推论：这是把“新增工作准入”和“完成已有交互所需的回复”区别对待。但它不构成无内存风险、无限可靠交付的全局证明。

### 14.2 敏感输出在等待队列后重新校验

`send_response_as_checked` 先 reserve 出站容量，再执行身份相关 check，check 与实际交付之间不再 await。这样避免校验后长时间等待队列，其间身份变化却仍交付旧结果。[R39]

这与 turn 设置更新的模式类似：慢准备放锁外，在真正提交动作前重查必要条件。

### 14.3 回复能力应绑定原连接

AppServerReplyHandle 保存：

```text
原 AppServerRequestHandle
原 request_id
共享 AtomicBool claimed
```

其克隆只允许首次 resolve/reject 提交；当前 UI 切换到另一聊天不会改变目的连接。连接失效不自动寻找其他连接，也不重连或重试；失败结果可能意味着交付状态未知。[R24]

本轮确认的是共享客户端提供的这项能力及测试，不声称所有 Desktop/第三方客户端已经采用它。不能把一个相同 request ID 放到任意“当前连接”上回复。

## 15. 用一条复杂时序检验理解

以下为根据源码构造的解释性场景，不是实测日志：

```text
t0  线程默认模型 A，任务 U1 正在执行。
t1  S1 捕获模型 A、环境 E1、工具目录 K1。
t2  S1 发出模型请求；模型返回 MCP 工具调用 C1。
t3  管理方/用户更新线程默认模型 B。
    U1 已有的 S1 不因此被原地替换。
t4  对 U1 发 turn 设置更新，开始异步解析目标模型 B。
t5  C1 开始执行前刷新 MCP。
    它保持原 callable 身份，但当前 catalog/策略可能导致拒绝。
t6  用户给原 turn 在 E1 下授予某项额外权限。
    读取 grants 的适用调用边界可以看到它。
t7  turn 设置准备完成，复查 U1 的 task.done/TurnContext 与授权。
t8  若 U1 已被替换，返回 TargetUnavailable。
    若仍有效且允许，发布新的 next_step_settings。
t9  S2 才捕获新模型配置。
t10 AGENTS.md 被修改；S2 的 refresh/diff 告诉模型旧指令被替换。
t11 S2 的模型请求规范化历史，确保工具调用与输出配对。
t12 传输尝试增量续接；模型/请求属性已变化时不沿旧增量基线发送。
t13 结果到达，按各自路径写历史、发 item、保存状态、结束 turn。
```

解释这条轨迹需要同时知道：配置寿命、请求快照、实际 MCP 绑定、权限作用域、异步任务身份、上下文差分和传输增量。只画一个“Agent loop”圆圈不足以区分这些行为。

## 16. 本轮建立的验证清单

| 不变量/验证问题 | 实现依据 | 已核对的测试或快照 | 本轮验证等级 |
|---|---|---|---|
| I01 模型与环境不读取半次发布状态 | capture_step_context_inner | next_step_waits_for_environment_publication_before_capturing 入口 | 实现阅读，测试入口定位 |
| I02 已捕获 step 不被新设置原地修改 | ResolvedStepSettings/Arc 发布 | submitted_sparse_updates_preserve_captured_steps_and_ordering | 实现与关键断言已读 |
| I03 异步设置不能误投替换任务 | task.done/TurnContext 身份复查 | delayed_activation_does_not_retarget_a_task | 实现与断言已读 |
| I04 更新发布前复查当前管理要求 | validate_active_step_settings | delayed_activation_rechecks_live_managed_authorization 入口 | 实现阅读，测试入口定位 |
| I05 上下文合并不跨 item/role/Standalone | merge_world_state_updates | updates_preserve_item_boundaries_roles_and_standalone_fragments | 实现与完整测试已读 |
| I06 旧 AGENTS.md 删除时明确告知模型 | AgentsMdState.render_diff | 八种转换的 snapshot | 实现、测试与快照已读 |
| I07 缺失工具结果不伪装成成功 | normalize.ensure_call_outputs_present | 本轮未运行相关测试 | 实现阅读 |
| I08 工具增量在恢复后不重复追加 | TopLevelToolsState + history baseline | 8 请求/2 窗口快照 | 测试体、快照已读并用 Python 解析 |
| I09 MCP 执行按当前目录重新准备 | prepare_call_for_tool | 本轮未运行相关测试 | 实现阅读 |
| I10 审批回复留在原连接且单次使用 | AppServerReplyHandle | 两个回复归属/克隆单次测试 | 实现与完整测试已读 |
| I11 过载时已有回复不按新请求拒绝 | enqueue_incoming_message | response_waits_instead_of_dropping | 实现与完整测试已读 |
| I12 终态和存储不是一个全局原子事务 | task finish/LiveThread/recorder | 本轮未做断电或故障注入 | 多层实现阅读 |

“已读测试”指核对了代码里的输入与断言，不能写成“测试通过”。快照解析只确认仓库保存的样本结构，不能替代运行 Core。

## 17. 后续深读的边界已经清楚

本篇已经补齐上下文装配、设置生效、实际 MCP 准备、权限授予、历史修复、事件顺序、过载和回复身份的主要实现链路。仍值得单独继续的部分：

- OS 级沙箱：不同平台具体如何落实文件、进程和网络约束。
- 多 Agent 调度：V2 邮箱、资源驻留、唤醒、取消和预算传播的内部状态机。
- 记忆写入：候选选择、租约、去重、过期、冲突与删除传播。
- 真正的运行验证：有 Rust/构建环境后执行选定现有测试，并做受控故障实验。

这些是未覆盖边界，不以本篇的静态推导替代。

## 18. 源码与官方参考

| 编号 | 入口 | 主要证据 |
|---|---|---|
| R01 | [StepContext][R01] | 快照与 live grants 交界 |
| R02 | [capture_step_context_inner][R02] | 同步捕获与并行准备 |
| R03 | [thread settings][R03] | 持久配置更新 |
| R04 | [apply_turn_settings][R04] | 运行任务设置发布 |
| R05 | [外部 turn settings 映射][R05] | API 与 Core 字段差异 |
| R06 | [ResolvedStepSettings][R06] | selected 与有效值 |
| R07 | [build_world_state_for_step][R07] | 上下文状态来源 |
| R08 | [merge_world_state_updates][R08] | 合并边界 |
| R09 | [初始上下文装配][R09] | Slot、Role、顺序 |
| R10 | [step 世界状态记录][R10] | 模型变化与状态 patch |
| R11 | [WorldStateSection][R11] | 三态与 render_diff |
| R12 | [WorldState 差分][R12] | 恢复与快照更新 |
| R13 | [AGENTS.md 差分][R13] | 替换/移除 |
| R14 | [工具目录差分][R14] | 新增/变更/删除 |
| R15 | [工具计划][R15] | 工具来源与 exposure |
| R16 | [MCP 刷新与准备][R16] | 执行前实时状态 |
| R17 | [MCP 当前目录匹配][R17] | 原名称与当前元数据 |
| R18 | [granted_permissions][R18] | 授予的作用域 |
| R19 | [用户授权识别][R19] | 来源标注与兼容 |
| R20 | [Sandbox 重试条件][R20] | 重试与重新审查 |
| R21 | [工具结果分派][R21] | Hook 与副作用顺序 |
| R22 | [用户输入记录][R22] | UI 与历史表示 |
| R23 | [非工具 item 完成][R23] | item 与原始消息顺序 |
| R24 | [AppServerReplyHandle][R24] | 原连接、单次使用 |
| R25 | [WebSocket 增量][R25] | 前缀与请求属性 |
| R26 | [历史规范化][R26] | 缺失输出与合成 ID |
| R27 | [模型历史截断][R27] | 原始与处理后项 |
| R28 | [入站过载处理][R28] | 新请求与已有回复 |
| R29 | [旧 step 保持原版本测试][R29] | before/during/after 断言 |
| R30 | [不误投替换任务测试][R30] | task 对象身份 |
| R31 | [过载回复测试][R31] | 队满等待 |
| R32 | [AGENTS.md 测试][R32] | 状态转换 |
| R33 | [场景测试][R33] | mock SSE 与 restart/compact |
| R34 | [8 请求快照][R34] | 模型输入布局 |
| R35 | [任务统一收尾][R35] | 终态与 flush |
| R36 | [writer flush][R36] | 文件写入语义 |
| R37 | [在途错误消费][R37] | Fatal 的上层处理 |
| R38 | [保留授权上下文][R38] | complete、source 与 compaction |
| R39 | [敏感结果交付][R39] | 等待队列后复查 |
| R40 | [回复句柄测试][R40] | 原 worker 与共享 claim |
| R41 | [设置提交循环][R41] | 回复与设置事件顺序 |

[R01]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23
[R02]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L3825
[R03]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/thread_settings.rs#L19
[R04]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_activation.rs#L229
[R05]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/request_processors/turn_processor.rs#L215
[R06]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_settings.rs#L22
[R07]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/world_state.rs#L59
[R08]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/updates.rs#L10
[R09]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L4319
[R10]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L3719
[R11]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/world_state/mod.rs#L303
[R12]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/world_state/mod.rs#L484
[R13]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/world_state/agents_md.rs#L44
[R14]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/world_state/top_level_tools.rs#L139
[R15]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L121
[R16]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mcp_runtime.rs#L49
[R17]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs#L537
[R18]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L473
[R19]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/contextual_user_message.rs#L39
[R20]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L394
[R21]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L701
[R22]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L5023
[R23]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/stream_events_utils.rs#L359
[R24]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/src/server_request.rs#L12
[R25]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L1468
[R26]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/normalize.rs#L21
[R27]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history.rs#L555
[R28]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-transport/src/transport/mod.rs#L228
[R29]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_activation_tests.rs#L594
[R30]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_activation_tests.rs#L744
[R31]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-transport/src/transport/mod.rs#L466
[R32]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/world_state/agents_md_tests.rs#L6
[R33]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/tests/suite/scenarios_incremental_tools_resume.rs#L54
[R34]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/tests/suite/snapshots/all__suite__scenarios__incremental_tools_resume__legacy_resume_remote_compaction.snap#L1
[R35]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/mod.rs#L631
[R36]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/rollout/src/recorder.rs#L1908
[R37]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L2462
[R38]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history_user_authorization.rs#L105
[R39]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/outgoing_message.rs#L668
[R40]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/src/server_request_tests.rs#L9
[R41]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/handlers.rs#L605

在线参考 W01：Codex App Server，2026-10-11 读取，地址为 `https://learn.chatgpt.com/docs/app-server`。在线协议说明可更新；本文的字段、分支和时序以固定源码为准。
