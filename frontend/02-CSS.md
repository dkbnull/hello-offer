# CSS 面试八股

## 目录

- 一、基础与盒模型（Q1~Q6）
- 二、布局（Q7~Q16）
- 三、定位与层叠（Q17~Q20）
- 四、响应式与移动端（Q21~Q25）
- 五、动画与性能（Q26~Q30）

---

## 一、基础与盒模型

### Q1｜标准盒模型和 IE 盒模型的区别是什么？box-sizing 如何切换？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 标准盒模型（content-box）：width/height 只包含内容区，padding、border、margin 向外扩展。
- IE 盒模型（border-box）：width/height 包含内容 + padding + border，实际内容区被压缩。
- 切换方式：`box-sizing: content-box | border-box`，默认为 content-box。
- 现代工程惯例：全局 `* { box-sizing: border-box }`，宽高设置所见即所得，布局计算更直观。
- margin 永远不参与 width 计算，只在盒外产生间距。

**详细解析**

| 维度 | content-box（标准） | border-box（IE） |
| --- | --- | --- |
| width 含义 | 仅内容宽度 | 内容 + padding + border |
| 加 padding 后 | 总宽度变大 | 总宽度不变，内容区变小 |
| 适用场景 | 默认行为、内容优先 | 栅格系统、固定尺寸组件 |

border-box 解决的核心痛点：设置 `width: 100%` 后再加 padding 不会撑破容器，表单与栅格布局因此更可控。

**高频追问**
- `width: 100%` 配 padding 为什么会溢出？→ content-box 下 padding 叠加在 100% 之外，总宽超出父容器；改用 border-box 即可解决。

### Q2｜块级元素、行内元素、行内块元素有什么区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 块级（div、p、h1~h6、ul）：独占一行，可设宽高，默认宽度占满父容器。
- 行内（span、a、strong）：同行排列，宽高无效，水平 margin/padding 有效、垂直方向不改变占位。
- 行内块（img、input、button）：同行排列且可设置宽高，兼具两者特性。
- 行内元素之间有空白间隙（源码换行产生空白符），可用 font-size: 0 消除。
- display 可任意切换类型；img 属于替换元素，是"行内但可设宽高"的特殊存在。

**详细解析**

| 维度 | 块级 | 行内 | 行内块 |
| --- | --- | --- | --- |
| 是否独占一行 | 是 | 否 | 否 |
| 设置宽高 | 有效 | 无效 | 有效 |
| 默认宽度 | 撑满父容器 | 由内容决定 | 由内容决定 |
| 垂直 margin | 有效 | 无效 | 有效 |

行内元素的垂直 padding/margin 会被设置但不会影响布局（不推开周围内容），背景却可能绘制出来，这是易错细节。

**高频追问**
- 行内元素能设置 width 吗？→ 不能生效；需要时切换为 inline-block 或 block，或用 flex 布局让其成为 flex item（此时自动"块化"）。

### Q3｜margin 合并发生在哪些场景？如何解决？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 场景一：相邻兄弟元素的上下 margin 合并，取较大值。
- 场景二：父元素与第一个/最后一个子元素的外边距合并（父元素无 border/padding 隔离时）。
- 场景三：空块元素自身的上、下 margin 合并。
- 合并只发生在垂直方向、且同处于一个 BFC 内的块级盒之间。
- 解决手段：用 padding/border 隔开；父元素创建 BFC（overflow: hidden 等）；改用 flex/grid 容器（其子项不合并）。

**详细解析**
margin 合并是排版语义设计（段落间距无需手动区分 margin-top 与 margin-bottom），不是 bug，面试重点在"如何避免"。父与首子元素合并的典型表现：给子元素 margin-top 想推开它，结果推开了整个父元素。父子合并需同时满足：父无 border-top、无 padding-top、不是 BFC/浮动/定位元素。

**高频追问**
- flex 布局里相邻子项 margin 会合并吗？→ 不会，flex/grid 容器内的子项外边距不折叠，这也是现代布局推荐用 flex 隔离间距的原因之一。

### Q4｜什么是正常文档流？哪些手段会脱离文档流？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 正常文档流：块级元素自上而下排列、行内元素自左向右排列的默认布局规则。
- 脱离文档流的手段：float、position: absolute、position: fixed。
- absolute/fixed 是完全脱离：不再占据空间，后续元素顶上。
- float 是"半脱离"：脱离常规流不占块级盒空间，但影响行盒（文字环绕）。
- 脱离文档流后父元素高度塌陷，需要清除浮动或 BFC 包含来修复。

