# 《问心秘境》金属性女修全套画面 AI 提示词文档（v3.1 定标归档版）

> **规范依据**：[全局美术规范（Art Style Guide）](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md) ｜ [游戏设计文档（GDD）](file:///f:/AIGame/WenXinMiJing/docs/WXMJgdd.md) ｜ [UI_UX_SPEC.md](file:///f:/AIGame/WenXinMiJing/docs/UI_UX_SPEC.md)  
> **全套已定标母本（Style Anchors，共 11 张）**：[金女修站立立绘.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修站立立绘.jpeg) ｜ [金女修战斗准备.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修战斗准备.jpeg) ｜ [金女修攻击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg) ｜ [金女修受击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修受击.jpeg) ｜ [金女修濒死拄剑.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修濒死拄剑.jpeg) ｜ [金女修吃药.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修吃药.jpeg) ｜ [金女修半身.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修半身.jpeg) ｜ [金女修道心通明.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修道心通明.jpeg) ｜ [金女修入魔.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修入魔.jpeg) ｜ [金女修魔化.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修魔化.jpeg) ｜ [金女修阵亡.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修阵亡.jpeg)

依据最新修订的 [WXMJ_ArtStyleGuide.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md#L37-L94) 第三章与第五章资产边界（已取消独立绘制`施法`、`遁走/撤退`、`行走/移动`），金属性女修**必须单独出图的画面精简为 9 类 11 张**（6 核心姿态 + 半身头像 + 3 道心大特写 + 阵亡遗物占位），现已**全部完成定标**，后续可直接作为木/水/火/土四系弟子的扩产复用提示词模板；其余施法、换位、遁走、魔化战斗态、心魔镜像、眩晕/护盾等异常态均走程序/Shader 复用，无需出图。

本版已根据 Banana 实测反馈完成全套 **v3.1 校准**：
1. 全面清零“立绘 / 横版 / 2D / 侧视图 / illustration / sprite”等数码游戏原画触发词，回归纯粹传统手绘水墨淡彩语境；
2. 全面清零正向词中的否定句式（“不要/严禁/避免/无……”）与负面词汇，消除多模态模型“粉红大象”反向激活效应；
3. 角色与遗物抠图资产统一采用**纯净纯白背景**（不再包含生宣/纤维等纸张肌理描述，防止背景泛灰泛黄）；
4. 明确锁死 **8.5 头身极修长比例** 与 **四层兼工带写笔墨反差**（面部淡工笔 / 广袖虚晕染 / 衣摆与发梢重墨枯笔飞白 / 配饰精描）。

---

## 资产总览速查表

| 编号 | 画面名称 | 画幅比例 | 严格朝向 | 当前状态 |
| :---: | :--- | :---: | :---: | :--- |
| **01** | 站立立绘 | `2:3` 竖幅 | 正面微侧 | ✅ 已定标（[金女修站立立绘.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修站立立绘.jpeg)） |
| **02** | 战斗准备 | `2:3` 竖幅 | 严格朝右 | ✅ 已定标（[金女修战斗准备.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修战斗准备.jpeg)） |
| **03** | 横剑攻击 | `16:9` 横幅 | 严格朝右 | ✅ 已定标（[金女修攻击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg)） |
| **04** | 受击 / 格挡后撤 | `16:9` 横幅 | 严格朝右 | ✅ 已定标（[金女修受击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修受击.jpeg)） |
| **05** | 濒死拄剑 | `2:3` 竖幅 | 严格朝右 | ✅ 已定标（[金女修濒死拄剑.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修濒死拄剑.jpeg)） |
| **06** | 吃药 / 服丹 | `2:3` 竖幅 | 严格朝右 | ✅ 已定标（[金女修吃药.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修吃药.jpeg)） |
| **07** | 角色半身肖像 | `1:1` 方幅 | 正面微侧向右 | ✅ 已定标（[金女修半身.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修半身.jpeg)） |
| **08a** | 道心「通明」（+100）半身大特写 | `16:9` 横幅 | 微侧向右居中特写 | ✅ 已定标（[金女修道心通明.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修道心通明.jpeg)） |
| **08b** | 道心「蒙尘·入魔」（-100）半身大特写 | `16:9` 横幅 | 微侧向右居中特写 | ✅ 已定标（[金女修入魔.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修入魔.jpeg)） |
| **08c** | 道心「破碎·魔化」（-200）半身大特写 | `16:9` 横幅 | 微侧向右居中特写 | ✅ 已定标（[金女修魔化.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修魔化.jpeg)） |
| **09** | 永久阵亡遗物占位画（金系剑修版） | `1:1` 方幅（亦可切 `2:3`） | 静物构图（纯器物遗留） | ✅ 已定标（[金女修阵亡.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修阵亡.jpeg)） |

---

## 一、全局锁定模块（v3.1 实测校准版）

### 1.1 角色外观与 8.5 头身锁死锚点
从三张基准母本提取并锁死的唯一人设：
- **比例与体态**：20–24 岁成年女性修仙者，**极修长的 8.5 头身古典仙侠比例**（小首纤颈、窄肩细腰、垂坠修长的轻纱裙身，鹤立轻盈）。
- **面部工笔**：严格遵循宋明工笔仕女细铁线描，清秀瓜子脸、冷白素净瓷肌（常规态**不写任何眼尾微红或腮红词**，防二次元腮红）、微扬细长淡墨剑眉、细长丹凤眼与高纯度焦黑瞳孔、淡豆沙极浅素唇，气质孤绝克制。
- **发型与头饰**：浓密乌黑长发，额前中分极少垂鬓，头顶束高圆丸子道髻，余发披散至腰下；发髻根部配**素青白玉环发冠**（中嵌椭圆浅青玉），横向斜插一根**素银细长发簪**。
- **服饰与配饰**：交领右衽多层次古风道袍——素白中衣领边 + 月白浅青灰交领长衫 + 极轻薄半透明月白广袖大氅（局部极淡浅青灰与微弱淡赭石湿画水彩晕染）；高腰青灰宽织锦腰带正中嵌**菱形浅青玉扣**；腰右侧悬细珠链与**圆形镂空青玉佩**配浅青灰双流苏；多层月白青灰长裙及踝；脚穿浅青灰古风翘头布履。
- **兵器（严格单柄）**：一柄**细长古风冷银灰直剑**，如意云纹银灰小护手，黑墨缠柄，剑首系浅青灰短流苏剑穗。

### 1.2 四层“兼工带写”核心笔墨反差
每张正向提示词均围绕以下四层结构控制轻重虚实反差：
1. **面部极精淡工笔**：极细极淡墨线勾勒瓜子脸、细长淡墨剑眉、丹凤眼焦黑瞳孔，冷白素面留白通透。
2. **衣身与广袖极虚半透明晕染**：大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画层层罩染，外衫轻薄如蝉翼透光，边缘极轻极虚、水痕化入纯白留白。
3. **衣摆折角、袖口与发梢粗犷重墨枯笔飞白**：在广袖大折转处、长袍底摆转角及长发末端，骤然以中侧锋焦黑重墨顿挫压形，顺势拖出粗犷干裂、散锋留白的苍劲枯笔飞白笔触，外缘虚实断续、线墨交融。
4. **配饰精描点睛**：发冠、素银细簪、菱形青玉扣、圆青玉佩双流苏与云纹小剑格保留精细淡墨工笔勾勒。

### 1.3 模型投喂铁律（Banana 单框 vs 独立负向栏工具）
1. **Banana 等单输入框原生多模态模型**：**只复制粘贴第二章每张的「正向提示词」段落**，严禁将「独立负向词」或任何“不要/禁止/避免/无……”字眼混入正向框，彻底杜绝“粉红大象”反向激活。
2. **纯白抠图背景规范**：人物单体与静物遗物资产统一只写**纯净纯白背景**，不再写“生宣纸/宣纸纤维/纸纹”，保证背景洁净纯白、不泛灰泛黄。
3. **大跨度动态双图垫图法**：后续扩产或微调 `04`–`08c` 时，建议同时垫入「图 1 [金女修站立立绘.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修站立立绘.jpeg) 锁人设与宋明工笔五官」+「图 2 [金女修攻击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg) 锁大动态下的散锋枯笔飞白笔触」。生成 `09` 静物画时不要垫入人物全身图，避免误出人像。

### 1.4 全局通用负向词底包（严格隔离）
> ⚠️ **使用限制：以下负向词仅用于 SD / Flux / 即梦等带有独立「负向提示词栏」的工具；在 Banana 单框中请勿复制粘贴！**

- **通用中文负向**：
  > 数码板绘，闭合光滑黑线稿，均匀粗细线条，软笔刷平涂，赛璐璐，二次元，国漫插画，2D游戏立绘，现代腮红，Q版大头大眼，网红锥子脸，3D渲染，厚涂油画，欧美写实光影，塑料反光，金属强高光，高饱和荧光色，霓虹发光，全身发光法阵，大翅膀，厚重铠甲，现代剪裁，短裙紧身衣，高跟鞋，复杂风景背景，地面，脚底黑色椭圆投影，发黄做旧牛皮纸，污渍脏灰底，裁切头部、发髻、衣袖、鞋尖或剑尖，多余手臂，多余手指，手部畸变，剑身弯曲，双剑，背剑，更换发型或服饰，任何文字，书法题跋，乱码篆文，印章，水印，签名，豆包AI生成
- **通用英文负向**：
  > clean digital lineart, closed smooth outlines, uniform line weight, digital soft-brush shading, cel-shading, anime, manhua, 2D game sprite, modern anime blush, chibi proportions, oversized eyes, sharp chin, 3D render, impasto oil painting, photorealistic lighting, glossy plastic or metallic specular highlights, neon glow, oversaturated colors, floating magic circles, wings, heavy armor, modern clothing, short skirt, tight outfit, high heels, scenic background, floor, dark ground shadow blob, aged yellow parchment, dirty muddy background, cropped head or hairbun or sleeves or feet or sword tip, extra limbs, extra fingers, deformed hands, bent sword blade, dual swords, sword on back, changed hairstyle or costume, any text, calligraphy, gibberish seal, stamp, watermark, signature

---

## 二、金属性女修全套 11 张画面 v3.1 提示词（均已定标，可作扩产模板）

> **使用提示**：在 Banana 单框中，仅复制每张下的 **「正向提示词（中文）」** 或 **「正向提示词（英文）」**；只有使用带独立负向栏的生图工具时，才将最末的「独立负向词」填入对应负向栏。

---

### 【01】站立立绘（✅ 已定标｜对应母本：[金女修站立立绘.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修站立立绘.jpeg)）
- **规格**：`2:3` 竖幅｜**朝向**：正面微侧｜**对应参考**：[金女修站立立绘.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修站立立绘.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【极修长体态与姿态】**
  > 参考图中的清冷金属性女剑修，保持**极修长的8.5头身古典仙侠比例**（小首纤颈、窄肩细腰、垂坠修长的轻纱裙身，鹤立轻盈）。正面微侧从容静立，身姿挺拔舒展；右手自然垂握一柄细长冷银灰古风直剑（剑尖斜指左下方），左手自然垂于身侧指节微曲，神情清冷孤绝而沉静。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：严格沿用参考图传统宋明工笔仕女细铁线描，以极细极淡的墨线勾勒瓜子脸、微扬细长淡墨剑眉、细长丹凤眼与高纯度焦黑瞳孔，冷白素净瓷肌、极浅淡素唇，面容疏离克制、留白通透。
  > 2. **衣身与广袖极虚半透明晕染**：交领右衽素白中衣领、月白与浅青灰多层轻纱广袖长袍，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画层层罩染，外衫轻薄如蝉翼透光，边缘线条极轻极虚、水痕晕染自然化入纯白留白。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——在广袖大折转处、长袍底摆转角及向两侧轻盈飘散的长发末端，骤然以中侧锋焦黑重墨顿挫压形，顺势拖出粗犷干裂、散锋留白的苍劲枯笔飞白笔触，衣袍外缘虚实断续、线墨交融。
  > 4. **精描配饰点睛**：焦黑高圆丸子道髻配素青白玉环发冠与横向素银细长发簪，高腰青灰宽织锦腰带正中嵌菱形浅青玉扣，腰右侧悬垂细珠链、圆形镂空青玉佩与浅青灰双流苏，脚穿浅青灰古风翘头布履；发簪、玉扣、玉佩与云纹小剑格、黑柄、短剑穗保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物完整置于画幅中央，高髻银簪、舒展广袖、飞白长发、下摆鞋履与左下方剑尖全部完整落于画幅之内，四周留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: The aloof metal-element female sword cultivator from the reference, rendered in an **ultra-slender 8.5-head-tall classical immortal silhouette** (delicate small head, slender neck, narrow shoulders, slim waist, elongated flowing floor-length robes). Composed front three-quarter standing pose: right hand naturally lowered holding her single slender straight silver-grey Chinese jian sword angled downward-left, left hand relaxed gracefully at her side, serene and detached presence.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, faint delicate ink contours, slender arched ink eyebrows, narrow aloof phoenix eyes with dense jet-black pupils, pale muted lips, serene and sparse.
  > 2. **Ethereal Sheer Watercolor Sleeves**: Layered crossed-collar white inner collar and sheer translucent moonlight-white wide-sleeved robes painted with watery transparent washes of pale cyan-grey and faint pale ochre, gossamer-thin overlapping layers with soft fading watermarks melting into airy white space.
  > 3. **Bold Rough Dry-Brush Ink Accents**: In sharp contrast to the airy pale washes, the turning corners of the wide sleeves, the outer folds of the elongated skirt hem, and the softly drifting tips of her long black hair strike suddenly with heavy charred-black calligraphic strokes that drag out into **rough, broken, split-bristle dry-brush feibai streaks**, keeping the outer silhouette organic, broken, and breathing into the blank white space.
  > 4. **Crisp Focal Ornaments**: Jet-black high topknot bun with pale celadon jade circlet and horizontal thin silver hairpin, pale cyan-grey high waist sash with diamond celadon jade clasp, hanging beaded circular hollow celadon jade pendant with twin tassels on the right hip, upturned pale cyan cloth shoes, and small cloud-motif silver sword guard with dark grip and short pale cyan tassel—each finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background; the entire figure—from the top hairpin and drifting hair tips to the cloth shoes and sword tip—rests comfortably inside the frame surrounded by generous clean white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 过度动态奔跑姿势，侧面完全背对，夸张摆拍。  
  > **英文**：Generic Negative + dynamic running pose, full back view, exaggerated theatrical pose.

---

### 【02】战斗准备（✅ 已定标｜对应母本：[金女修战斗准备.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修战斗准备.jpeg)）
- **规格**：`2:3` 竖幅｜**朝向**：**严格朝右**｜**对应参考**：[金女修战斗准备.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修战斗准备.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【极修长体态与起手姿态】**
  > 参考图中的清冷金属性女剑修，保持**极修长的8.5头身古典仙侠比例**（小首纤颈、窄肩细腰、垂坠修长的轻纱裙身，鹤立轻盈）。全身面向画面右侧呈古风持剑起手式：重心微沉迈出轻盈弓步，左足在前、右足在后，身姿微侧向右凝神戒备；右手于胸腹前稳握单柄细长冷银灰古风直剑，剑身笔直斜指右上方；左手抬至胸前右侧竖起修长优雅的道家双指剑诀护于剑侧，清冷目光平视右方。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：严格沿用参考图传统宋明工笔仕女细铁线描，以极细极淡的墨线勾勒瓜子脸、微扬细长淡墨剑眉、细长凤眼与高纯度焦黑瞳孔，冷白素净瓷肌、极浅淡素唇，面容疏离克制、留白通透。
  > 2. **衣身与广袖极虚半透明晕染**：交领右衽素白中衣领、月白与浅青灰多层轻纱广袖长袍，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画层层罩染，外衫轻薄如蝉翼透光，边缘线条极轻极虚、水痕晕染自然化入纯白留白。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——在广袖大折转处、长袍底摆转角及向左疾扬的长发末端，骤然以中侧锋焦黑重墨顿挫压形，顺势拖出粗犷干裂、散锋留白的苍劲枯笔飞白笔触，衣袍外缘虚实断续、线墨交融。
  > 4. **精描配饰点睛**：焦黑高圆丸子道髻配素青白玉环发冠与横向素银细长发簪，高腰青灰宽织锦腰带正中嵌菱形浅青玉扣，腰侧悬垂细珠链、圆形镂空青玉佩与浅青灰双流苏，脚穿浅青灰古风翘头布履；发簪、玉扣、玉佩与云纹小剑格保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物完整置于画幅中央，高髻银簪、舒展广袖、飞白长发、下摆鞋履与右上方剑尖全部完整落于画幅之内，四周留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: The aloof metal-element female sword cultivator from the reference, rendered in an **ultra-slender 8.5-head-tall classical immortal silhouette** (delicate small head, slender neck, narrow shoulders, slim waist, elongated flowing floor-length robes). Strictly facing right in a poised classical Chinese martial arts sword-guard stance: graceful balanced lunge with left foot forward, right hand gripping her single slender straight silver-grey Chinese jian sword angled diagonally upward-right across her torso, left hand raised near the blade in an elegant upright Daoist two-finger sword seal, calm sharp gaze toward the right.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, faint delicate ink contours, slender arched ink eyebrows, narrow aloof phoenix eyes with dense jet-black pupils, pale muted lips, serene and sparse.
  > 2. **Ethereal Sheer Watercolor Sleeves**: Layered crossed-collar white inner collar and sheer translucent moonlight-white wide-sleeved robes painted with watery transparent washes of pale cyan-grey and faint pale ochre, gossamer-thin overlapping layers with soft fading watermarks melting into airy white space.
  > 3. **Bold Rough Dry-Brush Ink Accents**: In sharp contrast to the airy pale washes, the turning corners of the wide sleeves, the outer folds of the elongated skirt hem, and the wind-swept tips of her flowing black hair strike suddenly with heavy charred-black calligraphic strokes that drag out into **rough, broken, split-bristle dry-brush feibai streaks**, keeping the outer silhouette organic, broken, and breathing into the blank white space.
  > 4. **Crisp Focal Ornaments**: Jet-black high topknot bun with pale celadon jade circlet and horizontal thin silver hairpin, pale cyan-grey high waist sash with diamond celadon jade clasp, hanging beaded circular hollow celadon jade pendant with twin tassels, upturned pale cyan cloth shoes, and small cloud-motif silver sword guard—each finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background; the entire figure—from the top hairpin and sweeping hair tips to the cloth shoes and upper-right sword tip—rests comfortably inside the frame surrounded by generous clean white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 面向左侧，正面呆板站立，双手大剑扛肩姿势，武器发光。  
  > **英文**：Generic Negative + facing left, stiff frontal idle pose, two-handed greatsword over shoulder, glowing weapon.

---

### 【03】横剑攻击（✅ 已定标｜对应母本：[金女修攻击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg)）
- **规格**：`16:9` 横幅｜**朝向**：**严格朝右**｜**对应参考**：[金女修攻击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向构图。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【极修长体态与突刺姿态】**
  > 参考图中的清冷金属性女剑修，保持**极修长的8.5头身古典仙侠比例**（小首纤颈、窄肩细腰、修长舒展的轻纱裙身）。全身严格面向画面右侧大跨步前冲平刺出剑：右足大幅向前跨步弓起，左足后蹬伸展，躯干顺势向右前方倾压；右臂平直全力向右前方伸出，稳握单柄细长冷银灰古风直剑水平延伸向画面右侧，剑锋尖端顺势甩出一道锐利苍劲的干笔枯墨飞白笔锋；左臂向后舒展平衡身形，清冷目光凛冽凝视右侧前方。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描勾勒冷白瓜子脸、微扬细长淡墨剑眉、细长凤眼焦黑墨瞳与极浅淡素唇，面容沉静凛冽、留白通透。
  > 2. **衣身与广袖极虚半透明晕染**：交领右衽素白中衣领、月白与浅青灰多层轻纱广袖长袍，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画层层罩染，大袖与长裙受冲势向画面左侧大幅翻卷飞扬，轻薄如蝉翼透光，边缘极轻极虚、水痕晕染自然化入纯白留白。
  > 3. **衣摆折角、发梢与剑锋粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——在向左侧疾扬飘散的浓密黑发末端、广袖大折转处、长裙后摆边缘及右侧剑尖末端，骤然以中侧锋焦黑重墨顿挫压形，拖出粗犷干裂、散锋留白的苍劲枯笔飞白笔触，动势凌厉且线墨交融。
  > 4. **精描配饰点睛**：焦黑高圆丸子道髻配素青白玉环发冠与横向素银细簪，高腰青灰宽带菱形青玉扣、圆青玉佩与双流苏向左侧飘带牵引，浅青灰古风翘头布履；发饰、玉扣、玉佩与云纹小剑格保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物位于画幅偏中左、长剑向右侧水平舒展，高髻银簪、向左飞扬的广袖发丝、鞋履与最右侧剑尖飞白全部完整落于画幅之内，四周与四角留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: The aloof metal-element female sword cultivator from the reference, rendered in an **ultra-slender 8.5-head-tall classical immortal silhouette** (delicate small head, slender neck, narrow shoulders, slim waist, elongated flowing robes). Strictly facing right in a swift forward-lunging horizontal sword thrust: wide athletic lunge toward the right with torso leaning forward, right arm extended horizontally right holding her single slender straight silver-grey Chinese jian sword pointing straight right, with a crisp rough dry-brush feibai ink flick trailing off the sword tip; left arm sweeping backward for balance, sharp calm gaze directed right.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, faint delicate ink contours, slender arched ink eyebrows, narrow aloof phoenix eyes with dense jet-black pupils, pale muted lips.
  > 2. **Ethereal Sheer Watercolor Sleeves**: Layered crossed-collar white inner collar and sheer translucent moonlight-white wide-sleeved robes painted with watery transparent washes of pale cyan-grey and faint pale ochre, billowing strongly leftward behind her in gossamer-thin overlapping layers with soft fading watermarks melting into white space.
  > 3. **Bold Rough Dry-Brush Ink Accents**: In sharp contrast to the airy pale washes, the wind-whipped ends of her black hair, the turning folds of the wide sleeves and elongated skirt trailing leftward, and the far tip of her sword strike with heavy charred-black calligraphic strokes that drag out into **rough, broken, split-bristle dry-brush feibai streaks**, keeping the outer silhouette organic and breathing with speed.
  > 4. **Crisp Focal Ornaments**: Jet-black high topknot bun with pale celadon jade circlet and horizontal thin silver hairpin, pale cyan-grey high waist sash with diamond celadon jade clasp, trailing circular hollow celadon jade pendant with twin tassels, upturned pale cyan cloth shoes, and small cloud-motif silver sword guard—each finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background; figure positioned center-left with the sword stretching right, completely inside the frame from hairpin and leftward sleeves to shoes and rightmost sword tip, surrounded by generous spotless white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 面向左侧，激光剑光，金色爆炸粒子，血迹飞溅，右下角任何文字或水印。  
  > **英文**：Generic Negative + facing left, laser sword beam, golden explosion particles, blood splatter, any corner text or watermark.

---

### 【04】受击 / 格挡后撤（✅ 已定标｜对应母本：[金女修受击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修受击.jpeg)）
- **规格**：`16:9` 横幅｜**朝向**：**严格朝右**｜**对应参考**：[金女修受击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修受击.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向构图。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【极修长体态与格挡后撤姿态】**
  > 参考图中的清冷金属性女剑修，保持**极修长的8.5头身古典仙侠比例**（小首纤颈、窄肩细腰、垂坠修长的轻纱裙身）。全身严格面向画面右侧，承受来自右侧的沉重震荡向左侧错步滑退：双足错步蹬稳向后滑移，上身顺势微向左侧后倾卸力；右手紧握单柄细长冷银灰古风直剑横架胸前斜向格挡护身，左手微扬于肩侧稳住身姿并护住广袖。神情清冷隐忍，柳叶剑眉微蹙，细长丹凤眼依旧沉着紧盯右侧来敌，克制刚毅。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描勾勒冷白素净瓜子脸、微蹙细长淡墨剑眉、丹凤眼焦黑瞳孔与微抿极浅素唇，保留清冷留白质感。
  > 2. **衣身与广袖极虚半透明晕染**：交领右衽素白中衣领、月白与浅青灰多层轻纱广袖长袍保持完整整洁，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画层层罩染，广袖与长裙受右侧来风冲击向左侧翻卷鼓荡，外衫轻薄透光，边缘线条极轻极虚、水痕自然化入纯白留白。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——向左侧剧烈扬起的浓密黑发末端、广袖翻卷折角及长裙底摆转角处，骤然以中侧锋焦黑重墨顿挫压形，拖出粗犷干裂、散锋留白的苍劲枯笔飞白笔触，并在剑格与袖缘外侧点染几星极细微的枯墨飞白墨点表现格挡震荡气劲。
  > 4. **精描配饰点睛**：焦黑高圆丸子道髻配素青白玉环发冠与横向素银细簪，高腰青灰宽带菱形青玉扣、圆青玉佩与双流苏随身形向左侧轻摆，浅青灰古风翘头布履；发饰、玉扣、玉佩与云纹小剑格保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物完整置于画幅中央，高髻银簪、向左侧翻涌的广袖飞白、鞋履与斜架直剑全部完整落于画幅之内，四周留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: The aloof metal-element female sword cultivator from the reference, rendered in an **ultra-slender 8.5-head-tall classical immortal silhouette** (delicate small head, slender neck, narrow shoulders, slim waist, elongated flowing robes). Strictly facing right while recoiling and sliding backward to the left from a heavy strike coming from the right: staggered defensive footwork sliding back, torso leaning slightly leftward to absorb force, right hand gripping her single slender straight silver-grey Chinese jian sword held diagonally across her chest in a firm parry guard, left hand raised near her shoulder for balance. Composed, enduring expression with slightly knitted brows and sharp eyes locked onto the right.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, faint delicate ink contours, slightly furrowed slender ink eyebrows, narrow phoenix eyes with dense jet-black pupils, pale muted lips.
  > 2. **Ethereal Sheer Watercolor Sleeves**: Intact layered crossed-collar white inner collar and sheer translucent moonlight-white wide-sleeved robes painted with watery transparent washes of pale cyan-grey and faint pale ochre, billowing strongly leftward in gossamer-thin overlapping layers with soft fading watermarks melting into airy white space.
  > 3. **Bold Rough Dry-Brush Ink Accents**: In sharp contrast to the airy pale washes, the wind-whipped ends of her black hair, the turning folds of the wide sleeves, and the elongated skirt hems strike with heavy charred-black calligraphic strokes dragging out into **rough, broken, split-bristle dry-brush feibai streaks**, accompanied by a few tiny crisp dry-ink droplets near the guard to suggest parry impact force.
  > 4. **Crisp Focal Ornaments**: Jet-black high topknot bun with pale celadon jade circlet and horizontal thin silver hairpin, pale cyan-grey high waist sash with diamond celadon jade clasp, swinging circular hollow celadon jade pendant with twin tassels, upturned pale cyan cloth shoes, and small cloud-motif silver sword guard—each finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background; the entire figure—from hairpin and leftward-sweeping sleeves to cloth shoes and sword tip—rests comfortably inside the frame surrounded by generous clean white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 面向左侧，倒地昏迷，流血吐血，血浆飞溅，爆衣破损卖肉，夸张漫画挨打星星眼，护盾发光罩，冲击波爆炸特效。  
  > **英文**：Generic Negative + facing left, lying on ground, bleeding or spitting blood, gore, ripped revealing clothes, comedic cartoon hurt face, glowing energy shield bubble, explosion shockwave VFX.

---

### 【05】濒死拄剑（✅ 已定标｜对应母本：[金女修濒死拄剑.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修濒死拄剑.jpeg)）
- **规格**：`2:3` 竖幅｜**朝向**：**严格朝右**｜**对应参考**：[金女修濒死拄剑.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修濒死拄剑.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【极修长体态与重伤拄剑姿态】**
  > 参考图中的清冷金属性女剑修，保持**极修长的8.5头身古典仙侠比例**（小首纤颈、窄肩细腰、垂坠修长的轻纱裙身）。全身严格面向画面右侧，呈重伤力竭却仍倔强挺立的拄剑姿：右膝微屈半蹲、左足前撑稳住残躯，上身略微前倾，右手紧握单柄细长冷银灰古风直剑的剑柄、将笔直剑身垂直斜撑抵住下方纯白留白处借力支身，左手轻扶胸前或右臂衣袖强行吐纳调息。神情苍白隐忍，柳叶剑眉紧蹙，眼眸微沉却仍透出不屈寒光望向右侧。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描勾勒苍白素净瓜子脸、紧蹙淡墨剑眉、沉着丹凤眼焦黑瞳孔与淡素微抿薄唇；鬓角微松，几缕细碎焦墨发丝垂落颊边。
  > 2. **衣身与广袖极虚半透明晕染**：完整整洁的交领右衽素白中衣领、月白与浅青灰多层轻纱广袖长袍沉重垂坠，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画罩染，夹杂极克制的微弱淡灰尘晕，边缘线条极轻极虚、水痕自然化入纯白留白。
  > 3. **衣摆折角与散乱发梢粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——在半蹲垂曳的广袖褶皱折角、长裙拖地转角及微散披垂的黑发末端，骤然以中侧锋焦黑重墨顿挫压形，拖出粗犷干涩、散锋留白的苍劲枯笔飞白笔触，以焦干笔意衬托虚弱倔强之感。
  > 4. **精描配饰点睛**：微松的焦黑高圆丸子道髻依然佩戴素青白玉环发冠与横向素银细簪，高腰青灰宽带菱形青玉扣、圆青玉佩与双流苏，浅青灰古风翘头布履；发饰、玉扣、玉佩与云纹小剑格保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物完整置于画幅中央，高髻银簪、垂坠广袖、鞋履与向下斜撑的直剑剑尖全部完整落于画幅之内，四周留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: The aloof metal-element female sword cultivator from the reference, rendered in an **ultra-slender 8.5-head-tall classical immortal silhouette** (delicate small head, slender neck, narrow shoulders, slim waist, elongated flowing robes). Strictly facing right in a deeply exhausted yet stubbornly unyielding sword-propping pose: half-kneeling with torso leaning slightly forward, right hand gripping the hilt of her single slender straight silver-grey Chinese jian sword planted downward into the clean blank space to prop herself up, left hand pressing gently against her chest or sleeve to steady her breath. Pale, resolute, enduring expression with knitted eyebrows and weary yet fierce eyes looking right.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, tightly knitted slender ink eyebrows, narrow fierce phoenix eyes with dense jet-black pupils, pale muted lips, with a few loose dry-ink hair strands drifting across her cheek.
  > 2. **Ethereal Sheer Watercolor Sleeves**: Intact layered crossed-collar white inner collar and sheer translucent moonlight-white wide-sleeved robes draping heavily downward, painted with watery transparent washes of pale cyan-grey, faint pale ochre, and a trace of muted pale grey dust tint, soft fading watermarks melting into airy white space.
  > 3. **Bold Rough Dry-Brush Ink Accents**: In sharp contrast to the airy pale washes, the drooping folds of the wide sleeves, the heavy trailing turns of the elongated skirt, and the loosened ends of her black hair strike with heavy charred-black calligraphic strokes dragging out into **parched, rough, split-bristle dry-brush feibai streaks**, conveying exhaustion and stubborn poise.
  > 4. **Crisp Focal Ornaments**: Slightly loosened jet-black high topknot bun with pale celadon jade circlet and horizontal thin silver hairpin, pale cyan-grey high waist sash with diamond celadon jade clasp, circular hollow celadon jade pendant with twin tassels, upturned pale cyan cloth shoes, and small cloud-motif silver sword guard—each finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background; the entire figure—from hairpin and heavy sleeves to cloth shoes and planted sword tip—rests comfortably inside the frame surrounded by generous clean white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 面向左侧，大滩鲜血，血肉伤口，衣衫褴褛暴露皮肤，完全趴地死亡，哭泣痛哭，惨叫扭曲表情，骷髅头图标。  
  > **英文**：Generic Negative + facing left, blood puddle, gory wounds, torn revealing clothes, lying dead flat on ground, crying tears, screaming distorted face, skull icon.

---

### 【06】吃药 / 服丹（✅ 已定标｜对应母本：[金女修吃药.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修吃药.jpeg)）
- **规格**：`2:3` 竖幅｜**朝向**：**严格朝右**｜**对应参考**：[金女修吃药.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修吃药.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【极修长体态与服丹调息姿态】**
  > 参考图中的清冷金属性女剑修，保持**极修长的8.5头身古典仙侠比例**（小首纤颈、窄肩细腰、垂坠修长的轻纱裙身，鹤立轻盈）。全身严格面向画面右侧，呈优雅收敛的古风服丹调息姿：双足前后微错稳立，身姿微侧向右、头部极轻垂敛；左臂肘弯稳挽着那柄细长冷银灰古风直剑（剑尖斜垂指后下方，剑不离身），左掌轻托一只小巧素雅的古风白青瓷圆腹药瓶；右手纤指优雅拈起一粒极小素白微泛淡赭金温润色泽的仙丹轻送至唇边。神情静谧克制，眼睑微垂凝神吐纳调息。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部与纤手极精淡工笔**：传统宋明工笔仕女细铁线描勾勒冷白素净瓜子脸、微垂温静眼睑、淡墨细长剑眉与极浅素唇，精细描绘托瓷瓶与拈丹药的纤细手指。
  > 2. **衣身与广袖极虚半透明晕染**：交领右衽素白中衣领、月白与浅青灰多层轻纱广袖长袍，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画层层罩染，外衫轻薄如蝉翼透光，边缘线条极轻极虚、水痕晕染自然化入纯白留白。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——在广袖垂落大折转处、长袍底摆转角及向左柔缓飘拂的黑发末端，骤然以中侧锋焦黑重墨顿挫压形，顺势拖出粗犷干裂、散锋留白的苍劲枯笔飞白笔触，线墨交融。
  > 4. **精描配饰与瓷瓶点睛**：焦黑高圆丸子道髻配素青白玉环发冠与横向素银细簪，高腰青灰宽带菱形青玉扣、圆青玉佩与双流苏，浅青灰古风翘头布履；发簪、玉扣、玉佩、素白青瓷圆瓶及云纹小剑格保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物完整置于画幅中央，高髻银簪、瓷瓶丹药、舒展广袖、鞋履与斜垂剑尖全部完整落于画幅之内，四周留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: The aloof metal-element female sword cultivator from the reference, rendered in an **ultra-slender 8.5-head-tall classical immortal silhouette** (delicate small head, slender neck, narrow shoulders, slim waist, elongated flowing floor-length robes). Strictly facing right in a graceful, restrained elixir-taking stance: upright balanced posture angled right with head gently inclined; her left forearm securely cradles her single slender straight silver-grey Chinese jian sword angled cleanly downward-left while her left palm holds a small understated pale celadon-white porcelain medicine gourd bottle; her slender right fingers delicately lift a tiny matte pale-jade and warm-ochre elixir pill toward her lips. Serene, composed expression with eyes softly lowered in focused breath recovery.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face & Hands**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, calm lowered eyelids, slender ink eyebrows, pale muted lips, and the delicate fingers holding the pill and porcelain bottle.
  > 2. **Ethereal Sheer Watercolor Sleeves**: Layered crossed-collar white inner collar and sheer translucent moonlight-white wide-sleeved robes painted with watery transparent washes of pale cyan-grey and faint pale ochre, gossamer-thin overlapping layers with soft fading watermarks melting into airy white space.
  > 3. **Bold Rough Dry-Brush Ink Accents**: In sharp contrast to the airy pale washes, the turning corners of the wide sleeves, the outer folds of the elongated skirt hem, and the softly drifting tips of her black hair strike with heavy charred-black calligraphic strokes dragging out into **rough, broken, split-bristle dry-brush feibai streaks**, keeping the outer silhouette organic and breathing into white space.
  > 4. **Crisp Focal Ornaments & Porcelain Vial**: Jet-black high topknot bun with pale celadon jade circlet and horizontal thin silver hairpin, pale cyan-grey high waist sash with diamond celadon jade clasp, hanging circular hollow celadon jade pendant with twin tassels, upturned pale cyan cloth shoes, pale celadon porcelain medicine vial, and small cloud-motif silver sword guard—each finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background; the entire figure—from top hairpin and porcelain vial to cloth shoes and downward sword tip—rests comfortably inside the frame surrounded by generous clean white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 面向左侧，现代透明玻璃药水瓶，发光红色HP药剂，发光绿色治疗药水，西式魔法卷轴，绿色加号回血光环，丢弃长剑，大口灌酒夸张动作。  
  > **英文**：Generic Negative + facing left, modern glass potion bottle, glowing red HP potion, glowing green healing liquid, western magic scroll, glowing green healing aura, dropped sword, exaggerated drinking gulp.

---

### 【07】角色半身肖像（✅ 已定标｜对应母本：[金女修半身.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修半身.jpeg)｜队列栏 / 行动条 / 前院待选列表）
- **规格**：`1:1` 方幅｜**朝向**：正面微侧向右｜**对应参考**：[金女修半身.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修半身.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，1:1方形构图。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【修长颈肩与半身构图】**
  > 参考图中的清冷金属性女剑修肩胸以上半身肖像，人物居中偏下、面向正前方微微侧向右方，保留纤细修长的脖颈与清瘦削肩体态。神情清冷孤绝、沉静克制，双眸平视前方。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描/游丝描精绘冷白素净瓜子脸、微扬细长淡墨剑眉、细长丹凤眼与高纯度焦黑瞳孔、秀挺鼻梁与淡豆沙极浅素唇，面部留白清透典雅。
  > 2. **肩衣极虚半透明晕染**：肩胸处可见交领右衽素白中衣领边与月白浅青灰轻薄外衫，以大量清水调极淡月白、浅青灰与微弱淡赭石湿画层层罩染，衣缘下方以水墨淡彩自然虚化消散于纯白留白中。
  > 3. **衣领与发梢粗犷重墨枯笔飞白**：与淡彩虚染形成对比——浓密乌黑长发中分微垂鬓丝，披肩长发向左右两侧轻柔飘散化作粗犷干裂、散锋留白的苍劲枯笔飞白笔触，衣领折转处点缀少量重墨顿挫。
  > 4. **精描头饰点睛**：头顶高圆丸子道髻、素青白玉环发冠（中嵌椭圆浅青玉）与横向素银细长发簪以精细淡墨工笔完整勾绘于画幅中上方。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；人物居中偏下，头顶高圆道髻与素银细簪上方留有宽阔充足的纯白边距，全身肩胸以上居中完整落于画幅之内，构图干净利落。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 1:1 square composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Proportion & Pose**: Head-and-shoulders bust painting of the aloof metal-element female sword cultivator from the reference, centered slightly low, facing front three-quarter slightly toward the right, highlighting her slender neck and narrow classical shoulders with a cool, serene, restrained expression.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Exquisite classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, slender arched ink eyebrows, narrow aloof phoenix eyes with dense jet-black pupils, delicate nose, and pale muted lips.
  > 2. **Ethereal Sheer Watercolor Collar**: Layered crossed-collar white inner collar and sheer translucent moonlight-white robes across her shoulders painted with watery transparent washes of pale cyan-grey and faint pale ochre, fading softly downward into airy white space.
  > 3. **Bold Rough Dry-Brush Ink Hair**: Dense jet-black ink hair parted neatly with fine temple strands, flowing off her shoulders into **rough, split-bristle dry-brush feibai wisps**, with subtle heavy charred-ink accents along the collar folds.
  > 4. **Crisp Focal Headwear**: High topknot bun with pale celadon jade circlet and horizontal thin silver hairpin finely drawn in crisp delicate ink lines in the upper-middle frame.
  >
  > **Composition & Background**: Pure clean solid white background; ample clean white margin above the topknot bun and silver hairpin, centered cleanly inside the square frame.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 裁切头顶发髻，裁切银簪，圆形或方形装饰边框，人物过小露出全身或腰部，多余手部遮脸，背景花瓣光点。  
  > **英文**：Generic Negative + cropped topknot bun, cropped hairpin, decorative frame or border, full body or waist view, hands covering face, floating petals or sparkles.

---

### 【08a】道心「通明」（+100）半身大特写（✅ 已定标｜对应母本：[金女修道心通明.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修道心通明.jpeg)）
- **规格**：`16:9` 横幅｜**构图**：横向居中偏左半身大特写｜**对应参考**：[金女修道心通明.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修道心通明.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向半身大特写。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【体态神韵与大特写构图】**
  > 参考图中的清冷金属性女剑修肩胸以上半身大特写，主体位于画面中央微偏左、微侧向右，保持纤长脖颈与清瘦肩线。神情由清冷转为超然澄澈、道心通透的威严感：微扬剑眉舒展，细长丹凤眼如寒星洞明平视右方，气质空灵锋锐。画面左下边缘斜映一截冷银灰纤细直剑剑锋，衬托剑心澄明。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描精绘冷白素净瓜子脸、清朗淡墨剑眉、通透丹凤眼焦黑墨瞳与淡素薄唇，留白空灵清澈。
  > 2. **衣身与气韵极虚半透明晕染**：交领右衽素白中衣领与月白浅青灰轻纱道袍，以大量清水调极淡月白、浅青灰与微弱淡赭石湿画晕染；人物后方与左右留白处横向疾扫数道清雅通透的**极淡月白、浅青灰与冷银灰水墨飞白气韵**。
  > 3. **发梢与剑气粗犷枯笔飞白**：浓密乌黑长发受清冽剑意牵引轻微上扬飘飞，发梢与横扫的清冽墨迹化作苍劲干裂、散锋留白的枯笔飞白并点缀极细微清墨飞点，形成线墨飞动张力。
  > 4. **精描头饰点睛**：高圆丸子道髻、素青白玉环发冠与横向素银细簪保持精细淡墨工笔勾勒，完整落于画幅中上方。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景，整体保持七成以上清透留白；人物头顶高髻银簪上方留足白边，画幅右侧保持大片洁净空旷的纯白留白。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal close-up composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Pose & Expression**: Close-up bust painting from the chest up of the aloof metal-element female sword cultivator from the reference, positioned center-left and angled slightly right, highlighting her slender neck and narrow shoulders. Transcendent, crystal-clear, serene yet commanding expression: relaxed slender brows, bright narrow dark phoenix eyes gleaming with quiet clarity looking right; a crisp partial glimpse of her slender silver-grey straight sword blade enters diagonally from the lower edge.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, clear serene brows, sharp dark phoenix eyes with dense jet-black pupils, pale muted lips.
  > 2. **Ethereal Sheer Watercolor & Qi Sweeps**: Layered crossed-collar white inner collar and sheer moonlight-white robes painted with watery transparent washes of pale cyan-grey and faint pale ochre; sweeping horizontally behind her across the white space are restrained, airy strokes of pale cyan-white and cool silver-grey **translucent wash and dry-brush feibai currents**.
  > 3. **Bold Rough Dry-Brush Ink Accents**: Dense jet-black hair strands lifted gently upward in crisp **rough dry-brush feibai wisps** accented with tiny crisp ink droplets, creating luminous calligraphic energy.
  > 4. **Crisp Focal Headwear**: High black topknot bun with pale celadon jade circlet and horizontal thin silver hairpin finely drawn in crisp delicate ink lines inside the upper frame.
  >
  > **Composition & Background**: Pure clean solid white background with over seventy percent airy whitespace; ample white margin above the topknot bun and silver hairpin, leaving the right side of the frame clean and open.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 霓虹光环，神圣金色大光圈，动漫速度线，满屏闪光星辰，电光雷电特效，镜头光晕，画面中出现汉字或红色印章。  
  > **英文**：Generic Negative + neon halo, glowing golden divine ring, anime speed lines, screen-filling sparkles, electric lightning flash, lens flare, Chinese characters or red stamp inside image.

---

### 【08b】道心「蒙尘·入魔」（-100）半身大特写（✅ 已定标｜对应母本：[金女修入魔.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修入魔.jpeg)）
- **规格**：`16:9` 横幅｜**构图**：横向居中半身大特写｜**对应参考**：[金女修入魔.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修入魔.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向半身大特写。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【体态神韵与入魔大特写】**
  > 参考图中的清冷金属性女剑修肩胸以上近景大特写，主体横向居中，头微低垂略侧向右，保持纤细脖颈与清瘦肩线。眼神由清冷转为阴郁迷离、压抑挣扎与偏执寒意：柳叶剑眉紧蹙，细长丹凤眼微眯透出动摇暗光，**眼尾洇开极克制的淡绛红水墨晕染**，淡素薄唇微抿。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描勾勒冷白素面与紧锁眉眼，几缕散乱细焦墨碎发掠过颊边与眉梢，眼尾一抹极淡暗绛红水墨自然晕开。
  > 2. **衣身与迷雾极虚半透明晕染**：交领右衽月白浅青灰轻纱道袍色调略沉，人物后方与画幅左右两侧由淡入深缓缓弥漫出低饱和**沉青灰、淡枯褐与一缕极微弱暗绛红浊墨水痕**，如湿墨缓渗般营造压抑窒息感。
  > 3. **衣领与发梢粗犷重墨枯笔飞白**：与淡彩虚染形成剧烈反差——道袍边缘与向两侧凌乱飘散的黑发骤然转为**沉重宿墨渗边与粗犷焦墨枯笔飞白**，笔锋微躁断续，体现道心蒙尘动摇之感。
  > 4. **微斜头饰点睛**：头顶高圆丸子道髻、素青白玉环发冠与横向素银细簪略显松斜，依然保留精细淡墨工笔勾勒。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白底色依然通透可见，浊墨水晕仅于人物周身与左右边缘渐变弥漫；头顶高髻与素银发簪上方留有充足纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal close-up composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent washes, and bold rough dry-brush black ink.
  >
  > **Pose & Expression**: Close-up bust painting from the chest up of the aloof metal-element female sword cultivator from the reference, centered horizontally with head slightly bowed and angled right, preserving her slender neck and narrow shoulders. Conflicted, shadowed, intensely strained expression: deeply knitted slender eyebrows, troubled dark phoenix eyes filled with wavering chill, **restrained pale muted crimson ink wash bleeding subtly at the outer corners of her eyes**, pressed pale lips.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, tight brows, dense dark pupils, subtle muted crimson ink tint at eye corners, and stray dry-ink hair strands crossing her cheek.
  > 2. **Ethereal Murky Watercolor Mist**: Layered crossed-collar moonlight-white and pale cyan-grey robes subtly dimmed; spreading gently from behind her and toward the left and right edges are low-saturation **murky cyan-grey, faint withered-brown, and a trace of muted dark crimson ink-wash mist**, evoking creeping inner-demon tension.
  > 3. **Bold Rough Dry-Brush & Damp Ink Bleed**: In sharp contrast to the soft mist, the edges of her robes and messy flying black hair strike with **heavier damp ink bleeding and rough, broken dry-brush feibai strokes**.
  > 4. **Crisp Focal Headwear**: High black topknot bun with pale celadon jade circlet and horizontal thin silver hairpin slightly loosened and tilted, finely drawn in crisp delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background remaining airy around the edges; ample white margin above the high bun and silver hairpin inside the wide frame.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 全黑死涂背景，欧美暗黑恐怖鬼脸，流血泪，红眼激光，电子故障风Glitch，霓虹紫光，画面文字或印章，彻底毁容。  
  > **英文**：Generic Negative + solid pitch-black background, western horror monster face, crying blood tears, glowing red laser eyes, cyberpunk glitch effect, neon purple light, text or seal, disfigured face.

---

### 【08c】道心「破碎·魔化」（-200）半身大特写（✅ 已定标｜对应母本：[金女修魔化.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修魔化.jpeg)）
- **规格**：`16:9` 横幅｜**构图**：横向居中半身大特写｜**对应参考**：[金女修魔化.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修魔化.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向高张力半身大特写。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，精准呈现“兼工带写”的强烈轻重虚实反差：
  >
  > **【体态神韵与彻底魔化大特写】**
  > 参考图中的清冷金属性女剑修肩胸以上半身大特写，主体横向居中，微微昂首斜睨右侧，展现出理智崩断后孤绝冷冽的狂傲与魔性压迫感：工笔五官依然冷白素净却冰冷疏离，眉峰凌厉挑起，丹凤眼瞳孔幽深漆黑、**眼尾绛红水墨痕浓郁晕散如墨晕洇开**，嘴角极轻扯出一丝冰冷绝望的弧度。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：传统宋明工笔仕女细铁线描勾勒冷白瓜子脸、凌厉挑起的淡墨剑眉、深黑瞳孔与浓郁暗绛红眼尾墨晕，精细五官与狂乱墨迹形成冷峻反差。
  > 2. **衣身与破碎墨晕极虚渗染**：月白浅青灰交领道袍被狂暴水墨侵蚀破边；人物背后与左右留白处骤然爆发**浓焦黑墨滴落炸开与向外撕裂蔓延的碎裂墨裂纹**，极克制点染低饱和**暗绛红与幽暗低饱和魔紫水墨破墨晕染**。
  > 3. **发梢与衣缘粗犷狂暴枯笔飞白**：与冷白面容形成极端反差——满头浓墨长发彻底挣散狂乱飞舞，化作极具冲击力的**焦墨狂扫枯笔飞白与破墨锯齿笔触**横扫画幅，力透画底。
  > 4. **歪斜头饰点睛**：高圆丸子道髻与素青白玉环发冠、横向素银细簪已然松散歪斜，仍保留清晰可辨的细墨工笔轮廓。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白底色形成强烈黑白张力；高髻发饰完整落于画幅之内，头顶上方与画幅边缘留有洁净纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal high-tension close-up composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with extreme contrast between delicate gongbi detail, broken ink fractures, and violent dry-brush black ink.
  >
  > **Pose & Expression**: Close-up bust painting from the chest up of the aloof metal-element female sword cultivator from the reference, centered horizontally with head tilted slightly upward glancing coldly right in eerie, detached, shattered-mind intensity: exquisite pale gongbi features icy and distant, sharply arched brows, abyssal jet-black pupils with **deep muted crimson ink staining outward from the eye corners**, faint chilling bitter curve at the lips.
  >
  > **Four-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Pale Gongbi Face**: Refined classical Song-Ming gongbi fine-line ink brushwork on her pale matte porcelain face, sharp arched ink brows, deep black pupils, and rich muted crimson ink wash spreading at the eye corners.
  > 2. **Shattered Broken-Ink Wash Explosion**: Moonlight-white and pale cyan-grey crossed-collar robes eroded along the edges by heavy ink fractures; exploding outward across the white space behind and around her are **dramatic black ink drops bursting into jagged ink fracture lines**, accented with restrained low-saturation **dark crimson and desaturated muted dark-violet broken-ink washes**.
  > 3. **Wild Rough Charred Dry-Brush Hair**: Wild jet-black hair whipping violently across the frame in jagged **charred dry-brush feibai and broken-ink strokes**, creating stark high-contrast tension against her calm pale face.
  > 4. **Askew Focal Headwear**: High black topknot bun with pale celadon jade circlet and horizontal thin silver hairpin heavily loosened and askew, still clearly rendered in delicate ink lines.
  >
  > **Composition & Background**: Pure clean solid white background framing stark black-and-white ink tension; uncropped hair bun and hairpin with clean white margins at the borders.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 荧光亮紫色特效，全屏红色警报滤镜，满脸血污，恶魔犄角，蝙蝠翅膀，长出怪物獠牙，电子故障风Glitch，动漫速度线，画面文字或印章。  
  > **英文**：Generic Negative + bright fluorescent neon purple glow, red screen alert tint, bloody face, demon horns, bat wings, monster fangs, digital glitch effect, anime speed lines, text or seal.

---

### 【09】永久阵亡遗物占位画（✅ 已定标｜对应母本：[金女修阵亡.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修阵亡.jpeg)）
- **规格**：`1:1` 方幅（亦可切 `2:3` 竖幅）｜**构图**：**纯粹古风静物画**（残剑、残帛与可拾回法宝布囊玉佩）｜**对应参考**：[金女修阵亡.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修阵亡.jpeg)
- **正向提示词（中文）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘古风静物国画，1:1方形构图。严格承袭参考图的传统毛笔水墨笔触与淡彩质感，描绘金属性女剑修遗留在战场上的孤寂随身遗物，精准呈现“兼工带写”的轻重虚实反差：
  >
  > **【静物构图与遗物细节】**
  > 画幅中央构图：一柄细长冷银灰古风直剑（标志性银灰如意云纹小剑格、黑墨缠柄、微卷的浅青灰短流苏剑穗），剑身中段带有一道细小残裂痕，孤寂斜插在一道极淡的横向水墨擦笔微痕上；剑格与剑身下侧缠绕散落着一小截微破的月白与浅青灰半透明轻纱袖帛；斜插残剑近旁静放着一只古朴素麻小法宝布囊，以及一枚圆形镂空浅青玉佩配细珠链双流苏。
  >
  > **【三层工写笔墨反差】**
  > 1. **器物精描工笔**：细铁线工笔精确勾绘直剑笔直剑脊、如意云纹小剑格、素麻布囊褶皱与圆形镂空浅青玉佩，玉佩与剑格点染低饱和冷银灰与极淡温润青玉水彩。
  > 2. **衣帛极虚半透明晕染**：缠绕剑身的残破月白浅青灰轻纱袖帛，以大量清水调极淡月白、浅青灰与局部极浅淡赭石湿画晕染，轻薄透光化入纯白留白。
  > 3. **残烟与折帛粗犷枯笔飞白**：在残帛破损边缘与自剑锋向上袅袅升起消散的几缕残烟处，骤然转为中侧锋焦墨顿挫与苍劲枯笔飞白笔触，营造苍凉孤绝的留白意境。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；遗物组合居中占画幅约六至七成，剑首、剑穗、布囊、玉佩与向上消散的淡墨飞白全部完整落于画幅之内，四周留出宽阔洁净的纯白边距。
- **正向提示词（英文）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor still-life painting on a pure clean solid white background, 1:1 square composition, faithfully inheriting the authentic calligraphy brush texture of the reference painting with dramatic contrast between delicate gongbi detail, sheer translucent pale washes, and bold rough dry-brush black ink.
  >
  > **Still-Life Subject & Composition**: Centered quiet still-life of fallen metal-element sword cultivator relics: her signature slender straight silver-grey Chinese jian sword (small cloud-motif silver guard, dark wrapped grip, curling short pale cyan-grey tassel), bearing a subtle hairline fracture along the blade, planted diagonally into a single faint horizontal dry-ink brushstroke mark. Draped and scattered around the lower blade is a tattered corner of sheer moonlight-white and pale cyan-grey silk sleeve fabric; resting quietly beside the planted sword is a simple rustic linen treasure pouch and her familiar circular hollow pale celadon jade pendant with beaded twin tassels.
  >
  > **Three-Tier Gongbi-and-Xieyi Ink Contrast**:
  > 1. **Ultra-Fine Gongbi Relics**: Crisp fine-line gongbi ink brushwork detailing the straight sword blade, cloud-motif silver guard, woven linen pouch folds, and circular hollow celadon jade pendant tinted with cool silver-grey and restrained pale celadon watercolor.
  > 2. **Ethereal Sheer Tattered Silk**: The draped torn moonlight-white and pale cyan-grey silk sleeve painted with watery transparent washes of pale cyan-grey and faint pale ochre, fading softly into airy white space.
  > 3. **Bold Rough Dry-Brush Smoke & Edges**: At the frayed edges of the tattered silk and in thin wisps of pale ink smoke rising and dissolving upward from the blade, the strokes turn into **rough, broken dry-brush feibai wisps**, evoking solitary quietude.
  >
  > **Composition & Background**: Pure clean solid white background; the relic arrangement occupies roughly sixty to seventy percent of the center frame, completely uncropped from sword pommel and rising smoke to pouch and pendant, surrounded by generous clean white margins.
- **独立负向词（仅限带负向栏的工具，Banana 单框勿贴）**：
  > **中文**：复用【通用中文负向】＋ 人物，尸体，白骨骷髅，西式十字架墓碑，大滩鲜血，火焰燃烧，金色发光宝箱，RPG掉宝大光柱，杂草泥土风景地面。  
  > **英文**：Generic Negative + human body, corpse, skeleton or skull, western gravestone cross, blood puddle, burning fire, glowing golden treasure chest, RPG loot light pillar, grassy dirt ground scenery.

---

## 三、程序复用边界与入库 QA 速核要点

### 3.1 规范明确的「程序 / Shader 复用免出图」边界
依据 [WXMJ_ArtStyleGuide.md](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md#L73-L84) 与第五章，以下涉及金属性女修的状态**严禁单独重绘**，统一走前端程序 / Shader 复用：
1. **已取消独立出图的三类动作**：
   - **`施法`**：复用 `02 战斗准备` 或 `03 攻击` 姿态 + 对应五行水墨技能 VFX 叠层；
   - **`换位 / 行走`**：秘境探索通过舆图印记推进；战斗中 1 AP 主动换位复用 `02 战斗准备` 姿态 + 水平位移动画与淡墨残影；
   - **`战斗遁走 / 撤退`**：触发遁走时全队以现行姿态整体向左水墨淡出转场 + 弹出「战斗遁走」结算印章横幅。
2. **破碎·魔化转敌方阵营姿态 & 终局 Boss P2「心魔镜像」**：直接取 `02–06` 常规战斗姿态**水平镜像（朝左）** + Shader 压暗去饱和 + 焦墨/低饱和暗魔紫（`#9333EA` 降饱和）破墨描边与眼尾绛红墨晕；「心魔镜像」额外叠加半透明水墨残影与裂墨边缘。
3. **通明（+100）与蒙尘（-100）常态战斗表现**：除已单独定标的 `08a/08b` 觉醒大特写外，日常战斗姿态通过滤镜压暗/淡青白飞白气韵与眼尾淡绛红叠层实现，不可加高饱和霓虹光环。
4. **异常与防御态（眩晕/定身/灼烧/护盾/嘲讽/援护）**：复用 `02 战斗准备` 或 `04 受击` 姿态 + 头顶 24–32px 水墨状态小图标与 VFX 叠层；选技目标与 `W` 换位队友高亮由程序在脚下叠加动态朱砂光圈。

### 3.2 生图后入库 QA 速核（对应规范第六章）
1. **工写四层反差与比例**：是否维持极修长 **8–8.5 头身**，且同时满足「面部淡工笔（常规态不带现代二次元腮红）+ 广袖半透明晕染 + 衣摆折角与发梢粗犷重墨枯笔飞白 + 配饰精描」？
2. **纯白底洁净度**：人物与遗物背景是否为纯净纯白底（无泛灰泛黄纸纹、无投影色块），可直接透明抠图入库？
3. **五官与配饰一致性**：每张人物图是否均保留高圆丸子道髻 + 素青白玉环发冠 + 横向素银细簪 + 菱形青玉扣腰带 + 右侧圆青玉佩双流苏 + 单柄冷银灰直剑，无双剑/背剑/换装？
4. **朝向硬红线**：`02`、`03`、`04`、`05`、`06` 全部严格朝右（魔化转敌方与心魔镜像由程序水平镜像朝左）。
5. **构图与格式合规**：发髻银簪、大袖下摆、翘头布履与剑尖四周均留足纯白边距无裁切，四角无水印或乱码篆文印章；需要透明抠图的交付件须为真实有效透明底 PNG（魔数头 `89 50 4E 47`），母本参考归档可使用 JPEG/WebP。
