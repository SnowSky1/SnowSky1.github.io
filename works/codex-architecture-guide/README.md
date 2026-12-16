# Codex 源码架构手册 · 白色作品集版

针对公开源码固定提交的独立研究：从系统边界、会话与上下文，追踪工具执行、权限、存储、扩展和编排。
这是一份阅读手册与源码证据浏览器，不是 OpenAI 官方文档。

![首页预览](docs/preview.png)

## 视觉与交互

2026-10-14 根据工业设计作品集方向重构：白色纸面、细分隔线、左侧编辑型研究说明、右侧大幅系统结构图，以及低饱和灰／鼠尾草绿材质。

首页的两组图形分别表达：

- **Runtime / Exploded Study**：Thread、Context、Tool 的概念分层；
- **Evidence Ledger / Material Study**：源码锚点、文件哈希、固定提交和包依赖的证据链。

这些 SVG 图形是概念示意，不是实体硬件，也不代表 Codex 官方视觉或官方产品页面。

## 分析基线

- 上游：openai/codex
- 固定提交：`8c0f7011674145da7e10627769fb221c74fbf7a0`
- 原始分析日期：2026-10-11；公开版整理：2026-10-14。
- 98 个源码锚点、161 个含 package 的 Cargo 清单；具体口径和阅读范围见 [总览](00-overview.md) 与 [阅读验证](11-reading-verification.md)。

源码会继续变化，本手册的实现结论仅针对该提交。没有声称完整阅读全部源码，也没有运行上游 Rust 测试或真实模型服务。

## 阅读入口

- index.html：作品集首页、研究概览和阅读路径。
- sources.html：带行号的源码摘录。
- dependencies.html：包依赖浏览器。
- 目录按钮可搜索总览、12 个核心章节和 3 篇专题，并直接跳到对应正文。
- 00–12 开头的 Markdown：可直接在 GitHub 阅读。
- 2026-10-11 开头的三篇文章：架构框架、端到端数据流、运行时不变量。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

打开 http://127.0.0.1:8000/ 。阅读静态页面不需要克隆 Codex，也不需要安装 Python 文档依赖。

## 验证与重新生成

需要 Node.js 22+、Python 3.11+。

```sh
python scripts/check_release.py
python -m pip install -r requirements-docs.txt
python scripts/build_portfolio.py
python scripts/check_release.py
```

重建只读取本仓库的 Markdown 和公开证据，不生成本机绝对路径。
若要复核源码摘录，在已检出上述固定提交的上游目录上执行：

```sh
python scripts/verify_sources.py --source ../codex-source
```

该命令只读检查上游提交、文件 SHA-256、行范围和摘录；不会修改或切换上游工作区。
更多范围说明见 [docs/REPRODUCIBILITY.md](docs/REPRODUCIBILITY.md)。

页面重建入口现在是：

```sh
python scripts/build_portfolio.py
```

它从已提交的 Markdown、证据 JSON 和依赖图生成作品集首页、源码证据页和依赖浏览页，不需要本机 Codex 源码目录。

## 正文图表

10 张图已用 Mermaid 11.12.2 预渲染为本地 SVG，包含在 assets/figures 中。生成脚本按去除首尾空白后的 Mermaid 源码计算 SHA-256，并用前 12 位十六进制值匹配文件名。若图表源码更新且没有匹配的 SVG，构建会保留对应代码块，避免展示过期图表。

## 发布

经维护者审阅后上传源码，设置 GitHub Pages 为 Actions 来源，并手动运行 Deploy Pages。
网站通过 site-manifest.json 选择文件；部署不会自动发生。

## 许可

独立解说与原创页面代码采用 [MIT](LICENSE)。上游 Codex 源码摘录保留 Apache-2.0 及 NOTICE，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
商标、上游名称与实现属于相应权利人，不表示官方认可。
