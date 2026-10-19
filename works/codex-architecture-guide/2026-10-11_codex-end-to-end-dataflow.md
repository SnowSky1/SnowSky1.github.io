# Codex 从输入到任务结束：数据流、控制流与场景全链路

日期：2026-10-11，Asia/Hong_Kong。  
固定源码：`8c0f7011674145da7e10627769fb221c74fbf7a0`。  
前置框架：[架构研究框架](2026-10-11_codex-architecture-framework.md)。

深入补篇：[请求视图、上下文变化与异步一致性](2026-10-11_codex-runtime-invariants.md)，继续追踪配置生效时机、WorldState、MCP 实时校验、授权来源、事件顺序，以及仓库中的 8 请求场景快照。

本报告沿公开源码中的 App Server → Core → 模型/工具 → 历史/事件链路展开。已实际阅读所引用的关键实现和部分测试；没有编译运行 Codex，也没有执行真实模型评测。本文的“确认”是固定提交下的静态实现结论。示例任务、示例 ID 和简化状态图用于解释，不是本轮实测日志。

入口不同、feature flags、模型能力、平台和扩展装配会改变分支。Desktop 的完整 UI、模型内部推理、模型服务内部执行与第三方工具内部实现不在本次源码可见范围。这里打通任务运行时主要数据流，不声称枚举所有协议方法和所有实验分支。

## 1. 先区分七种“完成”

| 层次 | 含义 | 还不能据此推断 |
|---|---|---|
| 请求接收完成 | Core 决定开始新 turn 或向当前 turn 追加输入 | 用户输入已写盘、Hook 已通过、模型已看到 |
| 模型 response 完成 | 一次上游响应流结束，usage/end_turn 等信息到达 | 工具全部结束、本 turn 结束 |
| 工具调用完成 | 这次工具调用返回结果 | 工具启动的长进程退出、业务目标完成 |
| item 完成 | 一项文本、命令、文件变更等取得最终呈现状态 | 所有其他 item 或 turn 结束 |
| turn 结束 | Core 收尾，App Server 发出 completed/failed/interrupted 等终态 | 原始业务需求已经通过验收 |
| 目标完成 | Goal 的目标状态被标记完成 | 该标记天然构成独立正确性证明 |
| 用户任务验收完成 | 文件、测试、报告或外部业务事实满足约定 | 仅靠协议终态无法替代这些证据 |

源码证据：

- 输入准入模块明确说明，返回决定时不等待用户 Hook、模型上下文更新、rollout 持久化或采样。[D02]
- 模型 `Completed` 事件之后，采样函数仍会收集在途工具；工具调用或 `end_turn=false` 会要求后续请求。[D06][D07]
- turn 收尾另有统一函数，可能携带终止错误，并在空闲后触发新工作。[D08]
- 交互式 exec 可以返回仍存活的 process ID；该次函数返回不表示进程退出。[D17]
- Goal 续跑通过空闲回调和持久化目标状态驱动。[D29][D30]

因此阅读任何流程图时，都应问：“完成的是哪一层？”

## 2. 系统中的五条并行数据通路

### 2.1 输入与控制通路

```text
用户/客户端/外部调度
  → 带连接 request ID 的 RPC
  → 参数校验与线程查找
  → TurnInputRequest / Op
  → Core 输入准入
  → 新 turn、当前 turn 的 pending input，或拒绝
```

这条通路负责工作何时开始、输入属于谁、是否追加到已有回合，以及取消和审批等控制信号。[D01][D02]

### 2.2 模型数据通路

```text
配置、指令、环境、历史、技能、记忆、工具描述
  → 当前 StepContext
  → 规范化的 ResponseItem[]
  → Prompt
  → ResponsesApiRequest
  → 模型响应事件
  → 文本/推理摘要/工具调用/usage/错误
  → 更新历史，准备下一次请求
```

这里存在多次格式转换。`Prompt` 不是一整段字符串；它有输入列表、工具规格、基础指令、输出 schema 等字段。真正发到模型服务的请求还会按 provider/model 能力调整。[D04][D05][D34]

### 2.3 工具与外部副作用通路

```text
完整模型工具调用
  → ToolCall
  → 捕获其来源 StepContext
  → 并发准入
  → ToolRegistry / PreToolUse
  → 具体 handler
  → 适用的审批、执行策略、沙箱、MCP 或客户端执行
  → 实际文件/进程/远端操作
  → ToolOutput
  → PostToolUse 与结果处理
  → ResponseItemEnvelope
```

不同工具的执行边界不同。本地命令与 patch 有工具执行编排；MCP 调到其服务；dynamic tool 要求客户端提供实现。不能把所有工具画成同一个 shell 沙箱调用。[D09][D10][D11][D15][D16]

### 2.4 用户可见事件通路

```text
Core EventMsg
  → 事件持久化策略 / trace / agent status
  → tx_event
  → App Server 线程事件处理
  → ServerNotification 或 ServerRequest
  → 客户端状态投影
  → 文字、工具卡片、diff、计划、审批表单
```

事件可用于展示，也可反过来要求客户端回应，例如审批和动态工具执行。[D13][D14]

### 2.5 历史、恢复与记忆通路

```text
输入 / 模型输出 / 工具输出 / 运行事件
  → 带来源与保留信息的历史 envelope
  → 内存 ContextManager
  → LiveThread / rollout / 存储层
  → 重启时重建上下文

符合条件的历史
  → 记忆提取任务
  → stage-1 记录
  → 全局合并
  → 记忆文件/摘要/检索入口
  → 后续会话上下文
```

会话恢复和长期记忆是不同用途的数据路径。历史保存也不意味着每个事件原封不动进入下一次模型请求。[D12][D25][D31][D32][D33]

## 3. 总体流程图

下图是从实现归纳的流程图。菱形是控制分支，右侧是与主循环相连的数据产物；它不是所有内部函数的逐项展开。

```mermaid
flowchart TD
    A["客户端输入 / 控制请求"] --> B["RPC 校验、线程、权限与设置解析"]
    B --> C{"Core 输入准入"}
    C -- "无活动 turn" --> D["创建 TurnContext / ActiveTurn / RegularTask"]
    C -- "可追加" --> Q["当前 turn 输入队列"]
    C -- "不满足条件" --> RE["返回拒绝原因"]
    D --> E["回合准备：压缩检查、能力与 Hook"]
    Q --> F["捕获 StepContext，吸收可处理输入"]
    E --> F
    F --> G["更新世界状态与历史，构造 Prompt"]
    G --> H["模型请求与流式响应"]
    H --> I{"响应内容"}
    I -- "文本/其他 item" --> J["记录历史并发出 item 事件"]
    I -- "完整工具调用" --> K["并发门控 / 工具路由 / PreToolUse"]
    K --> L["具体 handler / 审批 / 执行"]
    L --> M["结果、PostToolUse、来源与历史"]
    J --> N["响应结束后收集在途工具与 usage"]
    M --> N
    N --> O{"还需继续？"}
    O -- "工具 / pending input / end_turn=false" --> CP{"需要压缩？"}
    CP -- "是" --> CO["压缩并安装新上下文检查点"]
    CO --> F
    CP -- "否" --> F
    O -- "暂不需要" --> S{"Stop Hook 要求续跑？"}
    S -- "有有效续跑上下文" --> F
    S -- "否" --> T["统一收尾 / TurnComplete 或 TurnAborted"]
    T --> U["清理活动 turn，进入 idle"]
    U --> V{"Queue / Goal / 其他待处理工作"}
    V -- "获准开始" --> D
    V -- "无" --> W["等待下一次用户输入"]
    J -.-> UI["App Server 事件 → 客户端"]
    M -.-> UI
    T -.-> UI
    G -.-> DB["历史与存储"]
    M -.-> DB
    T -.-> DB
```

