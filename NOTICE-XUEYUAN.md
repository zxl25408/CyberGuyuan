# 学院路走廊数据署名与修改说明

建筑轮廓通过 Overture Maps Foundation 的 `2026-11-18.0` 发布取得，获取日期 2026-12-04。来源与逐要素许可保留在 `data/landmarks/xueyuan-corridor.json`。

- **OpenStreetMap contributors**，Open Database License 1.0：[版权及许可](https://www.openstreetmap.org/copyright)。保留 Overture 要素中的来源记录。
- **Qian Shi, Jiajun Zhu, Zhengyu Liu, Haonan Guo, Mengxi Liu, Zihong Liu, Xiaoping Liu (2023)**，*A first high-quality vector data of buildings in East Asian countries based on a comprehensive large-scale mapping framework*，Zenodo，doi:[10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。经 Overture 的 East Asian Buildings 来源记录使用。
- **Overture Maps Foundation**：[数据获取](https://docs.overturemaps.org/getting-data/overturemaps-py/)、[署名与许可](https://docs.overturemaps.org/attribution/)。

本项目的修改：限定走廊筛选、米制投影、道路占用裁剪、轮廓顶点取两位小数、估算楼高和立面类型、生成 glTF 网格。开放轮廓并不代表实测轮高、逐栋用途或当前外观。每项源许可保持有效，不将这些第三方数据改授为项目代码许可。

百度地图的地点、路线和全景用于本地核对。全景原图没有作为项目贴图或公开资产再分发。

## 固原一中北门专项补充

`data/landmarks/no1-high-evidence.json` 记录百度官方地点/全景 API 的入口信息、影像请求参数和观察；原始影像仅在 `local-only/` 参照，没有作为图片资产发布。`public/city/textures/no1-high/` 的六张材质由 `scripts/lib/school-materials.mjs` 独立生成，不含百度图像像素。

研究路线参考 Wenzhao Tang 等人的 [Texture2LoD3](https://wenzhaotang.github.io/Texture2LoD3/)（CVPRW 2025）；本仓库未复制其代码或样例影像，未声称完成自动摄影测量。两栋建筑轮廓仍使用上述已署名的 Overture / East Asian Buildings 来源；楼高、颜色、窗格和围栏尺寸是影像参照估计。
