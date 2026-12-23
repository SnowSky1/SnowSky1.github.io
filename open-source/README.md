# 两个开源项目的浏览器演示

[图像请求预览](https://snowsky1.github.io/open-source/#imagegen) · [咖啡店经营模拟](https://snowsky1.github.io/open-source/#restaurant) · [English](https://snowsky1.github.io/open-source/?lang=en#imagegen)

静态 HTML、CSS 和 JavaScript 页面。无需构建步骤、密钥或服务端。请从[作品集根目录](../README.md)启动本地静态服务器后打开 `/open-source/`。

## ImageGen

构图预览用内联 SVG 绘制。它只展示画幅和文件规划，不会发送提示词或生成图片。复制的命令使用 [Universal ImageGen Agent](https://github.com/SnowSky1/universal-imagegen-agent) 的 `--dry-run --json`。更新预设时，请对照 CLI 的单张与多张文件名，特别是 `--n 1` 和 `--n 10` 两个边界。

## 餐饮情景

`scenarios.json` 存放 [Restaurant Report Agent](https://github.com/SnowSky1/restaurant-report-agent) 生成的模拟指标。浏览器读取固定结果，不重算利润，不接入真实门店数据。

在餐饮项目仓库完成依赖安装后执行以下命令。

```bash
python -m examples.export_demo
```

用生成的 `output/scenarios.json` 更新此目录下的同名文件。确认 `mode` 为 `mock`，45 个组合均含三种策略。默认基准客单价 36 元，日固定成本 650 元时均衡经营月利润为 −705 元，调整为 350 元后应为 +8,295 元。若模型变化，请同步复核这两项、页面文案和分享预览。

发布前检查中英文直达链接、键盘操作、320 像素宽屏幕布局和复制命令。