错误和取消可以在多处打断主线；具体见后面的 A10、A11。图中的“审批”是按具体工具策略触发，不是每个调用都等待用户。

## 4. 数据对象与标识如何贯穿全程

| 对象/标识 | 产生或使用位置 | 解决的问题 |
|---|---|---|
| 连接 request ID | 客户端 RPC 与 App Server | 找到这次请求的响应；不要当成 turn ID |
| thread ID | 创建/恢复线程 | 对话、历史、目标、订阅等所属线程 |
| session ID | 会话/Agent 树的会话归属 | 不能一概等同于当前子线程 ID |
| turn ID | Core 接受新 turn | 一轮工作的输入、事件、工具、错误与 usage |
| parent/root turn ID | 委派、恢复、Goal 等来源链 | 关联跨 turn 的工作来源 |
| client message ID | 用户输入携带 | 关联客户端消息与服务端输入 |
| 输入顺序/来源元数据 | 输入准入和记录阶段 | 保留接收顺序与来源，支持恢复和授权证据 |
| StepContext | 每次模型采样前捕获 | 将模型设置、环境、MCP 和工具计划绑定到一次请求 |
| response ID | 模型 `Created`/`Completed` 等事件 | 上游模型响应与当前工作的关联 |
| item ID | 输出、工具与事件转换 | 合并 started/delta/completed |
| call ID | 模型工具调用 | 工具调用与对应结果、审批、trace 的关联 |
| approval ID | 审批阶段，部分情况回退到 call ID | 区分命令、子操作、stdin 等审批等待 |
| process ID | 交互式命令管理器 | 后续 write_stdin/轮询关联同一进程 |
| Code Mode cell ID | Code Mode runtime | 区分代码单元与其嵌套工具调用 |
| context window ID/number | 上下文与压缩 | 标识压缩前后的模型上下文窗口 |

上表综合输入处理、任务状态、模型流与工具 handler 的实际字段。[D01][D02][D05][D06][D11][D16][D17][D36] 不要求每个字段都暴露给所有客户端。

特别要避免：拿 `call_id` 轮询进程、拿 RPC `id` 拼接文本、拿 `response_id` 判断整轮任务结束。

## 5. 普通任务主线：逐步展开

### 第 0 步：建立连接并准备线程

客户端完成协议初始化，再创建或恢复线程。创建线程时解析配置、环境、动态工具和扩展初始状态，交给 ThreadManager。源码会在可能预热模型连接之前先登记创建它的客户端连接，以便相关握手能够关联客户端。[D23]

这一步的产物是可接收任务的线程运行时及其标识，不是某个业务任务的完成结果。初始化、thread/start、thread/resume 的对外契约见官方 App Server 文档。[W01]

### 第 1 步：客户端构造任务输入

常见输入包含文本，也可以包含图片、本地图片引用、显式技能/应用提及等类型。thread、环境、cwd、设置覆盖、输出 schema 和附加上下文属于不同字段，不应全拼进用户文本。

当前 `turn/start` 还支持独立的 `toolOutput` 输入分支：它与非空普通 input 互斥，被映射为独立的工具输出 item；它与“回复一个正在等待的 dynamic tool”不是同一条协议路径。[D01][D16]

### 第 2 步：App Server 校验并转换

`turn_start_inner` 执行：

1. 查找线程，检查是否允许直接输入。
2. 检查线程 provider 与当前管理要求。
3. 校验输入长度、工具输出字段及相关图像数据。
4. 将外部 `V2UserInput` 转成 Core 输入。
5. 解析 cwd、运行 workspace roots、环境请求。
6. 准备线程设置和本次启动参数。
7. 构造 `TurnInputRequest` 并调用 `start_or_steer_turn`。[D01]

**实现细节：此版本 `turn/start` 走 StartOrSteer。已有可接收输入的普通 turn 时，可能追加到当前 turn；不能仅凭 RPC 方法名推断一定新建回合。** 要看 Core 返回 `Started` 还是 `Steered`。[D01][D02]

### 第 3 步：Core 做输入准入

Core 验证候选设置，并决定：

- 有可追加的普通 turn：加入该 turn 的输入队列，保留其 ID。
- 没有活动 turn：创建新的 TurnContext，并启动任务。
- turn ID 不匹配、当前是不可 steering 的任务、服务器 drain、输入不合法等：拒绝并返回原因。[D02]

这时的回复只说明输入的归属决定。真正的 `UserPromptSubmit` Hook、模型历史与持久化处理在后面。[D02]

### 第 4 步：创建活动任务

`start_task` 创建取消 token、通知对象、RunningTask，记录开始时间和 token 基线；处理可以进入本轮的邮箱内容，调用启动生命周期扩展，再启动异步任务。

`RegularTask.run` 发出 `TurnStarted`，执行普通任务启动阶段的扩展回调、处理预热结果，然后调用 `run_turn`。[D03][D08]

此时前端可以显示“正在运行”，即使模型请求还没有发出。

### 第 5 步：准备当前任务上下文

`run_turn` 的首轮准备包含：

1. 吸收前一轮完成的异步 Hook 结果。
2. 创建或复用 turn 级 ModelClientSession。
3. 检查是否需要采样前压缩。
4. 从明确提及的插件、MCP、技能依赖确定必要能力。
5. 捕获首个 StepContext。
6. 记录上下文变化及显示 diff 所需根目录。
7. 构建本轮技能/插件注入项。
8. 处理待执行的 SessionStart Hook。
9. 对输入执行 UserPromptSubmit 检查并记录允许的输入。
10. 将相应能力上下文加入历史。[D04][D18]

压缩前置失败时，代码也包含保存新输入的路径，避免因为压缩发生在新输入记录之前而直接丢失输入。[D04]

### 第 6 步：每次请求捕获一致的 StepContext

进入循环后，Core 在允许的边界吸收 pending input，更新时间/世界状态等上下文，再取历史的模型视图。

StepContext 绑定这一请求的模型设置、工具路由、环境快照、MCP 绑定和指令观测值。工具执行继续携带发起它的 step，不随便改用后来刷新出来的另一份工具目录。[D04][D09]

“快照”不表示任何状态都被冻结：当前 turn 的实时授权、实际文件内容等仍有自己的变化机制。应区分请求视图与外部世界状态。

进一步核验确认：MCP 实际执行前会刷新运行时，用当前目录的 schema、annotations、approval metadata 准备调用，同时保留模型当时看到的规范工具名。线程默认设置更新与指定 turn 的后续 step 设置更新也有独立路径，详见深入补篇。不能把“保留 step”解释成所有执行条件都冻结。

### 第 7 步：历史转成模型请求

```text
ContextManager 快照
  → for_prompt(input_modalities) 规范化
  → ResponseItem[]
  → 附加已执行工具的关联信息
  → build_prompt
  → ModelClientSession.stream
  → build_responses_request
```

`Prompt` 包含：

- `input`
- 工具描述集合
- 是否允许并行工具调用
- 基础指令
- 可选输出 schema 与 strict 设置。[D34]

底层请求构造还会：

