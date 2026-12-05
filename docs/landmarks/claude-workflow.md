# 固原小区域的 Claude Code 协作流程

以当前根目录 AGENTS.md 为准。旧 agent-workflow.md 中的深圳坐标与历史工具状态不适用于固原。本流程已于 2026-12-05 通过实际 Claude Code 命令行调用试运行；不依赖 Codeg 自动调度。

## 一轮的范围与交付

一次只处理一个可目视验收的小区域，首轮为一中北门沿街绿化。顺序为：来源核验 → 主控确认看图结论 → 候选补丁 → 主控应用与集成 → 实机验收 → Git 提交。资料、运行原始日志和下载图片放 artifacts/ 或 local-only/，不提交凭据、原图或会话日志。

| 责任 | 输入 | 输出 |
| --- | --- | --- |
| 脚本 | 最多两个已知公开来源 | 本地缓存、HTTP 状态、图片尺寸、哈希；只提取需要的短文本 |
| 资料员 | 至多 6000 字左右的事实摘要，默认无工具 | 本轮可用证据、待确认资料、不能成立的主张 |
| 实现者 | 最多两份指定源码及明确接口契约，只有 Read 工具 | 带唯一原文匹配片段的候选替换 JSON；不能直接写工程 |
| 主控 | 图片像素、来源、候选补丁与当前 Git 差异 | 审查、串行应用、运行测试、检查截图与碰撞、提交与推送 |

每个任务明确文件范围、停止条件、输出格式。不把整段聊天、整页 HTML 或二进制资产喂给模型。最多两个任务同时工作；同一对象的资料与实现有依赖，按顺序执行。工具权限限制为 none 或 Read，不开放写文件、命令执行和自动联网；允许读取文件的任务仍须检查 agent 实际读取范围。

## 调用

将任务说明写入 `artifacts/claude-tasks/<round>/research.txt`，在项目根目录运行：

```powershell
python scripts/run_claude_task.py research --task-dir artifacts/claude-tasks/<round> --model haiku --tools none --budget 0.20 --timeout 120
python scripts/run_claude_task.py implementation --task-dir artifacts/claude-tasks/<round> --model sonnet --tools Read --budget 0.80 --timeout 210
```

这是本机已安装的 Claude Code 原生命令行；其他安装路径可设置 `CLAUDE_CODE_EXE`。模型别名可能由本机配置映射到第三方模型，查看输出 `modelUsage`，不要把别名当作实际模型证明。脚本不修改全局设置，不自动安装或升级工具。

`--budget` 是 CLI 的计费估算阈值，不是逐 token 的实际账单硬上限。本轮首次 WebFetch 在一次调用中引入大量网页文本，返回预算停止；因此正式入口不提供 WebFetch。实际费用以服务商账单为准。输入长度限制和进程截止时间用于缩小失控范围，仍不能代替小任务设计。

## 证据与验收

图片发布在学校相关页面，只能先支持地点身份。不同门共用同一张 POI 封面不代表照片拍于该门；发布日期也不代表拍摄日期。未配准到建筑/入口的图片进入待办，不替换现有模型。

候选补丁应限定相对路径，检查每个 old 片段恰好匹配一次，所有文件验证成功后才写入。不能执行模型返回的 shell。主控需查看完整差异并补足运行时接入；发生错误时可保留已审查部分，不循环启动相同失败任务。

植被改动验收：清单中的落点避开道路和建筑；门口保持视线与通行；固定树不会被随机植被排除区误删；重复配置不叠树；复用既有模型与全局 LOD 预算。运行 `npm test`、`npm run build`，并在本地开发站点运行 `node scripts/school-frontage-smoke.mjs`。截图目录可用 `SCHOOL_SMOKE_OUT` 指定，保留上一轮便于对照。CPU 测试不代替浏览器实机检查，短时浏览器通过不代表全城性能达标。
