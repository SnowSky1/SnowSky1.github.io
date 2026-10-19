# The Agent Loop · 白天和夜是一个循环

借昼夜变化解释 Agent 的感知、推理、行动、观察与状态持久化。滚动改变天空与章节，页面主体无需模型服务。

![首页预览](docs/preview.png)

## 内容

- 单文件内容入口，随包固定 three.js 0.184.0。
- 滚动驱动天空、阶段指示和阅读进度。
- 支持减少动态效果偏好；无 GPU 时保留静态背景与文章。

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

WebGPU/WebGL2 效果需要浏览器 GPU 支持。请通过本地 HTTP 服务阅读，直接双击文件时 ES module 可能受浏览器限制。图形效果不可用时会显示说明，正文仍可阅读。

## GitHub Pages

仓库上传并经维护者确认后，在 Settings → Pages 中选择 GitHub Actions，再手动运行 **Deploy Pages**。
工作流只选取 `site-manifest.json` 中的网站文件，不把缓存或工作目录上传到网站。
`Check` 工作流会在 main 分支提交和 pull request 上运行，部署工作流仅手动触发。

## 资料与许可

候选版整理日期：2026-10-14。资料适用范围见 [SOURCES.md](SOURCES.md)，不能把文中快照当作持续更新的产品承诺。
原创项目代码和文稿采用 [MIT](LICENSE)；第三方代码、数据、引用、图标和商标按其各自条款保留，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
贡献方式见 [CONTRIBUTING.md](CONTRIBUTING.md)，发布审阅说明见 [docs/RELEASE_REVIEW.md](docs/RELEASE_REVIEW.md)。
