# 10 · 最适合的拆分方法与演进顺序

## 结论先给出

**最适合这版 Codex 的拆分方式是：以职责域为骨架，以状态寿命划分所有权，以现有协议/trait 作为边界，用一条端到端执行链验证每次拆分。**

这是本报告的工程建议，建立在前面章节的源码事实之上；并非声称上游已采用全部建议。它适合“读懂全局”和“为将来改造寻找边界”这两个目标。

“向上拆”在这里实际上是逐层抽象：把零散实现归纳为更大的责任。“向下拆”则是逐层分解：把用户工作细化到可执行操作、状态、错误与资源。两个方向应反复往返。

## 为什么不单独采用其他方法

| 方法 | 优点 | 对这个仓库的局限 | 建议用途 |
|---|---|---|---|
| 按文件夹逐个读 | 容易启动 | 同一生命周期跨多个包；单个目录又含多种职责 | 找入口和补覆盖 |
| 按 Cargo 依赖拓扑读 | 看清复用和影响面 | 不包含动态分发、事件回流和寿命 | 检验依赖方向 |
| 只按传统分层 | 图很清楚 | core/扩展/环境现有依赖并非完美层级 | 说明理想边界 |
| 只按用户功能切 | 接近产品 | 功能横跨上下文、工具、权限、存储，容易重复机制 | 做纵向场景追踪 |
| 只追调用栈 | 细节可靠 | 异步、channel、回调、后台 cell 会打断普通调用栈 | 验证主链与失败分支 |
| 先拆成微服务 | 部署边界明显 | 引入序列化、分布式状态和一致性问题，缺乏本次目标依据 | 暂不作为默认起点 |
| 职责 × 寿命 × 契约 | 同时解释结构、状态与运行 | 需要多张小图和交叉验证 | 本次主方法 |

