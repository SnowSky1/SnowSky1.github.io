# 05 · 工具分类与逐项阅读入口

## 先按执行位置分类

| 类别 | 执行所有者 | 示例 | 应追到哪里 |
|---|---|---|---|
| core 内建工具 | Codex runtime | exec_command、apply_patch、update_plan | core handler → runtime/状态 |
| Rust 扩展工具 | 被宿主安装的扩展 | skills、memory、goal、web、imagegen | ToolContributor → ToolExecutor |
| MCP 工具 | 具体 MCP server | 来自外部服务的命名空间工具 | McpHandler → PreparedMcpCall → server |
| dynamic tools | app-server 的客户端/宿主 | 应用声明的业务工具 | DynamicToolHandler → item/tool/call → 客户端结果 |
| 模型托管工具 | 提供商服务 | 受能力/模式控制的 web search 声明 | ToolSpec → API → 模型流中的结果 |
| Code Mode | cell 运行时 + 被调用工具宿主 | exec / wait 及嵌套工具调用 | CodeModeSession → delegate → 工具路由 |

同一种产品能力可能有不止一种实现，例如 web 搜索有 hosted declaration 与独立扩展工具路径。只看模型界面显示名称，不能确定实际执行位置。[S17 · spec_plan.rs:121](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L121) [S18 · tool_spec.rs:18](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_spec.rs#L18) [S28 · dynamic.rs:118](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/dynamic.rs#L118) [S31 · mcp.rs:187](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/mcp.rs#L187) [S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149) [S97 · tool.rs:54](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/web-search/src/tool.rs#L54)

## 核心工具入口清单

下面是按工具家族组织的源码导航。可用性以当前工具计划为准；这份清单不声称所有功能默认开启，也不把所有可动态发现的 MCP 工具列为内建工具。

| 工具/家族 | 主要职责 | 关键输入/状态 | 关键入口 |
|---|---|---|---|
| exec_command | 启动 shell 命令，必要时保留进程 | cmd、workdir、shell、tty、yield、权限 | `handlers/unified_exec/exec_command.rs` |
| write_stdin | 给已保留进程输入或取后续输出 | session_id/process_id、chars、等待与输出预算 | `handlers/unified_exec/write_stdin.rs` |
| apply_patch | 校验并执行文本补丁 | freeform patch、环境、目标文件 | `handlers/apply_patch.rs`、`apply-patch` |
| view_image | 读取选定环境中的图片并产生图像内容 | path、detail、environment_id | `handlers/view_image.rs` |
| update_plan | 把计划/步骤状态发成事件 | plan steps、解释 | `handlers/plan.rs` |
| request_user_input | 根线程向用户提问并接受回复 | questions、模式、call ID | `handlers/request_user_input.rs` |
| request_user_input_async | 支持异步提问交互 | 模型支持、根线程、异步响应 | 同名 handler |
| send_message_to_user_async | 异步用户消息 | feature/模型支持、根线程 | 同名 handler |
| request_permissions | 请求环境作用域内的附加权限 | 文件系统/网络权限及 scope | `handlers/request_permissions.rs` |
| list/read MCP resources | 列出、读取资源与资源模板 | server、URI、cursor | `handlers/mcp_resource` |
| tool_search | 搜索延迟加载的工具规范 | query、limit、当前目录 | `handlers/tool_search.rs` |
| V1 子智能体工具 | spawn/send_input/resume/wait/close | 子线程与状态 | `handlers/multi_agents` |
| V2 子智能体工具 | spawn/send_message/followup/wait/interrupt/list | agent 路径、mailbox、父子归属 | `handlers/multi_agents_v2` |
| new_context_window | 发出切换上下文窗口的请求 | token-budget 模式与线程状态 | 同名 handler |
| get_context_remaining | 查询窗口余量 | 当前配置/用量 | 同名 handler |
| clock / sleep 家族 | 时间信息和受控制的等待 | 模型能力、feature、配置 | `current_time.rs`、`sleep.rs` |
| wait_for_environment | 等待所选执行环境 | 延迟执行器及 readiness | 同名 handler |
| 插件发现/安装请求 | 展示可用插件并请求安装流程 | 已发现候选、客户端能力 | `list_available_plugins_to_install`、`request_plugin_install` |
| test_sync_tool | 特定模型测试用同步工具 | 显式 experimental_supported_tools | `test_sync.rs` |

注册条件和组合关系集中在 `spec_plan.rs`。它比单纯枚举 handlers 目录更接近“这一请求到底有哪些工具”的答案。[S73 · spec_plan.rs:1263](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L1263) [S74 · spec_plan.rs:1325](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L1325) [S75 · spec_plan.rs:1480](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L1480)

## exec_command：完整向下拆一遍

从 handler 开始可按九步阅读：

1. 确认 payload 是 function arguments。
2. 先解析 environment_id/workdir，选择本次环境。
3. 相对路径按该环境 cwd 解析，而不是宿主进程的当前目录。
4. 判断是否必须把路径转换为宿主原生路径；远端路径不应被错误套用宿主 OS 规则。
5. 解析其余参数，处理 shell/login/tty 与 feature。
6. 规范化权限，结合 turn 已授予权限、审批策略与规则。
7. 进入 UnifiedExecProcessManager，构造运行请求。
8. ToolOrchestrator 决定审批和沙箱，再由 runtime/执行器启动进程。
9. 将输出、exit code、耗时、截断和可继续使用的进程 ID 转成 ToolOutput。

关键代码：环境/路径解析 [S21 · exec_command.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L154)；请求创建和返回 [S85 · exec_command.rs:404](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L404)；进程管理责任 [S23 · mod.rs:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/unified_exec/mod.rs#L1)；统一审批 [S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127)。

`yield_time_ms` 是给模型返回一次观察的等待时长，**不等于进程最大运行时间**。它可以到期而进程仍继续运行。`timeout_ms` 的 completion-only 分支则是另一种语义。短命令可能直接给出退出码；长命令可以给出会话/进程 ID，让后续 write_stdin 继续观察。[S77 · unified_exec.rs:25](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec.rs#L25) [S85 · exec_command.rs:404](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L404)

## write_stdin：它不是启动第二条命令

write_stdin 的 session_id 对应 UnifiedExecProcessManager 中已有进程。输入 chars 可以为空，空输入主要用于等待/读取；非空输入传给原进程。后续调用也有取消、输出预算和审批错误路径。不能把“返回了句柄”当成“命令已经完成”。[S22 · write_stdin.rs:61](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/write_stdin.rs#L61)

这里有至少四类不同标识：Codex thread ID、turn ID、tool call ID 和执行进程 ID。排查后台终端问题时要保留这种区别。

## apply_patch：解析、权限与副作用三层

handler 先解析自定义补丁语法，确定 environment；再对该文件系统验证补丁；之后构造批准/执行请求，通过同一 ToolOrchestrator 完成动作。它还发布 patch begin/finish 和 diff 相关信息。[S25 · apply_patch.rs:302](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/apply_patch.rs#L302) [S84 · apply_patch.rs:525](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/apply_patch.rs#L525)

`apply-patch` 包中的 `ApplyPatchFailure` 包含已经提交的 `AppliedPatchDelta`。因此一次多文件修改在后面失败时，可能已有部分修改落盘。不能宣称它是跨文件原子事务；重试时应基于当前内容和已提交 delta 重新核实。[S26 · lib.rs:278](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/src/lib.rs#L278)

这条链是学习模块拆分的好样本：

```text
语法/文本变换库
  ← runtime 执行适配
  ← 权限与审批编排
  ← 模型工具 handler
  ← 工具计划与模型闭环
```

向上每层提高语义，向下每层落实约束。纯补丁解析库不应认识 UI 审批弹窗，UI 也不该自己重新实现补丁匹配。

## view_image：文件访问与模型模态交叉

handler 先确认模型支持图像输入，再解析路径、选择环境、检查文件元数据并在 sandbox context 下读取。读取后验证字节确实可以解析为图像，再按原图细节能力和预算策略处理。[S27 · view_image.rs:94](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/view_image.rs#L94)

所以它不是“把一个文件名发给模型”，也不是浏览器截图工具。图片编码、输入模态、原图/缩放策略、模型输出 token 控制是不同责任。

## update_plan、提问与权限请求

`update_plan` 只是带状态的计划展示工具；handler 发出 `EventMsg::PlanUpdate`。本版它在 Plan mode 中被拒绝，这说明“更新计划 checklist”与“让 agent 进入 Plan mode”是两个概念。[S63 · plan.rs:65](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/plan.rs#L65)

`request_user_input` 只允许根线程，按 available_modes 检查模式；Plan mode 中请求被标记为 blocking。回答可以进入保留的验证回答上下文，但工具成功与审批成功不是同义词。[S62 · request_user_input.rs:45](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/request_user_input.rs#L45)

`request_permissions` 先在选定环境解析与规范化权限，拒绝空权限请求，再交给 Session 的权限交互路径。它能请求什么以及审批如何响应，仍受上层配置/策略约束。[S88 · request_permissions.rs:47](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/request_permissions.rs#L47)

## tool_search、MCP 与 dynamic tools

tool_search 返回描述/规范；MCP handler 调用一个服务器；dynamic handler 请求宿主执行。这三类不能合成一个“插件调用”来理解。

MCP 的执行前流程尤其值得仔细看：按 advertised tool 的 server、工具名、connector 身份去当前 catalog 匹配，检查过滤与可见性，使用当前 schema/annotations/approval metadata，同时保留向模型公布的可调用名称，再构造 PreparedMcpCall。[S96 · tool_catalog.rs:537](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs#L537)

dynamic tool 则通过 request_dynamic_tool 建立 oneshot 等待，发出关联 call ID 的调用请求，接收客户端的内容项和 success 标识。它的超时、断连、取消和业务授权需要宿主与 runtime 协同。[S28 · dynamic.rs:118](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/dynamic.rs#L118) [S93 · common.rs:1828](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-protocol/src/protocol/common.rs#L1828)

## 扩展拥有的工具

| 扩展 | 提供的能力 | 重要限制/界面 |
|---|---|---|
| skills | 按来源列出与读取技能资源 | 不同 authority 使用不同 provider |
| memories | list/read/search/ad-hoc note 等 | 受 memory 开关、版本和 dedicated tools 配置影响 |
| goals | 创建/查询/更新目标相关状态 | 安装依赖持久状态能力，自动续跑有门控 |
| web-search | `web.run` 的独立工具实现 | 走 SearchClient/API，受提供商与搜索设置影响 |
| image-generation | imagegen 工具 | 区分生成与编辑 backend 调用 |
| Code Mode | `exec` / `wait` | 执行 cell 与宿主工具分发是两个阶段 |

这些具体公开实现可以读到，但它们不能证明当前桌面产品里同名工具的全部宿主能力与公开提交完全相同。[S46 · extensions.rs:50](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/extensions.rs#L50) [S50 · mod.rs:55](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/skills/src/tools/mod.rs#L55) [S83 · mod.rs:28](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/memories/src/tools/mod.rs#L28) [S54 · runtime.rs:436](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/runtime.rs#L436) [S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149) [S97 · tool.rs:54](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/web-search/src/tool.rs#L54) [S98 · tool.rs:119](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/image-generation/src/tool.rs#L119)

## 为任意工具做一张“八项说明卡”

建议以后读一个工具都记录：

1. 名称与 schema，以及哪些配置决定它被看见。
2. handler 与执行后端的位置。
3. 输入规范化和参数错误如何返回。
4. 所用状态的 scope、环境、身份和来源。
5. 审批/权限/沙箱在何处起作用。
6. 并发、取消、等待、超时和长期句柄语义。
7. 模型输出、UI 事件、日志和持久化分别是什么。
8. 副作用是否可重复、部分失败怎样报告。

一张卡填不完整时，继续沿调用链下钻；不要用函数名推测缺失行为。
