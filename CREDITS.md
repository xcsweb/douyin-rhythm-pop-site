# CREDITS · 音乐与素材

## 音乐
本作全部六首曲目均为**本项目离线渲染的原创电子曲**，不是运行时实时合成的循环，也不含任何第三方采样或曲库素材。

### 四轨下落
| 曲目 | BPM | 时长 | 结构（小节） |
|---|---|---|---|
| 霓虹夜雨 NEON RAIN | 120 | 88.0s | 前奏 4 / 主歌 16 / 副歌 12 / Drop 8 / 尾奏 4 |
| 深海底光 DEEP GLOW | 132 | 80.0s | 前奏 4 / 主歌 16 / 副歌 12 / Drop 8 / 尾奏 4 |
| 赤色岩浆 MAGMA | 144 | 73.3s | 前奏 4 / 主歌 16 / 副歌 12 / Drop 8 / 尾奏 4 |

### 卡点点击
| 曲目 | BPM | 时长 | 风格 | 结构（小节） | 和声 |
|---|---|---|---|---|---|
| Neon Steps 霓虹步点 | 120 | 64.0s | future bass | 前奏 8 / 主歌 8 / Build 4 / Drop 8 / 尾奏 4 | C–G–Am–F |
| City Pulse 都市脉冲 | 128 | 75.0s | dance-pop | 前奏 8 / 主歌 8 / Build 4 / Drop 12 / Break 4 / Final 4 | Am–F–C–G |
| Crimson Rush 赤色冲刺 | 136 | 84.7s | hyperpop | 前奏 8 / 主歌 12 / Build 4 / Drop 8 / Break 4 / Final 12 | Em–C–G–D |

- 卡点三曲为 4/4 流行电子：四拍底鼓、2/4 拍拍手、I–V–vi–IV 进行、Build 军鼓滚奏 + 上升音效、Drop 冲击 + 镲片；
  记忆点旋律在第一个 Drop 前 15~20 秒进入，C 曲 Final Drop 更密。

- 生成方式：Python + NumPy 离线合成（鼓组、贝斯、和弦铺底、琶音、主旋律、上升音效与器乐层），
  经 ffmpeg 导出 44.1kHz 单声道 OGG（`audio/*.ogg`）。运行时只做解码播放，不做实时编曲。
- 授权：随本项目一同发布，贡献至公有领域（CC0 1.0 Universal）。
- 生成日期：2026-12-01（四轨三曲）、2026-12-02（卡点三曲）。

## 为什么不用曲库曲目
按计划先后尝试 archive.org、Pixabay Music、Free Music Archive、Musopen 的 CC0 / 免费电子曲区，
当前构建环境里 archive.org 连接超时、Pixabay 与 Musopen 返回 403、FMA 检索返回空内容，
无法在可验证授权与可解析 BPM 的前提下落盘，因此按预案改为离线渲染原创曲目，
保证 BPM、段落边界与谱面严格同步。

## 代码与视觉
- 画面、音效与游戏逻辑均为本项目原创实现。
- 视觉动效复用项目内早期的 canvas 水流 Demo（自有代码）。