选择依据来自三个观察：Session/Turn/Step 已分层；工具通用契约正在抽取；ThreadStore/Environment/Contributor 等已有可利用的接口，而 core 耦合仍然明显。[S06 · session.rs:57](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/session.rs#L57) [S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23) [S65 · README.md:19](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/README.md#L19) [S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689)

## 向上抽象的六级

以 `exec_command` 为例：

| 级别 | 这一层是什么 | 输入/输出 | 向上隐藏了什么 |
|---|---|---|---|
| U0：操作系统机制 | 子进程、管道/PTY、信号、退出状态 | argv、env、bytes、exit | OS 差异 |
| U1：执行能力 | ExecBackend / Environment / 进程句柄 | 启动、读写、等待、终止 | 本地或远端、输出流 |
| U2：受控工具动作 | handler + runtime + orchestrator | 结构化命令请求、权限、ToolOutput | 参数、审批、沙箱、超时 |
| U3：模型工具协议 | ToolSpec / Router / Registry | 调用意图、call ID、结果项 | 工具实现差异 |
| U4：agent 工作闭环 | Turn / Step / model loop | 用户输入、上下文、工具反馈 | 多次采样与中断/继续 |
| U5：产品与工作流 | TUI / exec / app-server client | 任务、事件、审批、工件 | runtime 细节 |

U0/U1 的证据在执行器/进程接口，U2/U3 在工具层，U4 在会话采样，U5 在客户端。不要让某一级同时拥有其上下两层的全部状态。[S90 · process.rs:42](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/process.rs#L42) [S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689) [S24 · orchestrator.rs:127](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/orchestrator.rs#L127) [S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101) [S10 · turn.rs:164](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164) [S02 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/README.md#L1)

向上读完后，应该能解释：为什么启动一个 shell 进程最终需要 thread、turn、call ID、权限和历史，以及用户看到的哪些状态来自哪一层。

## 向下分解的九步

对任何用户需求，按这个顺序建立追踪表：

1. **工作目标**：用户期待的可观察结果是什么？
2. **产品入口**：哪个客户端、哪个请求/动作？
3. **应用契约**：响应表示接纳还是完成，事件怎样订阅？
4. **运行状态**：创建、恢复、注入、排队还是打断？
5. **模型准备**：本次 Step 的指令、历史、工具、环境是什么？
6. **能力路由**：内建、扩展、MCP、dynamic、hosted，属于哪类？
7. **执行控制**：审批、权限、环境、并发和取消在哪里？
8. **实际副作用**：文件、进程、远端业务数据或纯状态变化？
9. **结果闭合**：模型、用户、日志、持久化怎样分别获得结果？

只追到第 8 步还不算完整。一个工具执行成功而模型/客户端没收到结果，表现可能仍是任务失败；这对恢复和重试设计很重要。

## 九个建议责任模块

下面是**建议的逻辑边界**，不是本次创建的新 crate 名称：

| 建议模块 | 应拥有 | 对外给出 | 应避免依赖 |
|---|---|---|---|
| 客户端适配 | 展示、输入、用户交互 | 应用请求/事件消费 | Session 内部字段 |
| 应用会话服务 | RPC 路由、连接、订阅、线程操作 | thread/turn API | 具体 shell/patch 算法 |
| 运行内核 | turn admission、调度、取消、闭环推进 | 小范围工作控制接口 | 各产品 UI 细节 |
| 上下文服务 | 历史窗口、world state、正规化、压缩策略 | 不可变模型请求输入/检查点 | 外部工具的业务操作 |
| 模型通道 | provider、请求/流、连接/路由、重试 | 规范化模型事件 | 工具具体副作用 |
| 能力计划与调用 | 目录、schema、exposure、路由、调用生命周期 | 工具计划和类型化结果 | 任意直接读取所有 Session 状态 |
| 执行与权限 | 明确动作、审批、环境资源访问、进程 | 受控文件/进程/网络能力 | prompt/会话摘要算法 |
| 历史存储 | canonical append、metadata、writer/flush/replay | ThreadStore/LiveThread | UI 和模型选择策略 |
| 功能扩展 | goal、memory、skills、agents 等领域状态 | Contributor/小能力接口 | 大而全的可变内核对象 |

这些边界应先在模块/trait 层证明可用，再决定是否值得独立 crate、动态组件或进程。一个 trait 不必立即对应一个微服务。

## 五条最值得优先利用的既有接口

1. **ThreadStore / LiveThread**：存储与运行内核已明确分开，适合研究后端替换与恢复契约。[S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S43 · live_thread.rs:220](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/live_thread.rs#L220)
2. **Environment / ExecBackend / ExecutorFileSystem**：把执行位置与工具意图分开，适合本地/远端复用。[S58 · environment.rs:689](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/src/environment.rs#L689)
3. **ToolExecutor / ToolOutput**：把工具规范和执行绑定，把不同消费者的结果表示分开。[S19 · tool_executor.rs:101](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_executor.rs#L101) [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)
4. **ExtensionRegistry / Contributors**：把功能安装与生命周期挂接集中，避免横向散落逻辑。[S47 · registry.rs:20](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/registry.rs#L20) [S82 · contributors.rs:347](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/contributors.rs#L347)
5. **ModelProvider / ModelClientSession**：把身份/能力/路由与 turn 请求寿命结合，适合更换提供商但保持上层循环。[S40 · provider.rs:108](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/model-provider/src/provider.rs#L108) [S79 · client.rs:267](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L267)

## 哪些边界暂时不适合粗暴搬迁

**不要把整个 `core/src/tools` 一次搬进 `codex-tools`。** 共享工具包的 README 明确表示先抽取不依赖 core 的部分，Session/Turn/approval/runtime 仍需稳定共享接口才能迁移。[S65 · README.md:19](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/README.md#L19)

**不要把所有 ext 当成“已经无 core 依赖”。** 静态依赖图中，agent、goal、guardian-v2、history-notes、image-generation、mcp、memories、queue、web-search 的扩展包仍直接依赖 core。目录独立只能证明组织位置，不能证明替换性。

**不要按名字合并所有 context/state。** ModelClientSession、TurnContext、StepContext、ExtensionData、ContextManager 和 ThreadStore 服务完全不同的寿命与一致性规则。[S07 · turn_context.rs:321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn_context.rs#L321) [S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23) [S36 · history.rs:91](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history.rs#L91) [S48 · state.rs:47](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/state.rs#L47) [S79 · client.rs:267](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L267)

**不要把 tool_search、MCP 和 plugin manager 合成万能工具服务。** 它们分别处理发现、调用传输、分发安装/选择；缓存、身份、失败语义并不一致。[S29 · tool_search.rs:154](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/tool_search.rs#L154) [S31 · mcp.rs:187](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/mcp.rs#L187) [S46 · extensions.rs:50](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/extensions.rs#L50)

## 用静态依赖找到抽取压力

本次清单扫描得到：core 有 69 个直接本地普通依赖，app-server 有 64 个；protocol 被 78 个包直接依赖。统计合并 target，排除 dev/build，不是某次实际编译结果。

这个结果说明：core 是组合复杂性集中的位置，protocol 类型变更可能有很广的影响。它不自动说明架构错误，也不要求把 core 拆成 69 个模块。更合理的做法是从常被跨边界传递的大对象和重复责任找切口。数据见 [依赖图](evidence/dependency-graph.json)。

## 建议的六阶段演进

| 阶段 | 具体动作 | 为什么先做它 | 可检查的完成条件 |
|---|---|---|---|
| P0：固定契约 | 保存协议 schema、关键事件顺序和已有测试；建立固定版本 | 防止只做结构改善却改了用户行为 | 变更前后协议/事件差异可解释 |
| P1：继续抽取纯逻辑 | schema/结果适配、工具命名、目录规划等无 Session 依赖逻辑 | 成本较低、边界清楚 | 新模块不依赖 core，无运行时权力 |
| P2：显式调用能力 | 把 handler 对 Session 的访问整理为最小必要 trait/借用参数 | 减少隐式耦合 | 每类 handler 只持有所需能力，scope 清楚 |
| P3：梳理状态寿命 | 消除不必要的 turn 初始快照与 step 当前状态混用 | 中途更新/后台 cell 正确性依赖它 | 已捕获 step 不变，新 step 看到已接受更新 |
| P4：逐个扩展解耦 | 从真正只需要小接口的功能开始替换 core 直接依赖 | 不把复杂 agent/guardian 先当试验田 | 目标扩展清单不依赖 core，行为测试等价 |
| P5：整合宿主控制与存储 | 用明确应用服务/ThreadStore/Environment 契约收敛重复逻辑 | 改动涉及恢复和多客户端，需前置契约 | in-process/外部客户端语义一致，恢复验证通过 |

这些阶段是建议顺序，不是对维护者计划或完成时间的预测。P2 中的 trait 名称应由实际使用面决定，不建议预先创造几十个空接口。

## 每次拆分都必须保留的十二个不变量

1. 公布给模型的工具身份可被本次请求正确分发。
2. 配置/模型更新不会追溯修改已经捕获的 Step。
3. MCP 执行前重新绑定遵守当前过滤、来源和策略。
4. 审批覆盖实际执行动作，而不是 hook 改写前的旧动作。
5. turn/session/environment 权限不越过原有作用域。
6. 子 agent 身份和消息归属不因抽取而丢失。
7. 工具 call ID 与输出可正确对应。
8. 拒绝、取消、超时、失败和部分成功保持可区分。
9. 模型结果、UI 事件、诊断日志不会被错误互相替代。
10. 存储 writer、metadata、flush 和恢复的先后约束保持。
11. 后台 process/cell 的资源回收和来源状态保持。
12. 传输重试不会被误当成副作用可以任意重复的许可。

其中多项直接对应已有接口注释和实现：Step [S64 · step_activation_tests.rs:637](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_activation_tests.rs#L637)、MCP [S96 · tool_catalog.rs:537](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs#L537)、输出 [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)、部分修改 [S26 · lib.rs:278](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/src/lib.rs#L278)、持久化 [S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96)、Code Mode [S55 · session.rs:149](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/src/session.rs#L149)。

## 什么时候才算“拆得好”

本报告建议以可观察标准判断，而不是目录数量：

- 能用一段话说明模块拥有的状态和副作用。
- 使用者只需读接口与失败语义，就能正确调用它。
- 可以单独验证核心不变量，不必启动整个桌面产品。
- 一个局部功能变更不要求到处修改 Session/Config 大对象。
- 本地、远端和内存测试后端能在相同上层语义下替换。
- 上述便利没有削弱审批、恢复、身份和取消约束。

如果抽取之后接口仍接受整个 Session、整个 Config，并返回随意拼装的 JSON，那么很可能只是移动了代码位置，还没有真正形成好边界。
