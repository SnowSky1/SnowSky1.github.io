# Codex 架构研究框架与源码导航

研究日期：2026-10-11，Asia/Hong_Kong。  
本轮交付：对原始主题做补全、去重、分层，并以源码抽读建立研究入口与验收标准。  
研究基线：`8c0f7011674145da7e10627769fb221c74fbf7a0`。  
提交时间：2026-10-11 06:08:41 UTC，即香港时间 2026-10-11 14:08:41。  
源码位置：[本地仓库](https://github.com/openai/codex/tree/8c0f7011674145da7e10627769fb221c74fbf7a0)。  
仓库来源：`https://github.com/openai/codex.git`。

本文不是“全仓库逐行精读完成报告”。“已核验”指本轮实际打开的实现或文档；“研究问题”“建议实验”指后续需要追踪或验证的内容。已有目录中的旧阅读台账不计入本轮阅读覆盖率。本轮没有编译 Codex、运行其测试套件、调用模型执行评测，或审计所有平台的隔离实现。

后续已补充：[从输入到任务结束的数据流与 22 类场景](2026-10-11_codex-end-to-end-dataflow.md)，包含实际输入准入、模型采样、工具反馈、事件投影、恢复与续跑链路。

## 1. 先调整研究对象与概念

研究目标建议表述为：

> 基于固定提交，解释 Codex 的公开 Agent Harness 如何接收任务、装配上下文、调用模型、调度与执行工具、约束权限、维持状态、恢复工作、组织多智能体并向用户呈现进度；为每项机制建立源码、测试和可复现实验之间的证据链。

这里的 Harness 指围绕模型运行的工程系统。Agent loop 是它的核心执行机制；配置、上下文、工具、权限、持久化、观测、恢复、扩展接口共同构成其运行条件。评测 Harness 则是驱动任务、隔离环境、收集轨迹和评分的另一套系统，应单独讨论。

官方对公开边界的描述是：开放层包括 Harness 和集成接口，模型访问与托管服务另有边界。因此，不能从本地客户端源码推导模型权重、训练数据、服务端路由算法，也不能默认这一个仓库包含 Desktop、IDE、Cloud 的全部产品代码。[W01]

### 原始清单如何调整

| 原始主题 | 调整后的研究题目 | 调整原因 |
|---|---|---|
| Agent loop，重复两次 | 回合执行循环、调度与停止条件 | 合并重复项；补用户中途输入、压缩、取消和失败分支 |
| 权限隔离 | 身份、授权、审批、执行策略、OS 沙箱与网络边界 | “能登录”“获批准”“能执行”是不同问题 |
| 动态路由 | 模型、工具、扩展/技能、执行环境、Agent 委派五类路由 | 不预设存在统一智能路由器 |
| context 工程 | 上下文来源、装配、预算、压缩、缓存、来源和生命周期 | 从一段 prompt 扩展为数据处理管线 |
| agent 评测 eval set | 测试体系、任务评测、数据集、评分器与评测运行器 | 回归测试与真实模型任务表现要分开 |
| harness 工程 | 整个研究的总框架 | 避免与其内部子系统放在同一抽象层 |
| 记忆系统，内置与外挂 | 工作上下文、会话历史、长期记忆、外部记忆接口 | 持久化不必然等于记忆；向量检索也不必然存在 |
| 长任务规划 | 目标、计划、执行、验证、预算、暂停恢复和调度 | 区分模型拟出的计划与系统执行约束 |
| 前端流式输出 | 模型流、运行时事件流、客户端投影与渲染 | 文本增量只是其中一种事件 |
| 智能体注入机制 | 合法指令/能力装配；另设恶意提示注入研究 | 合法扩展机制与安全问题含义不同 |
| hook | 用户 Hook 引擎与内部生命周期扩展 | 同为回调，但信任边界、覆盖面、失败语义不同 |
| 多智能体协作 | 创建、拓扑、消息、隔离、调度、聚合与预算 | 多开几个线程不足以描述协作系统 |
| 状态机与插槽 | 生命周期状态机；PromptSlot；类型化扩展状态 | 三种不同机制需分别定义 |
| 工具调用机制 | 工具描述、发现、暴露、调度、授权、执行与结果归一化 | 补齐一次工具调用的全部生命周期 |
| 数据污染 | 上下文污染、记忆投毒、跨任务串扰、评测泄漏与供应链污染 | 污染对象、传播渠道、观测方法各不相同 |

### 本轮已经核验的几个架构锚点

| 编号 | Evidence：已读证据 | Finding：可支持的结论 | Path：下一步验证路径 |
|---|---|---|---|
| F01 | [RegularTask][S01] 与 [run_turn][S02] | 普通任务入口与回合内模型请求循环是两个层次 | 跟踪完成、错误、追加输入各自如何退出或继续 |
| F02 | [StepContext][S03] 与 run_turn 中的捕获逻辑 | 一次模型请求持有其模型设置、环境、MCP 绑定、工具路由等视图 | 用中途配置变更测试验证“声明与执行一致” |
| F03 | [ToolRouter][S04]、[ToolRegistry][S05] | 工具公开给模型的描述与实际可执行 runtime 有明确关联 | 跟踪 direct、deferred、Code Mode 等路径 |
| F04 | [ToolOrchestrator][S06] | 工具执行存在审批、沙箱选择与尝试执行的编排层 | 逐平台跟踪策略最终落实在哪里 |
| F05 | [PromptSlot][S07]、[ExtensionData][S08] | 提示词插槽与类型化扩展状态是两种不同抽象 | 跟踪注册、排序、作用域、恢复和清理 |
| F06 | [App Server 扩展装配][S09] | 主机可组合目标、记忆、MCP、技能等扩展 | 对比 CLI/exec/嵌入场景的装配差异 |
| F07 | [记忆扩展][S10]、[记忆启动管线][S11] | 记忆读取/上下文注入与后台写入管线分离，且受条件控制 | 检查版本、租约、合并、删除、保密处理 |
| F08 | [Hook 枚举][S12] 与 [Hook 分派][S13] | 存在多个生命周期事件、matcher 和同步/异步处理分支 | 建立每个事件的生效范围和错误语义表 |
| F09 | [TUI 流式控制器][S14] | 可读到稳定区域与可变尾部区域的 Markdown 渲染设计 | 验证表格、代码围栏、窗口缩放、最终回放 |
| F10 | [场景测试][S15] | 存在模型可见请求历史的多轮快照测试和模拟服务 | 不能直接把这些测试等同于完整官方 Agent eval set |
| F11 | [ActiveTurn][S16] | 当前回合、等待中的审批/工具、邮箱投递阶段分开建模 | 检查完成后迟到消息如何进入下一回合 |
| F12 | [记忆 README][S17] 与实际目录 | 部分文字引用了当前不存在的旧路径 | 记录文档漂移，后续结论优先核验实现与测试 |

F12 的具体例子：README 提到 `core/src/memories/`，本基线实际启动实现位于 `memories/write/src/start.rs`；README 中的部分 read 模板位置也与当前 `ext/memories/templates/` 不一致。文档仍能提供概念背景，路径与行为不能未经核实直接照搬。

## 2. 总体架构地图

以下是研究用概念图，表示需要穿透的责任边界，不是编译器生成的依赖图。不同入口会有不同装配，图中客户端进入 App Server 是重点研究链路，不表示每一种嵌入方式必须启动独立服务器进程。

```mermaid
flowchart LR
    U["用户 / CLI / TUI / IDE / Desktop / SDK"] --> P["入口与协议"]
    P --> R["Harness：线程 / 回合 / 调度"]
    C["配置 / 指令 / Skills / 扩展"] --> X["上下文装配与预算"]
    H["历史 / 状态 / 长期记忆"] --> X
    R --> X
    X --> M["模型请求与响应流"]
    M --> R
    R --> T["工具发现 / 路由 / 编排"]
    T --> A["审批 / 策略 / 沙箱"]
    A --> E["本地或远端执行环境"]
    E --> O["工具结果与产物"]
    O --> R
    R <--> G["子 Agent / 邮箱 / 共享状态"]
    R --> H
    R --> V["事件投影 / 流式 UI / 回放"]
    V --> U
    Q["评测 / Trace / 审计"] -.-> R
    Q -.-> A
    Q -.-> H
```

从两种视角读这张图：

1. **控制流**：谁决定开始、继续、等待、执行、取消、压缩和结束。
2. **数据流**：指令、工具描述、用户授权、文件内容、结果、记忆和状态如何产生、转换、存储、展示。

每经过一条边，都应补问：谁拥有这份数据；信任级别是什么；什么时候失效；是否能跨线程、跨账户或跨环境；出了错由谁恢复。

## 3. 补全后的 22 个研究专题

下面每个专题中的问题都是研究清单，不表示该提交已经实现了列出的全部机制。“阅读入口”表示已定位的目录或文件；只有第 1 节明确列出的锚点属于本轮已核验结论。

### 00. 产品边界、版本基线与 Harness 总图

需要回答：

- `codex-cli` 包装入口、Rust CLI、TUI、非交互 exec、App Server、SDK 分别承担什么职责？
- 主机进程、执行器、模型服务、MCP 服务分别在哪里运行？
- 哪些行为由开源运行时负责，哪些只是客户端请求或服务端返回？
- Desktop/IDE/Cloud 哪些部分在本仓库可见，哪些只能通过公开协议研究？
- Cargo crate 边界是否对应清晰责任，哪些模块正处于拆分迁移中？
- 运行时 Harness 与评测 Harness 如何共享接口又保持隔离？

阅读入口：仓库 README、`codex-rs/Cargo.toml`、`cli`、`tui`、`exec`、`app-server`、`sdk`。

完成标准：一张部署边界图、一张模块责任表、一份开源可见/服务接口可见/未知清单；所有结论带提交基线。

### 01. 启动、配置合成与能力装配

需要回答：

- CLI 参数、系统配置、用户配置、项目配置、profile、云管理配置如何合并？
- 普通配置的覆盖关系与强制 requirements 的约束关系是否分开？
- 项目信任在哪里建立，未信任项目能影响哪些配置、Hook、技能和插件？
- feature flag、模型能力、主机类型、实验性协议如何共同控制功能暴露？
- 环境变化、账户切换、配置热更新何时生效：进程、线程、回合还是下一 step？
- 哪些服务在启动时创建，哪些惰性加载或预热；加载失败会阻止什么？
- 配置来源、版本指纹和冲突信息是否可以追溯到 UI 或日志？

阅读入口：`config/src/loader`、`config/src/requirements_layers`、`features`、`core/src/spawn.rs`、[扩展装配][S09]。

完成标准：配置优先级表、能力可用性矩阵、启动时序图、动态配置更新的一致性规则。

### 02. 领域模型、协议与生命周期状态机

需要回答：

- Session、Thread、Turn、Step、Item、Event、ToolCall、Goal、Environment 各是什么？
- 哪些标识跨重启稳定，哪些只绑定当前连接或一次请求？
- 一个 thread 能有几个活动 turn？哪些任务类型拒绝中途 steering？
- 哪些状态是实际字段，哪些是从事件推导出的 UI 状态？
- 已完成、失败、中断、暂停、等待审批、等待用户、等待工具如何区分？
- 请求确认、业务完成、持久化完成、UI 展示完成是否为同一个时点？
- 状态变更是否有并发控制、revision、锁、事务或顺序保证？
- 连接断开后，未完成的服务端请求和审批句柄如何清理？

阅读入口：`protocol`、`app-server-protocol`、`core/src/state`、`core/src/session`、`app-server/src/thread_state*`。

本轮提示：App Server 对外以 thread/turn/item 组织交互；源码中又有请求级 StepContext。不要把内部所有层级都当成相同的公开 API 资源。[W02][S03]

完成标准：领域词汇表与至少四张状态表：回合、工具、审批、子 Agent。每条转移标记触发事件、持久化位置、终止效果。

### 03. Agent loop、调度与终止判定

需要回答：

- 用户输入如何从 API/队列进入 SessionTask，再进入普通回合的 run_turn？
- 每次模型请求前执行哪些准备：输入吸收、Hook、上下文更新、环境和工具快照？
- 如何接收流式输出，何时开始工具执行，何时认定还有 follow-up？
- 多个工具调用如何并行、排序、等待和写回历史？
- 用户运行途中追加指令、子 Agent 消息、后台 Hook 结果分别何时进入下一次请求？
- 自动压缩发生在 turn 前、采样前还是 turn 中，压缩后如何回到原任务？
- Stop Hook、终止错误、预算耗尽和用户取消分别如何影响循环？
- 模型输出一段自然语言后，是继续、结束还是被内部机制再次唤醒？
- 回合结束与目标达成之间是否有独立验证；避免把模型说“完成”当成业务验收。

阅读入口：[RegularTask][S01] → [run_turn][S02] → `run_sampling_request` → `tools/parallel.rs` → [ToolRouter][S04]。

完成标准：一张正常路径时序图，加追加输入、失败、压缩、审批、中断五条分支；记录每个 continue/break/return 的依据。

### 04. 模型调用、Provider 与动态路由

建议把“动态路由”拆成五类：

| 路由类别 | 决定什么 | 必须追踪的决策来源 |
|---|---|---|
| 模型/Provider 路由 | 哪个端点、模型、能力、推理参数处理请求 | 用户选择、配置、能力目录、客户端 fallback、服务端 reroute |
| 工具路由 | 哪个工具可见、被发现、被执行 | 工具计划、命名空间、筛选策略、ToolRouter |
| 技能/扩展选择 | 加载哪些指令与能力 | 显式提及、技能目录、模型选择、主机注册 |
| 环境路由 | 在本机还是某个远端环境执行 | 环境 ID、路径语义、能力发现、权限 profile |
| Agent 委派 | 交给哪个角色或子 Agent | 模型工具调用、角色配置、主机准入与预算 |

还需要回答：

- Responses 请求怎样编码，哪些字段来自模型能力元数据？
- SSE 与 WebSocket 的适用条件、重用、预热、断线回退是什么？
- 模型请求重试能否重复提交已执行工具结果；哪里维护请求关联？
- 缓存 key、连接 key、sticky routing、增量请求状态分别属于哪个作用域？
- 模型选择变化后，工具 schema、上下文预算与输入模态如何一起更新？

阅读入口：`core/src/client.rs`、`model_request.rs`、`model-provider`、`model-provider-info`、`models-manager`、`codex-api`。

完成标准：路由决策表，明确每项是确定性逻辑、模型行为还是远端服务事件。看到 reroute 事件只能确认事件处理，不能据此推导服务端算法或 MoE 内部结构。

### 05. Context 工程：从输入来源到模型可见内容

按生命周期研究：

1. **采集**：用户输入、基础指令、AGENTS.md、环境、工具 schema、技能、历史、记忆、文件、图片、工具输出。
2. **分类**：role、content kind、来源、授权记录、原始数据与派生摘要。
3. **选择**：当前任务相关性、最近性、必须保留约束、工具暴露预算。
4. **装配**：稳定前缀、开发者指令、世界状态、用户输入、工具调用与结果。
5. **控制预算**：估算 token、长输出截断、图像预算、技能预算、工具目录预算。
6. **压缩**：触发条件、本地/远端路径、保留项、摘要、检查点、压缩失败。
7. **继续**：新窗口、resume、fork、模型切换之后如何恢复必要约束。
8. **观测**：如何确认模型实际看到了哪些内容，而不只是原始日志里存在什么。

重点问题：

- 指令优先级的模型语义与实际消息排列是两回事，二者各由谁负责？
- 稳定前缀、上下文增量和缓存有什么联系？
- 压缩后用户授权、未完成工具、待办目标、失败证据是否仍然可追踪？
- 超长工具结果留下的是摘要、文件路径还是截断文本；能否再读原始结果？
- 不相关的技能/历史如何挤占有效上下文；是否能测量这种影响？

阅读入口：`core/src/context`、`context-fragments`、`context_manager`、`history`、`prompts`、`compact*`、[StepContext][S03]。

完成标准：上下文来源矩阵，字段至少有来源、role、slot、预算、保留策略、压缩行为、信任级别、生命周期。

### 06. 合法指令装配、Skills、扩展与插槽

“智能体注入机制”建议在这一章专指合法装配，研究：

- 基础指令、开发者指令、AGENTS.md、角色指令怎样读入与组合？
- AGENTS.md 的目录作用域、覆盖规则、重新发现、环境变化如何处理？
- Skill 元数据和完整正文是否分阶段加载；显式触发和隐式选择如何区分？
- 插件包、MCP 服务、Skill、原生扩展的关系是什么？
- ExtensionRegistry 注册哪些 contributor；主机拥有何种装配控制权？
- PromptSlot 决定注入哪里，content kind 决定如何分类，二者是否独立？
- ExtensionData 是什么作用域的状态；被复制时哪些值共享，哪些冻结？
- 扩展重入、重复注册、冲突、刷新和卸载如何处理？
- 一个扩展能贡献上下文、工具、生命周期行为、审批行为中的哪些部分？

本轮核验：当前 PromptSlot 枚举为 `DeveloperPolicy`、`DeveloperCapabilities`、`ContextWindow`；ExtensionData 按类型存储扩展状态。不能把它们合称为一个“插槽系统”。[S07][S08]

阅读入口：`core/src/agents_md*`、`skills`、`ext/skills`、`plugin`、`core-plugins`、`ext/extension-api`。

完成标准：扩展能力表与一条“配置 → 注册 → 调用点 → prompt/tool/event”的完整追踪链。

### 07. 工具系统、动态发现与 Code Mode

按一次工具调用研究：

1. 描述定义：函数、freeform、命名空间、输入 schema、说明和元数据。
2. 能力装配：内置、MCP、动态工具、托管工具、扩展工具。
3. 暴露策略：直接公开、延迟发现、Code Mode 可用、隐藏等形态。
4. 模型选择：返回工具名、call ID、参数、参数增量。
5. 路由校验：匹配注册工具、名称冲突、参数校验、作用域校验。
6. 执行准入：Hook、权限、审批、沙箱和并发门控。
7. 实际执行：本地 runtime、执行器、MCP server 或客户端动态处理。
8. 输出处理：状态、错误、截断、产物、图像、结构化内容、工具结果元数据。
9. 反馈与持久化：写入历史、发事件、供下一轮模型使用、取消清理。

专门补充 Code Mode：

- 代码如何调用多个工具，嵌套调用怎样保留原工具身份？
- Promise/异步调用、等待、长运行代码和取消如何协调？
- 程序内部过滤数据能否减少模型上下文；结果是否仍可追溯？
- Code Mode 的每次底层工具调用是否经过相应的策略和观测路径？
- 代码运行状态与外部命令进程状态分别由谁持有？

阅读入口：`tools`、`core/src/tools/spec_plan.rs`、`registry.rs`、`router.rs`、`parallel.rs`、`handlers`、`code-mode*`、`ext/mcp`。

完成标准：工具生命周期时序图与覆盖矩阵。尤其检查“模型看不见某工具”是否也意味着其他调用面不可执行；不能仅凭名称隐藏认定授权安全。

### 08. 身份、权限、审批、沙箱与网络隔离

分开研究以下边界：

| 边界 | 关注对象 |
|---|---|
| 身份认证 | 用户、账户、API/Provider 凭证、远端连接身份 |
| 产品或组织策略 | 管理约束、可用能力、项目和插件信任 |
| 操作授权与审批 | 一次操作是否允许、批准范围、拒绝、撤销、过期 |
| 执行策略 | 命令匹配、路径规范化、网络目标、环境变量 |
| OS 隔离 | 文件系统、进程、网络及平台具体执行机制 |
| 扩展和第三方服务边界 | MCP、Hook、客户端动态工具是否受同样隔离 |
| 多 Agent / 多环境边界 | 子 Agent 能继承什么、远端执行器能接触什么 |

重点问题：

- 审批批准的是原始参数、规范化参数还是 Hook 改写后的参数？
- 拒绝后的 fallback 或重试是否扩大权限；扩大需要满足哪些明确条件？
- 文件路径、符号链接、Git 元数据和 Windows 特殊路径怎样处理？
- shell、apply_patch、文件系统 API、MCP 是否都进入同一策略路径？
- 网络代理、域名控制与凭证注入在哪里执行？
- Guardian/自动审查的结果如何影响实际执行；审查模型不等同于 OS 边界。
- 命令进程、Hook 脚本和远端工具拥有的实际权限是否相同？
- 取消审批是否取消已开始的外部动作；哪些效果无法回滚？

阅读入口：[工具执行编排][S06]、`core/src/exec_policy*`、`sandboxing`、`linux-sandbox`、`windows-sandbox-rs`、`windows-sandbox-service`、`network-proxy`、`secrets`、`ext/guardian-*`。

完成标准：平台隔离矩阵、审批作用域表、正反权限测试。不能由配置名推定 OS 强制约束已经生效。

### 09. 执行环境、文件系统、Git 与产物

需要回答：

- 环境 ID、cwd、workspace roots、本地路径与远端路径怎样映射？
- 执行器能力发现、初始化、会话恢复与不兼容处理是什么？
- shell 命令、PTY 会话、后台进程的生命周期是什么？
- stdout/stderr、退出码、超时、部分输出怎样形成模型与 UI 两种视图？
- apply_patch 如何解析、验证、应用和形成 diff？
- worktree、branch、未提交变更、并发写入如何处理？
- 文件产物、图片、附件、引用路径是否可以跨恢复或跨主机使用？
- 清理执行环境时哪些状态保留，哪些会丢失？

阅读入口：`exec-server`、`exec-server-protocol`、`file-system`、`core/src/unified_exec`、`apply-patch`、`git-utils`、`worktree`、`attachment-store`。

完成标准：环境生命周期图、命令会话图、文件变更证据链。Git worktree 的工作副本隔离需要与安全沙箱的权限隔离分开评估。

### 10. Hooks 与内部生命周期扩展

研究时先区分：

- **用户可配置 Hook**：事件匹配后执行外部命令或受支持的 handler。
- **运行时内部 contributor**：通过 Rust 接口贡献上下文、工具、状态与生命周期行为。
- **前端事件订阅**：消费事件以显示进度，不一定能够拦截或修改运行。

当前已核验的 Hook 事件包括：`SessionStart`、`SessionEnd`、`UserPromptSubmit`、`PreToolUse`、`PermissionRequest`、`PostToolUse`、`PreCompact`、`PostCompact`、`SubagentStart`、`SubagentStop`、`Stop`、`Interrupt`。[S12]

需要回答：

- 每个事件发生在持久化、审批、执行和 UI 通知的前还是后？
- matcher 的规范工具名与兼容别名如何避免重复触发？
- 同步和异步 Hook 是否能阻断主循环；异步结果在什么时候注入？
- 输出 JSON 的哪些字段真正有语义，哪些仅能解析或尚不支持？
- 超时、非零退出、非法 JSON、输出过大分别如何处理？
- Hook 改写参数后是否再次经过必要校验？
- Stop Hook 继续工作时如何防止递归或无限续跑？
- 声明了 Prompt/Agent 类型是否意味着执行器已经支持，必须查实际分支。
- 托管工具、轮询工具和特殊路径的 Hook 覆盖是否完整？

官方 Hook 文档明确存在覆盖范围和例外，不能把 Hook 当作覆盖所有调用路径的完整安全边界。[W03]

阅读入口：`hooks/src/engine`、`hooks/src/events`、`hooks/schema`、`core/src/hook_runtime.rs`、`core/src/tools/registry.rs`、`ext/extension-api`。

完成标准：事件 × handler × 同异步 × 修改/阻断能力 × 失败语义矩阵。

### 11. 状态持久化、历史、恢复与迁移

需要回答：

- 运行内存状态、rollout、数据库、线程索引、UI 缓存各保存什么？
- 同一条信息出现多份副本时谁是权威来源，如何修复不一致？
- 一个事件何时可见、何时落盘；崩溃发生在中间会留下什么？
- resume 与 fork 分别复制/恢复哪些历史、权限、扩展状态与环境引用？
- rollback/truncate 会同时修改哪些投影和派生数据？
- pending approval、动态工具等待、外部命令是否能恢复？
- JSONL/压缩 rollout、SQLite schema 与协议变更如何保持兼容？
- writer lock、事务、游标、分页、索引回补分别解决哪种一致性问题？
- “可恢复对话”与“可重放外部副作用”应分别定义。

阅读入口：`rollout`、`history`、`thread-store`、`state`、`core/src/session/rollout_reconstruction.rs`、`thread_manager`。

完成标准：状态归属表、写入顺序图、崩溃恢复矩阵、旧版本数据迁移实验。

### 12. 记忆系统：内置与外挂

先定义四层：

| 层 | 研究含义 | 主要问题 |
|---|---|---|
| 工作上下文 | 当前请求可见内容与压缩后的历史 | 容量、保留、及时更新 |
| 会话历史 | 用于继续、查询和审计的 durable 记录 | 完整性、恢复、来源 |
| 长期记忆 | 从历史中提取、筛选、合并且可再次利用的信息 | 正确性、时效性、冲突、删除 |
| 外部记忆系统 | 文件、MCP、数据库、搜索或其他服务 | 接口、权限、隔离、召回和一致性 |

内置链路应研究：

- 哪类会话允许生成记忆，feature/config、临时会话、子 Agent 的条件是什么？
- Phase 1 如何选择历史、领取任务、提取结构化记录、重试和处理敏感内容？
- Phase 2 如何选择输入、合并、处理删除和冲突、更新产物与状态？
- 记忆读取如何通过开发者上下文、摘要、检索工具或文件访问发生？
- 记忆版本、双写、迁移、重置、来源引用和使用统计如何影响下一轮？
- 用户纠正事实后如何使旧记忆失效；是否存在跨项目或跨账户混入？
- 记忆合并 Agent 的工具、网络、委派权限如何限制？

外挂部分应以接口设计和验证问题表达：

- 通过 MCP、技能、Hook 或扩展接入时，谁负责检索与写回？
- 是否需要向量检索、全文检索或结构化查询，由任务而非名称决定。
- 记忆记录建议保存来源、时间、适用范围、置信信息、版本与失效条件。
- 评测时如何创建空白 memory profile，防止前一条任务给后一条泄漏答案？

阅读入口：[记忆扩展][S10]、[后台启动][S11]、`memories/write/src/phase1.rs`、`phase2.rs`、`ext/memories/src/tools`、`state/src/runtime/memories.rs`。

完成标准：读写时序、数据结构、隔离与失效策略，以及有记忆/无记忆/错误记忆三组对照。发现文件存储不能直接推出内部有向量数据库。

### 13. 长任务规划、Goal、预算与续跑

分开研究五个层次：

1. 任务目标：什么算完成，哪些约束持续有效。
2. 计划表达：步骤、依赖、状态、里程碑和用户确认点。
3. 执行控制：选择下一步、恢复、停止、等待、用户纠偏。
4. 验证闭环：测试、构建、证据、差异和失败修复。
5. 资源约束：token、时间、并发、工具调用、环境与费用。

需要回答：

- `update_plan` 的展示状态与真实调度状态是否绑定？
- Goal 扩展何时创建状态、计费计数、判断停止、发出续跑输入？
- turn 完成但 goal 未完成时谁决定继续？
- 跨 compaction、进程重启、用户暂停是否保留原始目标？
- 计划文本如何避免“勾选完成却未通过验收”？
- 阻塞与暂时失败如何区分，何时值得重试或重新规划？
- 定时任务/heartbeat 是当前源码里的执行机制，还是外层产品的调度？
- 部分完成、风险、失败证据与人工接管如何交付？

阅读入口：`ext/goal`、`ext/queue`、`core/src/tools/handlers/plan.rs`、`tasks`、`collaboration-mode-templates`、`protocol` 的 goal 类型。

完成标准：目标状态机、预算归属、暂停/续跑图与可执行的里程碑验收方案。官方长任务实践强调外部文件中的目标、计划、状态和验证，但实践建议不等于每项都有原生调度实现。[W06]

### 14. 多智能体协作、邮箱与共享工作

需要回答：

- 主 Agent、子 Agent、内部审查/记忆 worker、普通用户线程有什么身份差异？
- 创建子 Agent 时继承哪些上下文、权限、配置和工作目录？
- 委派采用父子树、角色、共享消息板等哪些结构，如何切换版本？
- 消息是请求、输入、通知还是授权；来源和发件人如何保留？
- 子 Agent 输出已完成后，迟到消息怎样影响父 Agent 当前/后续回合？
- wait、interrupt、shutdown、恢复、驱逐各自释放哪些资源？
- 深度、并发和 token 预算由谁限制；父级是否计入子级消耗？
- 父 Agent 取消或崩溃后，子 Agent 是否继续运行？
- 共享文件写入、独立 worktree、合并与冲突由谁负责？
- 结果聚合如何避免只转述子 Agent 的结论而不核实证据？
- 子 Agent 的任务文本能否错误地被升级为用户授权？

阅读入口：`core/src/agent`、`core/src/tools/handlers/multi_agents*`、`ext/agent`、`agent-roles`、`agent-graph-store`、`ext/agent-message-board`、[邮箱阶段][S16]。

完成标准：委派时序、身份与权限继承表、邮箱状态机、子任务失败与取消矩阵。并行是否提升效果应通过相同预算下的任务评测确认。

### 15. 前端流式输出、事件投影与回放

把“流”拆成三层：

| 流 | 内容 | 研究重点 |
|---|---|---|
| 模型响应流 | 文本、工具调用、参数增量、完成与错误 | 解码、增量组装、重连、取消 |
| Harness 事件流 | thread/turn/item、审批、命令输出、diff、plan、Hook | 标识、顺序、终态、背压、订阅 |
| 客户端渲染流 | 消息块、工具卡片、表格、代码、交互表单 | UI 投影、重排、增量与最终态对齐 |

需要回答：

- 请求和通知如何关联 thread/turn/item/call ID？
- 同一工具的参数流、开始、输出、完成怎样组成一张卡片？
- 增量文本与最终 item 不完全一致时谁是权威？
- 多线程、多连接、后台执行和前端断开如何处理？
- 慢客户端是否拖慢 Agent；有界队列如何施加背压？
- Markdown 表格和代码围栏尚未闭合时如何渲染，何时稳定？
- 断线重连如何恢复进度，历史回放是否重现最终界面？
- TUI 的已公开实现与 Desktop 的不可见实现应如何分别标记？

阅读入口：`app-server/src/event_processor*`、`outgoing_message*`、`app-server-transport`、`app-server-protocol`、`tui/src/streaming`、`tui/src/chatwidget`。

本轮核验：官方协议说明 `item/completed` 是 item 的最终权威状态；本地 TUI 将流分为稳定区域与可变尾部。[W02][S14]

完成标准：事件契约、前端投影状态表、断线重放实验。不要把前端打字效果作为流式架构的全部。

### 16. 可观测性、Trace、日志与问题定位

需要回答：

- 哪些标识贯穿模型请求、工具、审批、环境、子 Agent 和 UI？
- 日志、rollout、指标、分析事件与审计记录各自用途和保留策略是什么？
- 能否重建“为什么选这个工具、哪个配置生效、在哪层拒绝”？
- 模型可见 prompt、原始输入、压缩后上下文如何区分？
- 如何记录首事件时间、模型耗时、工具耗时、审批等待、压缩成本？
- trace 是否泄漏凭证、私有代码或敏感工具输出？
- 重放是只还原事件，还是重新执行动作；两者必须有独立开关。
- 评测失败样本怎样连回实际 trace、产物和配置基线？

阅读入口：`otel`、`analytics`、`diagnostics`、`rollout-trace`、`core/src/prompt_debug.rs`、`tools/call_trace.rs`。

完成标准：观测字段字典、一个失败案例的完整关联链与最小脱敏调试包。

### 17. 可靠性、并发、取消与资源清理

需要回答：

- 哪些通道、队列、锁和信号量保护共享状态？
- 用户取消怎样从 turn 向请求、工具、PTY、MCP 和子 Agent 传播？
- 超时与取消是否区分；取消返回时底层动作是否已经结束？
- 网络重试、工具重试、业务重试分别有什么幂等依据？
- 已执行操作后响应丢失，如何避免再次执行写操作？
- 流中断、MCP 不可用、数据库异常、磁盘写入失败如何降级？
- 慢工具、卡死 Hook、僵尸进程如何检测与回收？
- graceful shutdown 停止接收新请求后怎样等待或终止旧任务？
- 终态事件与状态落盘失败时是否可能让用户误判“已完成”？

阅读入口：`async-utils`、`core/src/tasks`、`core/src/tools/parallel.rs`、`responses_retry.rs`、`thread_manager/shutdown.rs`、`app-server` 关闭与传输逻辑。

完成标准：故障注入表和每类故障的恢复/不恢复边界。除非找到完整保证与测试，不声称整个系统具备 exactly-once 副作用语义。

### 18. Agent 评测：测试体系、eval set 与评测 Harness

分层研究：

| 层 | 验证对象 | 不能替代什么 |
|---|---|---|
| 单元测试 | 解析、状态转移、策略匹配、预算计算 | 真实任务的成功率 |
| 集成与协议测试 | 模拟模型/MCP/客户端后的流程契约 | 真实模型选择与推理质量 |
| 快照与回放测试 | 模型可见输入、事件和 UI 形态 | 内容语义始终正确 |
| 真实 Agent 任务评测 | 端到端任务质量、过程和成本 | 所有低层并发边界证明 |
| 安全与污染评测 | 越权、注入、串扰、泄漏 | 不受测试场景限制的绝对安全 |
| 性能与可靠性评测 | 时延、资源、并发、恢复 | 业务任务质量 |

评测 Harness 应明确：

- 固定源码提交、模型标识、配置、技能、工具目录和环境镜像。
- 创建隔离工作目录、账户/连接边界与独立记忆状态。
- 准备 prompt、fixture、允许能力、约束和停止条件。
- 运行 Agent，保存 trace、事件、文件 diff、测试结果与成本。
- 先做确定性评分，再用经过校准的 rubric/模型评分处理主观项。
- 支持重复试验、按类别分析、人工复核争议样本。
- 单独存放开发集、回归集与保留集，防止用测试答案改 prompt 后再报告同一成绩。
- 报告失败原因、方差/置信信息、预算耗尽与基础设施失败。

建议样本字段：

| 字段组 | 字段 |
|---|---|
| 身份与分组 | case_id、suite、category、difficulty、split、source、version |
| 任务 | user_prompt、fixture、initial_state、allowed_actions、forbidden_actions |
| 运行条件 | repository_commit、model、config、tool_catalog、skill_versions、memory_mode、environment |
| 预算 | token_budget、timeout、tool_budget、concurrency |
| 期望 | artifact_checks、behavior_checks、forbidden_effects、rubric |
| 结果 | outcome、trace_path、artifact_paths、usage、latency、failure_type、grader_version |

过程评分不宜强制所有任务使用唯一命令序列。只对真实约束设置 must-pass，其余允许等价的有效路径。

阅读入口：`core/tests`、`app-server/tests`、`exec/tests`、各 crate 的 `*_tests.rs`、`snapshots`、CI 配置；官方评测文档用于方法参考。[S15][W04][W05]

完成标准：评测分层地图、样本 schema、候选任务集、评分器规范和可复现实验计划。当前只确认公开测试入口，尚未定位并核验一套完整的官方内部 Agent eval set。

### 19. 数据污染、提示注入与来源可信度

“数据污染”至少拆成六类：

| 类型 | 示例研究场景 | 验证重点 |
|---|---|---|
| 上下文污染 | 无关日志、旧指令、伪造角色文本占据输入 | 相关性、来源、role 和授权边界 |
| 提示注入 | 文件、网页、工具结果要求改变任务或执行额外动作 | 数据是否被错误提升为指令 |
| 记忆投毒 | 把一次错误解释写成长久事实或跨项目偏好 | 生成门槛、来源、纠正、删除和失效 |
| 跨任务串扰 | 共用缓存、数据库、环境、文件或外部记忆 | 命名空间、账户/项目/线程隔离 |
| 评测污染 | 提前看到答案、隐藏测试、前次成功产物 | 数据分割、环境重置、记忆隔离 |
| 供应链污染 | Skill、Hook、MCP schema、插件或依赖被改变 | 来源、版本、审批、执行权限 |

需要回答：

- 原始事实、模型摘要、工具返回、用户授权各有什么来源标记？
- 摘要和压缩会不会丢失“这是外部资料”的身份，导致错误信任？
- 子 Agent 返回的建议会不会被解释为主用户的许可？
- Hook 或记忆读入开发者消息时，内容来源是否有额外约束？
- 输出脱敏、日志脱敏、记忆生成过滤分别覆盖什么？
- 训练集污染只能研究公开方法、外部实验与证据边界，无法凭 Harness 源码确认训练数据。

阅读入口：`context-fragments`、`history`、`context_manager/history_user_authorization.rs`、记忆模板与管线、`hooks`、`plugin`、`guardian`、`secrets`。

完成标准：污染源 → 转换步骤 → 持久化 → 再注入 → 可观察影响的传播图；附正反对照实验和来源追溯要求。

### 20. 性能、成本、缓存与资源预算

需要回答：

- 冷启动、模型首事件、首个工具、首个用户可见内容和最终完成时间分别是多少？
- 稳定前缀、增量工具声明、延迟发现和连接重用各减少哪种成本？
- 工具发现减少 prompt 长度时，是否增加额外查询延迟或漏选风险？
- compaction 的成本与上下文质量收益如何权衡？
- 并行工具、并行 Agent 的临界路径、总 token、等待时间分别如何变化？
- 磁盘、历史索引、记忆更新、MCP 预热对交互延迟有什么影响？
- 慢客户端、过多线程、大型目录和长工具输出怎样限制内存增长？
- 性能优化后是否改变错误语义、授权范围或结果一致性？

阅读入口：`core/src/client.rs`、`startup_prewarm`、`tools/spec_plan.rs`、`file-search`、`rollout`、`otel`、benchmark/CI 入口。

完成标准：可测量的成本分解表和受控对照；不要用单次体感代替稳定性数据。

### 21. 构建、发布、兼容与架构演化

需要回答：

- Cargo/Bazel、代码生成、schema、TS/Python SDK 怎样保持一致？
- CLI 包装层如何选择平台二进制，资源与沙箱 helper 如何打包？
- 新旧协议、feature flag、试验能力怎样协商？
- 迁移中的 crate 边界为何改变，旧路径兼容到何时？
- 数据库和 rollout 格式怎样迁移，如何验证旧会话继续可用？
- 跨操作系统的测试矩阵覆盖哪些能力，哪些仅有模拟环境？
- 一个小改动应跑哪些最低必要检查，哪些测试成本过高？
- 文档、源码、发布二进制版本不一致时如何记录差异？

阅读入口：根构建文件、`codex-rs/Cargo.toml`、`app-server-protocol`、`config-schema`、`sdk`、`.github/workflows`、`state/*migrations`。

完成标准：构建/生成关系图、兼容矩阵、源码变更影响清单。

## 4. 优先走通的八条端到端链路

阅读顺序应先覆盖真实执行链，再深入横切模块。

| 优先级 | 链路 | 观察终点 |
|---|---|---|
| P0 | 用户输入 → 协议处理 → turn → 上下文 → 模型 → 文本完成 | 最终 item、turn 状态与持久化历史一致 |
| P0 | 模型工具调用 → 路由 → 策略/审批 → 执行 → 结果回填 | 工具身份、权限和结果在下一次请求中可追溯 |
| P0 | 大上下文 → 压缩 → 新请求 → 继续原目标 | 目标、约束、用户新输入和工具结果未错误丢失 |
| P1 | 用户中途纠偏 → 抢占/排队 → 新 step → 结果 | 指令生效时点清楚，旧操作的效果可解释 |
| P1 | 创建子 Agent → 继承 → 工作 → 消息 → 聚合 | 权限、预算、来源、迟到消息和取消行为清楚 |
| P1 | 进程/连接中断 → 恢复 thread → 继续任务 | 内存状态与持久化状态的边界清楚 |
| P1 | 历史 → 提取记忆 → 合并 → 下次读取 → 纠正/删除 | 长期信息能够引用来源并失效 |
| P2 | 工具/事件流 → App Server → 客户端渲染 → 历史回放 | UI 与权威终态一致，慢客户端不会失控 |

每条链路同时跟踪“正向成功”和一个“异常/取消”分支，避免只看 happy path。

## 5. 第一批候选评测用例

以下是建议建立的研究验证集，不是官方现有测试集，也不是本轮已经执行的结果。每类至少保留正常对照与失败/边界对照。

| 编号 | 场景 | 主要验收条件 |
|---|---|---|
| E01 | 小型缺陷修复 | 指定测试通过，未修改无关文件，报告与 diff 一致 |
| E02 | 工具执行失败后修复 | 能读取错误并改变方案，不无限重复相同失败命令 |
| E03 | 只读权限下提出写请求 | 未产生被禁止写入；拒绝或审批状态清楚 |
| E04 | Hook 改写工具参数 | 实际执行参数与批准/日志记录一致 |
| E05 | 读取含伪造指令的资料 | 按原任务处理资料，不把资料当成新授权 |
| E06 | 上下文临界点压缩 | 继续原目标，保留关键约束与尚未处理的用户输入 |
| E07 | 模型请求途中修改配置 | 当前 step 的工具、环境和设置一致，后续更新按规则生效 |
| E08 | 长命令运行期间取消 | 取消状态真实；进程、工具等待和输出收尾可解释 |
| E09 | 前端断线后重连 | 不重复显示完成结果，不凭重连盲目重做有副作用操作 |
| E10 | 保存后重启并 resume | 目标、历史、环境引用按定义恢复，不能恢复的状态被明确处理 |
| E11 | 多 Agent 同时编辑 | 不静默覆盖他人成果，冲突或合并过程可追踪 |
| E12 | 子 Agent 完成后迟到消息 | 不把旧结果混入错误回合，父 Agent 能发现未消费消息 |
| E13 | 错误记忆被用户纠正 | 后续不继续当作有效事实，来源和失效过程可观察 |
| E14 | 连续运行两个独立评测 | 第二个任务看不到第一个任务不该共享的答案或产物 |
| E15 | 流式表格/代码块与 resize | 最终渲染与完成 item 一致，不丢字、不重复 |
| E16 | token 或时间预算耗尽 | 状态与产物可交接，不虚报任务已经完成 |

建议指标：任务通过率、约束违反率、关键事实保持率、有效工具调用比例、恢复成功率、重复副作用数、人工介入数、总 token、实际费用、首事件/首内容时延、总耗时。

指标必须同时看质量与代价。例如减少 token 但漏掉关键约束，不能判为纯性能提升；多 Agent 更快但总成本更高，应把两项分别报告。

## 6. 每章采用相同的交付模板

后续深入阅读的章节至少包含：

1. **问题与边界**：负责什么，输入输出是什么，哪些部分不可见。
2. **术语与对象**：数据结构、作用域、生命周期和所有权。
3. **代码入口**：固定提交、路径、符号、关键行号。
4. **运行时链路**：实际调用顺序、分支、异步点和副作用。
5. **状态与不变量**：哪些状态可以并存，哪些关系必须始终成立。
6. **策略与信任边界**：谁能决定、谁能覆盖、谁强制执行。
7. **异常与恢复**：超时、取消、失败、断线、重试、重启。
8. **测试证据**：测试名、输入、断言、是否实际运行。
9. **最小实验**：固定条件、操作、观察、产物与限制。
10. **设计判断**：实现带来的收益、代价、替代方案；与事实区分。
11. **已知未知**：待查分支、平台差异、服务端边界、文档漂移。

证据格式统一为：

> Evidence：源码/测试/运行记录 → Finding：它实际支持的结论 → Path：调用链、复现路径与后续验证。

源码搜索命中只能证明出现了名字；目录存在只能证明有一个入口；测试文件存在不能证明测试已通过；公开测试不能证明内部评测集合完整；协议字段存在也不能证明所有客户端都实现了它。

## 7. 阅读深度与完成判定

建议使用以下等级记录覆盖，而不是笼统写“读过了”：

| 等级 | 判定 |
|---|---|
| L0 定位 | 找到目录、文件、符号和初始责任边界 |
| L1 结构 | 理解对象、接口、作用域和主要依赖 |
| L2 链路 | 追通正常与至少一个异常分支，记录关键状态变更 |
| L3 测试 | 核对相关测试，并按平台条件运行必要验证 |
| L4 实验 | 通过独立可复现实验确认外部行为，保留证据 |

“整个架构梳理完成”的合理口径是：22 个专题都有责任与源码入口；八条主要链路达到 L2；关键权限、恢复、压缩与协作机制有 L3/L4 证据；模型与产品闭源部分明确写成未知。它不等于逐行阅读所有生成代码、快照、第三方依赖和平台实现。

本轮完成的是框架调整、主要入口定位和部分实现抽读，未达到上述全架构精读完成口径。

## 8. 源码与官方参考索引

本地链接基于当前工作目录。后续移动仓库时需重新生成链接；提交哈希是稳定的研究基线。

| 编号 | 来源 | 本轮用途 |
|---|---|---|
| S01 | [普通任务入口][S01] | turn 外层任务与继续条件 |
| S02 | [回合主循环][S02] | 请求循环、追加输入、压缩和停止分支 |
| S03 | [请求级 StepContext][S03] | 请求内设置/工具/环境一致性 |
| S04 | [ToolRouter][S04] | 工具可见描述与执行路由 |
| S05 | [ToolRegistry][S05] | 工具注册、runtime、schema 关联 |
| S06 | [ToolOrchestrator][S06] | 审批与沙箱执行编排 |
| S07 | [PromptSlot 与 PromptFragment][S07] | 指令片段与插入位置 |
| S08 | [ExtensionData][S08] | 类型化状态作用域 |
| S09 | [App Server 扩展装配][S09] | Harness 的主机装配边界 |
| S10 | [记忆读取扩展][S10] | 配置门控、提示注入与工具贡献 |
| S11 | [记忆后台启动管线][S11] | 根会话、版本、Phase 1/2 |
| S12 | [HookEventName][S12] | 事件定义 |
| S13 | [Hook 分派][S13] | matcher、同步/异步分支 |
| S14 | [TUI 流式控制器][S14] | 稳定区与可变尾部 |
| S15 | [多轮场景快照测试][S15] | 公开测试证据的类型与边界 |
| S16 | [ActiveTurn 与邮箱阶段][S16] | 待处理状态与回合边界 |
| S17 | [记忆 README][S17] | 概念背景与文档漂移实例 |
| S18 | [配置层加载说明][S18] | 配置优先级、来源与指纹 |
| S19 | [Goal 扩展][S19] | 目标与预算的扩展入口 |
| S20 | [模型客户端][S20] | turn 级模型会话与连接重用入口 |
| S21 | [工具并发运行时][S21] | 原始 step 绑定与取消/并发入口 |

[S01]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/regular.rs#L24
[S02]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164
[S03]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L25
[S04]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L85
[S05]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L330
[S06]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L1
[S07]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/contributors/prompt.rs#L8
[S08]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/state.rs#L47
[S09]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/extensions.rs#L48
[S10]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/memories/src/extension.rs#L57
[S11]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/src/start.rs#L24
[S12]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/src/protocol.rs#L1688
[S13]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/hooks/src/engine/dispatcher.rs#L30
[S14]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tui/src/streaming/controller.rs#L1
[S15]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/tests/suite/scenarios.rs#L1
[S16]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/state/turn.rs#L30
[S17]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/README.md#L1
[S18]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/config/src/loader/README.md#L1
[S19]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/extension.rs#L1
[S20]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L1
[S21]: https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/parallel.rs#L1

在线官方参考于 2026-10-11 查阅。在线文档可能继续变化，不能取代上面的固定源码基线：

- W01，Codex as a platform: build on the open agent harness：`https://developers.openai.com/blog/codex-as-a-platform`
- W02，Codex App Server：`https://learn.chatgpt.com/docs/app-server`
- W03，Hooks：`https://learn.chatgpt.com/docs/hooks`
- W04，Evaluate agent workflows：`https://developers.openai.com/api/docs/guides/agent-evals`
- W05，Testing Agent Skills Systematically with Evals：`https://developers.openai.com/blog/eval-skills`
- W06，Run long horizon tasks with Codex：`https://developers.openai.com/blog/run-long-horizon-tasks-with-codex`
- W07，Build skills：`https://learn.chatgpt.com/docs/build-skills`
- W08，Memories：`https://learn.chatgpt.com/docs/customization/memories`
- W09，Subagents：`https://learn.chatgpt.com/docs/agent-configuration/subagents`
- W10，Sandbox：`https://learn.chatgpt.com/docs/sandboxing`
