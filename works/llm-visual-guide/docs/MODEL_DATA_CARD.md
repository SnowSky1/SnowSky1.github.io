# 模型与数据卡

## GPT-2 分词

词表 50,257 项，合并规则 50,000 条。数据来源为 OpenAI GPT-2；编码行为通过固定样例对拍。
该资产是词表及分词规则，不含 GPT-2 大模型权重，不调用 OpenAI 服务。

## GloVe

本地 50 维、3,022 词子集，采用全局缩放 int8 量化。近邻、类比和二维投影在浏览器计算。
原始预训练数据按 Stanford GloVe 项目页说明适用 PDDL 1.0；量化造成的误差在可视化中不可当作完整精度结论。
来源：https://nlp.stanford.edu/projects/glove/ 。
PDDL 1.0：https://opendatacommons.org/licenses/pddl/1-0/ 。

## 微型排序 Transformer

任务为 A/B/C 的长度 6 序列排序；参数配置：3 层、3 头、48 维、输入词表 3。
`nanogpt.js` 读取随包 float32 参数，执行逐层前向、注意力和自回归选择。现有测试验证固定计算与样例。
名称 nanoGPT 在此用于小型 GPT 演示；不是把完整开源 nanoGPT 仓库或商用模型权重打包。
原始训练脚本和训练日志未随本地源材料提供，因此不承诺重现训练过程、数据生成过程或训练指标。

## 资产校验

`docs/data-manifest.json` 记录随包数据文件的 SHA-256。修改数据需要同步更新清单和测试。
