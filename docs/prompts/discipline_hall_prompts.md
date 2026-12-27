# 《问心秘境》戒律院大屏内景与组件 AI 提示词文档（v4.0 非叠层带背景版）

> **规范依据**：[WXMJ_ArtStyleGuide.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md) ｜ [UI_UX_SPEC.md](file:///f:/AIGame/WenXinMiJing/docs/UI_UX_SPEC.md) ｜ [ART_ASSET_LIST.md](file:///f:/AIGame/WenXinMiJing/docs/ART_ASSET_LIST.md)  
> **参考锚点**：[静心观禅室内景底图.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/静心观禅室内景底图.jpeg)

按 **v4.0 分层规则**：戒律院二动作图标（自律 / 戒断）无多层覆盖需求，改为 **自带清肃国画氛围背景的满幅 `1:1` 方图（不转透底）**；空蒲团占位图与蒲团切换机制与静心观一致（空位用带背景的 `meditation_cushion`，拖入弟子后直接切换为带五行背景的半身像）。

| 编号 | 资产名称 | 画幅比例 | 背景规则（v4.0） | 目标路径 |
| :---: | :--- | :---: | :--- | :--- |
| **01** | 戒律院清肃内景底图 | `16:9` 横幅 | 满幅戒律院留白内景 | `public/assets/images/scenes/sect_discipline_interior.jpeg` |
| **02a** | 动作图标：自律（固化） | `1:1` 方幅 | 满幅带淡金云纹宣纸案台底景（不透底） | `public/assets/images/icons/discipline_self.jpeg` |
| **02b** | 动作图标：戒断（消除） | `1:1` 方幅 | 满幅带冷青松影水墨底景（不透底） | `public/assets/images/icons/discipline_abstain.jpeg` |

> **v3.1/v4.0 投喂铁律**：在 Banana 等单框模型中，**仅复制每项下的「正向提示词」**，严禁把文末「独立负向词底包」或任何否定句混入正向框。

---

## 【01】戒律院清肃内景底图（`16:9` 横幅）

### 中文正向提示词
> 一幅传统宋明新国风水墨写意与界画淡彩横幅画卷，16:9横幅，描绘一座端方清肃的古代仙门戒律院殿堂内景。画面遵循“四角框景、中部大面积极浅留白”的布局：左右两侧与顶部四角以苍劲沉墨细笔勾勒端方深木廊柱、素雅花格隔扇屏风、窗外稀疏冷青古松枝与隐约石阶雾气；殿堂右侧边角陈设一张素净硬木经案，案上端放一枚青玉镇纸与一柄素木戒尺；整个画面中部约七成区域保持极其清透匀净的温润浅米白微湿墨云雾留白，下方地面以几笔极轻淡的横向冷青灰与浅墨擦笔概括整齐青石砖地，笔触清劲端庄、留白充裕，意境肃穆澄明。

### 英文正向提示词
> Traditional Song-Ming Chinese ink wash and delicate gongbi architectural painting in 16:9 horizontal composition, depicting a solemn and serene ancient Taoist discipline hall interior. Framed gently around the four corners and edges by dignified dark-ink wooden pillars, refined lattice partition screens, sparse cool-pine branches and misty stone steps glimpsed outside, with a neat dark-wood ritual desk tucked near the far right corner holding a celadon jade paperweight and a plain wooden discipline ruler. The central seventy percent of the composition remains extraordinarily clean, airy, and open in warm pale rice-paper off-white and subtle translucent pale mineral mist washes, with minimal faint horizontal cool-grey and pale-ink dry-brush strokes suggesting quiet bluestone tiles, exuding upright stillness, order, and spacious breathing room.

---

## 【02a / 02b】二动作满幅带背景图标（`1:1` 方幅｜不透底）

### 02a 自律（`discipline_self`）
- **中文正向**：
  > 一幅传统中国工笔细描与宋画淡彩手绘方形静物小景，1:1满幅构图，充满画面的端方素雅宣纸与淡金云纹氛围背景。前景硬木经案之上居中安放一方青白古玉篆印，印顶雕琢温润沉雅的淡鎏金云纹印纽，旁斜倚一卷系着淡金丝带的素白玉简；背景铺展柔和的暖米白宣纸与极淡浅金云气晕染，隐约可见几笔素雅花格屏风暗影，主体清晰端正、沉静守恒。
- **英文正向**：
  > Traditional Chinese gongbi fine-line and Song-style pale mineral watercolor square still-life scene, 1:1 full-bleed composition with a dignified atmospheric background. Centered on a dark wood ritual desk in the foreground: a square pale celadon-white antique jade seal topped with a muted pale antique-gold cloud finial beside a rolled white jade scroll tied with a pale gold silk ribbon. Soft warm rice-paper mist, faint pale-gold cloud washes, and subtle lattice screen shadows fill the backdrop, solemn and steadfast.

### 02b 戒断（`discipline_abstain`）
- **中文正向**：
  > 一幅传统中国工笔细描与宋画淡彩手绘方形静物小景，1:1满幅构图，充满画面的清冽冷青水墨松影氛围背景。前景素青石台之上斜置一柄冷银细锋古风小戒刀，刀锋旁几缕淡焦墨枯藤与极克制暗绛红细丝一分为二轻轻飘散，石面伴有一滴澄澈淡青白清露；背景铺陈清透的冷青灰宣纸水墨薄雾与一角疏朗淡墨松枝剪影，构图锐利清冽、明净祛垢。
- **英文正向**：
  > Traditional Chinese gongbi fine-line and Song-style pale mineral watercolor square still-life scene, 1:1 full-bleed composition with a crisp cool-ink atmosphere background. Resting across a pale bluestone slab in the foreground: a slender cool-silver antique ritual knife beside severed wisps of pale charcoal-ink withered vines and muted dark-crimson threads drifting apart, with a clear pale-cyan dewdrop nearby. Translucent cool-grey rice-paper mist and sparse faint pine-branch ink silhouettes wash gently across the backdrop, sharp, pure, and clear.

---

## 独立通用负向词底包（严格隔离）

> ⚠️ **仅限 SD / Flux / 即梦等具备独立「负向提示词栏」的工具使用；Banana 单框严禁粘贴！**

- **中文负向**：
  > 现代办公室法庭，现代剪刀手术刀，血腥断肢，3D渲染，欧美写实光影，塑料反光，金属强高光，高饱和荧光色，霓虹发光，卡通Q版，赛璐璐厚描边，发黄做旧牛皮纸，污渍脏灰，人物，多余文字，书法题跋，印章文字，水印，签名，豆包AI生成
- **英文负向**：
  > modern courtroom, modern scissors, scalpel, gore, 3D render, photorealistic lighting, glossy plastic or metallic specular highlights, neon glow, oversaturated colors, chibi, cel-shading, thick outlines, aged yellow parchment, dirty muddy stain, human figure, text, calligraphy, gibberish seal script, watermark, signature
