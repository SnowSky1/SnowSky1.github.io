# 大语言模型可视化指南

中文交互教程：从分词与向量表示，走到注意力、Transformer、训练和 RAG。页面内既有教学示意，也有使用随包参数执行的真实数值计算。

![首页预览](docs/preview.png)

## 内容

- 10 个主题章节，38 个可视化挂载点。
- GPT-2 BPE 分词、GloVe 词向量、注意力矩阵与微型排序 Transformer。
- 全部运行资源在本地；打开页面不请求外部 CDN 或模型服务。

## 本地阅读

需要 Python 3.11+。在仓库根目录执行：

```sh
python -m http.server 8000 --bind 127.0.0.1
```

打开 `http://127.0.0.1:8000/`。技术形式：纯静态 HTML / CSS / JavaScript。
站点没有账户、付费接口、遥测或需要填写的 API key。

## 检查

需要 Node.js 22+ 和 Python 3.11+。

```sh
python scripts/check_release.py
```

该检查验证当前公开包的本地链接、页面基本结构、JavaScript 语法和敏感内容格式；浏览器体验另需人工检查。

### 数值与结构检查

```sh
node scripts/audit-site.mjs
node scripts/test-numerics.mjs
```

这两项检查覆盖结构/离线资源约束和 1,947 项确定性结果。它们不等于重新训练模型，也不验证专有模型内部实现。
微型模型的原始训练脚本不在本仓库中；当前可复现范围是随包参数下的推理和固定测试样例，详见 [模型与数据卡](docs/MODEL_DATA_CARD.md)。


## GitHub Pages

仓库上传并经维护者确认后，在 Settings → Pages 中选择 GitHub Actions，再手动运行 **Deploy Pages**。
工作流只选取 `site-manifest.json` 中的网站文件，不把缓存或工作目录上传到网站。
`Check` 工作流会在 main 分支提交和 pull request 上运行，部署工作流仅手动触发。

## 资料与许可

候选版整理日期：2026-10-14。资料适用范围见 [SOURCES.md](SOURCES.md)，不能把文中快照当作持续更新的产品承诺。
原创项目代码和文稿采用 [MIT](LICENSE)；第三方代码、数据、引用、图标和商标按其各自条款保留，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
贡献方式见 [CONTRIBUTING.md](CONTRIBUTING.md)，发布审阅说明见 [docs/RELEASE_REVIEW.md](docs/RELEASE_REVIEW.md)。