- 根据模型分支使用独立 tools 字段或 AdditionalTools item。
- 加入基础指令并处理其身份。
- 处理 provider 不兼容的内部元数据。
- 加入模型、推理设置、service tier、缓存 key、流式标记和输出格式。
- 对部分模型/模式通过历史携带增量工具声明。[D05]

所以“实际模型输入”应在请求构造层观察，不能只读取用户原始 prompt 或 UI 文本。

### 第 8 步：消费模型流

主要事件及其数据去向：

| 模型事件 | 处理 | 数据去向 |
|---|---|---|
| Created | 记录上游 response ID | 回合扩展数据、trace |
| OutputItemAdded | 建立/识别当前 item，适用时发 started | Core item、前端 |
| OutputTextDelta | 解析并发出文本增量 | 前端显示 |
| ToolCallInputDelta | 支持时更新参数/diff 预览 | 前端预览，不等于已执行 |
| OutputItemDone | 完整消息或完整工具调用 | 历史、item 完成或工具调度 |
| Completed | 记录 response 结束与 usage，检查 end_turn | 采样结果，随后仍需收集工具 |
| 错误/提前断流 | 转入重试或终止处理 | 错误事件、运行状态 |

完整工具调用由 `handle_output_item_done` 识别并交给工具运行时；仅收到参数增量不会在该通用路径中直接执行完整工具。[D06][D07]

### 第 9 步：工具并发、审批与执行

普通工具调用路径：

```text
ResponseItem::FunctionCall / CustomToolCall
  → ToolRouter::build_tool_call
  → 记录完整调用
  → ToolCallRuntime::handle_tool_call
  → tokio task + readiness + 并发锁
  → ToolRouter / ToolRegistry
  → PreToolUse
  → handler
  → 具体执行边界
```

工具支持并行时取共享读锁；不支持时取独占写锁。工具任务被实际 spawn，因此工具执行可以与模型流剩余部分重叠。结果收集使用 `FuturesOrdered`，模型历史按调用顺序接收结果，不要求 UI 的实时输出也按同样顺序出现。[D09][D07]

### 第 10 步：工具结果反馈给模型

工具执行返回后：

1. 形成 ToolOutput，保留成功/失败及呈现元数据。
2. 对适用且满足条件的结果执行 PostToolUse。
3. 形成模型侧的 FunctionCallOutput/CustomToolCallOutput 等结果。
4. 包装来源、保留或历史截断元数据。
5. 将结果写入 ContextManager 与存储路径。
6. 下一次采样的 `input` 包含这些结果。[D09][D10][D12]

普通工具失败可以成为模型可见反馈，让模型修复方案；fatal 错误有独立传播路径，不能把两者合并成“一失败就自动重试”。

### 第 11 步：决定下一次采样还是收尾

主循环至少考虑：

- 模型侧结果标记 `needs_follow_up`。
- 模型 `end_turn=false`。
- 当前 turn 是否还有 pending input。
- 是否达到上下文阈值，或已请求新上下文窗口。
- Stop Hook 是否返回有效续跑片段。[D04][D06]

因此一次模型响应结束后，可能有三种结果：

1. 直接构造下一次请求。
2. 先压缩/重建上下文，再继续。
3. 进入 turn 收尾。

### 第 12 步：turn 统一收尾

任务返回后，外层尝试 flush rollout，再进入 `on_task_finished`：

- 处理 task 返回错误和终止错误。
- 摘除活动任务。
- 处理尚未记录的输入。
- 汇总 usage、工具次数、耗时等指标。
- 调用 turn stop/abort 生命周期。
- 形成 `TurnComplete` 或 `TurnAborted`。
- 向 App Server 交付事件。
- 清理 active turn，发出 idle 生命周期。
- 对普通路径再次尝试 flush 终态事件。
- 尝试启动允许的 pending work。[D08]

**持久化边界必须精确描述**：这些函数包含 append 和显式 flush，但失败时有 warning/log 分支。普通完成通知的交付也可能发生在终态事件后置 flush 之前。不能把看到 completed 理解为所有数据副本都已获得无条件的磁盘持久性保证。

### 第 13 步：App Server 投影并通知客户端

Core 的事件被转为客户端协议对象：

- TurnStarted → `turn/started`
- 文本增量 → `item/agentMessage/delta`
- item 结束 → `item/completed`
- 命令输出、diff、plan → 对应通知
- 临时流错误 → `error` 且 `willRetry=true`
- turn 终态 → `turn/completed`，携带具体 status/error。[D14]

`TurnComplete` 是 Core 收尾事件名称；必须继续检查其中的错误及 App Server 映射，不能看到名称就认定成功。

### 第 14 步：业务验收与下一轮工作

对普通任务，运行时 turn 结束后通常等待后续输入；如有 Queue、Goal 等已装配扩展，可在 idle 边界启动后续 turn。

“修改正确”“测试通过”“报告符合要求”来自任务证据。`update_plan` 只更新计划事件，不会自动运行每个步骤或验证勾选项。Goal 提供持续目标、状态与预算，但业务正确性仍要用实际证据确认。[D28][D29][D30]

## 6. 模型历史、UI 与持久化为什么不同

### 6.1 模型历史视图

负责构造后续模型输入，包含结构化消息、调用与输出，可能经过截断、模态过滤、上下文重建。

`for_prompt` 会执行规范化；删除成对记录中的一项时，历史管理还要维护对应调用/结果关系。[D35]

### 6.2 UI 视图

由 TurnItem 和事件构成，关注正在做什么、增量文字、文件变更、交互表单。

部分内容在完整结果到来前已显示；最终 item 可能经过格式化、贡献者处理或引用解析。UI 文本不一定就是原始模型 ResponseItem 的字节级副本。[D07][D14]

### 6.3 持久化视图

记录 ResponseItem、事件、上下文、压缩检查点等，并服从存储策略。

`record_prepared_conversation_items` 先更新内存历史，再经 `persist_rollout_items` 进入 LiveThread；`send_event_raw_with_persistence` 则走事件持久化策略、trace、状态与交付路径。[D12][D13]

当前本地存储还可以继续往下追踪：

```text
Core.persist_rollout_items
  → LiveThread.append_items
  → ThreadStore.append_items
  → LocalThreadStore / local live_writer
  → RolloutRecorder 的写入任务
  → 规范历史的 JSONL/相应历史存储处理

LiveThread 的 metadata_sync
  → 显式线程元数据 patch
  → ThreadStore 的元数据写入接口
  → 本地 SQLite 元数据/兼容索引处理
```

`LiveThread.append_items` 将历史追加与元数据观察分开；`flush` 等待底层线程存储 flush，再处理已有历史对应的待写元数据。RolloutRecorder 的 flush 通过带 ack 的命令交给 writer，第一次写失败会重开文件并重试，仍失败才返回错误。[D48][D49]

这个结构解释了为什么“模型历史存在”“列表中的线程元数据正确”“终态已经显示”可能需要不同检查。特殊 history mode 的 SQLite 投影也有自己的路径，不能把整个存储层描述成单个 SQLite 事务。

### 6.4 外部工作产物视图

实际文件、Git diff、命令进程、MCP 业务记录存在于执行环境或第三方系统。聊天历史保存了“做过什么”的证据，不等于保存了每个外部对象的完整可恢复快照。

由此需要四种不同检查：

- 模型接下来能看到什么？
- 用户现在看到什么？
- 重启以后能重建什么？
- 外部世界已经改变了什么？

## 7. 不同情况下，从输入到结束的完整流程

以下每个场景均写明输入、分支、数据变化、完成条件与边界。

### A01. 普通文本问答，不需要工具

