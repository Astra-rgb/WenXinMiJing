# 《问心秘境》水属性男修全套 10 态 AI 提示词文档（v3.1 纯正向校准版）

> **规范依据**：[全局美术规范（Art Style Guide）](file:///f:/AIGame/WenXinMiJing/docs/WXMJ_ArtStyleGuide.md) ｜ [金系模板](file:///f:/AIGame/WenXinMiJing/docs/prompts/metal_female_cultivator_prompts.md)  
> **本系站立母本**：[水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg)

本文档基于已定标的 [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg)，参考金系女修其余 10 态构图与动势（[战斗准备](file:///f:/AIGame/WenXinMiJing/参考图/金女修战斗准备.jpeg) / [攻击](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg) / [受击](file:///f:/AIGame/WenXinMiJing/参考图/金女修受击.jpeg) / [濒死](file:///f:/AIGame/WenXinMiJing/参考图/金女修濒死拄剑.jpeg) / [吃药](file:///f:/AIGame/WenXinMiJing/参考图/金女修吃药.jpeg) / [半身](file:///f:/AIGame/WenXinMiJing/参考图/金女修半身.jpeg) / [通明](file:///f:/AIGame/WenXinMiJing/参考图/金女修道心通明.jpeg) / [入魔](file:///f:/AIGame/WenXinMiJing/参考图/金女修入魔.jpeg) / [魔化](file:///f:/AIGame/WenXinMiJing/参考图/金女修魔化.jpeg) / [阵亡](file:///f:/AIGame/WenXinMiJing/参考图/金女修阵亡.jpeg)），补齐水系男修剩余 **10 态**完整中英文提示词。

---

## 速查表与外观锁死锚点

| 编号 | 画面名称 | 画幅/朝向 | 双图垫图建议（图 1 锁人设 + 图 2 锁动作构图） |
| :---: | :--- | :---: | :--- |
| **02** | 战斗准备 | `2:3` 朝右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修战斗准备.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修战斗准备.jpeg) |
| **03** | 挥扇激浪攻击 | `16:9` 朝右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修攻击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修攻击.jpeg) |
| **04** | 受击 / 格挡后撤 | `16:9` 朝右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修受击.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修受击.jpeg) |
| **05** | 濒死半跪持扇 | `2:3` 朝右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修濒死拄剑.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修濒死拄剑.jpeg) |
| **06** | 吃药 / 服丹 | `2:3` 朝右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修吃药.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修吃药.jpeg) |
| **07** | 角色半身肖像 | `1:1` 微右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修半身.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修半身.jpeg) |
| **08a** | 道心「通明」（+100）大特写 | `16:9` 微右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修道心通明.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修道心通明.jpeg) |
| **08b** | 道心「蒙尘·入魔」（-100）大特写 | `16:9` 微右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修入魔.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修入魔.jpeg) |
| **08c** | 道心「破碎·魔化」（-200）大特写 | `16:9` 微右 | [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg) + [金女修魔化.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修魔化.jpeg) |
| **09** | 永久阵亡遗物占位画 | `1:1` 静物 | 仅垫 [水系弟子 · 站立母本.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/水系弟子%20·%20站立母本.jpeg)（参考 [金女修阵亡.jpeg](file:///f:/AIGame/WenXinMiJing/参考图/金女修阵亡.jpeg) 构图，勿出人像） |

- **人设锁死要点**：24 岁清逸儒雅水系青年男修，8.5 头身清瘦修长；乌黑长发半束戴**素白冷银云纹束发冠横插细银簪**，余发垂散；月白宽大长水袖道袍滚**浅烟蓝/淡花青缘边**，浅烟蓝云纹宽腰带配短蓝穗及**银结水滴形清透寒玉坠配浅烟蓝长流苏**，浅烟青古风布靴；标志法器为**素面竹骨绢面折扇**（浅褐竹骨、素净暖白扇面）。
- **使用铁律**：Banana 单框**仅粘贴正向提示词段落**；末尾「独立负向词」仅供 SD / Flux / 即梦负向栏使用。

---

### 【02】战斗准备（`2:3` 竖幅｜严格朝右）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、冷银发冠、月白浅烟蓝长水袖服饰与素面竹骨折扇，采用图二的起手备战构图与极修长8.5头身比例：
  >
  > **【朝右持扇备战姿态】**
  > 图一中的水系青年男修严格面向画面右侧呈从容雅致的御扇备战姿：前弓步微沉重心，左足在前、右足在后踏稳，身姿微侧向右；右手稳执那柄**半展素面竹骨绢面折扇**斜横护于胸前（浅褐竹骨与素白扇面斜指向右上方）；左手抬至胸前右侧竖起潇洒修长的道家双指灵诀护于扇缘近侧，深邃清冷的目光望向右方。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：宋明工笔人物细铁线描勾勒清俊男子冷白面庞、直挺淡墨剑眉、清冷凤眼焦黑瞳孔与淡素薄唇。
  > 2. **衣身与长水袖极虚半透明晕染**：月白长水袖道袍滚浅烟蓝缘边，以大量清水调月白、浅烟蓝与极淡花青湿画晕染，轻盈通透化入纯白留白。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：向左侧飘扬的长发末端、宽大水袖折转与袍摆底角以焦黑重墨顿挫压形，拖出粗犷干裂的枯笔飞白。
  > 4. **精描法器与玉佩**：素白冷银云纹束发冠配细银簪、浅烟蓝云纹宽带、银结水滴形寒玉坠长流苏、浅烟青布靴与竹骨折扇皆以细腻工笔精绘。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；男修、冷银发冠、折扇、长水袖与布靴全部完整落于画幅内，四周留出宽阔纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, strictly preserving the exact masculine face, silver-and-white-jade hair crown, moonlight-white and misty-blue water-sleeve robes, and plain bamboo folding fan of Image 1 while adopting the poised combat stance of Image 2 in an ultra-slender 8.5-head silhouette.
  >
  > **Right-Facing Fan-Guard Stance**: The refined water-element male cultivator from Image 1 **strictly facing RIGHT** in a poised classical martial guard: balanced front lunge with left foot forward, torso angled right; right hand holding his half-open **plain bamboo-rib silk folding fan** diagonally upward-right across his chest; left hand raised near the fan rim in an elegant upright Daoist two-finger seal, calm sharp gaze looking right.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Ultra-fine Song-Ming gongbi ink lines on his pale masculine face and straight brows; gossamer-thin moonlight-white robes trimmed with translucent pale misty-blue borders melting into white space; sudden bold charred-black dry-brush feibai strokes along the sweeping water-sleeve turns, robe hem corners, and leftward-drifting hair tips; crisp gongbi detail on hair crown, teardrop cold-jade pendant, cloth boots, and bamboo fan.
  >
  > **Composition & Background**: Pure clean solid white background; entire figure cleanly uncropped with generous white margins.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 面向左侧，女性化面容，长剑，亮蓝荧光水波，数码闭合线稿，3D渲染，背景，黑影，裁切，文字，水印
  > **英文**：Generic Negative + facing left, feminine face, sword, bright neon blue water glow, clean digital lineart, 3D render, background, ground shadow, cropped, text, watermark

---

### 【03】挥扇激浪攻击（`16:9` 横幅｜严格朝右）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向构图，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、冷银发冠、月白浅烟蓝长水袖服饰与素面竹骨折扇，采用图二大跨步横幅攻击动势与极修长8.5头身比例：
  >
  > **【朝右振扇破空攻击姿态】**
  > 图一中的水系男修严格面向画面右侧大跨步前冲挥扇：右足大幅前跨弓起、左足后蹬伸展，身姿飘逸向右前倾；右臂全力向右前方伸展平挥，手持**完全展开的素面竹骨绢面折扇**凌厉横扫向右侧，自扇缘向右激荡出一道清冽锐利的**湿笔淡花青水墨浪弧与苍劲干笔飞白墨锋**；左袖向后舒展平衡身形，清冷俊眸凛然直视右方。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：细铁线描勾勒冷白俊朗面庞、凌厉微挑淡墨剑眉、深邃凤眼与淡素薄唇。
  > 2. **衣身与长水袖极虚半透明晕染**：月白浅烟蓝长水袖道袍受冲势向左侧大幅翻卷飞扬，轻薄水墨湿画透光，右侧扇弧荡开淡花青水痕。
  > 3. **衣摆、发梢与浪锋粗犷重墨枯笔飞白**：向左侧飞扬的乌黑长发末端、衣摆折角及最右侧扇浪末端骤然扫出干裂粗犷的焦黑枯笔飞白。
  > 4. **精描法器与玉佩**：冷银发冠细簪、水滴寒玉坠长流苏、浅烟青布靴与展开的竹骨折扇皆以细腻工笔精绘。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；男修偏中左、展开折扇与花青墨浪向右舒展，向左侧飞扬的水袖长发与最右侧飞白浪锋全部完整落于画幅内，四周留出宽阔纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal composition, strictly preserving the exact design of the water-element male cultivator from Image 1 while adopting the dynamic lunging attack composition of Image 2 in an ultra-slender 8.5-head silhouette.
  >
  > **Right-Facing Sweeping Fan-Wave Attack Pose**: The water-element male cultivator from Image 1 **strictly facing RIGHT**, lunging forward-right in a swift athletic sweep: right arm fully extended horizontally right snapping open his **plain bamboo-rib silk folding fan** in a crisp strike toward the right, sending a sharp **wet-wash pale indigo ink wave arc trailing rough dry-brush feibai streaks** rightward; left water-sleeve sweeping backward for balance, calm sharp gaze looking right.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Ultra-fine Song-Ming gongbi masculine features; sheer moonlight-white and misty-blue robes billowing leftward in translucent washes melting into white space; bold rough charred-black dry-brush feibai along the leftward-sweeping hair tips, skirt hems, and rightward ink-wave tip; crisp gongbi detail on silver hair crown, teardrop cold-jade pendant, cloth boots, and open bamboo fan.
  >
  > **Composition & Background**: Pure clean solid white background; figure placed center-left with the open fan and indigo-ink arc extending right, completely uncropped with generous spotless white margins.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 面向左侧，长剑，亮蓝激光波，卡通泡泡，写实海浪，数码闭合线稿，3D渲染，背景，黑影，裁切，文字，水印
  > **英文**：Generic Negative + facing left, sword, bright blue laser wave, cartoon bubbles, realistic ocean splash, clean digital lineart, 3D render, background, ground shadow, cropped, text, watermark

---

### 【04】受击 / 格挡后撤（`16:9` 横幅｜严格朝右）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向构图，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、冷银发冠、月白浅烟蓝长水袖服饰与素面竹骨折扇，采用图二的受击格挡后撤构图与极修长8.5头身比例：
  >
  > **【朝右格挡后撤姿态】**
  > 图一中的水系男修严格面向画面右侧，承受来自右侧的冲击向左侧错步后仰滑退：双足错步蹬地微滑，躯干微向左侧后倾卸力；右手紧握**半合或斜展的竹骨折扇**横架胸前格挡护身，左臂长水袖微扬于肩侧维持平衡；剑眉微蹙、神情沉着隐忍仍凝望右方。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：宋明工笔细铁线描勾勒冷白俊朗面庞、微蹙淡墨剑眉与沉稳凤眼。
  > 2. **衣身与长水袖极虚半透明晕染**：完整月白浅烟蓝长水袖道袍受震荡向左侧翻卷鼓荡，湿画淡彩轻透自然。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：飘扬黑发末端、长水袖翻褶与袍摆边缘以焦黑重墨枯笔飞白破边，扇缘外侧点染几星极细碎枯墨飞点表现震荡余劲。
  > 4. **精描法器与玉佩**：冷银发冠细簪、水滴寒玉坠长流苏、浅烟青布靴与竹骨折扇清晰完整。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；全身与格挡折扇完整落于画幅内，四周留出宽阔纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal composition, strictly preserving the exact design of the water-element male cultivator from Image 1 while adopting the hit-recoil parry composition of Image 2 in an ultra-slender 8.5-head silhouette.
  >
  > **Right-Facing Parry Recoil Pose**: The water-element male cultivator from Image 1 **strictly facing RIGHT**, recoiling and sliding backward to the left from an impact on the right: staggered defensive footwork leaning slightly left to absorb force; right hand holding his **bamboo-rib folding fan** diagonally across his chest in a firm guard, left water-sleeve raised near shoulder for balance; straight brows slightly knitted in composed endurance looking right.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Delicate pale gongbi masculine facial lines; intact sheer moonlight-white and misty-blue robes billowing leftward in translucent washes; bold rough charred-black dry-brush feibai along hair tips, sleeve turns, and robe hems accented with a few tiny dry-ink impact specks; crisp gongbi detail on hair crown, cold-jade pendant, cloth boots, and bamboo fan.
  >
  > **Composition & Background**: Pure clean solid white background; entire figure cleanly uncropped with generous white margins.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 面向左侧，长剑，倒地，鲜血，爆衣，发光水盾，数码闭合线稿，3D渲染，背景，黑影，裁切，文字，水印
  > **英文**：Generic Negative + facing left, sword, lying down, blood, torn clothes, glowing water shield, clean digital lineart, 3D render, background, ground shadow, cropped, text, watermark

---

### 【05】濒死半跪持扇（`2:3` 竖幅｜严格朝右）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、冷银发冠、月白浅烟蓝长水袖服饰与素面竹骨折扇，采用图二的濒死半跪支撑构图与极修长8.5头身比例：
  >
  > **【朝右重伤半跪姿态】**
  > 图一中的水系男修严格面向画面右侧，重伤疲惫却仍倔强支撑：单膝微屈半跪前倾，右掌撑抵身前下方纯白留白处并紧握那柄**合拢的竹骨折扇**借力撑身（折扇扇端斜抵留白），左手轻扶胸口强行调息；神情苍白刚毅，剑眉紧锁、眼神沉静不屈望向右侧，鬓角散落几缕微乱焦墨碎发。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：宋明工笔细铁线描勾勒苍白清俊面庞、紧蹙淡墨剑眉与沉静凤眼，颊边散落微乱细发丝。
  > 2. **衣身与长水袖极虚半透明晕染**：完整月白浅烟蓝长水袖道袍垂坠拖曳，浅花青水彩间夹杂极微弱淡灰尘晕。
  > 3. **衣摆折角与散乱发梢粗犷重墨枯笔飞白**：半跪拖地袍摆转角与散落发梢骤然转为干涩苍劲的焦黑枯笔飞白，烘托虚弱坚韧之感。
  > 4. **精描法器与玉佩**：冷银发冠细簪、水滴寒玉坠长流苏、布靴与合拢竹骨折扇皆清晰完整。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；男修、冷银发冠、持扇撑地之手与垂坠水袖袍摆完整落于画幅内，四周留足纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, strictly preserving the exact design of the water-element male cultivator from Image 1 while adopting the half-kneeling propping composition of Image 2 in an ultra-slender 8.5-head silhouette.
  >
  > **Right-Facing Exhausted Half-Kneeling Pose**: The water-element male cultivator from Image 1 **strictly facing RIGHT**, heavily weakened yet stubbornly refusing to fall: half-kneeling forward-right, right hand tightly gripping his **folded bamboo-rib fan** propped downward into the blank space for support, left hand pressing gently to his chest to steady his breath; pale resolute face with knitted brows and stray dry-ink hair strands across his cheek.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Fine pale gongbi linework on his pale masculine face; intact sheer moonlight-white and misty-blue robes draping heavily with a subtle faint grey dust tint; parched rough charred-black dry-brush feibai strokes along trailing robe corners and loosened hair ends; crisp gongbi detail on silver hair crown, cold-jade pendant, cloth boots, and folded fan.
  >
  > **Composition & Background**: Pure clean solid white background; entire figure cleanly uncropped with generous white margins.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 面向左侧，长剑，大滩鲜血，破衣，趴地，哭泣，数码闭合线稿，3D渲染，背景，黑影，裁切，文字，水印
  > **英文**：Generic Negative + facing left, sword, blood puddle, torn clothes, lying flat, crying, clean digital lineart, 3D render, background, ground shadow, cropped, text, watermark

---

### 【06】吃药 / 服丹（`2:3` 竖幅｜严格朝右）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，2:3竖幅，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、冷银发冠与月白浅烟蓝长水袖服饰，采用图二的服丹调息构图与极修长8.5头身比例：
  >
  > **【朝右服丹调息姿态】**
  > 图一中的水系男修严格面向画面右侧，从容优雅地静立服丹：身姿端正微侧向右、头部极轻垂敛；右手轻持一只小巧素雅的**月白淡花青古风瓷净瓶**稳收于腰腹前（合拢的竹骨折扇别于腰间），左手修长指尖优雅拈起一粒微泛淡赭温润色泽的小仙丹轻送至唇边，眼睑微垂静谧吐纳调息。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部与纤手极精淡工笔**：宋明工笔细铁线描精绘冷白俊朗面庞、微垂温静眼睑、淡墨剑眉与拈丹修长手指。
  > 2. **衣身与长水袖极虚半透明晕染**：月白浅烟蓝长水袖道袍以清水调极淡花青湿画罩染，轻薄透光化入纯白留白。
  > 3. **衣摆折角与发梢粗犷重墨枯笔飞白**：长水袖悬垂折转、袍摆底角与飘散发梢以焦黑重墨顿挫拖出苍劲枯笔飞白。
  > 4. **精描配饰与瓷瓶**：冷银云纹束发冠细簪、水滴寒玉坠、浅烟青布靴及淡花青瓷净瓶皆以细腻工笔精绘。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；男修全身、发冠、瓷瓶丹药、长水袖与布靴全部完整落于画幅内，四周留出宽阔纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 2:3 vertical composition, strictly preserving the exact face, silver-and-white-jade hair crown, and moonlight-white and misty-blue robes of Image 1 while adopting the serene elixir-taking pose of Image 2 in an ultra-slender 8.5-head silhouette.
  >
  > **Right-Facing Elixir-Taking Pose**: The water-element male cultivator from Image 1 **strictly facing RIGHT**, standing gracefully in calm breath recovery: upright poised posture angled right with head gently inclined; right hand holding a small understated pale moonlight-white and indigo porcelain medicine vial near his waist sash (folded bamboo fan tucked cleanly at his belt), while slender fingers of his left hand lift a tiny matte warm-ochre elixir pill toward his lips, eyes softly lowered.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Ultra-fine Song-Ming gongbi brushwork on his serene masculine face, lowered eyelids, and slender fingers; sheer moonlight-white and misty-blue robes fading cleanly into white space; bold rough charred-black dry-brush feibai strokes along water-sleeve turns, robe hems, and drifting hair tips; crisp gongbi detail on hair crown, cold-jade pendant, cloth boots, and porcelain vial.
  >
  > **Composition & Background**: Pure clean solid white background; entire figure cleanly uncropped with generous white margins.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 面向左侧，玻璃药水瓶，发光蓝药剂，西式卷轴，数码闭合线稿，3D渲染，背景，黑影，裁切，文字，水印
  > **英文**：Generic Negative + facing left, glass potion bottle, glowing blue potion, magic scroll, clean digital lineart, 3D render, background, ground shadow, cropped, text, watermark

---

### 【07】角色半身肖像（`1:1` 方幅｜微侧向右）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，1:1方形构图，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、素白冷银发冠与月白浅烟蓝交领服饰，采用图二居中偏下的半身肩胸构图：
  >
  > **【修长颈肩与半身构图】**
  > 图一中的水系青年男修肩胸以上半身肖像，人物居中偏下、微侧面向右方，保留纤细脖颈与儒雅平肩，神情清逸温静、双眸沉着清澈。
  >
  > **【四层工写笔墨反差】**
  > 1. **面部极精淡工笔**：宋明工笔细铁线描精绘冷白俊朗面庞、直挺淡墨剑眉、清冷凤眼焦黑瞳孔与极浅素唇。
  > 2. **肩衣极虚半透明晕染**：月白交领中衣与外衫滚浅烟蓝领边，以清水调极淡花青湿画晕染，肩下自然虚化入纯白留白。
  > 3. **发梢与领折重墨枯笔飞白**：披散黑发向两侧轻柔飘拂化作干裂散锋的焦黑枯笔飞白，衣领折转处点缀少量重墨顿挫。
  > 4. **精描头饰点睛**：半束高髻与素白冷银云纹束发冠、细银发簪以精细工笔完整绘于画幅中上方。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；头顶发冠与银簪上方留出充足纯白边距，居中构图干净利落。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 1:1 square composition, strictly preserving the exact masculine face, silver-and-white-jade hair crown, and moonlight-white and misty-blue collar of Image 1 while adopting the centered bust framing of Image 2.
  >
  > **Bust Composition**: Head-and-shoulders painting of the refined water-element male cultivator from Image 1, centered slightly low and angled gently right, highlighting his slender neck and clean classical shoulders with calm detached poise.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Exquisite Song-Ming gongbi fine-line ink brushwork on his pale matte masculine face, straight brows, calm phoenix eyes with jet-black pupils, and pale muted lips; sheer moonlight-white robes trimmed in translucent pale misty-blue fading softly downward into white space; expressive rough dry-brush feibai wisps along his shoulder-length hair tips; crisp gongbi detail on the silver hair crown and thin silver hairpin.
  >
  > **Composition & Background**: Pure clean solid white background; ample blank margin above the hair crown and hairpin, cleanly framed inside the square.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 女性化脸，裁切发冠，方框边框，全身，手部遮脸，背景花瓣，数码闭合线稿，3D渲染，水印
  > **英文**：Generic Negative + feminine face, cropped crown, decorative border, full body, hand covering face, petals, clean digital lineart, 3D render, watermark

---

### 【08a】道心「通明」（+100）半身大特写（`16:9` 横幅｜居中偏左）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向半身大特写，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修相貌、冷银发冠与月白浅烟蓝服饰，采用图二的通明神韵构图：
  >
  > **【通明澄澈半身大特写】**
  > 图一中的水系男修肩胸以上半身大特写，主体居画幅中央微偏左、微侧向右，左手抬至胸前右侧竖起潇洒修长的道家双指灵诀；神情超然澄澈、清俊而透出洞明威严，沉静双眸平视右方。人物脑后环绕一圈极柔和清雅的**淡暖金白与极浅烟蓝水墨圆晕**，身后横向流动数道清逸通透的**淡花青与浅烟蓝湿墨飞白气韵**。
  >
  > **【四层工写笔墨反差】**
  > 面部与竖起双指灵诀采用极精宋明工笔细铁线描；月白浅烟蓝交领长水袖极虚湿画晕染；浓密黑发似受清风水意轻拂飘扬，发梢化作灵动苍劲的**枯笔飞白并点缀几星清墨飞点**；冷银发冠与细银簪精细完整。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景，整体保持七成以上清透留白；发冠银簪上方留足白边，画幅右侧保持大片洁净纯白留白。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal close-up composition, strictly preserving the exact masculine face, silver hair crown, and moonlight-white and misty-blue robes of Image 1 while adopting the transcendent composition of Image 2.
  >
  > **Enlightened Close-Up Pose**: Chest-up close-up painting of the water-element male cultivator from Image 1 positioned center-left and angled gently right, raising his left hand in a graceful upright Daoist two-finger seal; serene, radiant, crystal-clear gaze looking right. Behind his head rests a soft, restrained **pale warm-ivory and translucent misty-blue circular aureole**, while flowing ribbons of **pale mineral indigo and soft misty-blue ink wash and dry-brush feibai currents** sweep horizontally behind him.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Ultra-fine Song-Ming gongbi linework on face, slender fingers, and silver hair crown; sheer moonlight-white and misty-blue robes in airy washes; wind-lifted black hair trailing into crisp rough dry-brush feibai wisps and tiny ink droplets.
  >
  > **Composition & Background**: Pure clean solid white background with generous open whitespace on the right and above the hair crown.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 女性化脸，刺眼霓虹大光环，动漫速度线，满屏星光闪电，汉字印章，数码闭合线稿，3D渲染，水印
  > **英文**：Generic Negative + feminine face, harsh neon halo, anime speed lines, sparkles or lightning, text or seal, clean digital lineart, 3D render, watermark

---

### 【08b】道心「蒙尘·入魔」（-100）半身大特写（`16:9` 横幅｜居中）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘国画，16:9宽幅横向半身大特写，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修五官相貌与月白浅烟蓝交领服饰，采用图二的蒙尘入魔异变构图：
  >
  > **【蒙尘动摇半身大特写】**
  > 图一中的水系男修肩胸以上近景大特写，横向居中、头微低垂略侧向右。原本规整的冷银发冠与银簪已然松落，一头浓密黑发彻底散开凌乱披拂于肩胸间；眼神由清逸转为迷离阴郁与压抑挣扎，剑眉紧蹙，**眼眶与眼尾洇开极克制的暗绛红水墨晕染**，颈侧皮肤下隐约浮现**几道暗绛红夹杂焦墨的细微裂纹**。
  >
  > **【四层工写笔墨反差】**
  > 面部仍保宋明工笔冷白素面与暗绛墨晕反差；月白浅烟蓝道袍边缘渗入沉浊灰墨；披散黑发向左侧飘甩化作粗犷干裂的**焦墨枯笔飞白**；肩后左右纯白底上缓缓晕开低饱和**暗绛红与沉青灰水墨浊渍飞溅**。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景四周通透可见，浊墨水渍集中于人物肩周，头顶发丝上方留足纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor painting on a pure clean solid white background, 16:9 wide horizontal close-up composition, strictly preserving the exact masculine facial structure and moonlight-white and misty-blue robes of Image 1 while adopting the clouded inner-demon corruption layout of Image 2.
  >
  > **Clouded Corruption Close-Up**: Chest-up close-up painting of the water-element male cultivator from Image 1 centered horizontally, head slightly bowed and angled right. His silver hair crown and hairpin have slipped loose, letting dense black hair fall unbound across his shoulders; his calm eyes turn shadowed and troubled with **restrained muted dark-crimson ink staining the eye rims**, while **thin branching dark-crimson and charred-ink cracks** creep subtly up the side of his neck.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Crisp pale gongbi masculine features contrasting with damp ink bleeding along the moonlight-white and misty-blue collars; wild sweeping black hair ending in rough dry-brush feibai; low-saturation **muted dark-crimson and smoky ash watercolor splatters** blooming gently behind his shoulders.
  >
  > **Composition & Background**: Pure clean solid white background remaining airy around the borders with generous headroom above the hair.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 女性化脸，欧美恐怖鬼脸，全黑背景，流血泪，红眼激光，霓虹紫光，电子故障风，文字印章，水印
  > **英文**：Generic Negative + feminine face, horror monster face, solid black background, crying blood, laser eyes, neon purple glow, glitch effect, text or seal, watermark

---

### 【08c】道心「破碎·魔化」（-200）半身大特写（`16:9` 横幅｜居中）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与焦墨破墨手绘国画，16:9宽幅横向高张力半身大特写，绘于纯净洁白的纯白背景之上。严格承袭图一《水系弟子》的清俊男修五官相貌与月白浅烟蓝服饰，采用图二的彻底魔化崩碎构图：
  >
  > **【破碎魔化半身大特写】**
  > 图一中的水系男修肩胸以上半身大特写，横向居中、微微偏首斜睨右侧，理性崩断后透出冰冷绝望的魔性压迫感：乌黑长发彻底挣散狂乱飞舞；冷白工笔男修面容冰冷疏离，**双眸幽深泛暗绛红墨光、眼尾暗绛晕散浓重**，**右颊与颈侧蔓延出纵横交错的暗绛红焦墨碎裂纹**。
  >
  > **【四层工写笔墨反差】**
  > 冷白精细工笔面容与周围狂暴笔墨形成极端黑白张力；月白浅烟蓝交领被浓黑墨渍侵蚀破边；狂舞黑发化作极具冲击力的**焦墨狂扫枯笔飞白**；人物肩后与两侧骤然爆发**浓焦黑墨滴炸裂飞溅、尖锐破墨墨刺与低饱和暗绛暗紫水墨泼渍**。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景衬托暴烈焦墨炸裂，主体头部与四周飞溅墨迹完整落于画幅内，边缘留有纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and heavy broken-ink painting on a pure clean solid white background, 16:9 wide horizontal high-tension close-up composition, strictly preserving the exact masculine facial structure and moonlight-white and misty-blue robes of Image 1 while adopting the shattered demonization layout of Image 2.
  >
  > **Shattered Demonization Close-Up**: Chest-up close-up painting of the water-element male cultivator from Image 1 centered horizontally, glancing coldly right in eerie detached intensity: wild loose black hair whipping violently; icy pale gongbi masculine face drained of warmth, **deep dark-crimson eyes with heavy crimson ink shadows**, and **branching dark-crimson and charred-black ink cracks** spreading across his right cheek and down his neck.
  >
  > **Four-Tier Gongbi-and-Xieyi Contrast**: Stark contrast between calm pale gongbi features and explosive dark brushwork; moonlight-white and misty-blue collars stained by heavy ink; furious sweeping hair in jagged charred dry-brush feibai; **explosive black ink drops, sharp ink shards, and desaturated muted dark-crimson and dark-violet watercolor splatters** bursting behind both shoulders.
  >
  > **Composition & Background**: Pure clean solid white background framing stark ink tension with clean margins around hair and ink splatters.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 女性化脸，荧光亮紫光，满屏红光，血污，恶魔犄角，蝙蝠翅膀，怪物獠牙，电子故障风，文字印章，水印
  > **英文**：Generic Negative + feminine face, bright neon purple glow, red screen tint, bloody gore, demon horns, bat wings, monster fangs, glitch effect, text or seal, watermark

---

### 【09】永久阵亡遗物占位画（`1:1` 方幅｜纯粹古风静物）
- **正向提示词（中文｜Banana 单框直贴）**：
  > 一幅传统中国水墨写意与工笔淡彩手绘古风静物国画，1:1方形构图，绘于纯净洁白的纯白背景之上。参照图一《水系弟子》的服饰色调、素面竹骨折扇、冷银发冠与水滴寒玉坠造型，描绘水系男修遗留在战场上的孤寂随身遗物：
  >
  > **【静物构图与水系遗物细节】**
  > 画幅中央构图：那柄标志性的**素面竹骨绢面折扇**斜倚半展（浅褐竹骨与素白绢面带着一道细小焦墨裂痕与破口），孤寂斜靠并微插在一道极淡的横向水墨擦笔微痕上；折扇下侧缠绕散落着一小截微破的月白滚**浅烟蓝缘边轻纱长水袖**与浅烟蓝云纹腰带；折扇近旁静放着一只古朴素麻小法宝布囊、那枚**素白冷银云纹束发冠与细银簪**，以及标志性的**银结水滴形清透寒玉坠配浅烟蓝长流苏**。
  >
  > **【三层工写笔墨反差】**
  > 1. **器物精描工笔**：细铁线工笔精确勾绘竹骨折扇扇骨裂痕、冷银云纹发冠、银簪、水滴寒玉坠长流苏与素麻布囊褶皱，点染低饱和浅烟蓝与淡花青水彩。
  > 2. **衣袂极虚半透明晕染**：散落残破的月白浅烟蓝长水袖衣袂以大量清水湿画晕染，轻薄透光化入纯白留白。
  > 3. **残烟与折帛粗犷枯笔飞白**：衣袂破损边缘与自残扇袅袅升起消散的几缕淡墨残烟转为苍劲枯笔飞白笔触。
  >
  > **【纯白留白构图】**
  > 纯净洁白的纯白背景；遗物组合居中占画幅约六至七成，折扇、淡墨残烟、发冠玉坠与布囊全部完整落于画幅内，四周留出宽阔纯白边距。
- **正向提示词（英文｜Banana 英文纯正向）**：
  > A traditional hand-painted Chinese ink-wash and light mineral watercolor still-life painting on a pure clean solid white background, 1:1 square composition, matching the exact plain bamboo-rib silk folding fan, moonlight-white and misty-blue water-sleeve robes, silver hair crown, and teardrop cold-jade pendant of the water-element male cultivator from Image 1.
  >
  > **Still-Life Subject & Composition**: Centered quiet still-life of fallen water-element cultivator relics: his signature **plain bamboo-rib silk folding fan** half-open and resting diagonally across a single faint horizontal dry-ink brushstroke mark, bearing a subtle ink crack and frayed tear across the pale fan leaf. Draped beside the fan lies a torn corner of sheer moonlight-white water-sleeve fabric trimmed in **pale misty-blue** with a cloud-patterned sash; resting quietly alongside are a rustic linen treasure pouch, his **silver-and-white-jade hair crown with thin silver hairpin**, and his **silver-knotted teardrop clear cold-jade pendant with long misty-blue tassel**.
  >
  > **Three-Tier Gongbi-and-Xieyi Contrast**: Crisp fine-line gongbi brushwork detailing bamboo ribs, silver crown, hairpin, cold-jade pendant, and linen pouch tinted in muted misty-blue and pale indigo watercolor; ethereal sheer torn silk sleeve fading softly into white space; rough dry-brush feibai along frayed silk edges and thin wisps of pale ink smoke rising upward from the fan.
  >
  > **Composition & Background**: Pure clean solid white background; relic arrangement occupying sixty to seventy percent of the center frame, cleanly uncropped with generous white margins.
- **独立负向词（仅带负向栏工具用，Banana 勿贴）**：
  > **中文**：复用通用负向 ＋ 人物，尸体，骷髅，墓碑，鲜血，长剑，发光宝箱，杂草地面，数码闭合线稿，3D渲染，水印
  > **英文**：Generic Negative + human body, corpse, skull, gravestone, blood, sword, glowing treasure chest, grassy ground, clean digital lineart, 3D render, watermark
