# Codex 源码架构手册：向上理解系统，向下理解工具

这份手册的核心结论是：**先把 Codex 看成一个管理会话、上下文、模型请求和受控副作用的运行时，再用工具调用的完整生命周期验证每一条架构边界。** 最适合这份源码的阅读与拆分方式是“职责域 × 状态寿命 × 协议边界”，然后用一条真实调用链把这些视图串起来。

这里的“拆分”有两层含义：一层是为了读懂代码而建立认知模型；另一层是评估将来怎样抽取接口、模块或独立包。本文给出后一层的具体方案，但没有修改 Codex 源码。

## 版本、范围与证据

| 项目 | 本次基线 |
|---|---|
| 官方仓库 | `openai/codex` |
| 固定提交 | `8c0f7011674145da7e10627769fb221c74fbf7a0` |
| 提交时间 | 2026-10-11 06:08:41 UTC，即香港时间 14:08:41 |
| 提交标题 | `Add connection-bound reply handles for app-server requests (#53049)` |
| 分析日期 | 2026-10-11，Asia/Hong_Kong |
| Git 跟踪文件 | 9,136 |
| workspace 明列成员 | 155 |
| 含 `[package]` 的 Cargo 清单 | 161，包括成员清单以外的嵌套/辅助包 |
| Rust 文件 | 5,250 |
| Rust 物理行 | 2,049,142，包含测试、注释和空行，不是生产逻辑行数 |
| 细读台账 | 91 个文件、12,779 行去重区段；不是全文件审阅率 |
| 文档源码锚点 | 98 个，另有全部 161 个 Cargo 包清单 |

全仓库进行了文件、清单和本地依赖扫描。核心启动、会话、请求、工具、权限、存储和扩展路径进行了源码区段阅读；准确范围见 [本报告固定阅读记录](evidence/study-reading-coverage.json)。本报告**没有逐行审阅 205 万行源码**，也没有运行全部 Rust 测试。运行时行为的论断来自实现与选读测试；测试被阅读不等于测试已在本机运行。

`openai/codex` 中的公开代码能解释 CLI、TUI、app-server、SDK、核心运行时和许多执行能力。模型权重、模型服务内部、云端控制面内部，以及当前桌面客户端完整前端实现不在本次源码证据范围内。桌面工具名不能自动等同于这个提交里的内建工具。

官方文档用于核对产品边界；具体实现优先以这个提交为准。已核对的官方页面地址记在 [外部来源记录](evidence/official-sources.json)。

## 先抓住九个事实

