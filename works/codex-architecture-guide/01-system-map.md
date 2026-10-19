# 01 · 系统边界与分层

## Codex 的最小完整解释

从公开实现看，Codex 是一个把用户工作请求、模型推理、工具副作用、持久历史和用户交互连接起来的有状态运行时。模型负责产生文本和调用意图；运行时负责组织上下文、暴露工具、执行调用、处理权限、收集结果和决定是否继续采样。入口和交付方式可以变化，核心闭环仍围绕这些责任。[S10 · turn.rs:164](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164) [S11 · turn.rs:544](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L544) [S14 · router.rs:257](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L257) [S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127)

可以用下面这个概念公式帮助阅读：

```text
一次可恢复的 agent 工作
  = 输入与约束
  + 可追踪的状态变化
  + 模型请求/响应循环
  + 有权限边界的工具执行
  + 结果、事件和持久化
```

这是本报告的抽象，不是源码里的一个类或函数。

## 九个阅读域

| 阅读域 | 要回答的问题 | 主要目录/包 | 主要边界对象 |
|---|---|---|---|
| 客户端与启动 | 用户怎样输入、看到结果 | `cli`、`tui`、`exec`、`sdk`、`codex-cli` | CLI 参数、客户端请求、界面状态 |
| 应用协议与宿主 | 谁接入、路由、订阅、审批回传 | `app-server`、`app-server-client`、`app-server-protocol`、transport/daemon | Request、Response、Notification、ConnectionId |
| 会话运行时 | 谁拥有线程、一轮任务和取消 | `core/thread_manager`、`core/session`、`core/tasks`、`core/agent` | ThreadManager、Session、TurnContext、StepContext |
| 上下文与模型 | 这一请求让模型看到什么 | `core/context*`、`core/client`、`models-manager`、`model-provider`、`codex-api` | ContextManager、Prompt、ResponseItem、ModelClientSession |
| 工具系统 | 如何把能力安全地暴露给模型 | `tools`、`core/tools`、`apply-patch`、`code-mode*` | ToolSpec、ToolExecutor、ToolRouter、ToolOutput |
| 执行环境与权限 | 动作在哪执行、可访问哪些资源 | `exec-server`、`file-system`、`sandboxing`、`execpolicy`、`network-proxy` | Environment、ExecBackend、PermissionProfile |
| 历史与存储 | 重启后怎样继续 | `thread-store`、`rollout`、`history`、`state`、`attachment-store` | ThreadStore、LiveThread、RolloutItem、元数据 |
| 扩展与外部能力 | 如何加入 skills、MCP、Goal 等 | `ext/*`、`core-plugins`、`codex-mcp`、`rmcp-client`、`hooks` | Contributor、ExtensionData、McpBinding、SkillProvider |
| 基础设施 | 各层共享什么 | `protocol`、`config`、`features`、`otel`、`analytics`、`utils/*` | 类型、配置约束、观测接口、路径/进程工具 |

这些域不是严格分层的编译依赖承诺。例如 core 同时编排工具与执行环境；有的扩展依赖 core；protocol 也承载较多领域类型。表的用途是帮助找责任，而不是把真实依赖画成完美单向箭头。完整依赖来自 [包索引](12-crate-index.md)。

## 三个容易混淆的“服务器”

| 名称 | 它服务谁 | 它接收什么 | 它主要负责什么 |
|---|---|---|---|
| app-server | TUI、SDK、IDE/桌面等客户端 | thread/turn/config 等应用请求 | 会话产品接口、事件、审批/动态工具回传 |
| exec-server | Codex 运行时/环境控制者 | 进程、文件系统等执行请求 | 环境中的具体动作与进程生命周期 |
| MCP server | Codex 的 MCP 客户端 | MCP 工具/资源协议 | 一个外部系统提供的能力 |

app-server 和 exec-server 有各自的协议包；MCP 又是独立协议路径。它们可以在同一台机器，也可以跨边界部署。“用了 JSON-RPC”不足以判断它们可以互换。[S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1) [S59 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/README.md#L1) [S31 · mcp.rs:187](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/mcp.rs#L187)

## 编译结构、调用结构与部署结构要分开

**编译结构**是 Cargo 包之间的依赖。它回答改一个公共类型会影响哪些包。**调用结构**是一轮工作中函数和消息的先后关系。它回答用户等待在哪里。**部署结构**是进程和机器之间的关系。它回答哪里需要传输、身份校验、连接恢复。

例如，TUI → app-server 是协议语义上的边界，但进程内路径不必经过操作系统子进程和 JSON 字符串。共享客户端使用类型化请求通道；外部传输才做 JSON 序列化。[S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1)

再例如，`Environment` 同时容纳本地/远端实现的执行和文件系统接口。控制逻辑可以复用，进程真正运行的操作系统仍取决于所选环境。[S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689) [S21 · exec_command.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L154)

## 状态与信息的两张图

主控制流：

```mermaid
flowchart LR
    U["用户 / 上层应用"] --> C["TUI / exec / SDK"]
    C --> A["app-server"]
    A --> T["ThreadManager"]
    T --> S["Session / Turn"]
    S --> P["Step / Prompt"]
    P --> M["模型服务"]
    M --> R["响应流解析"]
    R --> K["工具路由与执行"]
    K --> S
    R --> A
    A --> C
```

持久信息流：

```mermaid
flowchart LR
    S["运行时事实"] --> H["模型上下文"]
    S --> E["客户端事件"]
    S --> L["LiveThread"]
    L --> TS["ThreadStore"]
    TS --> J["本地 JSONL 历史"]
    TS --> D["SQLite 元数据"]
    J --> RE["恢复 / 重放"]
    RE --> H
```

第二张图表示本地存储的一条实现路径，不能据此要求所有 `ThreadStore` 后端都生成 JSONL。[S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S44 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/README.md#L1)

## 这份仓库不能回答的内容

能确认的是公开客户端/执行框架如何调用模型服务，不能由此推断模型内部推理算法或训练实现。能确认 app-server 对外给出哪些接口，不能据此声称当前桌面 UI、自动化调度平台和远端托管控制面全部实现都在本仓库中。SDK 与云客户端的存在，也不意味着对应服务端已开源。

后续阅读遇到一个产品功能时，先确认它属于：公开 runtime、公开客户端适配、外部工具、还是不可见的服务/界面。这个判断会直接决定向下能追踪到哪里。
