# AI Agent 记忆系统指南

中文学习资料：记忆的类型与生命周期、开源项目目录、工程评估方法和基础研究。
本候选版用可核对的仓库元信息替代没有统一实验协议的综合评分。

![首页预览](docs/preview.png)

## 内容

- index.html：主题概览。
- concepts.html：工作记忆、长期记忆、检索、更新与遗忘。
- projects.html：18 个可核对仓库与 1 个历史条目；支持分类筛选。
- compare.html：按场景定义评估指标。
- trends.html：注明历史日期的研究与趋势阅读。
- sources.html / assets/data.json：来源、固定提交与元信息。

## 运行和检查

需要 Python 3.11+，语法检查需要 Node.js 22+。

```sh
python scripts/check_release.py
python -m http.server 8000 --bind 127.0.0.1
```

打开 http://127.0.0.1:8000/ 。站点没有远程运行依赖、账户或模型 API。

## 时效和证据

仓库元信息核对：2026-10-14。概念和趋势的原始整理快照：2026-06-29。
stars 只是当日元信息，不是质量排名。描述来自仓库维护者，不表示本指南独立验证了效果。
GitHub latest release 仅是接口字段，不保证等同于各语言包的最新发布。
本指南未用统一数据集跑完所有记忆系统；具体选型需按 compare.html 的评估维度实测。

## 发布

上传并经维护者确认后，在 GitHub Pages 设置中选择 Actions，手动运行 Deploy Pages。
工作流按 site-manifest.json 选择静态资源；Check 工作流仅做检查，不会自动部署。

## 许可与贡献

原创页面与文稿采用 [MIT](LICENSE)，第三方引用及图标声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
来源见 [SOURCES.md](SOURCES.md)，参与说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。