输入示例：“解释这段文字的含义。”

流程：

1. 客户端提交文本；Core 接受并创建或追加 turn。
2. 用户输入经过适用的 Hook，进入历史。
3. 组装上下文与模型请求。
4. 模型输出文字，客户端接收 delta。
5. 完整消息记录为历史与最终 item。
6. response 结束，usage 更新。
7. 没有工具和新输入，Stop Hook 不要求继续。
8. turn 收尾并发送终态。

完成判断：协议上的 turn 成功结束；回答质量另由内容判断。即使没有用户可见工具，仍可能有上下文准备、预热或后台扩展活动。[D03][D04][D06][D08]

### A02. 需要读取文件或搜索代码

输入示例：“解释仓库里登录流程。”

流程：

1. 正常输入与上下文装配。
2. 模型发现需要仓库事实，发出搜索/读取工具调用。
3. 工具经过注册、PreToolUse 和具体访问策略。
4. 文件内容/搜索结果返回，按预算处理。
5. 结果进入历史，触发下一次模型请求。
6. 模型继续检索或给出解释。
7. 输出最终消息，完成 turn。

数据特点：仓库不应被假设为自动全量读入。具体文件内容通过工具/上下文提供机制进入模型；截断结果与原始文件也不同。

完成判断：代码解释是否能引用正确实现；读取工具成功不代表解释已正确。[D07][D09][D10][D12]

### A03. 修改代码 → 验证 → 失败修复 → 交付

输入示例：“修复解析错误，并运行相关测试。”

流程：

1. 模型读取代码和相关约束。
2. 可选地通过 update_plan 显示待办。
3. 模型发出 apply_patch 或其他允许的编辑调用。
4. patch handler 解析 patch、解析环境、用目标文件系统验证 patch。
5. 计算文件路径与权限要求，交给 ToolOrchestrator。
6. 执行实际修改，形成 patch 结果、delta 与 UI 文件变更。
7. 模型读到修改结果，再决定测试命令。
8. 命令工具返回退出码与日志。
9. 测试失败时，失败输出进入新请求；模型可以修改再测。
10. 验证满足任务要求后，模型输出结果与限制。
11. turn 收尾，diff 和产物留在相应环境。

这里有两层循环：运行时“模型—工具”循环；模型基于任务要求组织的“修改—验证—修复”行为循环。不能把测试命令必然执行写成 Core 的固定流程。

注意 patch 失败可能仍有已提交的部分 delta，源码保留 `runtime.committed_delta()` 路径；不能无条件声称整个编辑具有事务回滚语义。[D19]

完成判断：实际代码和要求的测试证据。计划勾选和函数成功只证明其各自动作。[D19][D28]

### A04. 长命令与后台进程

输入示例：“运行耗时测试，持续检查结果。”

流程：

1. `exec_command` 创建进程并开始输出流。
2. 等待到 yield 时间或进程结束。
3. 进程未结束时，返回 process ID 和当前输出片段。
4. 这次工具调用结果写回模型；原进程继续存活。
5. 模型可调用 `write_stdin` 查询同一进程，或在允许时发送输入。
6. 原命令输出继续更新 UI；后续调用获得新片段。
7. 进程退出后得到退出码，原命令生命周期完成。
8. 模型根据结果继续或结束 turn。

交互式 yield 与 one-shot 的超时终止是不同路径。一次 exec 工具调用完成、进程退出、turn 结束不能合并。

完成判断：需要等待进程结果的任务应以退出码和输出为依据；有意启动服务的任务可能允许进程继续，取决于任务约定。[D17]

### A05. 工具需要审批：接受、拒绝或取消

流程：

1. 模型给出工具调用。
2. PreToolUse 可在适用路径阻断或改写参数。
3. handler/执行编排判断操作的审批要求。
4. 需要人工审批时，Core 先创建 oneshot channel，并登记 pending approval。
5. Core 发出包含 call/approval ID、命令、cwd、权限信息的审批事件。
6. App Server 转为面向客户端的 request。
7. 用户决定返回，App Server/Core 以对应 ID 找到等待者。
8. `notify_approval` 取出 channel 并发送决定。
9. 允许则进入相应执行；拒绝则形成拒绝结果；取消沿取消语义收尾。
10. 模型拿到结果后决定解释限制、调整方案或结束。

审批期间，turn 可以处于活动但等待的状态。审批只是其中一项操作的控制决定，并非新的普通用户任务。

自动审查、策略直接允许、策略禁止等分支不一定经过人工 UI；共同点是具体执行受适用策略决定。[D11][D20][D21]

```mermaid
sequenceDiagram
    participant M as 模型
    participant T as 工具运行时
    participant C as Core
    participant A as App Server
    participant U as 用户界面
    participant E as 执行环境
    M->>T: 完整工具调用
    T->>T: Hook、参数与策略检查
    T->>C: 请求审批
    C->>C: 登记 pending approval
    C->>A: 审批事件
    A->>U: 带 ID 的服务端请求
    U->>A: 用户决定
    A->>C: 对应审批回复
    C-->>T: 唤醒等待中的调用
    alt 允许
        T->>E: 执行
        E-->>T: 输出与副作用结果
    else 拒绝或取消
        T->>T: 形成拒绝/取消结果
    end
    T->>C: 工具结果进入历史
    C->>M: 后续请求携带结果
```

### A06. 缺少信息，需要向用户提问

输入示例：“按我公司的标准生成配置”，但标准未提供。

可能路径：

1. 模型调用支持的用户输入工具。
2. handler 检查 root thread、模式和参数。
3. 问题发送给客户端，登记对应等待者。
4. 用户回复被映射为结构化答案。
5. 工具结果进入模型历史；适用路径保留用户回答来源证据。
6. 模型继续同一工作，执行后续工具或回答。

如果模型仅用普通最终文本提出问题，则 turn 可以结束，用户回复在新的输入准入流程中处理。两种“问用户”具有不同的运行时状态。

同步工具、异步提问工具和模式可用性要分别读；本轮直接追踪的是 `request_user_input` 路径，不把其限制推广到所有交互工具。[D22]

### A07. 运行中追加指令：Steer

输入示例：工作进行中说“先修测试，不要改接口”。

流程：

1. 客户端 `turn/steer` 提供目标 thread 与 `expectedTurnId`。
2. Core 检查活动 turn、ID、任务类型、输入。
3. 接受后，输入连同来源与顺序进入当前 turn pending queue。
4. 提交回复返回当前 turn ID；此时新输入不一定已进入模型。
5. 运行时在允许边界吸收，执行相应输入 Hook 并记录。
6. 重新捕获请求上下文，下一请求包含新约束。
7. 支持的请求抢占分支可打断/结束当前采样再继续；具体依赖模型与配置。
8. 最终仍在这轮工作的终态路径收尾。

边界：

- 旧调用已造成的外部效果不会被 steering 自动回滚。
- Review/Compact 任务有明确拒绝 steering 的分支。
- expectedTurnId 防止把晚到指令送进错误 turn。
- “被接受”与“已被模型应用”必须区分。[D02][D06]

### A08. 将消息排队，等当前任务结束再执行

输入示例：用户排队了第二项任务。

流程：

1. 排队服务保存可执行的用户输入记录。
2. 当前 turn 按自己的执行过程继续。
3. 线程空闲时，队列扩展尝试取队首。
4. 验证 payload 为允许的用户输入。
5. 调用 `start_turn_if_idle`，标记来源为 queue。
6. Core 成功启动后删除对应队列项。
7. 新 turn 走完整普通主线。