**详细解析**
"半脱离"是 float 的独有特征：父容器计算高度时忽略浮动盒子（导致塌陷），但文本行盒会避让浮动盒（环绕效果）。transform、position: sticky 不脱离文档流——sticky 仍占位，只是滚动时表现为吸附；相对定位（relative）也完全占位，属于"不脱离"。

**高频追问**
- relative 脱离文档流吗？→ 不脱离，元素按原位置参与布局，偏移量只是视觉移动，原空间保留。

### Q5｜px、em、rem、vw/vh 的区别是什么？移动端如何适配？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- px：绝对像素单位，受设备像素比（DPR）影响实际物理大小。
- em：相对当前元素（font-size 场景）或父元素 font-size 的单位，嵌套时会逐层放大，难以维护。
- rem：相对根元素 html 的 font-size，全页统一基准，是移动端适配主流。
- vw/vh：视口宽/高的 1%，与设备尺寸直接挂钩，适合按屏占比布局。
- 移动端适配主流方案：动态设置根字号 + rem；或直接用 vw（配合 postcss 自动换算）。

**详细解析**
rem 方案的经典实现：JS 监听屏幕宽度变化，按比例设置 `html.style.fontSize = screenWidth / 设计稿宽 × 基准字号`，再用 postcss-pxtorem 把设计稿 px 自动换算成 rem。vw 方案省去 JS：`1vw = 视口宽 1%`，可直接由设计稿换算（如 750 设计稿中 100px = 13.33vw），但兼容性要求略高。字号等敏感元素建议固定 px，避免小屏字过小。

**高频追问**
- em 与 rem 最容易踩的坑？→ em 的基准随上下文变化（margin 用的是自身 font-size），rem 基准被用户在浏览器设置里改字号后全局缩放，需注意可访问性。

### Q6｜CSS 选择器优先级如何计算？!important 和内联样式的权重关系？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 权重四元组：(内联样式, ID, 类/属性/伪类, 元素/伪元素)，按位比较不进位，如 (0,1,0,0) 的 ID 大于 11 个类 (0,0,11,0)。
- 通配符 `*`、组合符（>、+、~）、继承样式权重均为 0；继承的样式永远打不过任何直接规则。
- !important 声明优先级最高；`!important` 的内联样式又高于普通 `!important` 规则。
- 层叠顺序：!important 来源排序 → 权重 → 源码顺序（后者覆盖前者）。
- 优先级相同时，写在后面的规则生效。

**详细解析**
权重比较是"逐位比较不进位"：11 个类的 (0,0,11,0) 依然小于 1 个 ID 的 (0,1,0,0)，这是高频易错点。样式来源按重要性排序：浏览器默认样式 < 用户样式 < 作者样式；带 !important 时作者 important > 用户 important > 作者普通 > 用户普通。维护建议：避免滥用 !important，优先通过提高选择器精度或调整结构解决。

**高频追问**
- 两个类选择器叠加 `.a.b` 权重是多少？→ (0,0,2,0)，同类相加但仍是"位内计数"，与单个类比较时胜出、与 ID 比较时落败。

## 二、布局

### Q7｜文档流中元素是如何排列的？行内元素间的空白从哪来？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 块级盒从上到下依次排列，每个块级盒独占一行；行内盒在水平方向从左到右排列，溢出时换行。
- 行内元素之间的空隙来自源码中的换行与空格：HTML 空白符合并后形成一个空格宽度。
- 消除方式：标签写在一行；父元素 font-size: 0；改用 flex 布局（flex item 不解析空白符）。
- 块级元素水平居中：设定宽度后 `margin: 0 auto`。
- 行内/行内块的水平排列由 text-align 控制，而非 margin auto。

**详细解析**
"匿名块盒"概念用于解释混合排列：块容器中夹杂的行内容会被匿名块盒包裹成块级流。空白符问题在 inline-block 横排导航中最为典型，现代方案直接用 flex，空白符天然不产生间隙。

**高频追问**
- 为什么 flex 布局没有空白符间隙？→ flex 容器对文本匿名盒做了特殊处理，纯空白符的匿名 flex item 不会生成。

### Q8｜float 的原理是什么？清除浮动有哪些方式？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- float 使元素脱离常规流，向左/右移动直到碰到容器边缘或另一个浮动元素；行盒缩短实现文字环绕。
- 影响：父元素高度塌陷、后续非浮动元素环绕布局错乱。
- 清除方式一：末尾添加 `clear: both` 的空元素（闭合浮动）。
- 清除方式二：父元素伪元素 clearfix（业界标准写法）。
- 清除方式三：父元素触发 BFC（overflow: hidden、display: flow-root），让容器包含浮动元素。
- `display: flow-root` 是现代语义化触发 BFC 的专用值。

