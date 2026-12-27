# 《问心秘境》静心观大屏内景与组件 AI 提示词文档（v4.0 非叠层带背景版）

> **规范依据**：[WXMJ_ArtStyleGuide.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md) ｜ [UI_UX_SPEC.md](file:///f:/AIGame/WenXinMiJing/docs/UI_UX_SPEC.md) ｜ [ART_ASSET_LIST.md](file:///f:/AIGame/WenXinMiJing/docs/ART_ASSET_LIST.md)  
> **参考锚点**：[全景宗门大图.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/全景宗门大图.jpeg) ｜ [静心观禅室内景底图.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/静心观禅室内景底图.jpeg)

按 **v4.0 分层规则**：动作图标与蒲团占位图均无多层覆盖需求（蒲团仅在无弟子时展示，有弟子时直接切换为带背景的半身像），因此 **02a / 02b / 02c / 03 全部改为自带清幽国画淡彩氛围背景的满幅 `1:1` 方图（不转透底）**，增强槽位画面丰富度。

| 编号 | 资产名称 | 画幅比例 | 背景规则（v4.0） | 目标路径 |
| :---: | :--- | :---: | :--- | :--- |
| **01** | 静心观禅室内景底图 | `16:9` 横幅 | 满幅禅室留白内景（已入库保留） | `public/assets/images/scenes/sect_meditation_interior.jpeg` |
| **02a** | 动作图标：打坐 | `1:1` 方幅 | 满幅带竹影香雾宣纸底景（不透底） | `public/assets/images/icons/meditation_sit.jpeg` |
| **02b** | 动作图标：喝茶 | `1:1` 方幅 | 满幅带竹青禅窗茶烟底景（不透底） | `public/assets/images/icons/meditation_tea.jpeg` |
| **02c** | 动作图标：问心 | `1:1` 方幅 | 满幅带水波月影青雾底景（不透底） | `public/assets/images/icons/meditation_inquire.jpeg` |
| **03** | 蒲团空位占位图 | `1:1` 方幅 | 满幅带禅室木台柔光底景（不透底） | `public/assets/images/ui/meditation_cushion.jpeg` |

> **v3.1/v4.0 投喂铁律**：在 Banana 等单框模型中，**仅复制每项下的「正向提示词」**，严禁把文末「独立负向词底包」或任何否定句混入正向框。

---

## 【01】静心观禅室内景底图（`16:9` 横幅｜已入库合格保留）

### 中文正向提示词
> 一幅传统宋明新国风水墨写意与界画淡彩横幅画卷，16:9横幅，描绘一座清幽孤绝的古代道观禅室内景。画面遵循“四角框景、中部大面积极浅留白”的布局：左右两侧与顶部四角以苍劲淡焦墨细笔勾勒古木梁柱、素雅花格木窗与窗外稀疏修竹、淡青远山晨雾；禅室右侧边角点缀一张矮木茶几与一尊青瓷小香炉，升起一缕极淡飘渺的浅青墨轻烟；整个画面中部约七成区域保持极其清透匀净的温润浅米白微湿墨云雾留白，下方地面以几笔极轻淡的横向浅赭石与淡墨擦笔概括木质地台，笔触疏朗留白充裕，意境静谧空灵、清雅脱俗。

---

## 【02a / 02b / 02c】三动作满幅带背景图标（`1:1` 方幅｜不透底）

### 02a 打坐（`meditation_sit`）
- **中文正向**：
  > 一幅传统中国工笔细描与宋画淡彩手绘方形小景，1:1满幅构图，充满画面的温润宣纸淡墨云雾背景与清幽禅室意境。画面前景居中置一只古朴圆润的手工草编打坐蒲团，身旁矮石几上摆一尊浅青瓷三足香炉，炉口升起一缕细柔婉转的淡青墨檀香轻烟；背景铺陈柔和疏朗的浅米白宣纸质感，一角斜探入几枝极淡竹青修竹剪影与晨间淡青远雾，主体约占画幅六成五，轮廓清晰、清雅静谧。
- **英文正向**：
  > Traditional Chinese gongbi fine-line and Song-style pale mineral watercolor square still-life scene, 1:1 full-bleed composition with rich atmospheric rice-paper background. Centered in the foreground: a rustic round woven straw meditation cushion beside a small pale celadon tripod incense burner on a low stone stand, emitting a graceful curling wisp of pale blue-ink sandalwood smoke. Behind it unfolds a gentle warm rice-paper mist backdrop with faint pale bamboo silhouettes and soft morning haze in one corner, serene, balanced, and luminous.

### 02b 喝茶（`meditation_tea`）
- **中文正向**：
  > 一幅传统中国工笔细描与宋画淡彩手绘方形小景，1:1满幅构图，充满画面的雅致禅房木案与浅竹青水墨氛围背景。前景素雅木案之上，一柄温润浅青瓷小执壶与一只敞口薄胎月白茶盏错落安放，盏中浅翠竹青茶汤微漾，袅袅升起一缕轻盈茶气；背景衬以柔和暖米白宣纸糊窗格光影与极淡竹青墨雾，四周层次丰富清透，古意盎然。
- **英文正向**：
  > Traditional Chinese gongbi fine-line and Song-style pale mineral watercolor square still-life scene, 1:1 full-bleed composition with an atmospheric meditation tearoom background. Resting on a quiet wooden tea table in the foreground: a graceful pale celadon teapot beside a thin moon-white porcelain teacup holding faint bamboo-green tea with soft rising steam. Behind it, subtle rice-paper lattice window light and gentle pale bamboo-green mist washes fill the square frame, calm and refined.

### 02c 问心（`meditation_inquire`）
- **中文正向**：
  > 一幅传统中国工笔细描与宋画淡彩手绘方形小景，1:1满幅构图，充满画面的清冷幽寂水墨氛围背景。前景居中是一面置於木座上的古朴云纹青铜古水镜，镜面如止水般泛起几圈极细淡墨涟漪，涟漪中心倒映一瓣清雅素莲与一缕澄明青白气韵；背景铺展极淡花青与月白水墨夜雾、隐约一抹淡青弯月倒影与微弱飘渺墨云，主体清晰突出，意境孤高澄澈。
- **英文正向**：
  > Traditional Chinese gongbi fine-line and Song-style pale mineral watercolor square still-life scene, 1:1 full-bleed composition with a contemplative ink-wash atmosphere background. Centered in the foreground: an antique cloud-engraved bronze water mirror on a dark wooden stand, its still water surface rippling with fine pale ink rings reflecting a pure white lotus petal and a faint cyan aura. The background washes into pale mineral indigo mist with a subtle crescent moon shimmer and drifting soft ink clouds, poetic and tranquil.

---

## 【03】蒲团空位占位图（`1:1` 方幅｜满幅带禅室背景｜不透底）

- **用途说明**：仅在静心观/戒律院蒲团未放入弟子时作为空位占位图（未解锁态由程序灰化叠锁）；拖入弟子后直接切换展示带五行氛围背景的弟子半身像，不再叠层。

### 中文正向提示词
> 一幅传统中国工笔淡彩与宋画写意手绘方形静物小景，1:1满幅构图，描绘清幽道观禅室内一处静待修行的空余蒲团席位。画面中央偏下微俯视角摆着一只古朴素雅的圆形手工草编道家打坐蒲团，细密同心圆草编纹路以极细淡墨勾勒、温润浅米黄与淡赭石水彩晕染；蒲团安放在极浅淡的横向木质禅台之上，四周铺展温和匀净的浅米白宣纸柔光与极淡竹青墨雾背景，一侧边缘隐约透出一缕素雅窗棂光影与淡青微烟，主体占画幅六成，整体清透空灵。

### 英文正向提示词
> Traditional Chinese gongbi and Song-style ink-wash square still-life scene, 1:1 full-bleed composition depicting an empty meditation cushion spot inside a serene Taoist hall. Centered slightly below middle at a gentle forty-five-degree view sits a rustic round hand-woven straw meditation cushion with fine ink-drawn braid textures and warm pale beige-ochre washes, resting on a pale light-ink wooden floor platform. Soft warm rice-paper daylight, faint bamboo-grey mist, and subtle window-lattice light wash gently across the background, tranquil, spacious, and understated.

---

## 独立通用负向词底包（严格隔离）

> ⚠️ **仅限 SD / Flux / 即梦等具备独立「负向提示词栏」的工具使用；Banana 单框严禁粘贴！**

- **中文负向**：
  > 人物，现代室内装潢，现代沙发地毯，现代茶杯马克杯，3D渲染，欧美写实光影，塑料反光，金属强高光，高饱和荧光色，霓虹发光，卡通Q版，赛璐璐厚描边，发黄做旧牛皮纸，污渍脏灰，多余文字，书法题跋，印章，水印，签名，豆包AI生成
- **英文负向**：
  > human figure, modern interior, modern furniture, modern mug, 3D render, photorealistic lighting, glossy plastic or metallic specular highlights, neon glow, oversaturated colors, chibi, cel-shading, thick outlines, aged yellow parchment, dirty muddy stain, text, calligraphy, seal stamp, watermark, signature
