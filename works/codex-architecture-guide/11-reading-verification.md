# 11 · 阅读路线、证据链与验证方法

## 三层证据要分开

| 证据类型 | 本次做了什么 | 能支持什么 |
|---|---|---|
| 结构扫描 | 所有 Git 跟踪文件、Cargo 清单、本地普通依赖 | 目录、规模、包依赖、候选边界 |
| 实现阅读 | 核心路径的具体行区段和接口 | 当前实现的控制流、状态和失败语义 |
| 测试阅读 | 选读关键测试的安排与断言 | 上游期望保留的不变量 |

本次未编译整个仓库、未跑上游测试套件、未调用真实模型或执行跨平台沙箱实验。文档校验和 HTML 验证的通过不能替代这些运行验证。

## 实际阅读范围怎样复查

`study-reading-ledger.jsonl` 固定本报告阅读阶段的 118 条文件/行区间记录；`study-reading-coverage.json` 合并重复区间给出唯一行数。它们是从追加式 `reading-ledger.jsonl` 截取的本次快照，后续其他阅读不会改变本报告的覆盖数字。rg 搜索命中、清单扫描和构建网页时程序读取的文件不会被自动算作细读。

另外，`sources.json` 保存文档使用的 98 个源码锚点、预期行内容、源码摘录和整文件 SHA-256。原始研究过程校验每个锚点；公开候选版的 scripts/verify_sources.py 可复核整文件哈希和摘录，不允许只凭印象给出函数行号。

这些统计度量的是访问范围，**不是“理解百分比”**。一段代码被打印不等于完全验证了所有分支，细读区段也不代表整文件已审阅。

## 第一遍：从最小主链建立整体

建议依次打开：