**详细解析**
clear 的原理是"禁止元素与前面的浮动盒相邻"，元素被下移到浮动元素之下，父容器因此能把它算进高度，间接修复塌陷。伪元素 clearfix 之所以有效，是因为伪元素本身是普通流中的块级盒。float 最初的设计目标是文字环绕图片，多栏布局只是历史误用，现代布局应由 flex/grid 承担。

**代码示例**

```css
.clearfix::after {
  content: '';
  display: block;
  clear: both;
}
```

**高频追问**
- clear 只能清除同级还是所有浮动？→ 只对同一 BFC 内位于其前面的浮动元素生效，且只影响自身位置，不影响其他元素。

### Q9｜什么是 BFC？如何触发？有哪些应用？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 定义：块级格式化上下文，一块独立的渲染区域，内部布局不影响外部，外部也不影响内部。
- 触发条件：根元素；float 非 none；position: absolute/fixed；display: inline-block、flex、grid、table-cell、flow-root；overflow 非 visible。
- 应用一：包含浮动子元素，解决高度塌陷。
- 应用二：隔离相邻元素 margin 合并。
- 应用三：自适应两栏布局——BFC 区域不与浮动元素重叠。

**详细解析**
BFC 的"隔离性"可总结为三条规则：内部的 Box 垂直排列且间距由 margin 决定（可发生合并）；同一 BFC 内相邻块级盒的垂直 margin 会合并，不同 BFC 之间不会；BFC 计算高度时包含内部浮动元素。自适应两栏布局中，右侧元素触发 BFC 后不会环绕左侧浮动元素，而是自动占据剩余宽度。

**高频追问**
- 为什么 overflow: hidden 会"裁切内容"与"包含浮动"并存？→ overflow 非 visible 是触发 BFC 的手段之一，BFC 包含浮动带来塌陷修复，但裁切是 overflow 本身的语义，需权衡内容溢出。

### Q10｜Flex 布局的核心属性有哪些？主轴和交叉轴怎么确定？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 容器属性：flex-direction（主轴方向）、justify-content（主轴对齐）、align-items（交叉轴对齐）、flex-wrap（换行）、align-content（多行对齐）、gap（间距）。
- 项目属性：flex（grow/shrink/basis 简写）、order（排列顺序）、align-self（单项交叉轴对齐）。
- 主轴由 flex-direction 决定：row 为水平、column 为垂直；交叉轴与主轴垂直，与水平垂直无固定对应。
- `flex: 1` 等价于 `flex-grow: 1; flex-shrink: 1; flex-basis: 0%`。
- align-items 控制单行，align-content 只在多行（flex-wrap 生效）时起作用。

**详细解析**
记忆锚点：justify 系列沿主轴，align 系列沿交叉轴；direction 为 row-reverse/column 时轴起点调换，justify-content 的"左/上"认知会随之失效，这是常见考题陷阱。flex 布局中子项的 float、clear 失效，vertical-align 也失效。

**代码示例**

```css
.container {
  display: flex;
  justify-content: space-between; /* 主轴两端对齐 */
  align-items: center;            /* 交叉轴垂直居中 */
  gap: 12px;
}
```

**高频追问**
- flex-grow 按什么比例分配剩余空间？→ 按各项目的 grow 值占比分配"剩余空间"（非总宽度）；若同时设置了 basis，先按 basis 占位再分剩余。

### Q11｜flex: 1 和 flex: auto 有什么区别？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- `flex: 1` = grow 1 / shrink 1 / basis 0%：项目基础尺寸为零，全部空间按 grow 比例均分，与内容长短无关。
- `flex: auto` = grow 1 / shrink 1 / basis auto：项目先按内容实际尺寸占位，再把剩余空间分配。
- `flex: none` = 0 0 auto：不伸缩，保持内容固有尺寸。
- `flex: initial` = 0 1 auto：默认值，只收缩不增长。
- 内容不等长的导航/侧边栏要"按内容自适应"用 auto，要"严格等分"用 1。

**详细解析**
basis 0% 与 auto 的差异决定了分配逻辑：前者让 grow 直接决定最终尺寸（等分场景），后者让内容尺寸参与分配（自适应场景）。两个内容悬殊的 flex: 1 元素会呈现等宽——因为 basis 归零后内容不再参与基准计算，仅 grow 决定占比。

**高频追问**
- `flex: 1` 时内容过长会溢出吗？→ basis 为 0 时项目宽度由 grow 决定，内容超出需配合 min-width: 0 或 overflow 处理（flex item 默认 min-width: auto 会拒绝压缩）。