StartIfIdle 被拒绝时，服务返回等待后续机会；错误格式的队列项则有丢弃路径。排队与 steering 的输入生效时间不同。[D27]

### A09. 上下文过长，需要压缩或新窗口

触发位置：

- turn 前或采样前已有上下文达到阈值。
- 模型切换带来压缩兼容性变化或更小窗口。
- 工具反馈后仍需继续，而当前窗口已达到阈值。
- 配置允许时，回合末尾做压缩整理。[D04][D24]

流程：

1. 检测 token/window 状态。
2. 构造下一窗口所需世界状态。
3. 根据配置选择 TokenBudget reset、远端 V2 压缩或本地压缩路径。
4. 执行对应的压缩生命周期与请求。
5. 构造 replacement history。
6. 安装新历史、世界状态 baseline 和 compaction metadata。
7. 重算 token 信息，形成 contextCompaction item。
8. 回到原工作循环或完成收尾。

不能把所有分支都称为“生成一段摘要”：TokenBudget reset 与摘要式压缩有不同语义。远端压缩结果也不应自行解释成可读纯文本摘要。[D24][D26]

恢复时使用压缩检查点与其后缀重建模型历史，因此原始历史、当前模型窗口和 UI 全部历史可能不同。

### A10. 模型流断线、连接失败与重试

流程：

1. 流未收到完成事件便结束，或返回可重试错误。
2. 采样函数先进入相应收集/清理路径。
3. 错误分类器判断是否可重试和等待时机。
4. 未用尽普通预算时，退避后重新请求。
5. 符合条件时，可从 WebSocket 切到 HTTPS，并再次请求。
6. 某些 feature/config 下连接失败有独立重连策略。
7. 重试前从当前历史构造输入，而不简单无条件重放最初请求。
8. 达到终止条件后，记录 turn error，结束为失败或相应终态。

App Server 把中间流错误标为 `willRetry=true`，与最终终止错误区分。[D14][D38]

边界：模型请求重试、工具重试和外部副作用幂等是不同问题。该链路不构成对所有外部写操作 exactly-once 的保证。

### A11. 用户中断任务

流程：

1. 客户端发 turn interrupt。
2. Core 找到活动 turn，取消对应 CancellationToken。
3. 模型请求和工具等待观测取消；适用时中断 Code Mode cell。
4. 等待任务在宽限时间内停止，必要时 abort task handle。
5. 执行任务 abort 回调。
6. 按配置记录中断历史标记，并尝试 flush。
7. 执行 Interrupt Hook，发 TurnAborted。
8. 清理 pending inputs/审批等等待状态，尝试保存终态。
9. 用户后续输入可以再次开始或继续工作。

工具可能已产生副作用；某些 handler 需要自行发布最终状态。取消结束、进程终止、外部服务撤销不能一概视为同时发生。[D09][D39]

### A12. 调用 MCP 工具

流程：

1. 配置/插件提供 MCP 能力，必要的服务完成启动和目录发现。
2. 工具描述进入可见或延迟发现的工具集合。
3. 模型发出具体工具调用。
4. 工具 registry 做适用 Hook，McpHandler 准备实际调用绑定。
5. 记录工具来源，处理实际 MCP 请求路径中的审批/认证等要求。
6. 向对应 MCP server 发送参数。
7. 服务结果转为 McpToolOutput，带相应输出预算和图像处理信息。
8. 后处理、UI item、历史输出。
9. 模型根据结果继续。

MCP server 的内部业务动作与其自身资源权限不在这段 handler 内。Codex 的工具策略不能被直接等同于第三方进程或服务的完整隔离。[D15]

### A13. 调用客户端提供的 Dynamic Tool

流程：

1. 客户端提供 dynamic tool 规格，模型可获得描述。
2. 模型返回调用，DynamicToolHandler 解析参数。
3. Core 建立 pending dynamic tool channel，并发 ItemStarted。
4. App Server 识别 DynamicToolCall item，向客户端发送执行请求。
5. 客户端执行自己实现的功能。
6. 客户端返回 `content_items` 和 `success`。
7. Core 唤醒原调用，形成 completed/failed/cancelled item。
8. 转成 FunctionCallOutput，进入下一轮模型请求。

这条路径中，模型提供调用，Core 管理等待，客户端拥有实现。前端不回复会影响等待中的工具；工具描述本身不包含实现代码。[D14][D16]

### A14. Skills 与 Hooks 注入额外上下文

显式技能/插件输入：

1. 用户输入包含技能或插件提及。
2. Core 分析提及和依赖，等待所需能力。
3. 构建适用指令片段。
4. 输入经过 Hook 处理。
5. 技能/插件片段写入历史，影响当前或后续模型请求。
6. 模型按装配后的上下文选择后续动作。[D04]

异步 Hook：

1. 主过程不等待它阻塞完成。
2. Hook 完成结果进入单独队列。
3. 新用户输入之前，旧结果可直接进入历史。
4. 一次采样及其工具结束后，新结果可转入活动 turn 的 pending input。
5. 下次模型请求才看到这些新增上下文。[D18]

Stop Hook：

1. 模型和输入队列暂时都不要求继续。
2. 运行 Stop Hook。
3. 返回有效 continuation fragments 时，将其记录并继续采样。
4. 请求 block 却无有效续跑 prompt 的情况，有 warning/忽略阻断的分支。
5. 特殊内部记忆任务对 Stop 拒绝另有失败处理。[D04]

PostToolUse：

它可以影响返回给模型的结果，但执行已经发生。其 block 不构成撤销外部副作用。[D10]

### A15. 多 Agent 协作

当前仓库包含 V1 与 V2 两套协作工具面，需要分别追踪。先看 V1 spawn/wait：[D40]

流程：

1. 主 Agent 发出 spawn 调用。
2. 解析任务输入、角色、模型覆盖和是否 fork history。
3. 检查 Agent 深度等约束。
4. 准备子 Agent 配置。
5. 向 agent control 传入任务、父/根 turn 来源、环境和禁用插件等信息。
6. 子线程建立自己的任务循环。
7. spawn 工具返回子 Agent 标识；这只表示创建/提交完成。
8. 主 Agent 可以继续工作，或调用 wait。
9. wait 订阅子 Agent 状态；有终态则返回，超时则明确 timed_out。
10. 返回的子任务信息进入父 Agent 历史。
11. 父 Agent 检查结果和产物，继续整合或再发任务。
12. 父 turn 根据自己的停止条件收尾。

V1 wait 不是保证等待所有目标全部完成：其代码在获得一个终态后可收集当时已就绪的其他结果并返回。[D41][D42]

父子线程消息和文件共享是两个问题。spawn 不应被解释为自动为每个子任务建立独立 Git worktree，也不意味着自动合并代码。

**V2 的任务与消息流**：

1. spawn 解析 task name、role、模型和 fork 模式，生成规范的 Agent path。
2. 任务以 `AgentInput::Message` 提交，交付模式是 `TriggerTurn`。
3. 环境、父/根 turn、禁用插件等来源信息一同传入 agent control。
4. 后续 `send_message` 与 `followup_task` 共用消息提交函数，但前者使用 `QueueOnly`，后者使用 `TriggerTurn`。
5. 目标解析器找到接收者，构造带 caller、recipient、resume config 和启动来源的 SendRequest。
6. 消息转换为 InterAgentCommunication，保留 author、recipient、内容形式以及 trigger_turn 标记。
7. 接收端按其邮箱和回合准入规则处理；发送成功只表示交付阶段取得结果，不能视为对方任务完成。[D50][D51]

