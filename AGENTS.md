# 固原漫游：项目事实与资产入口

当前场景为固原 Babylon.js 城市，入口 `src/main.ts` / `src/city-world.ts`。

- 当前坐标原点 `[106.273,36.020]`，经纬差分别乘 `89990`、`111320`，单位为米，水平比例1:1。权威运行区域声明为 `src/city-region.ts`，来源元数据位于 `public/city/metadata.json`。
- `public/city/city.json` 为当前基础城市。道路/建筑源于仓库记录的 OSM 数据；楼高与不少模型细节是原型估计，不能称为实测或完整实景复原。
- `data/map-places.json` 必须符合当前区域与坐标版本。当前目录来自基础地图的11个地标。`data/guyuan-tour.json` 为四站导览。
- 地点导航停靠点可以与地标中心不同；不是实测入口。构建道路资产后运行 `npm run city:navigation`，按源道路交点与高度层生成路网，不得凭空添加穿越建筑/水域的连接。
- 旧深圳建模资料和模块仍保留在仓库。`landmark-detail.json`、深圳海岸、莲花山等资产不能自动当作当前固原输入。相应测试明确标记旧数据依赖，算法纯测试保留。
- Blender 的 `scripts/city_mesh.py` 导入会初始化场景，普通数据检查不要导入它。真正的实景对象建模与验收可参考 `skills/landmark-reconstruction/SKILL.md`；不能把照片估计、OSM 标签或插值地形当作实测。
- 验证入口：`npm test`、`npm run build`、`npm run city:smoke`。截图与性能数据必须对应当前资产，不得只凭构建成功宣称外观或性能通过。

个人笔记、收藏、照片、路线与位置在浏览器中保存，不能提交到仓库。运行和恢复说明见 `UPGRADE.md`。

学院路走廊已接入 `data/landmarks/xueyuan-corridor.json`（394 个 Overture 轮廓，楼高均属估算）。更新入口为 `npm run city:xueyuan`，不要用旧 infill 流程覆盖本区证据。详情、来源及验收边界见 `docs/landmarks/xueyuan-2026-12-04.md`。`scripts/lib/guyuan-geometry.mjs` 必须将游戏北向烘焙为 glTF -Z，以匹配加载器的 Z 反射；改变坐标后必须跑实机世界坐标检查。

固原一中北门的专项覆盖参数与影像观察分别在 `data/landmarks/no1-high-frontage.json`、`no1-high-evidence.json`，覆盖两栋楼的估算楼高和立面。沿街围栏使用 `landmark-detail.json.barriers`，必须优先于道路豁免检查；不要把整条门洞加入碰撞。模型与材质由 `scripts/lib/school-frontage.mjs`、`school-materials.mjs` 构建。实机检查新增 `node scripts/school-frontage-smoke.mjs`；专项验证见 `no1-high-validation.json`，上一轮 xueyuan 验证记录属于历史资产。

固定沿街绿化来自上述参数的 planting：存在性有照片支持，27 株落点、尺寸和树种为估计。复用现有绿色阔叶树模型与全局 LOD 预算，`CityLandscape.configureFrontage` 接纳通过道路/碰撞检查的实例；其他随机植被仍服从学校排除区。增量验收见 `no1-high-planting-validation.json`。

Claude Code 命令行协作入口为 `scripts/run_claude_task.py`，流程见 `docs/landmarks/claude-workflow.md`。资料员接收短资料包，实现者只返回指定文件的候选补丁，主控串行应用、验收、提交。原始会话和图片留在忽略目录，不把模型估算用量当作服务商账单。旧深圳 skill 中的坐标及历史工具状态不能覆盖本文件。
