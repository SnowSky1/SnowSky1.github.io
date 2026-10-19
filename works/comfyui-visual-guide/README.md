# ComfyUI 可视化指南

面向初学者的中文节点与质量控制手册。讲解采样、提示词、ControlNet、LoRA、放大、局部重绘和一致性控制。

![首页预览](docs/preview.png)

## 内容

- 12 个主题页面及独立来源页。
- 图解节点连接、输入输出和参数之间的关系。
- 提供基础 SD 1.x / SDXL 核心节点 API 请求示例，不附模型文件。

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

### 示例工作流

[examples/basic-text-to-image-api.json](examples/basic-text-to-image-api.json) 是提交给 ComfyUI `/prompt` 接口的请求体模板，**不是 UI 画布格式**。
使用前将 `ckpt_name` 换成自己的模型文件名，先确认模型许可和显存需求。
该示例进行了 JSON、节点连线和字段检查，本候选版未下载模型或运行实际出图，因此不宣称生成质量已经验证。


## GitHub Pages

仓库上传并经维护者确认后，在 Settings → Pages 中选择 GitHub Actions，再手动运行 **Deploy Pages**。
工作流只选取 `site-manifest.json` 中的网站文件，不把缓存或工作目录上传到网站。
`Check` 工作流会在 main 分支提交和 pull request 上运行，部署工作流仅手动触发。

## 资料与许可

候选版整理日期：2026-10-14。资料适用范围见 [SOURCES.md](SOURCES.md)，不能把文中快照当作持续更新的产品承诺。
原创项目代码和文稿采用 [MIT](LICENSE)；第三方代码、数据、引用、图标和商标按其各自条款保留，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
贡献方式见 [CONTRIBUTING.md](CONTRIBUTING.md)，发布审阅说明见 [docs/RELEASE_REVIEW.md](docs/RELEASE_REVIEW.md)。