这解释了为什么“给 Agent 留一条消息”和“让它开始后续任务”在 V2 中有不同控制语义。两者不会仅因为文本内容相似就自动等价。

### A16. 断开前端、恢复会话、fork 与进程重启

区分四种情况：

**前端连接断开**：是否停止服务端工作取决于主机与连接生命周期，不能从 UI 关闭直接推导；重连应重新读线程状态和历史。[W01]

**thread/resume**：

1. 定位持久化线程及其历史。
2. 读取相关配置、元数据、模型上下文。
3. 选择有效 compaction checkpoint 及其后缀。
4. 重放 surviving turn segments，处理 rollback、终态和上下文 baseline。
5. 重建 ContextManager。
6. 后续输入从新建/追加 turn 的标准路径继续。[D25]

**thread/fork**：产生新线程身份并保留指定范围的历史。权限、配置和客户端字段按相应 fork 路径处理；不等于克隆原进程内的所有异步任务。

**daemon 自动恢复**：

1. 保存可恢复线程/回合的快照。
2. 重启读取本代恢复快照。
3. 通过内部 cold-resume 路径后台恢复。
4. 已加载的运行时仍归当前客户端管理。[D37]

本基线 Core 对可捕获的中断回合有具体限制：普通、未取消、输入已经记录，且单一本地、FromThread 配置环境等；远端身份/配置不自动跨 daemon 重启保存。[D43]

完成判断：恢复出正确的对话和上下文，再以真实环境检查外部动作结果。历史可恢复不意味着原 PTY、审批等待和第三方请求无缝续接。

### A17. 长期 Goal：一个 turn 完成后继续工作

流程：

1. 目标状态和预算保存在 thread 相关状态中。
2. 普通 turn 仍按主线执行。
3. turn stop 回调处理目标进展、预算和停止原因。
4. 清理 active turn 后触发 idle 回调。
5. Goal runtime 读取当前目标，检查 enabled、active、延后标记和可用线程。
6. 构造 continuation 输入。
7. 通过 `start_turn_if_idle` 请求新 turn，来源为 goal。
8. 准入失败则本次不启动；成功则进入普通任务循环。
9. 目标完成、暂停、预算等状态使后续续跑不再符合条件。[D29][D30]

这是一层跨 turn 的执行控制。单次 turn 成功可以与“目标仍 active”同时成立。

完成判断：目标状态与对应的证据一致。运行时提供持续执行条件，不能替模型和用户自动证明任意业务目标已经达成。[W03]

### A18. 记忆在后台生成，后续任务读取

流程：

1. 符合条件的调用点触发后台 memory startup task。
2. 检查临时会话、feature、Agent 身份、可用存储等条件。
3. Phase 1 领取符合条件的历史任务，并在并发上限内提取。
4. 历史转成记忆输入，获得结构化 raw memory/rollout summary 等输出。
5. 保存 stage-1 输出或记录无输出/失败。
6. Phase 2 取得全局合并锁，选择当前输入。
7. 同步记忆工作目录，计算变化并检查产物。
8. 必要时启动受限的 consolidation Agent。
9. 完成处理维护任务状态、租约/心跳和基线。
10. 后续会话通过记忆扩展读取指令/摘要或调用记忆工具。[D31][D32][D33]

后台记忆不是每条当前输入发送模型前都必须同步等待的步骤，也不保证当前 turn 刚完成就立即可被下一次检索。

### A19. 图片、独立工具输出与外部资料输入

图片路径：

1. 输入层识别图片类型及 URL/本地引用。
2. 相应校验和准备进入规范化历史。
3. 请求构造按模型能力调整图像 detail 和输入内容。
4. 生成多模态模型请求。
5. 正常输出或进入 invalid-image 错误分支。[D01][D05][D04]

独立工具输出：

1. 客户端以 `toolOutput` 提交外部上下文。
2. 校验与普通 input 的互斥关系。
3. 映射成独立 FunctionCallOutput，可能带 retain 注解。
4. 进入输入准入和历史处理。
5. 后续请求消费它。[D01]

污染控制的一个具体实现：

- 在 `memories.disable_on_external_context` 开启且检测到相关外部上下文时，代码会调用存储层将线程 memory mode 标记 polluted。
- MCP Tool Hook 的相关完成结果也有条件化标记路径。[D44]

这说明存在针对记忆生成资格/状态的数据路径，不能把它解释成对任意恶意提示注入的完整检测与清除。

### A20. 工具延迟发现与 Code Mode

延迟发现：

1. 工具计划包含 deferred 工具的可搜索信息。
2. 模型调用 tool_search。
3. handler 验证 query/limit，检索工具条目。
4. 直接模式返回 ToolSearchOutput；Code Mode 嵌套模式返回相应 definitions 信息。
5. 模型获得工具描述后再调用具体工具。
6. 实际调用仍进入其执行路径。[D45]

Code Mode：

1. 模型提交代码与输出/yield 参数。
2. handler 解析代码执行请求，准备允许的嵌套工具定义。
3. Code Mode service 以当前 StepContext 启动 cell。
4. 代码中的工具调用通过相应回调进入运行时。
5. 返回初次结果；可能 completed，也可能 yielded。
6. yielded cell 继续运行，需后续 observation/wait 路径获取更多结果。
7. 结果转换为模型可见输出，并关联 cell 与工具调用 trace。[D36]

一次 Code Mode 结果返回不必然意味着 cell 内所有后续工作都结束；其 yield 语义需要与长命令类似地区分。

### A21. Plan、Review 与普通执行模式

**Plan 模式**改变指令、输出解析和可用交互能力；普通采样循环里有专门的 plan 输出处理。

**update_plan** 是 checklist 工具，在本基线 PlanHandler 中明确拒绝用于 Plan 模式；它解析步骤并发 PlanUpdate，返回“Plan updated”，不会执行步骤。[D28]

**Review** 具有不同任务入口及呈现行为。普通输入 steering 对 Review/Compact 有拒绝分支，不能套用普通 RegularTask 的所有输入语义。[D02][D06]

ReviewTask 的主要执行链也已核对：

1. 从任务输入中取用户内容。
2. 建立 review 专用子会话配置，设置 review rubric、review model 等。
3. 在该路径关闭 web search 和协作功能，设定相应审批模式。
4. 通过 one-shot 子会话运行审查。
5. 父任务消费子会话事件，隐藏部分 assistant 增量/完成呈现，以结构化审查结果作为主要输出。
6. 从子 turn 最后消息解析 ReviewOutputEvent；JSON 解析失败有将文本放进 overall_explanation 的 fallback。
7. 记录审查结果到主会话历史，发 ExitedReviewMode item 和相应消息。
8. 显式触发历史 materialization，再经统一 task finish 路径结束；中断则写入审查中断结果。[D52]

因此完成条件应分别是：

- 计划：形成可供审阅的计划。
- 审查：形成审查结果。
- 执行：产生要求的修改或其他产物。

本轮确认了 ReviewTask 的主调用链与结果转换；审查模型如何判断具体缺陷仍属于模型行为和评测问题。

### A22. 本地与远端执行环境

流程：

1. 请求层解析环境 ID、cwd 与 roots。
2. 当前 step 捕获可用环境及其能力。
3. 工具 handler 解析具体目标环境。
4. 文件系统操作通过该环境的 filesystem 接口。
5. 本地路径走相应平台执行；远端 patch 可选择 executor-managed sandbox 路径。
6. 结果保留环境关联，再回到统一的工具输出/事件路径。[D01][D19]