- `flex: 1` 时内容过长会溢出吗？→ basis 为 0 时项目宽度由 grow 决定，内容超出需配合 min-width: 0 或 overflow 处理（flex item 默认 min-width: auto 会拒绝压缩）。

### Q12｜Grid 布局的基础概念是什么？与 Flex 有什么区别？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- Grid 是二维布局系统，可同时控制行与列；Flex 是一维布局，同一时刻只处理一条轴。
- 核心属性：grid-template-columns/rows 定义轨道、gap 定义间距、fr 单位按比例分配剩余空间、grid-column/row 指定项目占位。
- repeat(auto-fill, minmax(200px, 1fr)) 是响应式网格的标准写法。
- 选型原则：整页骨架、卡片矩阵用 Grid；组件内部单方向排列用 Flex。
- Grid 容器同样隔离 margin 合并、使子项 float 失效。

**详细解析**
fr（fraction，份数）单位按剩余空间比例分配轨道，与 flex-grow 语义类似但作用于轨道维度。grid-area 与 grid-template-areas 支持命名区域布局，整页布局的语义表达能力强于 Flex。两者可以嵌套混用，并非互斥。

**高频追问**
- fr 和百分比轨道的区别？→ fr 分配的是"剩余空间"且随其他轨道伸缩自适应；百分比相对容器固定，可能导致溢出。

### Q13｜水平垂直居中有哪些实现方案？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 方案一（首选）：flex，`display: flex; justify-content: center; align-items: center`，无须知道尺寸。
- 方案二：grid，`display: grid; place-items: center`，最简写法。
- 方案三：绝对定位 + transform，`position: absolute; left/top: 50%; transform: translate(-50%, -50%)`，无须知道尺寸。
- 方案四：绝对定位 + margin auto，四个方向设 0 且宽高确定时自动居中。
- 方案五：table-cell + vertical-align: middle（配合 text-align: center）。
- 单行文本场景：line-height 等于容器高度 + text-align: center。

**详细解析**
方案三依赖 transform 不参与布局的特性，居中效果不受元素尺寸影响，是"未知尺寸"场景的经典答案；不足是父元素若含 transform 语义（如作为动画载体）需注意包含块影响。方案四对"未知宽高"无效，因为 margin auto 需要可分配的确定尺寸。

**代码示例**

```css
/* 通用：未知宽高 */
.parent { display: grid; place-items: center; }

/* 绝对定位方案 */
.child {
  position: absolute;
  left: 50%; top: 50%;
  transform: translate(-50%, -50%);
}
```

**高频追问**
- 绝对定位 + margin auto 居中的条件？→ 元素必须有确定的宽高（或至少一个方向确定），并把 left/right/top/bottom 全部设为 0，margin 在"剩余空间"里自动均分。

### Q14｜两栏、三栏布局有哪些经典实现？圣杯与双飞翼的区别？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 两栏（左固定 + 右自适应）：flex（左固定宽 + 右 flex: 1）；或左浮动 + 右侧 margin-left；或右侧 BFC 不与浮动重叠。
- 三栏（中间自适应优先渲染）：圣杯布局——float 三栏 + 负 margin 回拉 + 父容器 padding 腾出两侧。
- 双飞翼布局——与圣杯同源，把中间列再包一层内层容器用 margin 腾位，避免调整两侧 padding。
- 现代方案：`display: flex; order` 直接控制视觉顺序，中间列写在前且 flex: 1。
- Grid 方案：grid-template-columns: 200px 1fr 200px 一行搞定。

**详细解析**
圣杯与双飞翼都为解决同一问题：HTML 结构上中间列要写在最前（内容优先渲染），视觉上却在中间。圣杯用负 margin 把左右列拉到与中间列同行，再用父容器 padding 给两侧留位，代价是结构中 padding 与列宽耦合；双飞翼把"腾位"动作内移到中间列的内层 margin，外层结构更干净。面试按"负 margin 回拉"这个共同本质回答即可。

**高频追问**
- 圣杯布局为什么需要负 margin？→ 中间列占满一行后左右列被换行，负 margin 让左右列向前回拉与中间列重叠同一行，再配合偏移定位到两端。

### Q15｜sticky 定位的原理是什么？哪些情况下会失效？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- sticky = 相对定位 + 吸附：在阈值内按 relative 表现，滚动超过阈值后吸附在指定位置（如 top: 0 吸顶）。
- 必须显式设置 top/right/bottom/left 至少一个，否则不生效。
- 吸附范围被父元素限制：父容器滚出视口后，sticky 元素随父容器一起滚走。
- 父级元素 overflow: hidden/auto/scroll 会使 sticky 失效（滚动容器选择错误）。
- 典型应用：表头吸顶、侧边目录导航、移动端操作栏。

