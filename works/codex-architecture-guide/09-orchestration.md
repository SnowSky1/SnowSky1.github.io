# 09 · 子智能体、Goal、Code Mode 与其他编排

## 单 agent 主循环是共同基础

无论普通用户对话、自动续跑还是子 agent，理解的起点仍是“线程 → turn → step → 模型 → 工具 → 结果”。高级编排在这条闭环上增加身份、输入来源、资源预算、等待和生命周期规则。它不意味着每种功能有一套完全不同的模型循环。[S09 · regular.rs:40](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/regular.rs#L40) [S10 · turn.rs:164](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164) [S53 · api.rs:34](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/agent/api.rs#L34) [S54 · runtime.rs:436](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/runtime.rs#L436)

## 子智能体的控制面

`AgentControl` 以一个 agent tree 为范围，提供 identity、resolve、spawn、send、mailbox、watch、load child、interrupt、list、turn admission、usage accounting、finish notification 等接口。实现负责成员、加载、投递和共享资源；这些 Rust traits 本身不是网络 wire protocol。[S53 · api.rs:34](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/agent/api.rs#L34)

这比“调用模型 API 时多传一个 role”更完整。一个子 agent 需要：

- 可确定的父子身份和 source；
- 初始输入与配置/历史继承策略；
- 自己的运行和输出；
- 预算、并发和关闭管理；
- 消息的接受、唤醒、完成与等待机制。

把模型角色描述与运行时 agent 身份分开，才能理解为什么“换角色提示词”不等同于启动受管的子 agent。

## V1 与 V2 不应混画

core 工具注册保留两套多 agent 路径：

| 路线 | 代表操作 | 注意点 |
|---|---|---|
| V1 | spawn、send_input、resume、wait、close | 按 thread 句柄与状态操作的兼容路径 |
| V2 | spawn、send_message、followup_task、wait、interrupt、list | agent tree、命名路径/消息、归属和配置共同作用 |

是否暴露某个操作还受 multi-agent config、模型和工具模式控制。例如 direct message 和 wait 可分别被配置。[S75 · spec_plan.rs:1480](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L1480)

`ext/agent::AgentRunner` 另有面向已解析 agent invocation 的 legacy fork runner。它不能被当成整个多 agent 控制系统的唯一入口。[S91 · lib.rs:16](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/agent/src/lib.rs#L16)

## 接受消息、启动工作、完成工作

AgentControl 的契约明确区分：发送成功表示 accepted，不表示 read。queue-only 不主动开启工作；follow-up 与根目标有额外约束。完成报告也有自身投递语义，不应假设所有消息天然持久、恰好投递一次。[S53 · api.rs:34](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/agent/api.rs#L34)

建议排查多 agent 系统时记录：

```text
source thread / parent / agent path
    → 解析目标
    → 接受输入
    → 是否启动或唤醒 turn
    → work admission / budget
    → 模型与工具闭环
    → 终态和报告
    → wait 观察的版本/状态
```

模型自行决定把任务分给谁，与 runtime 允许建立哪些子任务，是不同层。

## Goal：目标状态驱动的续跑

Goal runtime 从持久状态读目标，在 enabled/tools available、没有 continuation deferral、线程可获取、目标 active 等条件下尝试续跑；它通过 `start_turn_if_idle` 注入 continuation item。读取目标和启动之间持有状态许可，避免外部 set/clear 在关键窗口插入。[S54 · runtime.rs:436](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/runtime.rs#L436)

因此它是一种受门控的跨 turn 控制机制，不能简单写成：

```python
# 概念反例：这不是源码实现
while True:
    ask_model("继续")
```

目标与 turn 不是同一个状态对象：一个目标可以横跨多轮，某一轮结束后才有机会判断是否需要继续。错误和额度限制也会触发停止自动续跑的路径，避免失败热循环。[S92 · extension.rs:423](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/extension.rs#L423)

Goal、Plan 和 queue 各解决不同问题：Goal 保存完成目标及持续工作状态；Plan 描述工作步骤；queue 保存待处理输入。不能用一个列表代替全部生命周期。

## Code Mode：先运行程序，再回调工具

Code Mode 提供 thread 所有的持久 code session。同 session 内 cell 可共享值，不同 session 必须隔离。会话有 execute、wait、terminate、shutdown；provider 可以在本地进程或远端创建 session。[S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149)

关键的 delegate 提供 nested tool invocation 和通知。这使得程序内部可以组合多个工具，而实际工具调用仍需要回到宿主路由和相应权限机制，不能把 Code Mode 当成无约束的第二套 shell。[S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149) [S56 · mod.rs:76](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/code_mode/mod.rs#L76)

```mermaid
sequenceDiagram
    participant M as 模型
    participant H as CodeModeService
    participant V as Cell runtime
    participant D as Delegate / Broker
    participant T as 宿主工具系统
    M->>H: exec(code)
    H->>V: execute + step delegate
    V->>D: invoke_tool
    D->>T: 路由嵌套工具
    T-->>V: 结构化结果
    V-->>H: 输出 / 让出观察 / 完成
    H-->>M: cell 状态与结果
    M->>H: wait(cell)
```

图省略 transport 和错误分支，表示已读接口的主方向。

## 前台让出不等于取消 cell

CodeModeSession 的 execute/wait 可在 preempt 信号到来时让出 observation，但 cell 继续运行。Service 在执行时为 cell delegate 保留 StepContext。这正是为什么状态寿命分析要覆盖 call/cell，而不能只划分 session 和 turn。[S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149) [S56 · mod.rs:76](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/code_mode/mod.rs#L76)

Code Mode 的 `exec` 与 shell 的 `exec_command` 是不同工具。前者解释程序化工具组合，后者启动操作系统命令；二者可以形成嵌套关系，但生命周期和错误处理不同。

## Review、compaction、realtime 与后台任务

普通任务、review、compact、用户 shell 命令和恢复/挂起动作有各自 task/operation 路径。实时语音相关代码也单独管理会话、音频/文本流和历史整合。对这些功能，本次以入口与关键接口定位为主，没有逐行审计语音编码、网络 relay 和全部特性组合。[S68 · protocol.rs:650](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/src/protocol.rs#L650) [S72 · handlers.rs:560](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/handlers.rs#L560) [S66 · handlers.rs:290](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/handlers.rs#L290)

这个覆盖边界应保留在最终理解里：已经建立完整系统地图，并不意味着每一个平台后端和媒体子系统都已做动态验证。

## 编排层最适合怎样抽取

本报告建议把 agent tree、Goal、queue 和 Code Mode 当作可独立讨论的领域，而不是统称“多任务管理”：

| 领域 | 关键状态 | 关键不变量 |
|---|---|---|
| agent tree | 父子身份、邮箱、活跃数量、共享预算 | 投递归属与资源管理 |
| Goal | 目标生命周期、预算/进度、续跑门控 | 空闲启动、错误停止、用户修改不被覆盖 |
| queue | 顺序与消费状态 | 不丢失、不误唤醒、正确处理新输入 |
| Code Mode | session、cell、delegate 和结果 | 值隔离、来源权限、让出与取消区别 |

它们可以复用 turn admission 等小接口，但不宜共享一个无限增大的全局 mutable state。