必须追踪“路径属于哪台机器”。同名路径、不同环境 ID 不应合并；切换环境也不意味着已运行命令自动迁移。

本轮确认请求到 handler 的环境传递与 patch 分流，未验证所有远端执行器部署和 OS 隔离实现。

## 8. 一个完整示例：修复代码途中遇到多种分支

以下是说明用轨迹，不是本次实测：

```text
用户：修复 CSV 导入失败，并运行相关测试。

请求 R1
  thread=T1，提交输入
  Core 接受：Started(turn=U1)
  此时只确认归属，不证明模型已处理

turn U1 / step S1
  上下文：项目指令 + 环境 + 用户需求 + 工具描述
  模型 response M1：读取文件、搜索解析函数
  工具调用 C1/C2：按并发能力执行
  UI：显示读取进度
  历史：保存 C1/C2 与对应结果

turn U1 / step S2
  模型拿到源文件
  模型 response M2：apply_patch
  工具 C3：验证 patch → 权限 → 修改文件
  UI：fileChange
  外部世界：文件已改变
  历史：patch 成功结果

turn U1 / step S3
  模型 response M3：运行测试
  工具 C4：创建进程 P1，返回部分输出与 process ID
  注意：C4 已返回，P1 仍运行

用户追加：不要改变公开 API。
  请求 R2：steer(expectedTurnId=U1)
  Core 接受，加入 U1 pending queue
  注意：不自动撤销之前文件修改

turn U1 / step S4
  吸收新约束
  模型 response M4：轮询 P1
  工具 C5：返回失败测试和退出码

turn U1 / step S5
  模型结合失败结果和新约束修改方案
  再次 patch
  如果需要审批：暂停对应工具，收到决定后继续

上下文达到阈值
  压缩已有历史
  安装新的模型上下文窗口与检查点
  原 turn/目标继续

turn U1 / 后续 step
  运行测试，通过
  读取差异，形成交付说明
  Stop Hook 无续跑要求

任务运行时收尾
  尝试 flush → on_task_finished
  TurnComplete(error=None)
  App Server：turn/completed(status=completed)
  尝试保存终态，进入 idle

用户任务验收
  检查实际文件、测试结果、接口约束与报告
  若有 active Goal 且仍未达标，idle 可触发新 turn
```

这个例子连接了同一个任务中的模型循环、工具过程、用户 steering、权限、压缩、UI、持久化与业务验收。

## 9. 哪些状态可以同时成立

| 同时成立的状态 | 原因 |
|---|---|
| 模型流仍在输出，某工具已经执行 | 完整工具 item 到达后可 spawn |
| 一个工具 future 已有结果，但尚未按序进入历史 | 调度与按序收集分离 |
| UI 已显示一段完整回答，turn 还未收尾 | Stop Hook、后置处理、输入等仍需检查 |
| exec 工具返回成功，进程仍运行 | 交互式 yield |
| turn 已结束，Goal 仍 active | Goal 跨 turn |
| 前端没有连接，服务端可能仍有运行时 | 主机与连接生命周期分离，取决于场景 |
| 历史中存在完整旧消息，模型当前窗口只保留压缩后的视图 | 原始持久化与当前上下文用途不同 |
| 工具实际写入文件，但模型收到 PostToolUse 阻断反馈 | 后处理不能撤销已发生动作 |
| 请求已接收，但用户 Hook 最终阻断了其进入执行 | 输入准入与输入处理分离 |

这张表是理解异步 Agent 系统的关键。所有阶段都不能只用一个 `running=true/false` 描述。[D02][D04][D07][D09][D10][D17][D29]

## 10. 五个最容易画错的边界

### 10.1 工具描述不是工具实现

模型收到 schema、名称与说明，返回调用；真正实现可能在 Core、执行器、MCP 服务或客户端。描述本身不能替代代码和权限。

### 10.2 模型响应完成不是 turn 完成

`ResponseEvent::Completed` 之后仍要收集工具、处理 usage 和 diff，并决定后续采样。[D06]

### 10.3 事件被发送不是所有状态都已持久化成功

append、flush、UI notification 是不同操作，且存在失败处理。必须按具体路径说明先后顺序。[D08][D12][D13]

### 10.4 恢复历史不是重放副作用

重建 ContextManager 主要还原模型输入与相关状态。再次写文件、重复发送业务请求是否安全，要检查当前外部世界和幂等契约。[D25][D37]

### 10.5 计划或目标状态不是业务正确性的自动证明

update_plan 发计划事件；Goal runtime 维护持续目标、状态与预算。验收仍应由文件、测试或其他任务证据支持。[D28][D29][D30]

## 11. 调试时按哪里查

| 现象 | 首先检查的数据节点 |
|---|---|
| 提交成功但没有开始回答 | 准入结果、启动生命周期、Hook、必要 MCP、模型连接 |
| 追加指令像是没生效 | expectedTurnId、pending input、采样边界、是否已产生不可撤销效果 |
| 工具卡住 | readiness/并发锁、审批 channel、动态客户端回复、MCP、进程状态 |
| 页面看起来结束但任务还在运行 | item 与 turn 的区别、长进程、Code Mode cell、Goal/Queue |
| 重试后重复操作 | 当前历史、已执行 call 记录、请求重试与副作用幂等 |
| 重启后上下文错误 | checkpoint、后缀、rollback、上一次模型设置、环境引用 |
| 模型忘了新约束 | 输入记录时点、压缩检查点、实际 request input |
| UI 内容和模型后续理解不同 | TurnItem 投影与 ResponseItem 历史、截断/格式化 |
| 记忆混入外部资料 | external context 来源、disable_on_external_context、memory mode |
| Goal 不继续 | 当前 goal 状态、工具可用性、deferral、idle 准入、预算与其他 pending work |

这是一张定位导航，不是故障诊断结论。

## 12. 已核对的测试线索与验证边界

本轮打开或定位了以下相关测试；未运行：

- `steer_only_requires_active_turn`：断言没有活动 turn 时拒绝 steering。
- `steer_only_enforces_expected_turn_id`：针对目标 turn ID 的约束。
- `compact_resume_and_fork_preserve_model_history_view`：通过模拟 SSE 走 compact、resume、fork，并比较模型请求历史前缀。
- `recorded_questions_share_queued_input_order_across_resume`：用户回答与输入顺序恢复的测试入口。
- 多种 hooks、interrupt、compact 和场景快照测试入口。[D46][D47]

后续动态验证应优先选择：

1. 捕获真实出站模型请求与工具结果。
2. 比较输入接收、记录、模型消费三个时点。
3. 在审批、工具执行、事件发送与 flush 附近注入故障。
4. 检查 cancelled/failed 的实际外部副作用。
5. 对 compact/resume/fork 比较模型历史，而不只比较 UI 文本。
6. 对子 Agent 与 Goal 比较各层完成状态和资源消耗。

## 13. Evidence → Finding → Path