**详细解析**
sticky 仍占据文档流空间（不脱离），这是与 fixed 的关键区别。工作对象是"最近的滚动祖先"，父元素设置 overflow 后自身成为滚动容器，sticky 的吸附逻辑就锁定在这个容器内，外层页面滚动时自然失效，这是最高频的失效原因。

**高频追问**
- sticky 与 fixed 的核心区别？→ sticky 相对最近滚动祖先且受父容器范围限制、仍占位；fixed 相对视口、脱离文档流。

### Q16｜绝对定位是相对谁定位的？什么是包含块？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- absolute 默认相对"最近的 position 非 static 祖先"的 padding box 定位；找不到则以初始包含块（视口对应的块）为基准。
- 包含块（containing block）定义元素定位与百分比尺寸的参考系。
- fixed 通常相对视口；但当祖先存在 transform、filter、will-change、perspective 时，包含块变为该祖先。
- relative 的偏移相对自身原位置；static 元素没有定位参照概念。
- 定位元素的百分比宽高与偏移都以包含块为基准计算。

**详细解析**
"transform 祖先劫持 fixed"是高频陷阱：弹层 fixed 定位遇上带 transform 的父级（如动画容器），会变成相对该父级定位，出现"fixed 失效"现象。排查思路：沿 DOM 向上找 transform/filter/will-change 祖先，将其移除或把弹层移出该子树。

**高频追问**
- absolute 元素没设 left/top 时停在哪里？→ 停在它在常规流中的"原位置"（静态位置），仍脱离文档流但视觉上不偏移。

## 三、定位与层叠

### Q17｜position 的五种取值有什么区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- static：默认值，处于正常文档流，偏移属性与 z-index 无效。
- relative：相对自身原位置偏移，原占位空间保留，常作为 absolute 的定位基准。
- absolute：脱离文档流，相对最近的非 static 祖先（包含块）定位。
- fixed：脱离文档流，相对视口定位，滚动时固定不动（祖先有 transform 等属性时例外）。
- sticky：常规流内占位，滚动达到阈值后吸附，受父容器范围约束。

**详细解析**
五种取值按"是否脱流、参照物、是否滚动吸附"三个维度记忆：static/relative 不脱流；absolute/fixed 脱流；sticky 占位但会吸附。工程惯例：父元素 relative + 子元素 absolute 是最常用的受控定位组合，避免相对视口失控。

| 取值 | 脱离文档流 | 参照物 | 滚动行为 |
| --- | --- | --- | --- |
| static | 否 | 无 | 随文档滚动 |
| relative | 否 | 自身原位置 | 随文档滚动 |
| absolute | 是 | 最近非 static 祖先 | 随文档滚动 |
| fixed | 是 | 视口（除非祖先改变包含块） | 固定不动 |
| sticky | 否（占位） | 最近滚动祖先 | 阈值内正常、超过后吸附 |

**高频追问**
- relative 偏移后原位置会被其他元素占用吗？→ 不会，relative 完整保留原占位，其他元素按其原始位置排布。

### Q18｜z-index 什么时候生效？什么是层叠上下文？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- z-index 只在层叠上下文中比较，且只对定位元素（非 static）和 flex/grid 子项生效。
- 创建层叠上下文的常见条件：根元素 html；定位元素且 z-index 非 auto；opacity < 1；transform、filter、will-change 非 none；isolation: isolate。
- 层叠上下文是"独立擂台"：子元素的 z-index 只在本上下文内比较，无法越过父级上下文的层级限制。
- 现象：子元素 z-index 再大，也压不住父级上下文之外的兄弟元素。
- 排查思路：沿祖先链找出"提前终结"的上下文创建者（半透明、transform、filter 是最常见嫌疑）。

**详细解析**
"父级层叠上下文限制子元素"的机制：浏览器先比较父级上下文之间的大小，上下文整体作为一个原子参与竞争，内部再细分。因此弹层压不住遮罩的常见根因不是 z-index 数值，而是弹层的某个祖先形成了独立上下文且层级低于遮罩。

**高频追问**
- opacity: 0.99 为什么会影响层级？→ 半透明触发浏览器创建合成层/层叠上下文，该元素从此成为独立擂台，整体层级可能被父级关系锁死。

