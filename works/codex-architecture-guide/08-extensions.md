# 08 · 扩展、Skills、MCP、插件与 Hooks

## 先拆开六种经常被混用的词

| 名称 | 核心含义 | 不是 |
|---|---|---|
| Skill | 可发现、读取的工作指导与资源包 | 自动拥有任意文件/网络权限的可执行内核 |
| MCP | 外部能力/资源的连接与调用协议 | 一份提示词模板 |
| Plugin | 将技能、服务等能力组织、分发和选择的包 | 必然是运行时动态载入的 Rust 二进制 |
| Runtime extension | 宿主注册的类型化贡献者 | 自动等同于用户安装的 plugin |
| Hook | 生命周期阶段执行的观察/策略逻辑 | 与模型工具 schema 完全相同的接口 |
| Dynamic tool | 客户端声明并负责执行的工具 | 一定需要 MCP server |

公开代码为这些职责分别设置了模块。把它们都叫“插件”会让安装、发现、授权、提示词注入和实际执行的所有权变得不清楚。[S46 · extensions.rs:50](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/extensions.rs#L50) [S47 · registry.rs:20](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/registry.rs#L20) [S49 · provider.rs:79](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/skills/src/provider.rs#L79) [S28 · dynamic.rs:118](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/dynamic.rs#L118) [S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615)

## app-server 是一个重要的组装点

`thread_extensions` 构建 ExtensionRegistryBuilder，然后安装 queue、history notes、message board、goal、git attribution、guardian、memories、MCP、web search、image generation 和 skills 等扩展。某些安装有条件，例如 Goal 依赖可用 state DB。[S46 · extensions.rs:50](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/src/extensions.rs#L50)

因此它既是产品能力组装点，也是观察“功能如何进入核心 runtime”的最佳入口。建议先读这里，再分别读某个扩展自己的 install 和 contributor 实现。

## Contributor 怎样把功能接入核心

ExtensionRegistry 汇集 thread/turn lifecycle、config、token usage、skill invocation、approval review、context、MCP server、turn input、tool、tool lifecycle、model request、turn item 等贡献者。Builder 在启动组装阶段变化，build 后形成注册集合。[S47 · registry.rs:20](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/registry.rs#L20)

这意味着一个功能不必靠到处插入 `if feature_x` 才接入系统。它可以明确声明：“线程开始时做什么”“为模型贡献什么上下文”“提供哪些工具”“何时观察用量”。

例如 ToolContributor 返回工具执行器，也可以针对当前 step 返回工具。ToolLifecycleContributor 用于执行阶段观察；输入改写政策应使用既定 hooks 路径，而不是任意 observer 偷改调用。[S82 · contributors.rs:347](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/contributors.rs#L347)

## ExtensionData 的便利与代价

ExtensionData 是按 TypeId 保存 Arc 数据的类型化附加状态容器，外层持有 scope identity。宿主可以为不同寿命创建不同 store。它让各扩展拥有自己的状态，不必把所有字段塞进 Session 结构体。[S48 · state.rs:47](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/src/state.rs#L47)

但它不是数据库、插件加载器或自动依赖注入框架。若一个扩展需要另一个扩展偷偷插入某种 TypeId 才能工作，依赖关系可能变得隐蔽。建议把必需能力放到显式构造参数/trait，把可选的作用域状态放入 ExtensionData；这属于第 10 章的设计建议。

## Skills 的读取边界

SkillProvider 提供 list/read/search。读取请求带有 authority、package、resource 和对应上下文；host、executor、cloud/custom 的资源访问上下文不同。源码明确要求：由哪个 provider/authority 列出的资源，就应通过同一来源读取，不能随意转换成环境里的普通本地路径。[S49 · provider.rs:79](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/skills/src/provider.rs#L79)

这尤其适用于远端环境和插件资源：显示得像路径的字符串可能是 opaque resource identifier。把它交给本机文件读取，会混淆身份和文件系统边界。

当前扩展还会根据来源能力决定是否暴露 `skills.list` / `skills.read`。技能目录、完整技能正文、按需资源读取与模型上下文预算是不同阶段。[S50 · mod.rs:55](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/skills/src/tools/mod.rs#L55)

## MCP 的三层

| 层 | 主要对象 | 作用 |
|---|---|---|
| 运行时管理 | McpRuntime、连接集合、catalog/cache | 发布配置与连接、启动、刷新、身份变化 |
| 请求所见目录 | McpBinding | 保存用于模型工具计划的目录与相关访问句柄 |
| 一次执行绑定 | PreparedMcpCall | 固定实际使用的客户端、当前 schema/策略与输出处理信息 |

运行时发布可以原子替换当前状态；旧 binding 在持有者需要期间存活。但 core handler 真正调用前会请求更新后的执行绑定。[S33 · binding.rs:32](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/binding.rs#L32) [S81 · mcp_runtime.rs:49](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mcp_runtime.rs#L49) [S32 · runtime.rs:542](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/runtime.rs#L542)

更准确的过程是：

```text
Step 捕获模型可见工具身份/目录
  → 模型提出调用
  → handler 进入执行前准备
  → 刷新 MCP runtime
  → 在当前 catalog 中按原工具身份匹配
  → 当前策略/可见性校验
  → 捕获 PreparedMcpCall
  → 执行、返回、按捕获元数据呈现
```

匹配会涉及 server、原始工具名和 connector ID；公布名称继续保留，但 schema、annotations、approval metadata 来自当前 catalog。它不是“确认旧 schema 完全相同以后才执行”的一概规则，不能用“兼容性校验”替代具体代码。[S96 · tool_catalog.rs:537](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs#L537)

## Dynamic tools 的另一条接入路线

dynamic tool 在 thread 配置中提供规范，core 解析模型参数后通过应用协议发 `item/tool/call` 给客户端，再等其结果。这让业务系统自行拥有实际执行和业务权限。[S28 · dynamic.rs:118](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/handlers/dynamic.rs#L118) [S93 · common.rs:1828](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-protocol/src/protocol/common.rs#L1828)

如果只是给自己的应用加一个操作，例如“查工单”或“建立草稿”，优先考虑这种宿主工具或 MCP，通常比把业务代码加入 core 更自然。这是基于边界的集成建议。

## Hooks 与扩展回调的差别

扩展回调是编译期类型化的 runtime 接点，服务于可组合功能。Hooks 则在规定生命周期中处理外部配置的动作/策略，工具执行前可拒绝或改写输入，执行后可影响结果接纳。

Registry 先处理 pre-hook，再执行 finalized invocation；只有被接纳的结果才通知相应接受回调。这个先后顺序具有语义，不应在重构时只为减少函数层数而改变。[S16 · registry.rs:615](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/tools/registry.rs#L615) [S20 · tool_output.rs:11](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/src/tool_output.rs#L11)

## Memories 分成读取与后台生成

memories 扩展负责上下文中的读取说明、配置变化和专用检索/笔记工具；后台写入管线由 `memories/write` 负责。启动时检查 ephemeral、feature、是否子 agent、状态存储、速率限制等，再依次执行 phase1 与 phase2。[S51 · extension.rs:25](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/memories/src/extension.rs#L25) [S52 · start.rs:20](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/src/start.rs#L20) [S83 · mod.rs:28](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/memories/src/tools/mod.rs#L28)

仓库的 `memories/README.md` 仍有把编排位置写成 `core/src/memories/` 的旧表述，而这个快照中实际入口已经在 `memories/write/src/start.rs`。这是一处可以验证的文档滞后实例，所以报告以实现路径为准，而不把 README 当成架构真相。[S52 · start.rs:20](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/src/start.rs#L20)

## “已抽成目录”与“已获得独立边界”

以下三个条件要分别检查：

1. 代码是否移到了单独目录/包。
2. 对外接口是否能用小契约说明。
3. 实现是否仍需要直接访问 core 的内部状态。

这份快照的多个扩展满足第一条，却仍直接依赖 codex-core。当前设计已形成可用的抽取方向，但没有完成所有解耦。第 12 章列出静态依赖证据，第 10 章给出建议的下一步。