| 证据 | 结论 | 可追踪路径 |
|---|---|---|
| TurnInputRequest 准入回复注释及实现 | 接收与执行有独立边界 | RPC → start_or_steer → queue/RegularTask |
| StepContext 与 ToolCallRuntime | 执行保留原请求视图 | capture step → advertise tools → dispatch with step |
| spawn + FuturesOrdered | 工具执行与结果历史排序分离 | OutputItemDone → spawn → response end → ordered drain |
| pending approval channel | 审批是一条带关联 ID 的回传通路 | request → event → client reply → notify_approval |
| DynamicToolHandler + App Server | 客户端可拥有工具实现 | ItemStarted → ServerRequest → response → tool output |
| PostToolUse 实际调用位置 | 拦截结果时工具已执行 | handler return → post hook → model-visible result |
| compaction replacement + reconstruction | 压缩结果参与后续恢复 | checkpoint → suffix replay → new prompt |
| task finish + goal idle callback | turn 完成后仍可能继续目标工作 | terminal event → idle → goal input → new turn |
| memory Phase 1/2 | 记忆是一条后台派生数据流 | eligible history → extraction → consolidation → read |

## 14. 源码导航

| 编号 | 文件/符号 | 核验重点 |
|---|---|---|
| D01 | [turn_start_inner][D01] | 外部输入 → Core 输入 |
| D02 | [turn_input][D02] | StartOrSteer/StartIfIdle/Steer 准入 |
| D03 | [RegularTask.run][D03] | 普通任务入口 |
| D04 | [run_turn][D04] | 输入、上下文、采样、继续和停止 |
| D05 | [build_responses_request][D05] | 模型实际请求 |
| D06 | [try_run_sampling_request][D06] | 流事件、usage、工具收集 |
| D07 | [handle_output_item_done][D07] | 完整输出分流 |
| D08 | [任务启动与完成][D08] | 生命周期、终态、flush、idle |
| D09 | [ToolCallRuntime][D09] | spawn、并发锁、取消 |
| D10 | [ToolRegistry dispatch][D10] | Pre/Post Hook 与执行 |
| D11 | [ToolOrchestrator][D11] | 审批与沙箱尝试 |
| D12 | [历史记录][D12] | 内存历史与持久化 |
| D13 | [事件持久化与交付][D13] | Core 到消费者 |
| D14 | [App Server 事件处理][D14] | 通知、请求与终态转换 |
| D15 | [MCP handler][D15] | 第三方工具调用 |
| D16 | [Dynamic tool handler][D16] | 客户端实现回传 |
| D17 | [进程输出与 yield][D17] | 长命令生命周期 |
| D18 | [输入与异步 Hook][D18] | 输入类型差异、Hook 结果注入 |
| D19 | [ApplyPatch handler][D19] | 验证、环境、权限、修改 |
| D20 | [命令审批请求][D20] | pending approval 登记 |
| D21 | [审批回应][D21] | 唤醒工具等待 |
| D22 | [用户提问工具][D22] | 问题与答案回传 |
| D23 | [线程创建][D23] | ThreadManager 装配 |
| D24 | [压缩选择][D24] | 时机与实现分支 |
| D25 | [历史重建][D25] | checkpoint/suffix/rollback |
| D26 | [远端压缩安装][D26] | 替换历史与元数据 |
| D27 | [队列 idle dispatch][D27] | 后续 turn 输入 |
| D28 | [PlanHandler][D28] | 计划事件与限制 |
| D29 | [Goal continuation][D29] | 从 idle 启动新 turn |
| D30 | [Goal 生命周期][D30] | 回合/空闲回调 |
| D31 | [记忆后台启动][D31] | 条件与异步启动 |
| D32 | [记忆 Phase 1][D32] | 并发提取与结果 |
| D33 | [记忆 Phase 2][D33] | 锁、合并、内部 Agent |
| D34 | [Prompt 数据结构][D34] | 结构化请求输入 |
| D35 | [历史模型视图][D35] | for_prompt 规范化 |
| D36 | [Code Mode 执行][D36] | cell、工具定义、yield |
| D37 | [daemon 恢复][D37] | 快照与 cold resume |
| D38 | [模型请求重试][D38] | 退避与传输 fallback |
| D39 | [任务中断][D39] | 取消与终态 |
| D40 | [MultiAgent V2 入口][D40] | 版本边界 |
| D41 | [V1 spawn][D41] | 配置、继承与子线程提交 |
| D42 | [V1 wait][D42] | 状态订阅、超时与返回 |
| D43 | [可恢复回合条件][D43] | daemon snapshot 限制 |
| D44 | [记忆污染标记][D44] | 外部上下文门控 |
| D45 | [延迟工具发现][D45] | tool_search 结果 |
| D46 | [输入准入测试][D46] | steering 约束 |
| D47 | [压缩恢复测试][D47] | 模型历史一致性 |
| D48 | [LiveThread 持久化边界][D48] | 历史与元数据分流 |
| D49 | [Rollout writer flush][D49] | writer ack 与失败恢复 |
| D50 | [V2 spawn][D50] | task path 与触发任务消息 |
| D51 | [V2 消息提交][D51] | QueueOnly 与 TriggerTurn |
| D52 | [ReviewTask][D52] | 子审查会话与结果回流 |

[D01]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/request_processors/turn_processor.rs#L525
[D02]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_input.rs#L1
[D03]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/regular.rs#L40
[D04]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164
[D05]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L951
[D06]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L2515
[D07]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/stream_events_utils.rs#L315
[D08]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/mod.rs#L287
[D09]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/parallel.rs#L125
[D10]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615
[D11]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L1
[D12]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L3570
[D13]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L2611
[D14]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/bespoke_event_handling.rs#L145
[D15]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/mcp.rs#L187
[D16]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/dynamic.rs#L119
[D17]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/unified_exec/process_manager.rs#L632
[D18]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/hook_runtime.rs#L677
[D19]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/apply_patch.rs#L307
[D20]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L2881
[D21]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L3414
[D22]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/request_user_input.rs#L46
[D23]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/request_processors/thread_processor.rs#L1498
[D24]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L1304
[D25]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/rollout_reconstruction.rs#L189
[D26]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/compact_remote_v2.rs#L320
[D27]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/queue/src/service.rs#L405
[D28]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/plan.rs#L63
[D29]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/runtime.rs#L436
[D30]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/extension.rs#L180
[D31]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/src/start.rs#L24
[D32]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/src/phase1.rs#L174
[D33]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/src/phase2.rs#L47
[D34]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client_common.rs#L23
[D35]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history.rs#L603
[D36]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/code_mode/execute_handler.rs#L39
[D37]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/daemon_thread_recovery.rs#L1
[D38]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/responses_retry.rs#L55
[D39]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/mod.rs#L925
[D40]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/multi_agents_v2.rs#L1
[D41]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/multi_agents/spawn.rs#L53
[D42]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/multi_agents/wait.rs#L123
[D43]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/daemon_recovery.rs#L22
[D44]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/stream_events_utils.rs#L168
[D45]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/tool_search.rs#L210
[D46]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_input_tests.rs#L856
[D47]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/tests/suite/compact_resume_fork.rs#L198
[D48]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/live_thread.rs#L220
[D49]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/rollout/src/recorder.rs#L1083
[D50]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs#L124
[D51]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs#L42
[D52]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/review.rs#L54

官方参考于 2026-10-11 查阅，用于对照公开接口；具体实现以固定源码为准：

- W01，Codex App Server：`https://learn.chatgpt.com/docs/app-server`
- W02，Hooks：`https://learn.chatgpt.com/docs/hooks`
- W03，Using Goals in Codex：`https://developers.openai.com/cookbook/examples/codex/using_goals_in_codex`
- W04，Memories：`https://learn.chatgpt.com/docs/customization/memories`
- W05，Subagents：`https://learn.chatgpt.com/docs/agent-configuration/subagents`