### Q19｜同一层叠上下文内的绘制顺序规则是什么？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 从下到上的标准顺序：背景与边框 → 负 z-index 子上下文 → 常规流块级盒 → 浮动盒 → 行内盒 → z-index: 0/auto 的定位元素 → 正 z-index 子上下文。
- 同为正 z-index 时按数值比较，数值相同按文档顺序（后者在上）。
- 负 z-index 元素绘制在常规流块级盒之下，但仍在父容器背景之上。
- 该顺序解释了"为什么浮动元素盖住行内内容""为什么绝对定位元素压住普通元素"。

**详细解析**
记忆法：背景最底 → 负 z → 块 → 浮动 → 行内 → z0 定位 → 正 z。这条链回答了大量"谁盖谁"问题：图片（行内替换元素）会被 float 盒覆盖；absolute 定位的元素默认压在同文档流兄弟之上（z-index auto 参与"z0 定位"层）。

**高频追问**
- z-index: auto 与 z-index: 0 的区别？→ 绘制层级相同（都在正 z 之下、行内之上），但 z-index: 0 会创建新的层叠上下文，auto 不创建（仅定位元素场景）。

### Q20｜transform 位移为什么不影响布局？与定位配合有什么优势？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- transform 属于"视觉呈现层"变换：只改变绘制结果，不改变盒模型参与布局的计算，不触发周围元素重排。
- translate 百分比相对自身尺寸，因此"absolute + left/top: 50% + translate(-50%, -50%)"可实现未知尺寸居中。
- transform 变换在合成阶段执行，性能优于改 left/top（后者每帧触发 layout）。
- transform 使元素创建新的包含块与层叠上下文，会影响内部 fixed 定位。
- 配合 transition 可实现高性能位移动画。

**详细解析**
"不参与布局"意味着：位移后的元素不挤压、不推开任何元素，可能与其他内容重叠；也意味着原占位仍被保留。优势场景是居中与动画；副作用是包含块劫持（fixed 失效）与视觉重叠，需要组合使用时提前规划。

**高频追问**
- 位移后元素还占据原来的空间吗？→ 占据，transform 不脱离文档流，视觉移动只是"渲染结果偏移"。

## 四、响应式与移动端

### Q21｜媒体查询如何使用？断点设计遵循什么原则？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 语法：`@media screen and (min-width: 768px) { ... }`，可按宽度、方向、DPR 等条件组合。
- 移动优先：默认写小屏样式，用 min-width 向上增强，代码增量少、性能好，是推荐范式。
- 桌面优先：用 max-width 向下覆盖，适合存量桌面项目改造。
- 常用断点：768（平板）、1024（横屏平板/小桌面）、1200+（大桌面），断点应由内容溢出决定而非绑定具体设备。
- 配合 CSS 变量或容器查询（@container）可实现组件级响应式。

**详细解析**
移动优先的本质是渐进增强：基础样式面向能力最弱的设备，能力强的设备逐级叠加样式。断点选择的正确依据是"设计在什么宽度开始不美观"，而非照抄 iPhone/ iPad 型号；这也使内容驱动断点（content-based breakpoints）成为官方建议。

**高频追问**
- 媒体查询和 JS 方案如何取舍？→ 布局类响应式用 CSS（媒体查询/flex/grid 自适应）；涉及业务逻辑（加载数量、功能开关）才用 JS（matchMedia 或 UA 判断）。

### Q22｜移动端 1px 边框问题是什么？怎么解决？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 由来：DPR（设备像素比）大于 1 的屏幕上，CSS 1px 被渲染为多个物理像素，视觉上显得比设计稿粗。
- 设计稿说的"1px"通常指 1 物理像素，CSS 无法直接写出 0.5 物理像素的边框。
- 方案一（主流）：伪元素绘制边框后 `transform: scale(0.5)`，兼容性好。
- 方案二：viewport initial-scale 缩放整体页面后放大根元素，全局还原物理像素。
- 方案三：0.5px 边框（iOS 8+ 支持，Android 部分机型直接显示为 0）。
- 方案四：border-image 或渐变背景模拟，现较少使用。

**详细解析**
scale 方案的实现要点：::after 伪元素占满容器、边框画在伪元素上，再整体缩放 1/DPR，配合 transform-origin 与圆角处理。viewport 方案影响全页面缩放，需要把所有尺寸按物理像素重算，改造代价大，多用于整页重构。判断依据：`window.devicePixelRatio`。

**高频追问**
- 为什么不能直接写 border-width: 0.5px？→ 部分浏览器会把小于 1 的值舍入为 0 或仍按 1px 渲染，行为不一致，不可依赖。

