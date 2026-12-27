# 音频资源投放说明

本目录用于投放真实音频文件，引擎采用「文件优先 + WebAudio 合成兜底」双模播放：
存在合规音频文件时播放真实文件；文件缺失、格式不支持或仍在加载时自动回落内置国风合成音效，不报错、不阻塞游戏流程。

## 目录与命名

```
public/assets/audio/
├─ bgm/
│  ├─ title_sect.(mp3|ogg|wav)      标题 / 宗门 / 出征备战 / 秘境商店 / 结算
│  ├─ expedition.(mp3|ogg|wav)      秘境舆图（迷障 < 46）
│  ├─ expedition_deep.(mp3|ogg|wav) 秘境舆图（迷障 ≥ 46；缺失时回退 expedition）
│  ├─ combat_normal.(mp3|ogg|wav)   普通战斗 / 强敌战斗
│  └─ combat_boss.(mp3|ogg|wav)     终点 Boss 战（缺失时回退 combat_normal）
└─ sfx/
   └─ <kind>.(mp3|ogg|wav)          任意 SfxKind 同名文件
```

- 格式优先级：`mp3 → ogg → wav`，同一名称只需投放一种，按需命中最高优先级。
- 文件命名必须与 `src/services/AudioManager.ts` 中的 `SfxKind` / `BgmTrackId` 完全一致（区分大小写与下划线）。
- 探测时会校验 `Content-Type`；Vite 开发服对不存在路径返回的 `text/html` 会被视为缺失，不会送入解码器。
- 不要把未压缩的超大音频直接提交进仓库；建议单个 SFX 控制在 100 KB 内、BGM 使用 96–128 kbps 循环点平滑的 mp3/ogg。

## 完整 SFX 投放清单（`public/assets/audio/sfx/<kind>.*`）

### 既有 22 项
`seal`、`tap`、`hit`、`hit_metal`、`hit_wood`、`hit_water`、`hit_fire`、`hit_earth`、`hit_dark`、
`crit`、`evade`、`swap`、`heal`、`shield`、`dao_loss`、`death_door`、`death_door_save`、
`chest`、`victory`、`defeat`、`tick`、`cutin`

### 新增 27 项
`shield_break`、`shield_absorb`、`death`、`potion`、`buff`、`debuff`、`burn_tick`、`forced_move`、
`berserk_clear`、`chain_shock`、`encounter`、`flee`、`round_start`、`dao_gain`、
`cutin_enlightened`、`cutin_dusty`、`cutin_broken`、`camp`、`food_ok`、`food_starve`、`loot`、
`upgrade`、`equip`、`recruit`、`trait_reveal`、`ui_click`、`ui_error`

## BGM 清单（`public/assets/audio/bgm/<track>.*`）

| 轨 | 使用场景 | 缺失回退 |
| --- | --- | --- |
| `title_sect` | 标题、宗门、出征备战、秘境商店、结算 | 静默 |
| `expedition` | 秘境舆图（迷障 < 46） | 静默 |
| `expedition_deep` | 秘境舆图（迷障 ≥ 46） | `expedition` |
| `combat_normal` | 普通战斗、强敌（miniboss）战斗 | 静默 |
| `combat_boss` | 终点 Boss（elite）战斗 | `combat_normal` |

## 版权与署名

投放的音频需为自制、已购买商用授权或 CC0 / 免版税可商用素材；使用 CC-BY 等需要署名的素材时，请在同一目录补充 `CREDITS.md` 写明曲名、作者、来源链接与许可协议。禁止投放未获授权的影视、游戏或平台音乐片段。
