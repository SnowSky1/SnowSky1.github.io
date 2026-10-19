# 02 · 入口、协议与会话生命周期

## 第一站：入口如何选择产品形态

`cli/src/main.rs` 的 `main` 先做构建信息初始化和 `arg0` 分发，再进入 `cli_main`。命令行解析后根据子命令选择 TUI、exec、app-server、sandbox、登录、插件、云任务等路径。因此它是“总分发入口”，并不承载模型/工具主循环。[S01 · main.rs:1031](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cli/src/main.rs#L1031)

要研究非交互任务，继续到 `exec/src/lib.rs`；要研究交互终端，继续到 `tui/src/lib.rs` 及 app-server 连接层；要研究外部产品集成，继续到 `app-server` 和协议包。共同点是 conversational CLI 路径使用 `app-server-client`，而不是每种 UI 自己复制一套 session 生命周期。[S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1)

## SDK 不能一概而论

| 路线 | 在这个提交中的实现 | 阅读意义 |
|---|---|---|
| TypeScript SDK | `CodexExec.run` 启动 `codex exec --experimental-json`，传入参数、读流式行 | 研究 SDK 如何包装命令、取消子进程和解析输出 |
| Python SDK | `CodexClient` 是 stdio 上的类型化 JSON-RPC 客户端，启动 `codex app-server --listen stdio://` | 研究长期客户端、请求关联、订阅与审批 |
| Rust TUI / exec | 共用 app-server 客户端；具备进程内语义适配 | 研究减少重复启动、生命周期管理和事件消费 |

这是具体版本的实现差异，不能把“Codex SDK”画成一个永远相同的传输节点。[S60 · exec.ts:94](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/sdk/typescript/src/exec.ts#L94) [S61 · client.py:214](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/sdk/python/src/openai_codex/client.py#L214) [S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1)

## 四种不同的消息对象

| 类型 | 所处边界 | 作用 |
|---|---|---|
| `ClientRequest` / `ServerNotification` / `ServerRequest` | 应用客户端 ↔ app-server | 对外产品契约 |
| `Op` / `Submission` / `Event` / `EventMsg` | 运行时命令和事件 | 提交工作、批准动作、通知状态 |
| `ResponseItem` / `ResponseEvent` | 模型 API 与上下文 | 文本、工具调用、工具结果和流式增量 |
| exec-server / MCP 消息 | 执行器或外部工具协议 | 具体能力的请求和结果 |

它们不是同一个枚举换几次名字。一个模型消息可能被转成可展示 item、多个增量通知和一个持久化项；一个审批请求则需要反向从服务端请求客户端响应。[S03 · message_processor.rs:627](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/message_processor.rs#L627) [S68 · protocol.rs:650](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/src/protocol.rs#L650) [S69 · protocol.rs:1446](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/src/protocol.rs#L1446) [S70 · models.rs:1027](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/src/models.rs#L1027) [S93 · common.rs:1828](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-protocol/src/protocol/common.rs#L1828)

## thread/start：建立可工作的线程

app-server 的 `MessageProcessor` 先把外部 JSON 请求反序列化为类型化请求；进程内接口跳过 JSON 反序列化，但调用相同的处理语义。`ThreadStart` 路由给 thread processor，后者解析配置/环境/工具等，调用 `ThreadManager::start_thread`。[S03 · message_processor.rs:627](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/message_processor.rs#L627) [S05 · thread_manager.rs:252](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/thread_manager.rs#L252)

ThreadManager 负责管理已加载线程与共享服务。`StartThreadOptions` 包含配置、初始历史、来源、环境、动态工具、扩展数据等。创建线程不能只理解为 `new Vec<Message>`，因为它还需要建立身份、运行服务、持久化句柄、输入/事件通道和生命周期回调。[S05 · thread_manager.rs:252](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/thread_manager.rs#L252) [S67 · mod.rs:415](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L415)

对外的 `CodexThread` 是持有 Session 和 I/O 的操作句柄；内部的 Session 则维护活跃 turn、输入队列、上下文状态、MCP/代码执行服务和运行配置。读源码时，把“线程身份”与“已加载 session 实例”分开，才能理解冷恢复、卸载与后台工作。[S06 · session.rs:57](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/session.rs#L57)

## turn/start：输入怎样进入主循环

在当前实现中，turn processor 最终调用 `start_or_steer_turn`，并检查返回的是 `Started` 还是 `Steered`。因此请求名叫 `turn/start`，也不能据此直接推断它一定创建全新的 turn；它可能把输入注入活跃工作。[S04 · turn_processor.rs:661](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/request_processors/turn_processor.rs#L661)

主要路径：

```text
MessageProcessor.handle_client_request
  → TurnProcessor.turn_start
  → CodexThread.start_or_steer_turn
  → SessionIo / Submission(Op::TurnInput)
  → session/handlers::submission_loop
  → turn_input::handle
  → start / steer / admission decision
  → Session.start_task(RegularTask)
  → RegularTask.run
  → run_turn
  → run_sampling_request
  → try_run_sampling_request
```

这是一条经入口、调用点和被调用实现共同确认的主链；错误分支、review/compact/recovery 任务有自己的路径。[S04 · turn_processor.rs:661](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/request_processors/turn_processor.rs#L661) [S72 · handlers.rs:560](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/handlers.rs#L560) [S09 · regular.rs:40](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/regular.rs#L40) [S10 · turn.rs:164](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164)

`RegularTask` 会先发布 turn 开始事件、执行阶段性扩展准备、消费可用的连接预热，然后调用 `run_turn`。它还处理结束边界附近新到达的待处理输入，避免把“模型这次响应结束”误当成“一轮所有工作已结束”。[S09 · regular.rs:40](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/regular.rs#L40)

## 生命周期的精细拆分

| 寿命 | 代表状态 | 为什么不能混放 |
|---|---|---|
| 宿主/进程 | 配置服务、ThreadManager、共享连接/缓存、扩展注册 | 被多个线程使用，不能按每个工具重新初始化 |
| 持久 Thread | thread ID、历史、名称、来源、Goal 等可恢复信息 | 需要跨加载实例存在 |
| 已加载 Session | 输入队列、活跃任务、运行服务、session grants | 卸载/关闭后需要回收资源 |
| Turn | turn ID、取消范围、最终输出 schema、turn grants | 不能泄漏给后续 turn |
| Step | 本次模型设置、工具路由、环境、MCP 目录快照 | 中途设置更新应在正确采样边界生效 |
| Tool call / Process / Cell | call ID、审批上下文、执行绑定、进程/代码 cell 句柄 | 可能跨等待甚至跨前台 turn 存活，必须保留来源 |

`TurnContext` 同时有初始设置与 `next_step_settings`；`StepContext` 则持有捕获的不可变版本。测试明确验证：更新期间已捕获的 step 保持原模型，后续 step 才看到新模型和推理设置。[S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23) [S64 · step_activation_tests.rs:637](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_activation_tests.rs#L637)

## 继续、排队、打断不是一个操作

Steer 的目的是把新信息送进当前工作；queue 的目的是让内容等待合适的处理时机；interrupt 的目的是取消当前工作。它们对活跃 turn、待处理输入、工具执行和后续自动续跑的影响不同。源码为 `TurnInput`、`RecoverTurn`、`SuspendTurnAndShutdown`、审批响应等分别建模。[S72 · handlers.rs:560](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/handlers.rs#L560)

子智能体消息也区分接受、排队和唤醒。`AgentControl::send` 的成功只表示输入被接受，不表示模型已经阅读或工作已经完成。[S53 · api.rs:34](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/agent/api.rs#L34)

## 关闭为什么是一条正式路径

Session 关闭会停止接收、处理预热、关闭 realtime、取消活跃任务、关闭 Hooks、结束 unified exec 进程、停止 code-mode、MCP 预热/运行时，并发出生命周期通知。只取消一个 Rust future 不足以证明所有子资源都被回收。[S66 · handlers.rs:290](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/handlers.rs#L290)

跨 app-server 连接还要区分请求 ID 与连接身份：`ConnectionRequestId` 同时包含 `connection_id` 和 `request_id`。这使得不同客户端相同数字的请求 ID 可以被正确区分。请求、线程、turn、工具调用和进程各自的 ID 应被保留，不能合并为一个“task id”。[S71 · outgoing_message.rs:56](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/outgoing_message.rs#L56)

## 排查一轮工作卡在哪里

| 用户可见症状 | 优先检查的层 |
|---|---|
| 创建会话就失败 | 配置、环境、required MCP、ThreadManager 初始化 |
| 请求返回了 ID 但没有文本 | turn 是否只被接纳、事件订阅是否建立、模型请求是否开始 |
| 文本停了但工具还在工作 | 工具 future、PTY/process 或 Code Mode cell 生命周期 |
| 用户已回答但工作没继续 | server request 与 reply 的关联、取消/断连状态 |
| 重启后 thread 存在但上下文不同 | 持久日志、恢复重建、压缩/回滚标记 |
| 一个设置更新影响了旧调用 | Step/Turn/Session 状态读取边界 |

这个表是基于上述调用链的定位建议，不是已经复现的缺陷清单。