### Q23｜移动端 click 300ms 延迟的由来和解决方案？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 由来：早期移动浏览器需要等待 300ms 判断是否发生"双击缩放"，click 事件被延迟派发。
- 消除前提：页面正确设置 `<meta name="viewport" content="width=device-width, initial-scale=1">`，现代浏览器会自动取消延迟。
- 历史方案：FastClick 库（监听 touchend 自行派发 click）；或直接改用 touchstart/touchend。
- 现代结论：正确配置 viewport 后延迟已不存在，FastClick 已成历史产物。
- 注意 touch 事件方案会引入"误触"与滚动冲突，需谨慎处理。

**详细解析**
该题考察"历史问题 + 现代结论"两层：先答由来（双击缩放判定窗口），再答前提（viewport meta 的 user-scalable/width 设置使浏览器禁用该机制）。若页面允许缩放（未设置 user-scalable=no），部分浏览器仍保留延迟。

**高频追问**
- viewport 里 user-scalable=no 为什么能消除延迟？→ 禁用缩放后浏览器无须等待双击判定，click 立即派发；但会牺牲无障碍缩放，需权衡。

### Q24｜移动端视口 viewport 有哪几种？meta viewport 各字段含义？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 三种视口：布局视口（页面布局的宽度基准）、视觉视口（用户当前实际看到的区域）、理想视口（设备最佳布局宽度，如 375px）。
- 标准配置：`<meta name="viewport" content="width=device-width, initial-scale=1">`，让布局视口等于理想视口。
- width=device-width：布局视口宽度取设备理想宽度，避免默认 980px 的缩小式渲染。
- initial-scale、maximum-scale、user-scalable：初始缩放、最大缩放、是否允许用户缩放。
- DPR = 物理像素 / CSS 像素，iPhone 为 2~3，是 1px 问题与图片清晰度的根源。

**详细解析**
不设置 viewport 时移动浏览器使用默认布局视口（约 980px）并整体缩小页面以适配屏幕，导致文字极小，这是移动端"页面看起来很小"的经典原因。视觉视口随用户缩放手势变化，visualViewport API 可读取，用于键盘弹出、缩放监听等场景。

**高频追问**
- initial-scale=1 与 width=device-width 分别控制什么？→ 前者控制视觉视口初始缩放（宽度 = 布局视口 × scale），后者控制布局视口宽度；两者都写才能确保布局视口与视觉视口一致。

### Q25｜响应式图片有哪些方案？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- srcset + sizes：为同一 img 提供多分辨率源，浏览器按 DPR 与槽位宽度自动选择。
- picture + source：按媒体条件或格式支持度选择资源，结构性更强。
- 格式降级：source 的 type 提供 webp/avif，回退到 jpg/png。
- 加载与防抖动：width/height 属性预留宽高比，避免图片加载后布局跳动（CLS）。
- 懒加载：loading="lazy" 延迟非首屏图片请求。

**详细解析**
srcset 解决"同一张图、多种分辨率"（1x/2x 或不同 w 描述符），由 sizes 告诉浏览器图片实际占位宽度；picture 解决"不同条件用不同图"（裁切构图、格式支持）。二者可组合使用。

**高频追问**
- srcset 与 picture 的本质区别？→ srcset 是"同一图像资源的多源选择"，picture 是"按条件切换不同图像"（可改变构图/格式），并非同一张图的缩放版本。

## 五、动画与性能

### Q26｜transition 和 animation 的区别是什么？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- transition：属性变化时的"两态过渡"，需要触发条件（类切换、伪类、JS 改样式），只有起止状态。
- animation：由 @keyframes 定义多关键帧，可自动播放、循环（infinite）、暂停与反向，支持复杂编排。
- 触发方式：transition 事件驱动；animation 可声明即执行，也可由事件/类触发。
- 控制：animation 可用 animation-play-state、animation-delay、animation-direction 精细控制；transition 只能控制过渡时长与缓动。
- 结束监听：transitionend 与 animationend 事件分别对应。

**详细解析**
选型经验：状态反馈类（hover 变色、面板展开）用 transition；叙事编排类（入场动画、循环动效、多元素时序）用 animation。transition 的局限是"必须发生属性值变化"且只能描述两端，中间帧不可控；animation 的 keyframes 可定义任意中间态。

**高频追问**
- 如何让 transition 首次渲染也生效？→ transition 依赖属性值"变化"，需在渲染后（如 requestAnimationFrame 内）改变目标值，否则初始值不产生过渡。

### Q27｜为什么 transform 和 opacity 动画不触发重排？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 渲染流水线：JavaScript → Style → Layout（重排）→ Paint（重绘）→ Composite（合成）。
- transform/opacity 不参与布局计算：修改它们跳过 Layout 与 Paint，只走 Composite，代价最小。
- transform 变换由合成器线程（GPU 参与）执行，即使主线程繁忙动画依然流畅。
- 动画 left/top/width 会每帧触发 Layout → Paint → Composite，主线程压力大，容易掉帧。
- 优化原则：动画尽量限定在 transform 与 opacity 两个属性上。

