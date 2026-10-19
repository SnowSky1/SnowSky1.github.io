# 内容与数据来源

资料整理日期：2026-10-14。教程中的示意矩阵会标明教学性质，不冒充商业模型内部状态。

|用途|原始来源|随包形式|
|---|---|---|
|GPT-2 BPE 词表与合并规则|https://github.com/openai/gpt-2 ，https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py |js/gpt2-bpe-data.js；分词器为浏览器实现|
|GloVe 向量|https://nlp.stanford.edu/projects/glove/ |Wikipedia/Gigaword 50d 的 3,022 词量化子集|
|注意力与 Transformer|https://arxiv.org/abs/1706.03762 |教程解释与可交互示例|
|微型排序 Transformer|随原项目提供的参数与浏览器推理实现|js/nanogpt-data.js、js/nanogpt.js|

不根据可视化反推未公开模型结构。供应商产品描述应以对应官方资料与日期为准。
GPT-2 与 GloVe 的来源和许可证已核对；微型排序模型缺少原始训练流水线，不宣称训练过程可以在此仓库复现。
