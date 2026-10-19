# 全部 Rust 包与依赖索引

本表覆盖快照中 **161 个含 `[package]` 的 Cargo 清单**；workspace 明列成员为 155，两者计数口径不同。
物理行数包含空行、注释、单元测试和集成测试；嵌套包按最近清单归属。分类由本报告为阅读导航而作。
依赖数是所有 target 的本地普通依赖去重计数，不含 dev/build，未执行 cfg/feature 解析，不能当作某个平台的实际编译图。

| 阅读域 | 包名 | Rust 文件 | Rust 物理行 | 本地依赖数 | 被依赖数 | 清单 |
|---|---|---:|---:|---:|---:|---|
| 会话与智能体运行时 | `codex-agent-graph-store` | 5 | 479 | 2 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/agent-graph-store/Cargo.toml) |
| 会话与智能体运行时 | `codex-agent-identity` | 1 | 1,000 | 2 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/agent-identity/Cargo.toml) |
| 会话与智能体运行时 | `codex-agent-message-board-client` | 5 | 920 | 4 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/agent-message-board-client/Cargo.toml) |
| 会话与智能体运行时 | `codex-agent-roles` | 4 | 592 | 4 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/agent-roles/Cargo.toml) |
| 会话与智能体运行时 | `codex-core` | 838 | 443,346 | 69 | 26 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/Cargo.toml) |
| 会话与智能体运行时 | `codex-core-api` | 1 | 150 | 17 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core-api/Cargo.toml) |
| 会话与智能体运行时 | `core_test_support` | 19 | 8,700 | 19 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core/tests/common/Cargo.toml) |
| 历史存储与工作区 | `codex-attachment-store` | 2 | 311 | 0 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/attachment-store/Cargo.toml) |
| 历史存储与工作区 | `codex-history` | 17 | 4,190 | 1 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/history/Cargo.toml) |
| 历史存储与工作区 | `codex-rollout` | 39 | 17,779 | 12 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/rollout/Cargo.toml) |
| 历史存储与工作区 | `codex-rollout-trace` | 34 | 13,304 | 2 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/rollout-trace/Cargo.toml) |
| 历史存储与工作区 | `codex-state` | 64 | 27,664 | 3 | 14 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/state/Cargo.toml) |
| 历史存储与工作区 | `codex-thread-store` | 71 | 35,593 | 11 | 6 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-store/Cargo.toml) |
| 历史存储与工作区 | `codex-worktree` | 8 | 2,118 | 2 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/worktree/Cargo.toml) |
| 客户端与启动 | `codex-arg0` | 1 | 766 | 10 | 8 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/arg0/Cargo.toml) |
| 客户端与启动 | `codex-cli` | 103 | 41,518 | 52 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cli/Cargo.toml) |
| 客户端与启动 | `codex-exec` | 36 | 12,970 | 21 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec/Cargo.toml) |
| 客户端与启动 | `codex-install-context` | 2 | 956 | 2 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/install-context/Cargo.toml) |
| 客户端与启动 | `codex-terminal-detection` | 2 | 1,299 | 0 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/terminal-detection/Cargo.toml) |
| 客户端与启动 | `codex-tui` | 1123 | 452,797 | 51 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tui/Cargo.toml) |
| 工具与程序化调用 | `argument_comment_lint` | 13 | 841 | 0 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/tools/argument-comment-lint/Cargo.toml) |
| 工具与程序化调用 | `codex-apply-patch` | 16 | 5,638 | 3 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/apply-patch/Cargo.toml) |
| 工具与程序化调用 | `codex-code-mode` | 31 | 9,351 | 5 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode/Cargo.toml) |
| 工具与程序化调用 | `codex-code-mode-host` | 34 | 9,984 | 6 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-host/Cargo.toml) |
| 工具与程序化调用 | `codex-code-mode-protocol` | 20 | 5,023 | 1 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-protocol/Cargo.toml) |
| 工具与程序化调用 | `codex-code-mode-runtime` | 27 | 8,961 | 2 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/code-mode-runtime/Cargo.toml) |
| 工具与程序化调用 | `codex-file-search` | 5 | 1,484 | 0 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/file-search/Cargo.toml) |
| 工具与程序化调用 | `codex-shell-command` | 19 | 10,358 | 2 | 10 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/shell-command/Cargo.toml) |
| 工具与程序化调用 | `codex-tools` | 43 | 8,051 | 9 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tools/Cargo.toml) |
| 应用协议与宿主 | `app_test_support` | 14 | 4,090 | 10 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/tests/common/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server` | 338 | 190,756 | 64 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server-client` | 6 | 3,644 | 11 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-client/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server-daemon` | 34 | 10,980 | 6 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-daemon/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server-protocol` | 68 | 36,208 | 11 | 14 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-protocol/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server-protocol-noop-macros` | 1 | 20 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-protocol-noop-macros/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server-test-client` | 9 | 3,931 | 5 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-test-client/Cargo.toml) |
| 应用协议与宿主 | `codex-app-server-transport` | 34 | 18,385 | 13 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/app-server-transport/Cargo.toml) |
| 应用协议与宿主 | `codex-thread-manager-sample` | 1 | 507 | 1 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/thread-manager-sample/Cargo.toml) |
| 执行环境与权限 | `codex-bwrap` | 2 | 151 | 0 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/bwrap/Cargo.toml) |
| 执行环境与权限 | `codex-exec-server` | 189 | 66,326 | 26 | 18 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/Cargo.toml) |
| 执行环境与权限 | `codex-exec-server-protocol` | 10 | 2,923 | 7 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server-protocol/Cargo.toml) |
| 执行环境与权限 | `codex-exec-server-test-support` | 2 | 125 | 2 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/exec-server/tests/support/Cargo.toml) |
| 执行环境与权限 | `codex-execpolicy` | 13 | 2,975 | 1 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/execpolicy/Cargo.toml) |
| 执行环境与权限 | `codex-file-system` | 4 | 1,152 | 3 | 9 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/file-system/Cargo.toml) |
| 执行环境与权限 | `codex-linux-sandbox` | 33 | 13,286 | 7 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/linux-sandbox/Cargo.toml) |
| 执行环境与权限 | `codex-mxc-sandbox` | 7 | 1,834 | 5 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/mxc-sandbox/Cargo.toml) |
| 执行环境与权限 | `codex-network-proxy` | 65 | 30,938 | 4 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/network-proxy/Cargo.toml) |
| 执行环境与权限 | `codex-process-hardening` | 1 | 193 | 0 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/process-hardening/Cargo.toml) |
| 执行环境与权限 | `codex-sandboxing` | 32 | 11,492 | 10 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/sandboxing/Cargo.toml) |
| 执行环境与权限 | `codex-windows-sandbox` | 120 | 30,324 | 7 | 9 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/windows-sandbox-rs/Cargo.toml) |
| 执行环境与权限 | `codex-windows-sandbox-service` | 29 | 5,865 | 4 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/windows-sandbox-service/Cargo.toml) |
| 执行环境与权限 | `codex-windows-sandbox-test-support` | 1 | 49 | 0 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/windows-sandbox-rs/tests/support/Cargo.toml) |
| 扩展与外部能力 | `codex-agent-extension` | 2 | 172 | 2 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/agent/Cargo.toml) |
| 扩展与外部能力 | `codex-agent-message-board-extension` | 21 | 4,984 | 4 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/agent-message-board/Cargo.toml) |
| 扩展与外部能力 | `codex-connectors` | 20 | 5,362 | 5 | 9 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/connectors/Cargo.toml) |
| 扩展与外部能力 | `codex-connectors-extension` | 2 | 74 | 5 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/connectors/Cargo.toml) |
| 扩展与外部能力 | `codex-core-plugin-common` | 4 | 209 | 1 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core-plugin-common/Cargo.toml) |
| 扩展与外部能力 | `codex-core-plugins` | 93 | 49,027 | 23 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/core-plugins/Cargo.toml) |
| 扩展与外部能力 | `codex-extension-api` | 29 | 3,217 | 12 | 19 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/extension-api/Cargo.toml) |
| 扩展与外部能力 | `codex-extension-items` | 5 | 380 | 1 | 8 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/items/Cargo.toml) |
| 扩展与外部能力 | `codex-git-attribution` | 4 | 437 | 4 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/git-attribution/Cargo.toml) |
| 扩展与外部能力 | `codex-goal-extension` | 14 | 5,876 | 10 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/goal/Cargo.toml) |
| 扩展与外部能力 | `codex-guardian-reviewer` | 24 | 3,560 | 8 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/guardian-reviewer/Cargo.toml) |
| 扩展与外部能力 | `codex-guardian-v2` | 48 | 16,251 | 16 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/guardian-v2/Cargo.toml) |
| 扩展与外部能力 | `codex-history-notes-extension` | 8 | 1,583 | 10 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/history-notes/Cargo.toml) |
| 扩展与外部能力 | `codex-hooks` | 35 | 16,002 | 8 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/hooks/Cargo.toml) |
| 扩展与外部能力 | `codex-image-generation-extension` | 6 | 1,483 | 14 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/image-generation/Cargo.toml) |
| 扩展与外部能力 | `codex-mcp` | 53 | 26,094 | 15 | 8 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-mcp/Cargo.toml) |
| 扩展与外部能力 | `codex-mcp-extension` | 16 | 4,275 | 13 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/mcp/Cargo.toml) |
| 扩展与外部能力 | `codex-memories-extension` | 19 | 2,597 | 9 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/memories/Cargo.toml) |
| 扩展与外部能力 | `codex-memories-read` | 6 | 293 | 3 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/read/Cargo.toml) |
| 扩展与外部能力 | `codex-memories-write` | 27 | 5,897 | 17 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/memories/write/Cargo.toml) |
| 扩展与外部能力 | `codex-plugin` | 6 | 971 | 6 | 12 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/plugin/Cargo.toml) |
| 扩展与外部能力 | `codex-queue-extension` | 3 | 1,703 | 4 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/queue/Cargo.toml) |
| 扩展与外部能力 | `codex-rmcp-client` | 108 | 39,098 | 12 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/rmcp-client/Cargo.toml) |
| 扩展与外部能力 | `codex-skills` | 17 | 2,672 | 4 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/skills/Cargo.toml) |
| 扩展与外部能力 | `codex-skills-extension` | 87 | 23,984 | 13 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/skills/Cargo.toml) |
| 扩展与外部能力 | `codex-web-search-extension` | 6 | 911 | 11 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ext/web-search/Cargo.toml) |
| 模型传输与身份 | `codex-api` | 53 | 17,386 | 5 | 15 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-api/Cargo.toml) |
| 模型传输与身份 | `codex-aws-auth` | 6 | 1,313 | 1 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/aws-auth/Cargo.toml) |
| 模型传输与身份 | `codex-backend-client` | 21 | 4,988 | 6 | 6 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/backend-client/Cargo.toml) |
| 模型传输与身份 | `codex-client` | 5 | 300 | 1 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-client/Cargo.toml) |
| 模型传输与身份 | `codex-cloud-client` | 5 | 693 | 1 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cloud-client/Cargo.toml) |
| 模型传输与身份 | `codex-http-client` | 42 | 11,830 | 1 | 40 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/http-client/Cargo.toml) |
| 模型传输与身份 | `codex-keyring-store` | 4 | 453 | 0 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/keyring-store/Cargo.toml) |
| 模型传输与身份 | `codex-lmstudio` | 2 | 470 | 3 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/lmstudio/Cargo.toml) |
| 模型传输与身份 | `codex-login` | 68 | 21,903 | 12 | 27 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/login/Cargo.toml) |
| 模型传输与身份 | `codex-model-provider` | 31 | 8,346 | 14 | 17 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/model-provider/Cargo.toml) |
| 模型传输与身份 | `codex-model-provider-info` | 5 | 1,932 | 3 | 14 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/model-provider-info/Cargo.toml) |
| 模型传输与身份 | `codex-models-manager` | 14 | 3,687 | 6 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/models-manager/Cargo.toml) |
| 模型传输与身份 | `codex-ollama` | 7 | 1,107 | 3 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ollama/Cargo.toml) |
| 模型传输与身份 | `codex-realtime-webrtc` | 14 | 2,105 | 3 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/realtime-webrtc/Cargo.toml) |
| 模型传输与身份 | `codex-secrets` | 3 | 1,025 | 2 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/secrets/Cargo.toml) |
| 模型传输与身份 | `codex-voice-host` | 33 | 6,182 | 2 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/voice-host/Cargo.toml) |
| 模型传输与身份 | `codex-websocket-auth` | 2 | 767 | 1 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/websocket-auth/Cargo.toml) |
| 模型传输与身份 | `codex-websocket-client` | 6 | 1,728 | 1 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/websocket-client/Cargo.toml) |
| 模型传输与身份 | `codex-workload-identity` | 4 | 972 | 1 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/workload-identity/Cargo.toml) |
| 配置协议与基础设施 | `codex-analytics` | 29 | 17,641 | 9 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/analytics/Cargo.toml) |
| 配置协议与基础设施 | `codex-ansi-escape` | 2 | 142 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/ansi-escape/Cargo.toml) |
| 配置协议与基础设施 | `codex-async-utils` | 2 | 110 | 0 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/async-utils/Cargo.toml) |
| 配置协议与基础设施 | `codex-backend-openapi-models` | 22 | 1,254 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-backend-openapi-models/Cargo.toml) |
| 配置协议与基础设施 | `codex-build-info` | 3 | 360 | 1 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/build-info/Cargo.toml) |
| 配置协议与基础设施 | `codex-chatgpt` | 8 | 992 | 8 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/chatgpt/Cargo.toml) |
| 配置协议与基础设施 | `codex-cloud-config` | 10 | 3,353 | 7 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cloud-config/Cargo.toml) |
| 配置协议与基础设施 | `codex-cloud-tasks` | 11 | 5,403 | 9 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cloud-tasks/Cargo.toml) |
| 配置协议与基础设施 | `codex-cloud-tasks-client` | 3 | 1,117 | 4 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cloud-tasks-client/Cargo.toml) |
| 配置协议与基础设施 | `codex-cloud-tasks-mock-client` | 2 | 270 | 1 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/cloud-tasks-mock-client/Cargo.toml) |
| 配置协议与基础设施 | `codex-collaboration-mode-templates` | 1 | 2 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/collaboration-mode-templates/Cargo.toml) |
| 配置协议与基础设施 | `codex-config` | 96 | 31,232 | 12 | 28 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/config/Cargo.toml) |
| 配置协议与基础设施 | `codex-config-schema` | 1 | 22 | 1 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/config-schema/Cargo.toml) |
| 配置协议与基础设施 | `codex-context-fragments` | 8 | 518 | 2 | 6 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/context-fragments/Cargo.toml) |
| 配置协议与基础设施 | `codex-diagnostics` | 2 | 268 | 0 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/diagnostics/Cargo.toml) |
| 配置协议与基础设施 | `codex-experimental-api-macros` | 1 | 310 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-experimental-api-macros/Cargo.toml) |
| 配置协议与基础设施 | `codex-external-agent-migration` | 64 | 16,374 | 13 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/external-agent-migration/Cargo.toml) |
| 配置协议与基础设施 | `codex-features` | 4 | 3,709 | 3 | 14 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/features/Cargo.toml) |
| 配置协议与基础设施 | `codex-feedback` | 12 | 3,519 | 5 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/feedback/Cargo.toml) |
| 配置协议与基础设施 | `codex-file-watcher` | 2 | 1,492 | 0 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/file-watcher/Cargo.toml) |
| 配置协议与基础设施 | `codex-git-utils` | 17 | 4,770 | 6 | 18 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/git-utils/Cargo.toml) |
| 配置协议与基础设施 | `codex-guardian-context` | 41 | 8,598 | 3 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/guardian-context/Cargo.toml) |
| 配置协议与基础设施 | `codex-home` | 3 | 325 | 2 | 4 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/codex-home/Cargo.toml) |
| 配置协议与基础设施 | `codex-mermaid` | 11 | 2,425 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/mermaid/Cargo.toml) |
| 配置协议与基础设施 | `codex-message-history` | 4 | 1,437 | 1 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/message-history/Cargo.toml) |
| 配置协议与基础设施 | `codex-otel` | 44 | 10,448 | 6 | 27 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/otel/Cargo.toml) |
| 配置协议与基础设施 | `codex-otel-trace-websocket` | 1 | 179 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/otel-trace-websocket/Cargo.toml) |
| 配置协议与基础设施 | `codex-prompts` | 23 | 2,766 | 8 | 6 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/prompts/Cargo.toml) |
| 配置协议与基础设施 | `codex-protocol` | 79 | 32,464 | 10 | 78 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/protocol/Cargo.toml) |
| 配置协议与基础设施 | `codex-response-debug-context` | 1 | 184 | 1 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/response-debug-context/Cargo.toml) |
| 配置协议与基础设施 | `codex-responses-api-proxy` | 4 | 1,007 | 1 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/responses-api-proxy/Cargo.toml) |
| 配置协议与基础设施 | `codex-stdio-to-uds` | 3 | 223 | 1 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/stdio-to-uds/Cargo.toml) |
| 配置协议与基础设施 | `codex-tcp-tunnel` | 5 | 1,318 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/tcp-tunnel/Cargo.toml) |
| 配置协议与基础设施 | `codex-test-binary-support` | 1 | 77 | 1 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/test-binary-support/Cargo.toml) |
| 配置协议与基础设施 | `codex-uds` | 6 | 1,090 | 0 | 8 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/uds/Cargo.toml) |
| 配置协议与基础设施 | `codex-user-verification` | 19 | 1,248 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/user-verification/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-absolute-path` | 4 | 1,025 | 0 | 52 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/absolute-path/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-approval-presets` | 1 | 77 | 1 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/approval-presets/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-audio` | 2 | 438 | 3 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/audio/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-cache` | 2 | 269 | 0 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/cache/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-cargo-bin` | 2 | 298 | 0 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/cargo-bin/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-cli` | 8 | 682 | 2 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/cli/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-elapsed` | 1 | 71 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/elapsed/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-fuzzy-match` | 1 | 163 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/fuzzy-match/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-git-discovery` | 2 | 305 | 2 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/git-discovery/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-home-dir` | 1 | 134 | 1 | 9 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/home-dir/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-image` | 4 | 1,083 | 1 | 3 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/image/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-json-to-toml` | 1 | 83 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/json-to-toml/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-oss` | 1 | 62 | 4 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/oss/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-output-truncation` | 2 | 769 | 2 | 9 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/output-truncation/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-path` | 5 | 594 | 1 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/path-utils/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-path-uri` | 10 | 4,229 | 1 | 34 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/path-uri/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-plugins` | 4 | 446 | 4 | 6 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/plugins/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-process` | 2 | 80 | 0 | 12 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/process/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-pty` | 37 | 9,720 | 0 | 10 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/pty/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-readiness` | 1 | 336 | 0 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/readiness/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-redacted-string` | 1 | 49 | 0 | 7 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/redacted-string/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-rustls-provider` | 3 | 81 | 0 | 6 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/rustls-provider/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-sandbox-summary` | 2 | 323 | 2 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/sandbox-summary/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-sleep-inhibitor` | 6 | 608 | 0 | 1 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/sleep-inhibitor/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-stream-parser` | 8 | 1,506 | 0 | 2 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/stream-parser/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-string` | 4 | 687 | 0 | 11 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/string/Cargo.toml) |
| 配置协议与基础设施 | `codex-utils-template` | 1 | 442 | 0 | 5 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/utils/template/Cargo.toml) |
| 配置协议与基础设施 | `codex-v8-poc` | 1 | 92 | 0 | 0 | [Cargo.toml](https://github.com/openai/codex/blob/8c0f7011674145da7e10627769fb221c74fbf7a0/codex-rs/v8-poc/Cargo.toml) |

## 最集中的依赖节点

| 包 | 直接本地依赖 | 直接使用它的包 |
|---|---:|---:|
| `codex-core` | 69 | 26 |
| `codex-app-server` | 64 | 2 |
| `codex-cli` | 52 | 0 |
| `codex-tui` | 51 | 2 |
| `codex-exec-server` | 26 | 18 |
| `codex-core-plugins` | 23 | 7 |
| `codex-exec` | 21 | 1 |
| `core_test_support` | 19 | 1 |
| `codex-core-api` | 17 | 1 |
| `codex-memories-write` | 17 | 3 |
| `codex-guardian-v2` | 16 | 2 |
| `codex-mcp` | 15 | 8 |
| `codex-image-generation-extension` | 14 | 2 |
| `codex-model-provider` | 14 | 17 |
| `codex-app-server-transport` | 13 | 2 |

## 明确依赖 core 的扩展

下列记录表明源码正在进行边界抽取；它们不能仅凭目录位置被称作独立于 core 的插件。

- `codex-agent-extension`：`codex-rs/ext/agent`
- `codex-goal-extension`：`codex-rs/ext/goal`
- `codex-guardian-v2`：`codex-rs/ext/guardian-v2`
- `codex-history-notes-extension`：`codex-rs/ext/history-notes`
- `codex-image-generation-extension`：`codex-rs/ext/image-generation`
- `codex-mcp-extension`：`codex-rs/ext/mcp`
- `codex-memories-extension`：`codex-rs/ext/memories`
- `codex-queue-extension`：`codex-rs/ext/queue`
- `codex-web-search-extension`：`codex-rs/ext/web-search`
