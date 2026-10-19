# 04 · 工具系统：定义、计划、路由与执行

## 为什么要把“工具”拆成多个对象

一个完整工具不是只有一个 JSON schema。至少需要回答：它叫什么、模型看到什么、在哪里被注册、什么时候可见、由谁执行、需要什么权限、是否允许并行、如何取消、结果怎样进模型、进 UI、进日志。

这版共享契约把工具的规范和执行器放在一起：`ToolExecutor<Invocation>` 同时提供 `tool_name`、`spec`、`exposure`、`search_info`、`supports_parallel_tool_calls`、`handle`。它默认不允许并行，由具体工具显式选择。[S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101)

## 四层工具抽象

| 层 | 对象 | 所有权与责任 |
|---|---|---|
| 声明与结果契约 | `ToolSpec`、`ToolDefinition`、`ToolOutput` | 模型协议与输出适配 |
| 运行时实现 | `ToolExecutor<Invocation>`、core 的 `CoreToolRuntime` | 工具名、规范和 handler 对应；提供能力 |
| 请求级工具计划 | `ToolRegistry`、`ToolRouter` | 过滤、合并命名空间、计算可见性、确保这次请求可分发 |
| 调用编排 | `ToolCallRuntime`、registry hooks、`ToolOrchestrator` | 并发、取消、生命周期、审批、沙箱、执行 |

