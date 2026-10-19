# 06 · 权限、审批、沙箱与执行环境

## 四个问题分别由不同机制回答

| 机制 | 回答的问题 | 典型实现位置 |
|---|---|---|
| 工具策略/可见性 | 能不能把这个能力交给模型 | ToolPolicy、ToolExposure、spec_plan |
| 动作审批 | 这次具体动作是否获准 | approval requirement、人工/自动审查、审批缓存 |
| 沙箱与权限配置 | 获准动作实际能访问哪些资源 | PermissionProfile、SandboxManager、平台后端 |
| 执行环境 | 动作在哪个 OS/文件系统/进程服务执行 | Environment、ExecBackend、ExecutorFileSystem |

它们互相协作，无法相互替代。`approval_policy=never` 表示不请求交互审批，并不自动等于“没有沙箱”或“任何权限都被授予”。ToolOrchestrator 对 forbidden/skip/needs approval 分别处理，执行器再落实实际限制。[S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127) [S57 · manager.rs:88](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/sandboxing/src/manager.rs#L88) [S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689)

## Shell 与 patch 的共同编排点

ToolOrchestrator 接受一个 ToolRuntime、请求和 ToolCtx。其职责包括：

1. 从当前调用上下文和环境取得策略。
2. 判断是否跳过、禁止或需要审批。
3. 必要时调用审查/审批交互。
4. 选择初次沙箱策略，构造平台执行要求。
5. 执行一次尝试。
6. 遇到可识别的沙箱拒绝时，根据策略判断是否允许重试/提权。

这里的“允许重试”是条件性的。模块头的流程摘要不能被误读为任意失败都退出沙箱执行。对于远端能力不满足限制保持要求的情况，代码可以直接拒绝。[S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127)

## Environment 是真正值得复用的边界

Environment 持有：

- `exec_backend: Arc<dyn ExecBackend>`；
- `filesystem: Arc<dyn ExecutorFileSystem>`；
- HTTP 能力；
- 连接/readiness 信息；
- 可选的本地 runtime 路径与远端客户端。

这把“选择做什么”与“在哪执行”分开。同一条 core 工具链可以面对本地或远端环境，而无需让模型协议认识所有平台细节。[S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689)

工具 handler 应使用选定环境的 cwd 和文件访问接口。现代实现使用 PathUri 承载跨平台路径，延迟到执行边界再转换原生路径。一个 Windows 执行器的 drive path 不应被 Linux 宿主错误当成普通 POSIX 路径。[S21 · exec_command.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L154) [S57 · manager.rs:88](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/sandboxing/src/manager.rs#L88)

## 不同平台如何落地

| 平台 | 这版代码的主要实现线索 | 需要保留的细节 |
|---|---|---|
| macOS | Seatbelt / sandbox-exec 相关支持 | 具体文件/网络策略和受保护元数据路径 |
| Linux | Linux helper、seccomp、bubblewrap，与兼容的 legacy Landlock 路径 | 分裂文件系统策略是否可按旧模型等价表示；WSL 版本差异 |
| Windows | restricted token、elevated backend，以及 MXC 相关代码 | 不同后端能表达的读写根与 carveout 受限，不能一概而论 |

平台表是源码支持结构，不是保证每个功能默认开启或所有机器均可用。失败封闭与后端能力检查应保留在分析中，不能只写“用了沙箱所以安全”。[S89 · README.md:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/README.md#L23) [S57 · manager.rs:88](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/sandboxing/src/manager.rs#L88)

## 基础权限、turn grants 与 session grants

TurnContext 有 session 共享的 grants 和当前 turn 的 grants，后者会被后台 cell 保留，避免后续活跃 turn 替换它的来源权限。Step 在访问环境时把快照中的环境和 originating turn 的当前有效 grants 配对。[S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23)

因此某些权限具有实时性，但实时性有作用域。不能给所有工具一个全局“最新权限对象”，也不能把全部许可静态复制后永不检查。

建议用下面的说明卡评估权限代码：

```text
这个许可由谁授予？
属于哪个 thread / turn / environment？
允许的资源范围是什么？
是否能跨 turn 使用？
配置或身份发生变化后需要重新检查什么？
最终哪个执行器落实限制？
```

## 扩展调用应拿有限能力

共享工具契约的 `ToolEnvironment<'call>` 借用 `EnvironmentAccess`，注释明确要求访问能力来自当前 callback 已应用的 grants，借用寿命避免留到后续 callback 使用。它比把整个 Session 暴露给所有扩展更接近可维护的边界。[S78 · tool_call.rs:86](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_call.rs#L86)

注意“借用类型限制”是 Rust API 层的约束，不能自动视作独立进程隔离。可信 Rust 扩展、MCP 外部服务、动态宿主工具面对的信任边界不同。

## 网络不是仅有一个 allow/deny

仓库存在 network-proxy 和环境网络策略，它们与进程沙箱、允许域、代理和审批共同工作。工具可能通过宿主 API 客户端联网，也可能通过执行器内进程联网；两条路径的网络策略归属需要分别查看。[S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127) [S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689)

把“shell 网络禁用”推论为“整个 Codex 进程无法访问模型 API”会混淆层级。同理，MCP 服务的实际业务访问权限由服务和调用授权共同决定，不能仅从本地 shell sandbox 推断。

## 执行控制与观察控制

进程事件中，Exited 表示获得退出状态；Closed 表示所有输出流结束；Failed 可以表示远端连接导致会话无法继续。这些事件并非同义词。输出还有有界 replay 和 live fan-out，以便新消费者先补读再继续跟随。[S90 · process.rs:42](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/process.rs#L42)

这解释了为什么一个可靠执行器需要：

- 开始、读、写、等待、信号与关闭等不同操作；
- 进程身份和输出序列；
- 后台输出的容量限制；
- 取消与断连的明确结果；
- 关闭路径的资源回收。

这些不是附属日志功能，而是工具正确返回结果的一部分。

## 最重要的拆分约束

将来抽取执行模块时，应让模型工具 handler 只生成明确请求，让权限编排决定允许的执行方式，让 executor 落实操作系统限制。**不能通过移动文件，顺带绕开审批、来源绑定或平台检查。**

对外部副作用，保留“没有执行”“执行失败”“执行过一部分”“执行完成但回传失败”的区分，会比统一成一个字符串错误更有价值。补丁的 committed delta 就是一个现成示范。[S26 · lib.rs:278](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/src/lib.rs#L278)