1. CLI main，辨认入口分发。[S01 · main.rs:1031](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cli/src/main.rs#L1031)
2. app-server-client README，辨认产品接口路径。[S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1)
3. MessageProcessor 和 turn processor，辨认应用契约。[S03 · message_processor.rs:627](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/message_processor.rs#L627) [S04 · turn_processor.rs:661](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/request_processors/turn_processor.rs#L661)
4. ThreadManager、Session、TurnContext、StepContext，辨认状态寿命。[S05 · thread_manager.rs:252](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/thread_manager.rs#L252) [S06 · session.rs:57](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/session.rs#L57) [S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23)
5. RegularTask、run_turn、build_prompt 和采样函数，辨认 agent 闭环。[S09 · regular.rs:40](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tasks/regular.rs#L40) [S10 · turn.rs:164](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164) [S12 · turn.rs:1563](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L1563) [S13 · turn.rs:2515](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L2515)
6. Router、Registry、ToolExecutor、ToolOutput，辨认模型与能力边界。[S14 · router.rs:257](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/router.rs#L257) [S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101) [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)

这一遍不需要读所有 feature 分支。成功标准是能独立画出一条用户输入到工具结果返回模型的链，并指出每个异步边界。

## 第二遍：从三个工具向上抽象

选 `update_plan`、`exec_command`、`apply_patch`：

| 工具 | 为什么适合作样本 | 本次要理解的边界 |
|---|---|---|
| update_plan | 短小，主要发事件 | schema → handler → EventMsg → ToolOutput |
| exec_command | 有状态外部进程 | 环境、权限、审批、PTY、等待/取消 |
| apply_patch | 有结构化文本与文件副作用 | 解析、验证、权限、部分提交、diff |

读完每个工具后用第 5 章“八项说明卡”总结，再向上归纳哪些机制应共享、哪些必须留在具体工具里。[S63 · plan.rs:65](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/plan.rs#L65) [S21 · exec_command.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L154) [S25 · apply_patch.rs:302](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/apply_patch.rs#L302) [S26 · lib.rs:278](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/src/lib.rs#L278)

## 第三遍：按横向机制补齐

| 横向机制 | 起点 | 追踪问题 |
|---|---|---|
| 模型连接与身份 | ModelClientSession / ModelProvider | 什么状态可以复用，何时失效 |
| 上下文管理 | ContextManager / WorldState | 什么进模型，什么只做审查/恢复 |
| MCP | runtime → binding → prepared call | 展示快照与执行前当前策略怎样相接 |
| 存储 | LiveThread → ThreadStore → local | append/metadata/flush/replay 责任 |
| 扩展 | app-server thread_extensions | 谁安装，在哪个生命周期挂接 |
| 高级编排 | AgentControl / Goal / CodeModeSession | 输入接受、唤醒、预算、后台寿命 |

第四遍再根据自己的改造目标读边缘模块。语音/媒体、云客户端、平台隔离、认证供应商和全部 SDK 细节不必被迫塞到主链第一遍里。

## 关键证据 → 结论 → 实际阅读/设计路径

| 证据 | 得到的结论 | 接下来怎样使用 |
|---|---|---|
| app-server-client 的类型化通道说明 [S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1) | 产品协议与进程边界可以分离 | 客户端集成先复用应用契约 |
| TurnContext / StepContext [S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23) | 一轮工作可以有多次不同设置的采样 | 修改设置时检查采样边界 |
| step activation 测试断言 [S64 · step_activation_tests.rs:637](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_activation_tests.rs#L637) | 旧 step 与新 step 设置需要可区分 | 给重构保留相同不变量测试 |
| build_tool_router [S17 · spec_plan.rs:121](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/spec_plan.rs#L121) | 工具目录来自多源与政策合成 | 新工具先选择所属接入层 |
| ToolExecutor / ToolOutput [S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101) [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11) | 声明/执行绑定，结果对不同消费者适配 | 抽取工具契约，不传大 Session |
| registry 注册与冲突 [S30 · registry.rs:417](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L417) | 外部工具不能任意覆盖内建身份 | 扩展接入验证命名碰撞 |
| MCP 当前目录绑定 [S96 · tool_catalog.rs:537](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs#L537) | 模型展示身份与执行元数据有边界 | 刷新/身份变化时验证正确调用对象 |
| ApplyPatchFailure [S26 · lib.rs:278](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/src/lib.rs#L278) | 失败可能已有文件副作用 | 重试和 UI 不能伪装成全量回滚 |
| ThreadStore/LiveThread [S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S43 · live_thread.rs:220](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/live_thread.rs#L220) | 存储是运行时正式契约 | 新后端必须验证恢复与持久屏障 |
| SkillProvider authority [S49 · provider.rs:79](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/skills/src/provider.rs#L79) | 资源身份不能随意转换成本地路径 | 远端/插件资源经原来源访问 |
| Goal continue_if_idle [S54 · runtime.rs:436](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/src/runtime.rs#L436) | 自动工作需经过空闲门控 | 续跑与用户输入竞争需测试 |
| CodeModeSession [S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149) | 让出观察不等于取消执行 | 后台 cell 要保留来源并可关闭 |
| 全仓库依赖清单 | ext 中仍有 core 直接依赖 | 逐个抽取小能力契约 |

这张表把“看到了什么代码”与“因此采取什么设计/阅读动作”连起来，避免只列函数名。

## 可以复制的源码定位命令

从工作区执行：

```powershell
git -C .\codex-source rev-parse HEAD
rg -n 'start_or_steer_turn|start_turn_if_idle' .\codex-source\codex-rs\core\src
rg -n 'run_turn|try_run_sampling_request' .\codex-source\codex-rs\core\src\session\turn.rs
rg -n 'build_tool_router|add_core_tool_sources' .\codex-source\codex-rs\core\src\tools\spec_plan.rs
rg -n 'ToolExecutor|ToolOutput|ToolExposure' .\codex-source\codex-rs\tools\src
rg -n 'prepare_mcp_call|prepare_call_for_tool' .\codex-source\codex-rs
python scripts/verify_sources.py --source ../codex-source
```

这里均为只读定位/检查，不启动模型或修改源码。

## 如果后来要改代码，应该跑什么类型的测试

| 改动 | 合适的验证面 | 应重点验证 |
|---|---|---|
| 工具 schema/exposure | tools 与 spec-plan 相关单测/快照 | 实际可见 schema 和 handler 对应、名称冲突 |
| 工具调用编排 | core 的工具/Hook 集成测试 | 改写、拒绝、取消、输出和事件顺序 |
| Step/设置 | step_activation_tests 等 | 旧快照保持，新请求正确接收更新 |
| 模型传输 | 模拟 Responses 流的 core/api 测试 | 流提前关闭、重试、回退、调用/结果配对 |
| 执行器/沙箱 | 对应平台与本地/远端测试 | 路径、权限、超时、后台输出、断连 |
| ThreadStore | 本地/内存后端契约与恢复测试 | writer、append、metadata、flush、resume |
| MCP | catalog/刷新/调用相关测试 | 调用身份、当前 policy、服务器重启/身份变化 |
| app-server / SDK | 应用协议测试与 SDK 集成测试 | 初始化、请求关联、审批反向请求、完成状态 |

先按项目当前构建说明准备工具链，再执行真正涉及的测试。报告没有虚构一次未发生的 `cargo test` 通过结果。

## 本次已知限制

- 静态依赖图是 Cargo 清单普通本地依赖的 target 并集，未解析当前平台 cfg/feature，不能替代编译器的实际图。
- 细读聚焦关键路径和抽取边界，未审计全部平台实现、认证细节、媒体处理、云服务和所有测试。
- 上游更新后路径与行号会变化；应保留固定提交或重建锚点，不应把本报告当成永不变化的主分支说明。
- Mermaid 图给出可编辑文本；离线网页中的这些代码块保留为源码，不依赖 CDN 自动渲染。总体结构另有可直接查看的 SVG。
- 公开 runtime 的功能不等于当前桌面产品完整实现，本机安装版本也没有被当作这份源码版本。

## 面向不同目标的下一步

| 目标 | 最短有效阅读链 |
|---|---|
| 接入自己的业务工具 | 第 4、5、8 章 → dynamic/MCP/extension 三选一 |
| 做自己的客户端 | 第 1、2 章 → app-server protocol → SDK/事件与审批 |
| 替换模型供应商 | 第 3 章 → ModelProvider → ModelClient/API → 能力与身份 |
| 支持远端执行 | 第 6 章 → Environment → exec-server → 路径/权限/恢复 |
| 修改 agent 循环 | 第 2、3、4、7 章 → Step/历史/取消不变量 |
| 深度 fork 架构 | 第 10 章 → 依赖浏览器 → 一次只抽一个边界 |

“读懂”的检验方式是能解释输入、状态、权限、副作用和结果，而不只是记住目录名。
