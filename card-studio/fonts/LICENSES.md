# 开源可商用字体授权清单（card-studio/fonts）

本目录收录 ESMORANG 3D 互动电子贺卡工坊使用的全部 5 款中文开源字体。所有字体均采用 **SIL Open Font License 1.1（SIL OFL 1.1）** 开源授权，**明确允许个人与商业用途（包含嵌入式 WebGL/HTML 网页分发与按字集子集化）**，无需额外购买商业授权。

> 注：完整原始字体文件（`.ttf` / `.otf`）体积较大，已通过 `.gitignore` 隔离在本地构建机，不直接提交至公开 Git 仓库；线上仅按每张贺卡实际汉字自动子集化为 12–35 KB 的 WOFF2 并内嵌交付，或按常见高频字生成轻量预览子集（`site/assets/fonts/`），不依赖任何外部字体 CDN。

| ID | 字体名称 | 风格定位 | 源文件（本地） | 授权协议 | 上游来源 | 授权原文路径 |
| --- | --- | --- | --- | --- | --- | --- |
| `lxgw-wenkai` | 霞鹜文楷 | 温润手写楷韵（默认推荐） | `LXGWWenKai-Regular.ttf` | SIL OFL 1.1 | `https://github.com/lxgw/LxgwWenKai` | `card-studio/fonts/licenses/LXGWWenKai-OFL.txt` |
| `noto-serif-sc` | 思源宋体 | 典雅书卷衬线 | `NotoSerifSC-Regular.otf` | SIL OFL 1.1 | `https://github.com/notofonts/noto-cjk` | `card-studio/fonts/licenses/NotoSerifSC-OFL.txt` |
| `noto-sans-sc` | 思源黑体 | 现代极简无衬线 | `NotoSansSC-Regular.otf` | SIL OFL 1.1 | `https://github.com/notofonts/noto-cjk` | `card-studio/fonts/licenses/NotoSansSC-OFL.txt` |
| `ma-shan-zheng` | 马善政楷书 | 潇洒毛笔手书 | `MaShanZheng-Regular.ttf` | SIL OFL 1.1 | `https://github.com/google/fonts/tree/main/ofl/mashanzheng` | `card-studio/fonts/licenses/MaShanZheng-OFL.txt` |
| `zcool-huangyou` | 站酷庆科黄油体 | 圆润可爱俏皮 | `ZCOOLQingKeHuangYou-Regular.ttf` | SIL OFL 1.1 | `https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou` | `card-studio/fonts/licenses/ZCOOLQingKeHuangYou-OFL.txt` |

## 授权合规说明

1. 每份子集化的 WOFF2 均源自上述原始字体文件，保留对应 SIL OFL 1.1 许可证文本在本仓库 `card-studio/fonts/licenses/` 中。
2. 不将未授权商业字体或来源不明的网络字体包纳入构建流水线。
3. 英文与数字未在子集中覆盖的字符回退至原贺卡内嵌的 `Caveat`（SIL OFL 1.1）与系统回退栈。