**详细解析**
transform 改变的是已绘制图层的几何变换（矩阵运算），不需要重新计算元素位置与重绘像素；opacity 是图层整体透明度合成。二者都可提升为合成层，交由 GPU 处理。这也解释了为什么"位移动画"推荐 translate 而非 margin/left：前者无布局参与。

**高频追问**
- 重排与重绘的关系？→ 重排必然引发重绘（几何变了像素要重画），重绘不一定重排（如只改 color）；跳过两者的 transform/opacity 动画是性能最优。

### Q28｜GPU 加速和 will-change 如何使用？有什么风险？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 原理：把元素提升为合成层（独立图层），变换与透明度交由 GPU 合成，主线程只负责一次性提交。
- 触发提升的手段：transform: translateZ(0)/translate3d、will-change: transform/opacity、3D 透视、<video>、canvas 等。
- will-change 的语义是"提前告知浏览器此元素即将变化"，用于动画开始前建立图层，避免首帧卡顿。
- 风险一：内存占用——每个合成层都要额外位图内存；风险二：层爆炸——元素过多导致合成开销反超收益。
- 使用准则：动画前添加、结束后移除；只对已知高频变化的元素使用，不全局滥用。

**详细解析**
will-change 不是性能开关而是"意图声明"，长期常驻会迫使浏览器维护大量图层，反而劣化性能。层爆炸的典型场景：列表每项都设置 will-change，页面帧合成时间不降反升。合理做法是把 will-change 放在即将播放动画的元素的父级或用 JS 在动画前后切换。

**高频追问**
- 如何观察图层是否过度创建？→ Chrome DevTools 的 Layers 面板查看合成层数量与内存，Performance 面板观察 Composite 时间是否异常。

### Q29｜CSS 动画性能优化有哪些要点？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 只动画 transform 与 opacity，避免 width/height/top/left/margin 等布局属性。
- 控制 will-change 与合成层数量，动画结束及时释放。
- 缩小动画面积：尽量动画小元素，避免整页大图层反复合成。
- JS 驱动的动画用 requestAnimationFrame 对齐帧节拍，不用 setInterval。
- 隐藏/离屏元素的动画应暂停（visibility 或移除 animation），减少无效合成。

**详细解析**
优化主线的逻辑链：减少每帧工作量（跳过 Layout/Paint）→ 减少参与合成的面积与层数 → 让主线程腾出手来响应交互。诊断路径：Performance 面板录制，观察是否存在逐帧 Layout（紫色条）与 Paint（绿色条），帧率是否低于 60fps，再针对性替换属性或拆分任务。

**高频追问**
- 为什么 requestAnimationFrame 比 setTimeout 更适合做动画？→ rAF 与浏览器渲染帧同步，每帧最多执行一次且在渲染前调用，避免丢帧与无效计算；setTimeout 时机与渲染节拍错位。

### Q30｜display、visibility、opacity 隐藏元素有什么区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- display: none：从渲染树移除，不占据空间，触发重排，不可过渡（无中间态），子元素一并隐藏。
- visibility: hidden：保留占位，触发重绘不重排，可设置 transition（用于延迟切换），子元素可单独恢复为 visible。
- opacity: 0：保留占位，仍参与事件响应（可被点击），支持平滑过渡，不触发重排。
- 事件与交互：display/visibility 不可交互，opacity: 0 仍可交互（需配 pointer-events: none 屏蔽）。
- 语义与无障碍：屏幕阅读器对三者处理不同，仅视觉隐藏可用 opacity 配合可访问性方案。

**详细解析**

| 维度 | display: none | visibility: hidden | opacity: 0 |
| --- | --- | --- | --- |
| 占据空间 | 否 | 是 | 是 |
| 触发重排 | 是 | 否（仅重绘） | 否 |
| 能否 transition | 否 | 可以（离散值过渡） | 可以 |
| 是否响应事件 | 否 | 否 | 是 |
| 子元素可否单独显示 | 否 | 是（覆盖为 visible） | 否 |

可过渡性是隐藏方案选型的关键差异：淡入淡出动画必须用 opacity（或配 visibility 延迟切换），display 直接切换不会产生过渡。

**高频追问**
- 为什么 visibility 可以参与 transition 而 display 不行？→ visibility 是可插值的离散属性（visible/hidden 之间按时间切换），display 的 none 会让元素脱离渲染树，无中间状态可过渡。
