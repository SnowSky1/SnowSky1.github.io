# 基础文生图 API 请求

文件 basic-text-to-image-api.json 是 `/prompt` 请求体，不是 UI 导出画布。
只用 CheckpointLoaderSimple、CLIPTextEncode、EmptyLatentImage、KSampler、VAEDecode、SaveImage 核心节点。

1. 使用已获许可的 SD 1.x checkpoint 替换 YOUR_MODEL.safetensors。
2. 启动自己的 ComfyUI；核实 `/object_info` 中存在这些类及字段。
3. 在本目录执行：`curl -H "Content-Type: application/json" --data-binary @basic-text-to-image-api.json http://127.0.0.1:8188/prompt`。
4. 通过返回的 prompt_id 查看运行队列与生成结果。请求会消耗本机资源。

SDXL 可沿用基本连接思路，但需按 checkpoint 调整分辨率与编码节点；本 JSON 的默认 512×512 参数面向基础 SD 1.x 示例。
