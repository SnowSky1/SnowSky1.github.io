# 07 · 存储、恢复与历史重建

## 存储边界已经从“写 JSONL”上移

`codex-thread-store` 定义存储中立的 ThreadStore，存在 local 与 in-memory 实现；其他实现可以位于仓库外。Session 通过 LiveThread 使用它，不需要把自己绑定到某个 JSONL 文件。[S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S44 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/README.md#L1)

这条边界比“给文件读写包一层接口”更大：它包含创建、恢复、追加、持久化、flush、关闭、元数据读取更新等契约，而且明确恢复时的权威历史与 writer acquisition 的关系。

## 四层责任

| 层 | 责任 | 不应偷偷承担的事 |
|---|---|---|
| Session / ContextManager | 决定当前模型窗口和运行时事实 | 直接假定所有后端都有本地文件 |
| LiveThread | 活跃线程持久化、观察历史导出元数据更新、应用持久化策略 | 把存储实现细节散到每个 caller |
| ThreadStore | 保存显式历史与元数据，提供恢复/持久边界 | 自行推测业务上哪些模型消息是新用户指令 |
| LocalThreadStore / RolloutRecorder / state | 本地 JSONL、SQLite 和兼容索引 | 重新实现 agent 主循环 |

在 live append 中，LiveThread 先调用历史追加，再观察可持久化项并生成元数据 patch，调用 metadata 更新路径。`record_thread_metadata` 可以允许延迟写，但应尊重 persist/flush/shutdown 保证。[S43 · live_thread.rs:220](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/live_thread.rs#L220) [S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96)

## JSONL 和 SQLite 的关系

本地实现的历史持久化通过 codex-rollout 的 JSONL，便于回放；可查询元数据通过 SQLite state DB 保存。对于历史兼容或数据库不可用的场景，还维护相应 JSONL/name-index 兼容行为。[S44 · README.md:1](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/README.md#L1)

因此数据库条目和完整模型历史不是同一对象。列表中“有一条 thread”不必然表示其完整历史已加载到内存；模型当前上下文也不必等于 JSONL 中所有记录的拼接。

还不能把所有 app 的私有 UI 数据都归到这套 state 数据库。这里描述的是公开 ThreadStore 本地实现，不代表桌面产品全部持久化表结构。

## persist、flush、shutdown 不应混为一谈

ThreadStore 允许 lazy materialization：某些准备阶段数据可以暂留内存；不同 PersistContext 决定持久化是否可异步进行。标准持久化与可以后台持久化的场景有不同返回时机，后续 flush/shutdown 必须形成屏障并暴露失败。[S42 · store.rs:96](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/store.rs#L96) [S43 · live_thread.rs:220](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/src/live_thread.rs#L220)

这会影响 API 的正确答复时机。如果一个接口答复“创建成功”之后要保证可恢复，就必须确认其契约要求的持久边界已经到达。单看方法叫 append 或 persist 不足以判断磁盘同步语义。

## 恢复不是读取最后几条消息

`reconstruct_rollout` 会考虑上下文窗口元数据、压缩检查点、后缀 replay、已开始 turn、归属信息、旧格式兼容和回滚。它会反向扫描以找出仍然存活的 turn 状态，再据此重建历史。[S45 · rollout_reconstruction.rs:208](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/rollout_reconstruction.rs#L208)

典型恢复过程可抽象成：

```text
持久 thread 身份与元数据
  → 获取可恢复的权威历史
  → 选择相关压缩检查点和后缀
  → 应用 turn / rollback / world-state 等记录语义
  → 构造模型上下文与参考状态
  → 恢复服务与输入接口
  → 下一轮工作
```

这个流程解释了为什么任意删改日志行会影响比 UI 展示更多的东西：有些行是恢复语义的标记。

## Fork、parent 与 session tree

fork 表示历史从哪里复制或引用；parent 表示控制/派生关系；共享 session/agent tree 则可表示协作和预算范围。`SessionConfiguration` 同时保留 forked_from 与 parent，`SessionSpawnArgs` 也支持不同 fork persistence 方式。它们不能互相代替。[S06 · session.rs:57](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/session.rs#L57) [S67 · mod.rs:415](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/mod.rs#L415)

一个派生线程继承了文本历史，也不意味着继承宿主 provider、所有实时服务或所有权限。具体继承规则必须读创建参数与控制层，尤其是 root 与子智能体的身份。

## 压缩后的完整性

模型窗口压缩会重写 ContextManager 的输入视图；持久日志需要保留足够的 checkpoint 信息以便恢复。工具调用/结果成对结构仍需正规化，否则恢复后向模型发送的序列可能不符合 API 契约。[S36 · history.rs:91](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/history.rs#L91) [S38 · normalize.rs:21](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/context_manager/normalize.rs#L21) [S45 · rollout_reconstruction.rs:208](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/src/session/rollout_reconstruction.rs#L208)

工具输出截断又是另一件事。日志/历史里的输出可能是为模型优化过的表示，无法因此宣称它保留了进程的全部字节。若要做精确重放、取证或外部副作用核对，需要使用相应执行器输出/工件证据。

## 建议用这六个问题检验存储抽取

1. create/resume 的唯一 writer 在何处取得、失败时怎样释放？
2. 历史追加和元数据 patch 的顺序如何保证？
3. 允许异步写的场景有哪些，谁等待 flush？
4. 压缩/回滚如何在新旧格式中恢复一致结果？
5. 冷线程与已加载线程的元数据更新是否走同一语义？
6. 后端不支持某种 history mode 时是否明确拒绝？

这些是拆分验证条件，并非本次已经执行的崩溃恢复实验。
