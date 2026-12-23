# 王好涛 · 作品与探索

[个人主页](https://snowsky1.github.io/) · [开源项目示例](https://snowsky1.github.io/open-source/) · [GitHub 个人资料](https://github.com/SnowSky1)

这里收录了我做的 AI 工具、交互教程和网页设计研究。想看看一个 Agent 怎样做决定，可以从[昼夜之间](https://snowsky1.github.io/works/agent-loop-visual/)开始。想追踪一次请求如何经过代码，可以直接读 [Codex 源码架构手册](https://snowsky1.github.io/works/codex-architecture-guide/)。

## 开源项目

| 项目 | 可以了解什么 | 源码和安装说明 |
| --- | --- | --- |
| [Universal ImageGen Agent](https://snowsky1.github.io/open-source/#imagegen) | 如何把图像生成流程接入不同的 Agent 和服务商 | [GitHub](https://github.com/SnowSky1/universal-imagegen-agent) |
| [Restaurant Report Agent](https://snowsky1.github.io/open-source/#restaurant) | 如何结合商圈数据、成本和营收情景评估餐饮选址 | [GitHub](https://github.com/SnowSky1/restaurant-report-agent) |

## 作品目录

下面的链接可以直接打开作品，跳过首页动画。需要在本地研究实现时，可以下载对应的源码包。

| 作品 | 内容 | 下载 |
| --- | --- | --- |
| [时间切片](https://snowsky1.github.io/works/time-slices/) | 在蝴蝶飞行的三维时间切片里阅读 AI 笔记 | [ZIP](https://snowsky1.github.io/downloads/time-slices.zip) |
| [Agent Harness](https://snowsky1.github.io/works/agent-harness-guide/) | 梳理上下文、工具调用、执行权限和状态恢复 | [ZIP](https://snowsky1.github.io/downloads/agent-harness-guide.zip) |
| [The Agent Loop](https://snowsky1.github.io/works/agent-loop-visual/) | 跟随昼夜变化，了解观察、决策、行动和反馈 | [ZIP](https://snowsky1.github.io/downloads/agent-loop-visual.zip) |
| [自由之翼](https://snowsky1.github.io/works/freedom-wing-site/) | 旋转三维模型，查看部件结构和形态变化 | [ZIP](https://snowsky1.github.io/downloads/freedom-wing-site.zip) |
| [看见语言模型](https://snowsky1.github.io/works/llm-visual-guide/) | 用交互图解探索分词、注意力机制和 Transformer | [ZIP](https://snowsky1.github.io/downloads/llm-visual-guide.zip) |
| [Agent Memory](https://snowsky1.github.io/works/agent-memory-guide/) | 比较记忆的存储、检索方式与开源实现 | [ZIP](https://snowsky1.github.io/downloads/agent-memory-guide.zip) |
| [ComfyUI](https://snowsky1.github.io/works/comfyui-visual-guide/) | 从节点连接到采样参数，理解图像生成工作流 | [ZIP](https://snowsky1.github.io/downloads/comfyui-visual-guide.zip) |
| [Codex 源码架构手册](https://snowsky1.github.io/works/codex-architecture-guide/) | 沿着一次请求查阅源码、数据流和架构图 | [ZIP](https://snowsky1.github.io/downloads/codex-architecture-guide.zip) |

另有四个前端复刻练习，分别研究 [Postevand 的包装动效](https://snowsky1.github.io/works/postevand-study/)、[Organimo 的海底场景](https://snowsky1.github.io/works/organimo-study/)、[CoMinVi 的滚动叙事](https://snowsky1.github.io/works/cominvi-study/)和 [GertiX 的空间排版](https://snowsky1.github.io/works/gertix-study/)。原站设计、商标和素材归各自权利人所有。

## 本地预览与发布

这个仓库保存 GitHub Pages 的静态发布文件。已安装 Python 3 的话，在仓库根目录运行以下命令，然后访问 [本地首页](http://127.0.0.1:8000/)。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

GitHub Pages 从 `main` 分支的根目录发布。更新首页构建产物时，请保留 `.nojekyll`，让 `_next` 等资源目录随站点发布，同时检查以下内容。

- `index.html` 的开源项目入口、分享预览和无 JavaScript 目录，以及配套样式 `assets/home-links.css`。
- `open-source/` 的两项示例和 `#imagegen`、`#restaurant` 直达链接。
- `works/` 的作品入口、`portfolio/` 的预览图与 `downloads/` 的源码包。