1. **客户端正在收敛到 app-server 契约。** 这版 TUI、exec 通过共享客户端使用 app-server；进程内使用类型化通道，外部可使用 JSON-RPC 传输。不能只套用旧版“所有 UI 直接驱动 core”的图。[S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1)
2. **Thread、运行中的 Session、Turn、Step 不是同一个生命周期。** Thread 是可持久化身份；Session 是已加载运行实例；Turn 是一轮工作；Step 是一次模型采样所捕获的状态。[S05 · thread_manager.rs:252](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/thread_manager.rs#L252) [S06 · session.rs:57](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/session.rs#L57) [S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23)
3. **模型生成工具调用，宿主负责解释和执行。** `ToolRouter` 解析返回项，`ToolRegistry` 路由运行时，工具结果再进入模型历史。[S14 · router.rs:257](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L257) [S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)
4. **工具定义、注册、可见性、执行权限是四件事。** 有 handler 不表示模型能看到；模型能看到也不表示当前调用能通过审批和沙箱。[S17 · spec_plan.rs:121](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L121) [S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101) [S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127) [S76 · tool_executor.rs:49](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L49)
5. **快照和实时状态有明确交界。** Step 保存当时的模型设置、环境、工具表；MCP 实际执行前仍会刷新当前运行时、捕获本次执行绑定。不能概括为“全部冻结”或“全部读最新”。[S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23) [S81 · mcp_runtime.rs:49](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mcp_runtime.rs#L49) [S32 · runtime.rs:542](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/runtime.rs#L542)
6. **模型历史、客户端事件、持久化日志、SQLite 元数据相互关联，但不相同。** 因而“界面上看到”“恢复时重放”“下次发给模型”需要分别研究。[S36 · history.rs:91](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history.rs#L91) [S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S43 · live_thread.rs:220](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/live_thread.rs#L220) [S69 · protocol.rs:1446](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/src/protocol.rs#L1446)
7. **执行环境是独立边界。** `Environment` 组合进程执行、文件系统和 HTTP 能力；本地与远端通过这层分离。[S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689) [S59 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/README.md#L1)
8. **扩展化正在进行中。** `codex-tools` 已有共享工具契约，`extension-api` 有生命周期贡献接口，但若干 `ext/*` 仍依赖 core。源码自己的工具迁移说明也强调逐步抽取。[S65 · README.md:19](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/README.md#L19) [S47 · registry.rs:20](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/registry.rs#L20)
9. **持久性不等于外部副作用的事务性。** `apply_patch` 失败可以携带已经提交的部分修改；模型请求重试和进程输出重放也不能据此宣称整个任务“恰好执行一次”。[S26 · lib.rs:278](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/src/lib.rs#L278) [S90 · process.rs:42](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/process.rs#L42)

## 总体结构

![Codex 运行时与能力边界](assets/system-map.svg)

图是对已读代码的综合解释。箭头表达主要控制或数据关系，**不是自动生成的函数调用图**，也不表示每一项都是独立进程。

## 两个方向怎么读

**向上抽象：** 从“命令怎样运行”出发，逐步理解“一个执行能力”“一套工具协议”“模型与工具闭环”“有状态工作运行时”“面向用户的产品界面”。每上升一层，都问：这一层替上层隐藏了什么复杂性，又保留了什么契约？

**向下拆解：** 从用户输入出发，逐层追踪客户端、app-server、ThreadManager、Session、RegularTask、StepContext、模型流、ToolRouter、handler、审批/执行环境，最后观察结果如何回到历史和用户。每下降一层，都问：谁拥有状态、哪个 ID 关联请求、哪里等待、哪里取消、哪里出现副作用？

两条路线在 `ToolExecutor` 与 `StepContext` 附近相遇。前者说明能力怎样被执行，后者说明这次调用为什么使用这一份配置。[S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23)

## 按问题阅读

| 你要解决的问题 | 对应章节 |
|---|---|
| 整个系统有哪些边界，仓库目录如何对应 | [01：系统边界与分层](01-system-map.md) |
| 用户输入怎样变成一轮 agent 工作 | [02：入口、协议与会话](02-runtime.md) |
| 模型实际收到什么，为什么需要上下文管理 | [03：上下文与模型传输](03-context-model.md) |
| 模型输出怎样变成可执行工具 | [04：工具系统与调用链](04-tool-system.md) |
| 每种工具到底做什么，应该读哪个实现 | [05：工具分类与逐项入口](05-tool-catalog.md) |
| 审批、规则、沙箱、本地/远端执行如何协作 | [06：权限与执行环境](06-permissions-environments.md) |
| 会话怎样保存、恢复、压缩、分叉 | [07：存储与恢复](07-storage.md) |
| Skill、MCP、插件、扩展、Hooks 如何区分 | [08：扩展体系](08-extensions.md) |
| 子智能体、Goal、Code Mode 如何运行 | [09：高级编排](09-orchestration.md) |
| 怎样拆得最合理，先抽哪条边界 | [10：拆分方案与演进顺序](10-decomposition.md) |
| 怎样继续读源码、验证理解、定位问题 | [11：阅读路线与验证方法](11-reading-verification.md) |
| 全部 161 个 Rust 包是什么，谁依赖谁 | [12：完整包索引](12-crate-index.md) |

也可以直接打开离线 [阅读器](index.html)、[双向依赖浏览器](dependencies.html) 和 [带行号的源码摘录](sources.html)。网页没有 CDN 或远程脚本依赖。

## 本次交付怎样复查

在本手册所在目录的上一级工作区运行：

```sh
python scripts/verify_sources.py --source ../codex-source
python scripts/build_public.py
```

第三个命令需要本机 Python 的 `markdown_it`，本次环境已具备。它检查固定提交、源码行上的预期标识、文件 SHA-256、文档本地链接、仓库是否干净，并重建离线阅读器。第一条只扫描静态文件与清单，不进行编译或调用模型。

`evidence/` 中保存版本、全仓库清单、依赖图、阅读区段、源码摘录和校验结果。分析建议与源码事实在第 10 章明确分开。