共享 `codex-tools` 与 `core/src/tools` 并存有理由：前者提供可复用的通用契约与适配，后者仍处理强耦合的 Session/Turn/权限编排。把两者直接合并或机械搬家会破坏边界。[S65 · README.md:19](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/README.md#L19)

## ToolSpec：模型可见的语法

主要形式是 Function、Namespace、ToolSearch、WebSearch、Freeform。Function 参数是 JSON schema；Freeform 可以约束自定义文本语法；Namespace 是组织工具名称与说明的外层。`apply_patch` 在本版 handler 中接受 Custom payload，不能拿普通函数参数 JSON 直接替代其补丁文本。[S18 · tool_spec.rs:18](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_spec.rs#L18) [S25 · apply_patch.rs:302](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/apply_patch.rs#L302)

规范告诉模型怎么提出调用，不代表模型调用必然合法。运行时还会校验 payload 类型、解析参数、验证路径/环境/权限，以及处理 hook 修改后的输入。[S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S21 · exec_command.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L154)

## ToolExposure：可见性是一个独立维度

| Exposure | 初始工具表可见 | 可通过搜索发现 | 可作为 Code Mode 嵌套调用 |
|---|---:|---:|---:|
| Direct | 是 | 否 | 允许参与 |
| Deferred | 否 | 是 | 允许参与 |
| DirectModelOnly | 是 | 否 | 否 |
| DeferredModelOnly | 否 | 是 | 否 |
| CodeModeOnly | 否 | 否 | 是 |
| Hidden | 否 | 否 | 否 |

这是枚举的基础语义；最终是否启用还要经过工具模式、模型和 policy 等条件。`Hidden` 仍可能留在注册表中，注册数量也不等于真正暴露/可达的工具数量。[S76 · tool_executor.rs:49](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L49) [S94 · router.rs:84](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L84)

延迟加载解决的是工具目录在上下文中的规模问题。`tool_search` 使用 BM25 相关类型构建和查询工具描述语料，返回可加载的函数/命名空间规范；它本身不执行搜索出的业务工具。[S29 · tool_search.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/tool_search.rs#L154)

## 一份工具表怎样组装

`build_tool_router` 的主要步骤是：

1. 从 Session 的工具 policy 和当前 Turn/模型/环境构造上下文。
2. 加入 core 工具。
3. 加入当前 MCP 工具并应用 exposure 策略。
4. 从扩展贡献者收集请求级工具。
5. 加入客户端提供的 dynamic tools。
6. 准备模型托管工具声明。
7. 统一完成可见性、命名空间与 Code Mode 工具计划。

这是这版入口的实际顺序。它说明每轮展示工具清单可能受模型、feature、环境是否就绪、插件选择、MCP 状态和模式共同影响。[S17 · spec_plan.rs:121](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L121)

名字冲突也在这个边界处理。内建 trusted 注册和外部注册走不同路径，外部工具不能随意占用 `exec_command`、`shell_command` 等保留名字。应查看冲突处理结果，不能假定“同名后来者自动覆盖”。[S30 · registry.rs:417](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L417)

## 模型返回后怎样执行

```mermaid
sequenceDiagram
    participant M as 模型服务
    participant L as 采样循环
    participant R as ToolRouter
    participant G as Registry / Hooks
    participant H as Handler
    participant O as 审批与执行环境
    participant C as 历史与客户端
    M->>L: OutputItemDone / 调用参数
    L->>R: build_tool_call
    R->>G: 分发 ToolInvocation
    G->>G: 校验类型 / PreToolUse / 生命周期
    G->>H: handle
    H->>O: 请求相应能力
    O-->>H: 输出或错误
    H-->>G: ToolOutput
    G->>G: PostToolUse / 结果处理
    G-->>L: 与 call_id 关联的输出项
    L->>C: 记录 / 通知
    L->>M: 下一次请求携带结果
```

审批与环境这一步取决于工具类别。它不是所有工具统一发往一个 shell；MCP、dynamic tools、纯状态工具和模型托管工具各自有执行路径。图中的中间框表达能力边界。[S14 · router.rs:257](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L257) [S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127) [S28 · dynamic.rs:118](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/dynamic.rs#L118) [S31 · mcp.rs:187](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/mcp.rs#L187)

## Router 与 Registry 各做什么

`ToolRouter::build_tool_call` 从 FunctionCall、客户端执行的 ToolSearchCall、CustomToolCall 转成统一调用。服务端执行的 ToolSearchCall 不会沿同一条本地 dispatch 路径执行。[S14 · router.rs:257](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L257)

Router 保留 finalized tool plan，并构造带 Session、StepContext、取消 token、diff tracker、call ID、payload 的调用。Registry 查找具体 runtime；不支持的工具名通常生成可返回模型的错误；不相容 payload 则可能是 fatal contract error。[S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S94 · router.rs:84](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L84)

错误必须区分“模型可纠正的调用错误”与“运行契约/系统失败”。否则所有失败都当作成功文本返回会掩盖问题，所有错误都中止整个 turn 又会丧失模型自行纠错的能力。

## 并发不是一个布尔开关就结束

`ToolCallRuntime` 通过共享 RwLock 管理调度：支持并行的调用取得读锁，不支持并行的调用取得写锁；准备和准入受取消控制。模型请求里的 `parallel_tool_calls` 表达模型端调用能力，不等同于宿主保证所有工具并发执行。[S15 · parallel.rs:125](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/parallel.rs#L125) [S12 · turn.rs:1563](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L1563)

这个锁的作用范围也不能被夸大为全仓库、全进程或所有 agent 的全局事务锁。多个线程/agent 和外部进程之间的文件冲突，需要另外研究工作区、任务隔离和具体副作用。

例如本版 exec_command 与 write_stdin 显式允许并行；因此不能凭“Shell 可能写文件”就推断宿主自动串行所有命令。业务依赖仍需要调用方保证顺序。

## Hooks 在哪里生效

Registry 在执行前调用 PreToolUse。它可以阻止调用，也可以返回更新后的输入；只有工具能按自己的 hook contract 正确反向转换该输入时才继续。执行后按成功/错误和输出契约准备 PostToolUse 数据，随后才接受最终结果。[S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)

审批应覆盖实际执行动作。因此任何 hook 改写输入、路径解析、命令规范化与审批缓存的先后关系，都属于重要正确性边界。这也是不能把 policy 检查分散到每个工具随意实现的原因。

## 三份结果必须保持可区分

`ToolOutput` 至少有：

- `to_response_item`：回到模型的结果。
- `log_output`：用于诊断的可损表示。
- `code_mode_result`：给嵌套程序使用的 JSON 表示。

此外还有成功指标、hook input/response、host-only metadata、外部上下文标记、截断预算等。它们服务不同消费者，不能为了减少类型数量强行合成一个字符串。[S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)

## 一个新工具该怎么接

本报告建议按如下顺序选择接入位置：

| 情况 | 首选边界 | 理由 |
|---|---|---|
| 产品自己拥有动作与数据 | dynamic tool | app-server 把调用回送宿主，产品保持业务控制 |
| 已有可独立运行的外部能力服务 | MCP | 工具与资源协议、连接和认证已有承载层 |
| 要参与运行时生命周期并复用 Rust 能力 | extension contributor + ToolExecutor | 使用类型化接口和受限能力 |
| 已有 shell 命令或 repo 工具 | exec 能力或 skill 引导 | 先判断是否真的需要新增内建工具 |
| 必须参与 core 独有的上下文/取消/权限机制 | core handler | 成本最高，需明确不能由外层满足的理由 |

这是一组工程判断，不是官方承诺的插件稳定性保证。实现后至少验证 schema/handler 一致、不可用模式、取消、拒绝、输出类型、重试副作用和命名冲突。
