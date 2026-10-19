# 03 · 上下文、配置与模型传输

## 模型输入是一份组装结果

`build_prompt` 接收历史项、StepContext 和基础指令，并选择模型可见工具、并行工具标识、最终输出 schema 等。开启 incremental tools 时，部分工具声明与指令通过历史增量表达，Prompt 对应字段可以为空。因此“把 system prompt 加聊天记录发出去”不足以说明完整行为。[S12 · turn.rs:1563](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L1563)

主要输入来源包括：基础模型指令、用户/宿主指令、项目 AGENTS.md、协作模式、环境和权限信息、扩展上下文、历史消息、工具返回、模型和工具目录变化。`WorldState` 把这些可变化事实分成可渲染区段，并区分 prefix、standalone、mergeable 等放置方式。[S35 · agents_md.rs:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/agents_md.rs#L1) [S37 · mod.rs:64](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context/world_state/mod.rs#L64)

## 配置与提示词分属两条控制路径

配置会影响模型、工具可见性、环境、审批规则和沙箱；提示词向模型说明规则和情境。两者应协调，但不能用“模型看到了禁止说明”替代运行时限制。

这版配置 loader 负责有效 TOML、逐键来源和逐层版本。其文档中的优先级从高到低是：legacy MDM managed、legacy managed file、session flags、project、user profile、user、enterprise cloud-managed、system。项目可信度会影响项目配置/指令的使用。这里保留完整顺序，避免错误简化成“CLI 永远最高”。[S34 · README.md:24](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/config/src/loader/README.md#L24)

还需区分“合并得到的偏好”与“受管理的约束”。配置层的来源/版本回答谁写了值、更新是否冲突；运行时权限与能力上限回答这个值能否真正生效。

## AGENTS.md 怎样进入上下文

`agents_md.rs` 描述并实现从项目根到当前工作目录的指令收集；项目根由 markers 决定，默认涉及 `.git`；本地覆盖文件名为 `AGENTS.override.md`。多环境情况下使用各自文件系统和 cwd，受字节预算约束。不可信项目可以不加载项目文档。[S35 · agents_md.rs:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/agents_md.rs#L1)

这个读取流程让“工作目录”成为语义的一部分。改变 cwd 可能改变项目根、适用指令、相对路径、工具工作区和权限解析；所以 cwd 不是纯显示字段。

## 四种历史视图

| 视图 | 主要目的 | 不应误认为 |
|---|---|---|
| 模型上下文 | 让下一次推理获得必要信息 | 完整、永久、未经裁剪的聊天备份 |
| 客户端 transcript/items | 让人看到进度和结果 | 模型实际收到的字节级请求 |
| 持久 RolloutItem 历史 | 恢复、重建和兼容 | 每个流式 token 的原样永久复制 |
| 保留的上下文事实/审查视图 | 保持重要来源、授权或审查信息 | 一段普通工具输出就能覆盖的高权限指令 |

ContextManager 用共享向量持有 response envelopes，并维护历史版本、保留事实、review history 和 world-state baseline。销毁或替换模型窗口时，这些信息有不同保留规则。[S36 · history.rs:91](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history.rs#L91)

## 一次采样的准备过程

`run_turn` 先处理异步 Hooks 和必要的预采样压缩；确定 required MCP/插件；捕获 StepContext；记录上下文变化；准备 skills/插件输入；从 ContextManager 得到符合模型输入模态的历史；构造 Prompt；最后通过 ModelClientSession 建立响应流。[S10 · turn.rs:164](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L164) [S12 · turn.rs:1563](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L1563) [S13 · turn.rs:2515](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L2515)

可把它看成：

```text
稳定的会话状态 + 最新已接受输入
  → 本次 StepContext
  → 可见工具计划 / 环境 / 扩展上下文
  → 正规化后的模型历史
  → Prompt
  → 提供商能力裁剪与请求构造
  → API 传输
```

注意 StepContext 并不是整个会话的深拷贝。它持有若干不可变 Arc 快照，也通过 originating turn 保留有效权限关系；某些执行前检查还会读取当前状态。[S08 · step_context.rs:23](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/step_context.rs#L23) [S81 · mcp_runtime.rs:49](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mcp_runtime.rs#L49)

## 模型客户端的四层

| 层 | 责任 | 入口 |
|---|---|---|
| core 的 ModelClient / ModelClientSession | turn 请求、连接复用、历史增量、路由状态、回退 | `core/src/client.rs` |
| ModelProvider | 身份、能力上限、模型相关默认值、供应商路由/错误恢复 | `model-provider/src/provider.rs` |
| codex-api | Responses 请求类型、API 选项、SSE/API 事件和错误映射 | `codex-api` |
| codex-client / http-client | 通用重试、SSE 帧、HTTP 基础传输与策略 | `codex-client`、`http-client` |

这一拆分的价值是：会话不必直接处理 TCP/HTTP 字节，传输库也不必理解用户 turn 的业务生命周期。[S79 · client.rs:267](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L267) [S40 · provider.rs:108](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/model-provider/src/provider.rs#L108) [S41 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-api/README.md#L1) [S95 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-client/README.md#L1)

ModelClient 是 session 级状态；ModelClientSession 是 turn 级，持有 `turn_state` 等路由信息。源码明确指出不能把上一 turn 的 sticky routing token带到下一 turn；缓存 WebSocket/增量状态还有身份所有者变化时的失效规则。[S79 · client.rs:267](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L267)

## HTTP、WebSocket 和预热

`stream` 根据提供商能力与运行状态选择 Responses WebSocket；适当条件下回退到 HTTP/SSE。回退状态保存在 ModelClient 所属 session 内，不能简单理解为这一次请求的临时选择。[S39 · client.rs:2321](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L2321)

请求构造使用 `store: false`、`stream: true`，但本地仍可以保存 thread 历史。“服务端请求不存储”与“客户端不保留会话”不是同一件事。`use_responses_lite` 还影响工具序列化和某些字段；不是所有提供商都具有同一套能力。[S80 · client.rs:1066](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L1066) [S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96)

连接预热使用的资源复用和前缀判断主要是延迟优化。它必须受身份、请求匹配和生命周期限制，不应被当成会话数据的最终存储层。[S79 · client.rs:267](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/client.rs#L267)

## 响应流如何影响下一步

响应项可以是文字、推理摘要/内容事件、函数调用、自定义工具调用、托管工具状态、用量和结束事件。`OutputItemDone` 路径把可执行调用交给工具运行时，并保留 in-flight future。`Completed` 记录 response ID 和用量；`end_turn == false` 也会要求继续。[S87 · turn.rs:2681](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L2681) [S86 · turn.rs:2949](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L2949)

run_turn 再合并模型是否要求继续、是否有待处理输入、是否触达上下文窗口边界等条件。**一次 response 完成不必然等于一次 turn 完成。**[S11 · turn.rs:544](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/turn.rs#L544)

## 压缩、裁剪与重试不是同一种动作

- **工具输出截断**：控制一次工具结果进入模型的大小。
- **历史正规化**：保证工具调用与结果等结构满足 API 需要。
- **上下文压缩/窗口切换**：调整后续模型看到的整体窗口。
- **请求重试**：处理传输或响应流失败，可能使用已记录的历史。
- **持久化回放**：重启后由记录重新构建运行时视图。

例如缺失的函数调用结果会被正规化代码补成 `aborted`，并非凭空伪造成功输出。自定义工具、工具搜索等也各有结构处理。[S38 · normalize.rs:21](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/normalize.rs#L21)

工具输出契约还特意区分诊断日志和真正模型结果：`log_output` 可以有损、忽略媒体或加密内容，因此日志完整不代表模型输入完整，日志截断也不能直接用来推断执行器丢失了原始结果。[S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)

## 读这层时最值得追的四个不变量

1. 模型可见的工具计划与该请求实际路由的工具是否对应。
2. 已启动请求是否继续使用自己的模型/环境快照。
3. 调用输出在中断、重试和恢复后是否仍可正确关联。
4. 上下文重写后，客户端展示、持久重放和授权事实是否各自保持正确语义。

这些是从实现结构提炼的验证问题。第 11 章给出对应源码与测试入口。
