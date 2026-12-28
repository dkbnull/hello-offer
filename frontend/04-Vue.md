# Vue 面试八股

> 版本基准：Vue 3.x（涉及 Vue 2 差异处单独标注；React 相关不在本专题范围）

## 目录

- 一、响应式原理（Q1\~Q8）
- 二、虚拟 DOM 与 diff（Q9\~Q13）
- 三、组件开发（Q14\~Q22）
- 四、计算属性与侦听器（Q23\~Q26）
- 五、路由（Q27\~Q31）
- 六、状态管理（Q32\~Q35）
- 七、性能优化与工程实践（Q36\~Q40）

***

## 一、响应式原理

### Q1｜Vue2 的响应式原理是什么？有哪些缺陷？　`难度 ★★★★☆`　`频率 高频`

**答案速记**

- 核心：`Object.defineProperty` 递归遍历 data 的每个属性，改写为 getter/setter；getter 中收集依赖（Dep + Watcher），setter 中派发更新。
- 缺陷一：无法侦测"新增/删除"对象属性，必须用 `Vue.set`/`Vue.delete`（或 `this.$set`）显式触发。
- 缺陷二：无法侦测数组"索引赋值"与"length 修改"，Vue2 靠重写 push/splice 等 7 个变异方法来拦截。
- 缺陷三：初始化时必须深递归转换整棵 data，嵌套深、数据大时初始化开销明显；Map/Set 等结构也不支持。

**详细解析**

工作流程（Vue2）：

1. 初始化时 observe(data)：对每个属性调用 `defineProperty` 转成 getter/setter，属性值是对象则继续递归。
2. 渲染时组件 watcher 读取模板用到的属性 → 触发 getter → 把当前 watcher 收集进该属性的 Dep。
3. 修改属性 → 触发 setter → `dep.notify()` → watcher 重新执行渲染。
4. 数组特殊处理：拦截原型链上的 7 个变异方法（push/pop/shift/unshift/splice/sort/reverse），新插入的元素也会被 observe。

三大缺陷的本质：`defineProperty` 只能拦截"已存在的属性"的读写，属性的新增、删除、数组索引在语义上无法被它感知：

```js
this.obj.newKey = 1;            // 不触发更新 → 需要 this.$set(this.obj, 'newKey', 1)
delete this.obj.oldKey;         // 不触发更新 → 需要 this.$delete
this.list[0] = 'x';             // 不触发更新 → 需要 this.list.splice(0, 1, 'x')
this.list.length = 0;           // 不触发更新
```

**高频追问**

- `Vue.set` 内部做了什么？→ 对已有属性直接赋值触发 setter；对新属性调用 defineProperty 定义响应式并手动派发更新；对数组则用 splice 触发重写的变异方法。
- 为什么 Vue2 要在初始化时递归转换？→ defineProperty 拦截的前提是属性已存在，只能"预先"把整棵树转换好；这正是 Vue3 改用 Proxy 实现惰性转换的动机之一。

***

### Q2｜Vue3 的响应式原理是什么？为什么用 Proxy 替换 defineProperty？　`难度 ★★★★☆`　`频率 高频`

**答案速记**

- 核心：`Proxy` 代理整个对象 + `Reflect` 执行原始操作；在 get 中收集依赖（track），在 set/deleteProperty 中派发更新（trigger）。
- 解决 Vue2 三大缺陷：属性新增/删除、数组索引与 length、动态结构都能侦测；Map/Set 也支持。
- 惰性转换：只有真正被访问到的嵌套对象才会递归转 Proxy，初始化开销大幅下降（Vue2 是初始化全量深递归）。
- 代价：不支持 IE11；Proxy 无法被扩展属性绕过，所以 Vue3 不再提供 $set/$delete。

**详细解析**

```js
// 简化示意（@vue/reactivity 的核心思想）
function reactive(target) {
  return new Proxy(target, {
    get(target, key, receiver) {
      track(target, key);                       // 收集：当前 effect 依赖此属性
      const res = Reflect.get(target, key, receiver);
      return isObject(res) ? reactive(res) : res; // 访问时惰性递归
    },
    set(target, key, value, receiver) {
      const old = target[key];
      const res = Reflect.set(target, key, value, receiver);
      if (hasChanged(value, old)) trigger(target, key); // 派发
      return res;
    },
    deleteProperty(target, key) {
      const had = key in target;
      const res = Reflect.deleteProperty(target, key);
      if (had) trigger(target, key);
      return res;
    },
  });
}
```

要点：

1. **Reflect 与 receiver**：保证继承场景下 getter 内的 this 指向正确（代理对象），避免继承链上的响应式断裂。
2. **effect 体系**：组件渲染、computed、watch 都是 effect；track 把 effect 登记到 `targetMap → key → dep`，trigger 时找到 dep 批量执行。
3. **WeakMap 缓存**：同一原始对象重复调用 reactive 返回同一代理（`reactiveMap`），避免重复代理与死循环。
4. 对比总结：Vue2 "初始化全量转换 + 拦截已存在属性"，Vue3 "访问时惰性转换 + 拦截一切读写与删除"。

**高频追问**

- 为什么 Vue3 删除了 $set/$delete？→ Proxy 的 set/deleteProperty 能原生感知新增与删除，直接赋值/删除就会触发更新，\$set 反而多余。
- Vue3 响应式还有什么要注意的点？→ 解构 reactive 对象会失去响应性（见 Q7）；整个对象被深代理，超大对象反复读取需考虑 shallowRef（见 Q8）。

***

### Q3｜ref 与 reactive 的区别及各自使用场景？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- ref：可包装任意值（基本类型必须用它），核心是带 .value 的引用对象；对象值内部会自动转 reactive。
- reactive：只接收对象类型，返回原始对象的 Proxy；不能整体替换，替换后失去响应关联。
- 访问方式：ref 需 .value（模板中自动解包），reactive 直接点属性。
- 选型：基本类型/需要整体替换的状态/composable 返回值 → ref；局部成组对象且不整体换 → reactive 均可，团队保持一致最重要。

**详细解析**

| 维度   | ref                                   | reactive          |
| ---- | ------------------------------------- | ----------------- |
| 支持类型 | 任意（基本类型、对象、DOM 引用）                    | 仅对象/数组/Map/Set    |
| 实现方式 | RefImpl 类（value 的 getter/setter 收集派发） | Proxy             |
| 访问   | .value（模板自动解包）                        | 直接属性访问            |
| 整体替换 | `state.value = newObj` 保持响应           | 直接赋值替换引用 → 视图不更新  |
| 解构   | 本身就是引用，解构安全                           | 解构断开代理，失去响应（见 Q7） |

场景归纳：

1. 独立的简单状态（loading、count、inputValue）→ ref。
2. 需要"换一个对象"的状态（编辑表单重置、切换详情数据）→ ref。
3. 组合式函数对外返回状态 → 统一返回 refs，调用方解构不丢响应性。
4. 局部固定结构的对象（如 `reactive({ form: {...} })` 且只改内部字段）→ reactive；注意别对它的引用整体赋值。

```js
const state = reactive({ list: [1, 2] });
state = reactive({ list: [] });   // 反例：变量重指向，模板绑定的是旧 Proxy
state.list = [3, 4];              // 正例：改内部字段，保持响应
```

**高频追问**

- ref 包裹对象时内部发生了什么？→ `ref(obj)` 内部调用 `toReactive(obj)`，.value 拿到的是 reactive 代理，所以深层属性也是响应式的。
- reactive 重新赋值给另一个 reactive 变量会怎样？→ 原绑定仍指向旧代理对象，新旧状态脱钩，视图停留在旧数据——这是 reactive 最常见的误用点。

***

### Q4｜为什么 ref 必须通过 .value 访问？模板里为什么又不用？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- JS 的基本类型是按值传递的，无法用 Proxy 拦截；ref 用"包装对象"解决：响应性附着在 value 的 getter/setter 上。
- .value 就是依赖收集与派发更新的入口：读 .value → track，写 .value → trigger。
- 模板中顶层 ref 自动解包是编译器的便利：setup 返回值经 proxyRefs 处理，访问属性时自动取 .value。
- 限制：自动解包只对"顶层属性"生效，数组/集合内的 ref 不解包，需要手动 .value。

**详细解析**

```js
let count = 0;        // 基本类型按值传递，Vue 无法感知它的读写
const countRef = ref(0);
countRef.value++;     // 触发 set → trigger → 视图更新
```

1. 设计动机：Vue 需要一个"能被拦截读写"的载体。基本类型做不到，就把值装进对象，在对象的 value 属性上做 getter/setter（RefImpl 类），这与 Vue2 用 defineProperty 是同一思路，只是载体变成了显式引用。
2. 模板自动解包：setup 返回的绑定会经过 shallowUnwrap 处理，编译后的渲染函数访问 `count` 时自动变成 `count.value`；但**嵌套在对象属性或数组元素里的 ref 不会解包**（只有顶层解包，避免心智负担失控）。
3. 一致性收益：判断"是否为 ref"（isRef）、解构、传递都基于统一引用语义，composable 可以返回一组 refs 而不担心断链。

**高频追问**

- reactive 对象里放 ref 会怎样？→ 访问该属性时自动解包（reactive 的 get 有 unwrap 处理），`state.count` 等价于 `state.countRef.value`，但模板对 setup 顶层 ref 的解包规则不适用于这种嵌套读取的手动写法。
- 为什么不解包数组里的 ref？→ 数组是"集合"，元素解包会造成值与引用语义混乱（如 push 一个 ref 后读出来变成了裸值），Vue 选择只在模板顶层浅解包。

***

### Q5｜toRef 和 toRefs 的作用与区别？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- toRef(obj, 'key')：为对象某个属性创建一个 ref，与其保持双向链接——改 ref 同步改源对象，改源对象同步改 ref。
- toRefs(obj)：把 reactive 对象的所有属性批量转成 toRef，配合解构使用，让"解构后仍保持响应性"。
- 典型场景：composable 内部用 reactive 维护状态，对外 return toRefs(state)，调用方 `const { loading, list } = useXxx()` 安全解构。
- toRef 对不存在的属性也能创建（mutable ref），后续赋值会写回源对象。

**详细解析**

```js
const state = reactive({ count: 0, name: 'a' });

const count = toRef(state, 'count');
count.value++;              // state.count 同步变为 1

const { count: c1, name } = toRefs(state);   // 解构出的是"链接 ref"
c1.value++;                 // 同样写回 state
```

1. 对比普通解构：`const { count } = state` 拿到的是裸值快照，与 state 断链（见 Q7）；toRefs 拿到的是引用，始终与源对象同步。
2. toRefs 是浅层的：只解包第一层属性；嵌套对象的属性仍需 reactive/toRef 处理。
3. 使用注意：写回会同步源对象，适合"同一状态的多种视角"，不适合做快照；需要快照就手动拷贝或 toRaw。

**高频追问**

- toRef 和 ref(obj.key) 的区别？→ `ref(obj.key)` 复制值、断开联系；`toRef(obj, 'key')` 保持链接、双向同步。

***

### Q6｜watch 与 watchEffect 的区别？如何选型？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- watch：显式声明监听源（ref/reactive 属性/getter 函数/数组），惰性执行（默认变化才跑，可 immediate），回调能拿到新值与旧值。
- watchEffect：立即执行一次，回调里访问到的所有响应式数据自动收集为依赖，无旧值，适合"多个来源驱动的副作用"。
- 执行时机都默认 flush: 'pre'（组件更新前），可配 'post'（更新后，需拿 DOM）或 'sync'（同步触发）。
- 选型：需要旧值、精确控制单一来源 → watch；多个依赖联动、不关心旧值 → watchEffect。

**详细解析**

```js
// watch：精确、有旧值
watch(
  () => form.userId,          // getter 源：精确到属性
  async (id, oldId) => { await loadUser(id); },
  { immediate: true }
);

// watchEffect：自动收集，一进函数就跑
watchEffect(() => {
  console.log(query.value, page.value);   // 两者任一变化都会重跑
});
```

差异明细：

| 维度   | watch                              | watchEffect              |
| ---- | ---------------------------------- | ------------------------ |
| 依赖声明 | 显式列出源                              | 自动收集（运行时访问到什么就依赖什么）      |
| 首次执行 | 默认不执行（immediate 可开）                | 立即执行一次                   |
| 旧值   | 提供新值、旧值                            | 无旧值                      |
| 多源   | 数组形式多源                             | 天然多依赖                    |
| 使用限制 | reactive 整体传参是浅层比较，需 deep 或 getter | 回调内不能放与响应无关的"隐藏依赖"，否则漏收集 |

1. 副作用清理：两者都支持 onCleanup 回调（取消上一次未完成的请求等）。
2. 变体：watchPostEffect（更新后执行）、watchSyncEffect（同步、跳过批处理），按 DOM 时机需求选择。
3. 注意 reactive 源的坑：直接 `watch(state, cb)` 是浅层触发，深层变化要 `deep: true` 或写 getter `() => state.deep.value`（见 Q26）。

**高频追问**

- watchEffect 会在依赖变化后"立即"重跑吗？→ 默认在组件更新前的同一批微任务中批处理执行；要同步执行用 watchSyncEffect，一般不建议。
- 为什么 watchEffect 拿不到旧值？→ 它把整个回调当副作用重跑，没有新旧值的概念；需要旧值就用 watch。

***

### Q7｜为什么 reactive 解构后会失去响应性？如何解决？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- reactive 返回的是 Proxy 代理；解构 `const { count } = state` 是从 Proxy 一次性取值，拿到的是当时的普通值快照，与代理断开联系。
- 之后修改 state.count 触发的是代理上的更新，而局部变量 count 是普通数据，视图不再随之变化。
- 解决：toRefs(state) 解构（属性级链接）、或直接保持 `state.count` 访问、或改用 ref。
- 判定口诀："从 reactive 上取出来的都是快照，带 .value 的才是引用。"

**详细解析**

```js
const state = reactive({ count: 0 });

let { count } = state;
count++;                 // 改的是局部变量，state.count 仍是 0，视图不更新

const { count: countRef } = toRefs(state);
countRef.value++;        // 写回 state.count，视图更新
```

1. 本质：Proxy 的拦截发生在"通过代理对象的读写"上；解构赋值只是读取操作，读到的值脱离代理后不再被跟踪。
2. 函数传参同理：`handle(state.count)` 传的是快照；`handle(state)` 传代理、内部继续通过代理读写则保持响应。
3. 工程实践：composable 返回统一用 refs（天然解构友好）；模板里始终通过 state.xxx 访问；code review 重点盯"解构 reactive"这类写法。

**高频追问**

- 解构 props 会失去响应性吗？→ 会（props 是 reactive 风格对象）；Vue 3.5 起支持响应式 Props 解构（编译器把解构转换为保持响应性的访问），旧版本需 toRefs(props) 或保持 props.xxx 访问。

***

### Q8｜shallowRef 与 triggerRef 的适用场景？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**

- shallowRef：只对 .value 的"整体替换"响应，不深代理内部对象，改内部属性不触发更新。
- triggerRef：手动强制触发 shallowRef 的派发，配合"确实改了内部数据"的场景。
- 适用：大表格/大数组的性能优化（避免深递归代理与深层 diff 的开销）、包装第三方实例（如编辑器实例、地图实例，本就不该被代理）。
- 配套：shallowReactive 同理只代理第一层；readonly/shallowReadonly 用于只读防护。

**详细解析**

```js
const bigList = shallowRef([]);
bigList.value.push({ id: 1 });      // 不触发更新
bigList.value = [...bigList.value]; // 方式一：整体替换触发
triggerRef(bigList);                // 方式二：手动强制触发

const editor = shallowRef(null);    // 第三方实例：只关心"实例换没换"
onMounted(() => (editor.value = createEditor()));
```

1. 性能逻辑：深代理意味着访问任何嵌套属性都可能递归创建 Proxy 并追踪依赖；万级数据 + 高频访问场景开销可观，shallowRef 把粒度收敛到"整个引用"。
2. 代价：心智负担——团队必须知道"改内部不更新"是预期行为，并把更新手段（整体替换/triggerRef）写进规范。
3. 与 Vue2 类比：近似 Vue2 时代"不想被 observe 的大对象"用 Object.freeze 的思路，但 Vue3 里 shallowRef 还保留引用级更新能力。

**高频追问**

- ref 与 shallowRef 对包对象的行为差异？→ `ref(obj)` 会把 obj 深转 reactive；`shallowRef(obj)` 原样保存引用，只有整体替换 .value 才触发。

***

## 二、虚拟 DOM 与 diff

### Q9｜虚拟 DOM 的作用是什么？它带来哪些代价？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 定义：用 JS 对象描述真实 DOM 树（标签、属性、子节点、key 等），状态变化先在 JS 对象层面 diff，再最小化操作真实 DOM。
- 作用：声明式开发（状态 → 视图自动同步）、跨平台渲染（同一 VNode 可渲染到 DOM/SSR 字符串/原生控件）、为批量优化提供空间。
- 代价：额外内存与计算（创建 VNode、diff 比对）；极端场景下不如精细的手写 DOM 操作。
- 定位：它买的是"开发效率与可维护性"，不是绝对的运行性能；配合编译期优化（见 Q10）缩小与手写的差距。

**详细解析**

1. 数据结构：`{ type: 'div', props: { class: 'x' }, children: [...], key, patchFlag }`；更新流程 = 新旧 VNode 树比对 → 打补丁（patch）→ 只改真实变化的部分。
2. 对比三种更新策略：
   - 直接操作 DOM：最快但难维护；
   - 模板 + 虚拟 DOM diff：声明式 + 运行时比对；
   - 编译时优化（Vue3）：编译期标注动态点，diff 只看动态部分，逼近手写性能。
3. Vue 与 React 的粒度差异（背景认知）：Vue 有依赖收集，知道"哪些组件受影响"；React 默认自顶向下重渲染，依赖虚拟 DOM 的可比对性——这解释了为什么 React 更强调 memo/不可变数据。

**高频追问**

- 为什么说"虚拟 DOM 一定比直接操作 DOM 快"是错的？→ 对单个节点的确定性更新，直接改 DOM 最快；虚拟 DOM 的收益在于复杂更新下自动最小化操作与可维护性，而不是任何场景都更快。

***

### Q10｜Vue3 在 diff 层面做了哪些优化？（静态提升 / PatchFlag / Block 树）　`难度 ★★★★☆`　`频率 中频`

**答案速记**

- 静态提升（hoistStatic）：静态节点/属性被提到渲染函数外，只创建一次，多次渲染复用，且 diff 时直接跳过。
- PatchFlag：编译器给动态节点打标记（如 TEXT=1 文本、CLASS=2、STYLE=4、PROPS=8），diff 时只比标记指明的内容，忽略其余。
- Block 树（dynamicChildren）：openBlock/createBlock 在渲染时把"结构稳定的区块"内的所有动态后代节点拍平收集成数组，diff 只遍历该数组，不再递归整棵树。
- cacheHandler：内联事件处理函数被缓存，避免每次渲染都生成新函数导致子组件无效更新。

**详细解析**

```js
// 编译产物示意
const _hoisted_1 = /*#__PURE__*/ createVNode('div', { class: 'static' }); // 静态提升

export function render(_ctx, _cache) {
  return (openBlock(), createElementBlock('div', null, [
    _hoisted_1,                                                        // diff 跳过
    createVNode('span', null, toDisplayString(_ctx.msg), 1 /* TEXT */) // PatchFlag：只比文本
  ]));
}
```

1. 三者协同的效果：传统 diff 要递归比对两棵完整树（O(树大小)）；Vue3 把比对范围缩小到"动态节点数组"（O(动态节点数)），静态内容完全不参与。
2. Block 的边界：动态结构指令（v-if/v-for、动态 component）会开启新的 block，保证"数组下标对应节点位置"的结构稳定性。
3. cacheHandlers 的价值：`@click="() => count++"` 这类内联函数每次渲染都是新引用，缓存后引用稳定，避免子组件被 props 变化误伤。

**高频追问**

- PatchFlag 里 FULL\_PROPS 是什么？→ 当动态属性名不确定（如 v-bind 对象展开）时使用，表示需要全量比对 props，是标记系统里的"兜底档"。
- 这些优化对运行时 API 有感知吗？→ 没有：用户模板写法不变，全部优化发生在 @vue/compiler 的 transform 阶段。

***

### Q11｜Vue 的 diff 核心思路是什么？双端 diff 与最长递增子序列？　`难度 ★★★★☆`　`频率 中频`

**答案速记**

- 同类型才可比：isSameVNodeType 要求 type 与 key 都相同，否则视为不同节点直接替换。
- Vue2 双端 diff：新旧列表各持头尾指针，按"头-头、尾-尾、头-尾、尾-头"四种比较复用节点并移动 DOM，未命中再按 key 查找，最后处理残余的增删。
- Vue3 在此思路上演进：先用同样的头部/尾部快速比对收敛，剩余乱序部分用 key 建映射，通过"最长递增子序列（LIS）"找出无需移动的节点，只移动其余节点，最小化 DOM 操作。
- diff 只发生在"同层级"之间，不跨层比较。

**详细解析**

Vue3 diff 流程拆解：

1. **头部收敛**：从头同步比对，相同节点打补丁，直到遇到不同节点。
2. **尾部收敛**：从尾同步比对，同样打补丁；两步之后，"新增在尾部"和"删除在尾部"的常见场景已处理完，无需进入乱序比对。
3. **乱序核心**：剩余新节点建立 `key → i` 映射，遍历旧节点判断：找不到复用 → 卸载；找到 → 记录其在新列表中的索引序列。
4. **LIS 优化**：求出"新索引序列的最长递增子序列"，这些节点相对位置不变、无需移动；其余节点按序插入正确位置。
5. **收尾**：新列表中剩余未处理的节点批量挂载。

为什么 LIS：DOM 移动（insertBefore）是 diff 中最昂贵的操作；LIS 保证"移动数量最少"，是对 Vue2 双端方案"逐个移动"的改进。

**高频追问**

- Vue2 双端 diff 与 Vue3 的主要区别？→ Vue2 通过四指针比较逐个确定复用与移动；Vue3 收敛后用 key 映射 + LIS 批量确定最少移动集，列表乱序场景的移动次数更少。
- 为什么 diff 必须配合 key？（衔接 Q12）→ 无 key 时只能按"同类型顺序复用"做就地更新，无法把节点与数据项稳定对应。

***

### Q12｜key 的作用是什么？用 index 作 key 有什么问题？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- key 是 diff 判断"节点是否可复用"的身份证：同 type + 同 key 才复用，否则销毁重建。
- 用 index 作 key：列表增删/排序后，index 与数据项的对应关系被破坏，导致"就地复用"错误——内部状态错乱（输入框内容、勾选状态串行）、动画与过渡异常。
- 数据量小且纯展示、只在尾部增删的列表，index 可接受；有排序/插入/删除/带内部状态的列表必须用稳定唯一 id。
- 不写 key 与 index 作 key 类似（模板编译会提示），本质都是"顺序复用"。

**详细解析**

```html
<!-- 反例：index 作 key -->
<li v-for="(item, i) in list" :key="i">
  <input :value="item.text" />   <!-- 删除第一项后，输入内容会"串行" -->
</li>

<!-- 正例：稳定唯一标识 -->
<li v-for="item in list" :key="item.id">...</li>
```

问题机理：删除第一项后，剩余项的 index 全部前移，diff 认为"key=0 的节点还在、只是文本变了"，于是就地打补丁；但 DOM 上残留的内部状态（输入内容、焦点、动画）属于"节点"而不是"数据"，结果状态跟着位置走、数据换了行。

1. 附带性能问题：乱序场景下 index 复用导致大量无效补丁（文本全变），比按 id 复用重建更贵。
2. 唯一 id 从哪来：后端主键；无主键的本地数据用自增 uid，不要用随机数（每次渲染都变，等于全部重建）。

**高频追问**

- key 用随机数/Date.now() 会怎样？→ 每次渲染 key 全变，diff 判定全部节点不可复用，列表整体销毁重建，性能与状态保持双输。

***

### Q13｜Vue3 编译器是如何提速的？　`难度 ★★★★☆`　`频率 中频`

**答案速记**

- 编译流程：模板字符串 → 解析成 AST → transform（打优化标记）→ codegen 生成 render 函数。
- 提速手段：静态提升（节点只创建一次）、PatchFlag（diff 收窄到动态内容）、Block 树（diff 只走动态节点数组）、cacheHandler（事件函数引用稳定）。
- 本质：把"运行时猜测"变成"编译期已知"——模板是静态可分析的，编译器能在构建期算清楚哪些是动态的，运行时就不必试探。
- 附加收益：SSR 编译直接输出字符串拼接（跳过虚拟 DOM）；运行时 tree-shaking 按用到的特性打包（如不用 transition 就不打包它）。

**详细解析**

1. Vue2 是"纯运行时"diff：不知道哪个节点静态、哪个动态，只能全量比对。Vue3 编译器把模板的静态信息前置计算，这是"编译时 + 运行时"混合框架的代表性优化。
2. transform 阶段的优化清单：hoistStatic（连续静态子树整体提升）、PatchFlag 标注（TEXT/CLASS/STYLE/PROPS/FULL\_PROPS 等）、openBlock/createBlock 收集 dynamicChildren、cacheHandlers。
3. SFC 编译（@vue/compiler-sfc）：`<script setup>` 还会把变量直接绑定进渲染上下文，减少 return 与运行时查找；模板中引用的变量编译为 `_ctx.msg` 或 setup 解构后的直接访问。
4. v-memo（3.2+）：手动缓存子树——依赖数组不变时整棵子树跳过 diff，是编译优化的"人工补充档"。

**高频追问**

- 为什么 Vue3 不需要像 React 那样手动 memo 列表项？→ 依赖收集让 Vue 知道"哪个组件依赖哪些数据"，未依赖的数据变化不会触发该组件重渲染；React 需要开发者用 memo/useMemo 控制重渲染范围。

***

## 三、组件开发

### Q14｜Vue3 的生命周期钩子有哪些？与 setup 的对应关系？父子组件的执行顺序？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- setup 本身替代 beforeCreate/created（此时组件实例尚未完全建立，能做的初始化直接写在 setup 里）。
- 组合式钩子：onBeforeMount/onMounted/onBeforeUpdate/onUpdated/onBeforeUnmount/onUnmounted，另有 onErrorCaptured、onRenderTracked/onRenderTriggered（调试用）。
- 挂载顺序：父 beforeMount → 子 beforeMount → 子 mounted → 父 mounted（子先完成挂载）；卸载顺序：子 beforeUnmount/unmount 先于父。
- keep-alive 缓存的组件触发 activated/deactivated，替代部分 mounted/unmounted 的语义（见 Q31）。

**详细解析**

Options 与 Composition 对应表：

| Options API                | Composition API（setup 内）    |
| -------------------------- | --------------------------- |
| beforeCreate / created     | setup 本身                    |
| beforeMount                | onBeforeMount               |
| mounted                    | onMounted                   |
| beforeUpdate               | onBeforeUpdate              |
| updated                    | onUpdated                   |
| beforeUnmount              | onBeforeUnmount             |
| unmounted（Vue2: destroyed） | onUnmounted                 |
| errorCaptured              | onErrorCaptured             |
| activated / deactivated    | onActivated / onDeactivated |

1. 典型用途：onMounted 拿 DOM/初始化第三方实例；onBeforeUnmount 清理定时器、事件监听、断开 WebSocket；onUpdated 里不要改响应式状态（易死循环）。
2. `<script setup>` 中钩子从 vue 导入，多次注册同一钩子会按顺序依次执行（列表式追加）。
3. 更新顺序：父 beforeUpdate → 子 beforeUpdate → 子 updated → 父 updated（先深后浅收尾）。

**高频追问**

- setup 里能调用 onMounted 吗？什么时候必须注意？→ 能；钩子必须在 setup 同步执行期间注册（不能放在 setTimeout/回调里异步注册，否则关联不到实例）。
- 为什么 Vue3 把 destroyed 改名为 unmounted？→ 语义对齐："unmounted" 描述钩子触发时"已卸载完成"的状态，与 mounted 呼应。

***

### Q15｜`<script setup>` 与组合式 API 的优势是什么？有哪些编译宏？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- `<script setup>` 是组合式 API 在单文件组件中的编译糖：顶层变量直接用于模板，无需 return；导入的组件直接可用，无需 components 注册。
- 优势：代码更少更内聚、常量与工具函数不再被 return 暴露、运行时性能更好（编译为更精简的 setup，无返回对象代理层）、TypeScript 推导天然友好。
- 编译宏（无需导入、编译期处理）：defineProps、defineEmits、defineExpose、defineModel（3.4+）、defineOptions（3.3+）、defineSlots。
- 组合式 API 的核心价值：按"逻辑功能"组织代码（取代 Options 按选项类型分散），配合 composable 实现无副作用的逻辑复用。

**详细解析**

```vue
<script setup lang="ts">
import Child from './Child.vue';          // 直接使用，无需注册
import { useTheme } from './useTheme';    // 逻辑复用

const props = defineProps<{ title: string }>();
const emit = defineEmits<{ (e: 'change', v: string): void }>();
const { dark } = useTheme();
</script>
```

1. 与 Options API 对比的核心差异：Options 按选项归类（data/methods/computed 分散各处），同一个功能横跳多个代码块；Composition 按功能聚合，相关状态、计算、副作用相邻，大组件可读性质变。
2. defineExpose 的意义：`<script setup>` 默认封闭（外部拿不到内部状态），父组件通过 ref 访问必须显式暴露，符合最小 API 原则。
3. 迁移提示：组合式不是强制推翻 Options，两者可并存；新代码与库开发建议统一 `<script setup>`。

**高频追问**

- `<script setup>` 里怎么拿到父组件传来的属性插槽？→ 用编译宏 defineSlots 声明类型，运行时用 useSlots()/useAttrs() 访问插槽与透传属性。

***

### Q16｜父子组件通信方式汇总？v-model 在 Vue3 中的变化？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- 常用方式：props/emit（首选）、v-model（双向绑定的语法糖）、ref + defineExpose（父取子实例）、provide/inject（跨层级）、\$attrs 透传、插槽（内容分发）、状态库（跨组件全局）。
- Vue3 的 v-model 变化：默认绑定 modelValue + 事件 update:modelValue；一个组件可写多个 v-model（v-model:title），替代 Vue2 的 .sync。
- defineModel（3.4+）：把"props + emit 更新"收敛成一个可读写的 ref，双向绑定代码量减半。
- Vue2 对照：value/input 单一对 + .sync（prop/事件名固定）；Vue3 多 v-model 是明确的功能增强。

**详细解析**

| 方式                    | 方向            | 适用                      |
| --------------------- | ------------- | ----------------------- |
| props / emit          | 父 → 子 / 子 → 父 | 标准数据流，绝大多数场景            |
| v-model / defineModel | 双向            | 表单控件、开关类封装              |
| ref + defineExpose    | 父 → 子（命令式）    | 调用子方法（focus/reset/open） |
| provide / inject      | 祖先 → 后代（任意层级） | 主题、上下文注入                |
| \$attrs               | 父 → 子（透传）     | 二次封装组件时转发属性与事件          |
| 插槽                    | 父 → 子（内容）     | 结构定制                    |
| Pinia                 | 全局            | 跨页面共享状态                 |

```vue
<!-- 子组件：defineModel -->
<script setup>
const visible = defineModel({ type: Boolean });   // 3.4+
</script>
<template>
  <div v-if="visible">弹窗</div>
</template>

<!-- 父组件 -->
<Dialog v-model="show" v-model:title="t" />
```

1. v-model 本质：编译成 `:modelValue="show"` + `@update:modelValue="v => show = v"`，理解成"语法糖"即可，没有真正的双向数据流魔法。
2. 二次封装组件（如基于 el-input 的封装）要点：v-bind="\$attrs" 转发属性、`defineModel` 透传值、emit 命名与底层组件对齐。

**高频追问**

- v-model 绑定对象属性（v-model="obj.name"）合法吗？→ 合法，编译后等价于传 `:modelValue="obj.name"`，子组件 emit 的更新由父组件回写对象属性，依赖 obj 本身是响应式的。

***

### Q17｜provide/inject 的实现原理？如何保持响应性？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 原理：组件实例持有 provides 对象，provide 时写入当前实例；inject 沿组件实例链向上查找，实现基于原型链（子实例的 provides 以父实例的 provides 为原型），未命中回退默认值。
- 响应性规则：provide 传 ref/reactive/computed 这类响应式对象，inject 拿到引用即可保持响应；传普通值则是静态快照。
- 推荐模式：提供方把响应式 state 与修改函数（action）打包成一个对象注入，消费方不直接改内部字段。
- 适用：主题/国际化/当前用户上下文/组件库配置这类"树级上下文"；不要拿来替代 props 做业务数据传递。

**详细解析**

```js
// 祖先
const theme = ref('light');
provide('theme', {
  theme,                                   // 响应式引用
  setTheme: (v) => (theme.value = v),      // 收敛修改入口
});

// 后代（任意层级）
const { theme, setTheme } = inject('theme', { theme: ref('light'), setTheme: () => {} });
```

1. 原型链查找的关键收益：O(链长) 的查找 + 子实例只需保存一个引用（provides 对象原型指向父的 provides），避免复制。
2. 常见错误：`provide('count', count.value)` 传了快照，inject 后永远是初始值——必须传 ref 本身或 reactive 对象。
3. 与 Pinia 的边界：provide/inject 面向"组件树上下文"，Pinia 面向"跨组件树的全局状态"；数据跨页面共享就别用 inject。
4. 调试辅助：Vue DevTools 可查看注入链；provide key 建议用 Symbol 或导出常量避免字符串冲突。

**高频追问**

- inject 找不到时会怎样？→ 返回默认值（未提供默认值且是开发模式则告警）；默认值若是对象，可用工厂函数形式 `inject(key, () => createDefault(), true)` 让默认值惰性创建。

***

### Q18｜跨层级状态与"事件总线"如何取舍？Vue3 为什么移除了 $on/$off？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- Vue3 实例上移除了 $on/$off/\$once，事件总线不再内置；需要总线用 mitt 这类库显式创建。
- 事件总线的问题：依赖关系不可追溯、事件名靠约定、组件销毁忘解绑导致内存泄漏与重复触发、类型不安全。
- 选型：父子 → props/emit；任意层级 → provide/inject；跨页面/全局 → Pinia；独立且松耦合的"广播型"通知（如全局退出登录）→ mitt 总线或直接用 Pinia action。
- 用总线也要统一在 onBeforeUnmount 里 off，或者用封装过的 useEventBus 自动清理。

**详细解析**

| 场景             | 推荐方案                  | 理由                 |
| -------------- | --------------------- | ------------------ |
| 父子数据流          | props/emit            | 数据流清晰、DevTools 可追踪 |
| 祖先注入上下文        | provide/inject        | 避免 props 逐层透传      |
| 跨路由/跨组件树       | Pinia                 | 单一数据源、可调试可持久化      |
| 一次性广播（登出、全局通知） | mitt 总线或 Pinia action | 总线要管理解绑            |

```js
// mitt 总线的规范用法
import mitt from 'mitt';
const emitter = mitt();
export const useBus = () => emitter;

// 组件内
const handler = (msg) => console.log(msg);
onMounted(() => emitter.on('toast', handler));
onBeforeUnmount(() => emitter.off('toast', handler)); // 必须解绑
```

1. Vue3 移除内置总线的原因：与组合式 API 的"显式依赖"理念冲突（总线是隐式全局依赖），且实例方法承载总线让 API 面越来越大。
2. 判别标准：如果事件"有明确的方向与归属"，用 props/emit 或 Pinia；如果确属"多对多广播"且不关心来源，才用 mitt，并把它当低频逃生口。

**高频追问**

- 事件总线忘解绑会出什么问题？→ 组件反复挂载/卸载时同一回调注册多次（触发多次）且闭包引用组件实例无法回收，造成重复执行与内存泄漏。

***

### Q19｜插槽有哪三种类型？作用域插槽的原理是什么？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 三类：默认插槽（无名内容）、具名插槽（v-slot:name / #name）、作用域插槽（#default="{ row }"，把子组件内部数据暴露给父组件渲染）。
- 作用域插槽：子组件把数据作为函数参数传给插槽，父组件提供"渲染函数"——内容归父组件定义，数据归子组件持有。
- 原理：插槽编译为函数（子组件实例上保存 slots 对象），渲染子组件时调用对应函数并传入数据；所以插槽内容是在子组件作用域中"求值"的。
- 典型应用：通用 Table 组件把行数据与列配置交给使用者定制单元格（element-plus 的 el-table-column 模板即是作用域插槽）。

**详细解析**

```vue
<!-- 子组件 DataTable -->
<template>
  <tr v-for="row in data">
    <slot name="cell" :row="row" :index="0"></slot>
  </tr>
</template>

<!-- 父组件 -->
<DataTable :data="list">
  <template #cell="{ row }">
    <td>{{ row.name }}</td>
  </template>
</DataTable>
```

1. 编译视角：模板里的 `<template #cell="{ row }">` 会被编译成 `cell: ({ row }) => [td...]` 这样的函数属性，传入子组件的 slots；子组件渲染时 `slots.cell({ row })` 求值并插入返回的 VNode。
2. "数据在哪定义，作用域就在哪"：插槽内容的响应式数据来自子组件（row），模板里访问的 setup 变量来自父组件——两个作用域同时可用。
3. Vue 2.6 已把普通插槽与作用域插槽统一为函数式 slots；Vue3 延续该模型，slots 是"组件实例的函数集合"。
4. 布局组件（Modal 的 header/footer）、通用列表（Table/List 的行定制）是插槽的最佳落地场景；如果 prop 配置项超过两三个"渲染类"参数，就该考虑改用插槽。

**高频追问**

- 插槽内容能访问子组件的数据吗（非作用域插槽）？→ 不能，普通插槽内容只有父组件作用域；要跨组件数据必须用作用域插槽显式传出。

***

### Q20｜动态组件与异步组件分别怎么用？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**

- 动态组件：`<component :is="currentComp">`，按名称/组件对象切换渲染，配合 keep-alive 保留非活跃组件的状态。
- 异步组件：defineAsyncComponent(() => import('./X.vue'))，按需拆 chunk，可配 loadingComponent、errorComponent、delay、timeout。
- Vue2 对照：动态组件同款；异步组件直接 `component: () => import(...)` 工厂函数形式（Vue3 仍支持但推荐 defineAsyncComponent 显式配置）。
- 场景：动态组件用于"多个已导入组件间的切换"（表单步骤、Tab 面板）；异步组件用于"体积大/低频用"的组件（富文本、图表）实现按需加载。

**详细解析**

```js
import { defineAsyncComponent } from 'vue';
const RichEditor = defineAsyncComponent({
  loader: () => import('./RichEditor.vue'),
  loadingComponent: Skeleton,
  errorComponent: LoadError,
  delay: 200,      // 200ms 内加载完不显示 loading，防闪烁
  timeout: 10000,  // 超时展示 errorComponent
});
```

1. 动态组件的 is 支持组件对象（推荐）或全局注册名；配合 `<keep-alive include>` 切换 Tab 时不丢表单状态。
2. 异步组件是组件级代码分割的手段；路由级懒加载（见 Q30）用的是同一个 import() 机制，路由通常不需要 loading/error 配置。
3. 注意：`<component :is="someString">` 用字符串名时要求组件已全局注册；局部注册的组件要传对象引用。

**高频追问**

- 动态组件切换会重复执行生命周期吗？→ 会，切换即卸载再挂载（除非被 keep-alive 缓存，此时走 activated/deactivated）。

***

### Q21｜通用组件封装（如 Table/Dialog）应遵循哪些设计原则？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 单一职责 + 受控优先：状态尽量由父组件持有（v-model/props），组件自己只维护必要的内部态。
- 最小 API 面：必填 props 控制核心行为，其余走插槽（内容定制）与 \$attrs 透传；defineExpose 只暴露少量命令式方法（如 open/close/validate）。
- 组合优于配置：单元格、按钮、头部等"渲染型差异"用作用域插槽开放，而不是设计七八个渲染相关 props。
- 类型完备：props/slots/事件/emits 都有 TS 类型；事件命名语义化（change/confirm/cancel），并保留原生事件透传能力。

**详细解析**

以通用 Table 为例的能力分层：

1. 数据层：`data`、`columns` 配置（prop/label/width/formatter/slot 名），分页受控（`v-model:pagination`，把翻页事件上抛由父组件请求数据）。
2. 定制层：`#cell-{field}="{ row, index }"` 作用域插槽定制单元格；`#toolbar`、`#empty` 插槽扩展操作区。
3. 行为层：loading、selection（v-model:selected）、sort/filter 事件上抛——**组件不请求数据**，保持"展示 + 交互"职责，数据获取留给业务层。

以 Dialog 为例：

1. `v-model` 控制显隐（defineModel），`before-confirm` 支持异步校验（返回 Promise，resolve 才关闭）。
2. 内容全部插槽化（默认插槽 + header/footer），宽度、zIndex、append-to-body 走 props 且给合理默认值。
3. 卸载时清理焦点与滚动锁（document.body overflow）。

反模式自查：props 数量爆炸（>15 个考虑拆分）、组件内部偷偷发请求、暴露整个组件实例、双向直接修改 props（应 emit）。

**高频追问**

- 为什么通用 Table 不应该内置请求逻辑？→ 数据来源、鉴权、参数拼接属于业务；内置请求会限制复用（分页/筛选/缓存策略各异），测试也困难；正确的形态是"受控组件 + 事件上抛"。

***

### Q22｜mixin 与 composable（组合式函数）如何取舍？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- mixin 的老问题：来源不明（模板里出现一个变量不知道来自哪个 mixin）、命名冲突、隐式耦合、TS 支持差、代码折叠与调试困难。
- composable 是"普通函数"：import 来源显式、返回值显式（解构即文档）、天然 TS 推导、可组合可 tree-shaking。
- Vue3 项目一律用 composable；mixin 只在维护 Vue2 遗留代码时保留，逐步迁移。
- 命名约定：use 前缀（useUser/useTable），返回 refs 保持解构安全（见 Q5）。

**详细解析**

```js
// composable：显式、可组合
export function usePagination(fetcher, { pageSize = 10 } = {}) {
  const page = ref(1);
  const list = ref([]);
  const loading = ref(false);
  const load = async () => { loading.value = true; list.value = await fetcher(page.value, pageSize); loading.value = false; };
  onMounted(load);
  return { page, list, loading, load };   // 返回 refs，解构不失响应
}
```

1. 复用层次对比：mixin 复用的是"选项的合并"，composable 复用的是"逻辑本身"；前者依赖 Vue 的合并策略，后者就是函数调用，没有框架魔法。
2. 组合能力：composable 之间可互相调用（usePagination 内部用 useLoading），形成小而专的工具链；mixin 嵌套合并的冲突排查成本高。
3. 迁移手法：把 mixin 的每个 data/computed/methods 分组搬进独立 useXxx，在组件 setup 里显式调用并解构。

**高频追问**

- composable 和工具函数（utils）的区别？→ composable 内部可以使用 onMounted/watch 等生命周期与响应式 API，必须在 setup 上下文中调用；utils 是纯函数，随处可用。

***

## 四、计算属性与侦听器

### Q23｜computed 的缓存机制？getter/setter 计算属性怎么用？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- computed 是"惰性求值 + 缓存"：依赖未变时重复读取直接返回缓存值；依赖变化仅标记脏（dirty），等下一次读取才重算。
- 与 watch 的关键区别：computed 不产生副作用，是"值的派生"；watch 是"变化的响应动作"。
- 可写计算属性：传 getter/setter 对象，set 中把派生值"写回"来源（典型如全选反推 checkbox 组）。
- 禁忌：getter 内做异步/改状态等副作用；Vue3 移除了 Vue2 watch computed 的写法（直接 watch ref 即可）。

**详细解析**

```js
const firstName = ref('A');
const lastName = ref('B');
const fullName = computed({
  get: () => firstName.value + ' ' + lastName.value,
  set: (v) => {
    [firstName.value, lastName.value] = v.split(' ');
  },
});
fullName.value = 'C D';   // 触发 setter，写回两个源
```

1. 缓存原理：computed 内部维护 dirty 标志；依赖更新时只把 dirty 置 true 并通知上层 effect，真正的 getter 执行推迟到"有人读取"时——被用两次也只算一次，没人用就不算（惰性）。
2. 这带来两个推论：计算属性的值是"同步派生的只读视图"；在 getter 里请求数据/写 ref 会让缓存语义失效并可能死循环。
3. 性能价值：模板中大量引用派生值时，computed 保证每轮渲染最多计算一次；methods 则每次渲染都执行（见 Q24）。

**高频追问**

- computed 依赖的"未使用"属性变化会重算吗？→ 不会：Vue3 的 computed 是惰性的，只有它本身被渲染/watch 引用才会跟踪依赖；无人引用时依赖变化只改脏标记不执行 getter。

***

### Q24｜computed 与 methods 的区别？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 缓存：computed 基于依赖缓存，依赖不变则不重算；methods 每次触发（含每次渲染）都执行。
- 使用形态：computed 当属性用（无需括号），methods 当函数调用；computed 不能传参（需要传参就封装为返回函数的计算属性或直接用 methods）。
- 语义：computed 表达"派生状态"，methods 表达"动作或按需计算"。
- 性能结论：同一依赖被模板多次引用、计算成本高时必须用 computed；事件处理器、需要参数的逻辑用 methods。

**详细解析**

| 维度   | computed  | methods   |
| ---- | --------- | --------- |
| 缓存   | 有（依赖不变复用） | 无（每次调用重跑） |
| 调用方式 | 属性访问      | 函数调用      |
| 传参   | 不直接支持     | 支持        |
| 副作用  | 应当无       | 可以有       |

1. 模板里 `{{ reverseMsg }}` 与 `{{ reverseMsg() }}` 的差异：前者一轮渲染只算一次；后者模板里出现几次就执行几次。
2. "返回函数的计算属性"技巧：`computed(() => (id) => list.value.find(...))`——外层有缓存、内层按参数执行，兼顾两者。
3. 提醒：把带副作用的逻辑写进 computed 是常见错法（比如在 getter 里改另一个 ref），应改用 watch 或把动作放进 methods/事件处理。

**高频追问**

- computed 返回函数后还有缓存意义吗？→ 有：函数引用的创建与外层依赖绑定被缓存，内层函数按调用执行；适合"按 id 查项"这类查找型逻辑。

***

### Q25｜computed 与 watch 怎么选？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- computed：由已有状态"派生"出新状态，模板/逻辑直接使用，天然缓存；选择它还是普通变量看"是否依赖其他响应式数据"。
- watch：响应变化执行副作用（异步请求、操作 DOM、调第三方 API、写 localStorage），关心"变化这个事件"而不是"变化后的值"。
- 一句话判据：能写进模板渲染的用 computed；变化后要做"事情"的用 watch。
- 组合技巧：请求场景常是"watch 参数变化 → 调接口"，参数联动展示用 computed，两者并不互斥。

**详细解析**

| 维度   | computed         | watch                |
| ---- | ---------------- | -------------------- |
| 目标   | 派生值              | 副作用                  |
| 缓存   | 有                | 无（每次触发执行）            |
| 异步   | 不支持（getter 必须同步） | 支持（回调内任意异步）          |
| 旧值   | 无                | 提供 newValue/oldValue |
| 立即执行 | 读取即求值            | 默认不执行，可 immediate    |

1. 反例警示：用 watch 监听 a 再把结果赋给 b（b = f(a)）——这正是 computed 的本职；反过来在 computed 里发请求更是禁忌。
2. 典型分工：搜索页 `keyword` 的过滤结果用 computed（本地数据）；`keyword` 变化后防抖调接口用 watch（远程数据）。
3. watch 变体补充：watchEffect 适合多依赖联动副作用（见 Q6）；watchPostEffect 适合依赖更新后的 DOM 操作。

**高频追问**

- watch 监听 computed 可以吗？→ 可以，computed 是 ref，是标准监听源；常用于"监听派生结果的变化"（如全选状态翻转时同步提示）。

***

### Q26｜watch 的 deep、immediate 与深度监听的性能代价？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- deep: true 递归遍历监听对象的所有属性并逐一收集依赖，大对象/高频写入时代价显著。
- immediate: true 让回调在创建时立即以"当前值"执行一次（常用于初始化请求）。
- 更优写法：用 getter 源做精确监听 `watch(() => state.form.name, cb)`，只跟踪真正关心的路径，避免 deep 全量遍历。
- Vue 3.5 起支持 `deep: number` 指定监听层级深度，可在"够用"与"开销"间折中。

**详细解析**

```js
// 反例：deep 监听整个大对象
watch(state, cb, { deep: true });            // 所有嵌套属性都被追踪

// 正例：getter 精确到路径
watch(() => state.form.name, (name) => cb(name));

// 确需监听整对象：Vue 3.5 限定深度
watch(state, cb, { deep: 2 });
```

1. deep 的成本来源：递归 traverse 一次对象图触发全部属性的 getter 完成收集；对象越大、更新越频繁，收集与触发开销越大。
2. 直接 `watch(reactiveObj, cb)` 是浅层比较（引用变化才触发），改内部属性不会触发——这是"必须 deep 或 getter"的原因。
3. deep 场景中旧值问题：深层修改时新旧值引用相同（同一对象），比较旧值没有意义；需要精确 diff 就在回调里自己比对字段。

**高频追问**

- watch 数组源时要注意什么？→ `watch([a, b], ([na, nb], [oa, ob]) => ...)` 各源独立取新旧值；源里混 reactive 对象时同样遵循"浅层"规则，需要 getter 化。

***

## 五、路由

### Q27｜hash 与 history 模式的原理差异？history 模式的 nginx 如何配置？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- hash 模式：路由信息在 URL 的 # 后（hash 改变不触发页面请求），监听 hashchange 事件；兼容性好、部署零配置，但 URL 带 # 不美观、SEO 弱。
- history 模式：基于 history.pushState/replaceState + popstate 事件，URL 是正常路径；需要服务端把所有路径回退到 index.html，否则刷新/直链 404。
- nginx 配置核心：`try_files $uri $uri/ /index.html;`，让不存在的路径回退到入口。
- Vue Router 4 写法：`createWebHashHistory()` / `createWebHistory()`（3.x 是 mode: 'hash'|'history'）。

**详细解析**

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  location / {
    try_files $uri $uri/ /index.html;   # history 模式兜底
  }
  location /api {
    proxy_pass http://backend:8080;     # 接口走反向代理
  }
}
```

1. pushState 只改地址栏与 history 栈，不向服务器发请求——这是"路径式 URL 但无需真路由"的关键；直接刷新或粘贴链接时请求才真的到服务器，所以必须兜底。
2. hash 的局限：锚点定位与路由冲突（页面内锚点需另行处理）；微信/浏览器分享预览对 # 的处理偶有兼容坑。
3. 选型：内部管理后台常选 hash（省运维）；面向用户/SEO 的站点用 history + 兜底；无论哪种，静态资源路径要用绝对路径（base 配置），避免嵌套路径刷新后资源 404。

**高频追问**

- history 模式刷新 404 的根因？→ 服务器没有这条"真实路径"的文件，也没配置回退；前端路由只存在于浏览器内存中，刷新后一切从 index.html 重新初始化。
- popstate 和 hashchange 的关系？→ hash 模式监听 hashchange；history 模式的浏览器前进后退触发 popstate，但 pushState/replaceState 本身不触发 popstate，需手动触发视图更新。

***

### Q28｜路由守卫有哪些？完整执行顺序是什么？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- 三类：全局（beforeEach/beforeResolve/afterEach）、路由独享（beforeEnter）、组件内（beforeRouteEnter/Update/Leave）。
- 执行顺序：组件 beforeRouteLeave → 全局 beforeEach → 组件 beforeRouteUpdate（复用时）→ 路由 beforeEnter → 解析异步组件 → 组件 beforeRouteEnter → 全局 beforeResolve → 确认导航 → 全局 afterEach → DOM 更新 → beforeRouteEnter 的 next 回调。
- next 的语义：next() 放行；next(false) 取消；next('/login') 中断并跳转；next(error) 进入 onError。异步校验（如 token 校验接口）返回 Promise 同样可等待。
- 经典应用：beforeEach 校验 token 做登录拦截；afterEach 记录埋点、设置页面 title、关闭进度条。

**详细解析**

```
导航触发
 ① beforeRouteLeave        （即将离开的组件）
 ② 全局 beforeEach
 ③ beforeRouteUpdate       （组件复用时，如 /user/1 → /user/2）
 ④ beforeEnter             （路由配置里的独享守卫）
 ⑤ 解析异步路由组件
 ⑥ beforeRouteEnter        （即将进入的组件）
 ⑦ 全局 beforeResolve
 ⑧ 导航确认
 ⑨ 全局 afterEach          （无 next，不能改变导航）
 ⑩ DOM 更新
 ⑪ beforeRouteEnter 的 next(vm => ...) 回调   （此时才能拿到组件实例 this）
```

1. beforeEach 登录拦截模板：白名单数组 + `to.matched.some(r => r.meta.requiresAuth)` 判断 + 重定向带 redirect 参数回跳。
2. beforeRouteEnter 没有 this（组件未创建），只能通过 next(vm => vm.xxx) 访问实例；beforeRouteUpdate 可以用 this 响应参数变化复用组件。
3. afterEach 无 next 参数：导航已确认，只做"事后"工作。

**高频追问**

- beforeEach 里 next('/login') 会不会死循环？→ 会：如果 /login 自身没被放行且又触发守卫重定向，形成环；白名单放行 login 页是标准解法。
- beforeRouteUpdate 什么时候触发？→ 同一组件被复用而路由参数变化时（/detail/1 → /detail/2），此时不经过卸载重建，watch params 也可作为替代方案。

***

### Q29｜动态路由与权限菜单方案如何设计？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 流程：登录成功 → 拉取用户权限/菜单 → 前端按权限过滤本地路由表 → router.addRoute() 动态注册 → 用过滤后的路由生成菜单。
- 静态路由放公共部分（登录页、404、布局壳），权限路由单独成表；后端返回"可访问路由的标识"或完整菜单树两种流派。
- 刷新恢复问题：刷新后内存里的动态路由丢失，需在全局守卫中判断"是否已加载权限"，未加载则重新拉取并 addRoute 后 `return next({ ...to, replace: true })` 重新导航。
- 404 兜底：Vue Router 4 用 `path: '/:pathMatch(.*)*'`，且必须最后 addRoute，否则未注册路由会被它提前拦截成 404。

**详细解析**

```js
router.beforeEach(async (to) => {
  const userStore = useUserStore();
  if (whiteList.includes(to.path)) return true;
  if (!userStore.token) return { path: '/login', query: { redirect: to.fullPath } };
  if (!userStore.routesAdded) {
    const menus = await userStore.fetchPermissions();
    buildAndAddRoutes(menus);            // 遍历菜单 → addRoute
    userStore.routesAdded = true;
    return { ...to, replace: true };     // 重新进入，让新注册的路由生效
  }
  return true;
});
```

1. 两种权限流派：前端固定路由表 + 后端下发可见标识（简单、安全靠后端接口兜底）；后端下发完整菜单树动态映射组件（灵活，需组件映射表与递归构建）。
2. 按钮级权限：自定义指令 v-permission 或组件包装，基于权限码判断显隐，本质是 UI 层控制，接口层仍需后端鉴权。
3. 菜单生成：由已注册路由的 meta（title/icon/hidden）生成侧边栏，保证"路由与菜单单一来源"。

**高频追问**

- 为什么 addRoute 后要 `next({ ...to, replace: true })`？→ 当前这次导航发生时目标路由还不存在（matched 为空），重新触发一次导航让刚注册的路由参与匹配；replace 避免历史记录残留。

***

### Q30｜路由懒加载如何实现？分包策略怎么控制？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 实现：路由的 component 写成动态导入 `() => import('@/views/Order.vue')`，构建时每个页面拆成独立 chunk，进入对应路由才加载。
- Vite/webpack 均自动按 import() 分包；可用注释指定 chunk 名：`import(/* webpackChunkName: "order" */ ...)`（Vite 用 rollup 手动分包）。
- 分包策略：框架与公共依赖合为 vendor；业务大模块（图表、富文本）独立 chunk；用 manualChunks/optimization.splitChunks 微调避免过碎。
- 配合 prefetch：构建产物中对首页可见的路由 chunk 加 `<link rel="prefetch">`，空闲时预取，点击路由时秒开。

**详细解析**

```js
const routes = [
  { path: '/order', component: () => import('@/views/order/index.vue') },
  { path: '/report', component: () => import('@/views/report/index.vue') }, // 图表页单独 chunk
];
```

1. 收益：首屏只加载当前路由代码，路由越多收益越明显；配合组件内 import()（弹窗内容异步组件）进一步收窄。
2. 分包粒度权衡：太碎 → 请求数暴涨且 HTTP/1.1 下更慢；太粗 → 单 chunk 过大缓存失效面广；经验是"页面级 + 少量大模块"。
3. 循环依赖与公共代码：多个页面共用的组件/工具应放共享 chunk（由构建器自动提取或 manualChunks 指定），避免重复打包。
4. 线上排查：Network 面板确认路由切换才出现对应 js 请求；build 产物分析用 rollup-plugin-visualizer/bundle-analyzer。

**高频追问**

- 路由懒加载的 chunk 加载失败怎么办？→ 发版后旧页面加载被删除的 chunk 会 404：捕获路由错误（router.onError）或组件 onErrorCaptured，提示刷新或直接 location.reload()。

***

### Q31｜keep-alive 的缓存原理与 activated/deactivated 钩子？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- KeepAlive 是内置抽象组件：缓存组件 VNode 与实例（key → vnode 的 Map），切换时不再销毁重建，而是从缓存取出直接挂载。
- props：include/exclude（按组件 name 匹配）、max（LRU 淘汰上限）。
- 缓存组件不触发 mounted/unmounted，改由 activated（进入）与 deactivated（离开）承担"进入/离开"语义。
- 路由级用法：`<router-view v-slot="{ Component }"><keep-alive :include="cached"><component :is="Component" /></keep-alive></router-view>`。

**详细解析**

```vue
<router-view v-slot="{ Component }">
  <keep-alive :include="cachedViews" :max="10">
    <component :is="Component" />
  </keep-alive>
</router-view>
```

1. 缓存粒度：缓存的是"组件实例"，组件内部状态（表单输入、滚动位置按组件内实现）被保留；data 里的大数据也随实例驻留内存，max 控制 LRU 上限防内存膨胀。
2. include 依赖组件 name；`<script setup>` 需配合 defineOptions({ name: 'OrderList' })（3.3+）或单独 script 块声明。
3. 典型生命周期流：首次进入 mounted + activated；离开 deactivated；再次进入仅 activated。数据刷新需求（如列表页返回不刷新、详情编辑后返回要刷新）在 activated 里按条件重拉。
4. 失效场景：组件间通过 v-if 切换（不是 keep-alive 场景）、动态组件多层级嵌套时的 include 匹配遗漏。

**高频追问**

- 列表页→详情→返回列表不刷新，但编辑后需要刷新，怎么做？→ 列表页 activated 中判断标记（如 Pinia 存"需刷新"标志）决定是否重新请求并重置标记；不要用 unmounted 思路。

***

## 六、状态管理

### Q32｜Pinia 与 Vuex 的差异？为什么官方推荐 Pinia？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- 结构差异：Pinia 只有 state/getters/actions，去掉了 mutation 与 commit 链路；action 可以直接异步，也可直接改 state。
- 天然 TypeScript：state/action/getter 全程类型推导，无需 Vuex 那套复杂的泛型声明。
- 模块化零配置：每个 store 独立（defineStore），无 namespace 概念，按需引入；支持代码分割与 HMR。
- 官方立场：Pinia 是 Vue 官方推荐的状态管理库，Vuex 4（配套 Vue3）进入维护模式，新项目一律 Pinia。

**详细解析**

| 维度         | Vuex 4                      | Pinia                       |
| ---------- | --------------------------- | --------------------------- |
| 修改状态       | 必须 commit mutation（同步约束）    | action 内直接修改或 \$patch       |
| 模块化        | modules + namespace，跨模块调用繁琐 | 多个平铺 store，天然模块化            |
| TypeScript | 类型支持薄弱，样板代码多                | 全链路推导                       |
| DevTools   | 支持                          | 支持（含时间旅行）                   |
| Vue2 支持    | Vuex 3                      | 有配套版本（2.x 兼容包）              |
| 插件生态       | 成熟（持久化等）                    | 官方/社区插件齐全（persistedstate 等） |

1. 去掉 mutation 的理由：mutation 的"同步约束"在 TS 时代收益低、成本高（每个状态变更都要多写一层 commit）；DevTools 记录 action 同样可以回放。
2. 组合式风格：Pinia 支持 setup 语法定义 store（内部用 ref/computed/函数），与组件代码风格统一。
3. store 之间引用：在 action/getter 里直接调用另一个 store 的 useXxxStore()，替代 Vuex 的 rootGetters/rootState。

**高频追问**

- 什么场景还需要 Vuex？→ 基本只剩存量 Vue2/Vuex3 项目的延续开发；新功能在老项目里也可评估逐步引入 Pinia。

***

### Q33｜Pinia 的核心概念与持久化方案？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- defineStore('id', { state/getters/actions }) 或 setup 风格 defineStore('id', () => { ... })；id 是唯一标识（DevTools/HMR 依赖）。
- getters 相当于 computed（带缓存、接收 state）；actions 处理同步/异步逻辑；组件内 useStore() 拿到的是 reactive 实例，直接解构会丢响应（用 storeToRefs）。
- 持久化：官方生态 pinia-plugin-persistedstate，配置 paths 指定持久化的字段，默认 localStorage，可换 sessionStorage/自定义存储。
- 常用实例方法：$patch（批量修改，合并对象或函数形式）、$reset（恢复初始 state）、\$subscribe（订阅变更，做日志/持久化）。

**详细解析**

```ts
export const useUserStore = defineStore('user', {
  state: () => ({ token: '', profile: null }),
  getters: {
    isLogin: (s) => !!s.token,                       // 依赖缓存
    displayName: (s) => s.profile?.name ?? '游客',
  },
  actions: {
    async login(form) { this.token = await api.login(form); },
    logout() { this.$reset(); },
  },
  persist: { key: 'user', paths: ['token'] },        // 插件配置
});
```

1. storeToRefs 的必要性：`const { token } = store` 解构普通值断链；`const { token } = storeToRefs(store)` 把 state/getter 转 refs；方法直接从 store 解构（函数不受影响）。
2. \$patch 的价值：一次变更合并提交，DevTools 记录为单条，减少订阅回调次数。
3. 持久化的安全注意：只持久化必要字段；token 持久化到 localStorage 有 XSS 面（见浏览器原理 Q24），敏感系统改用 HttpOnly cookie + 内存态。

**高频追问**

- Pinia 的 store 能在组件外使用吗？→ 能，useStore 在 setup 外调用须确保 pinia 实例已安装（应用创建后）；路由守卫中调用 useUserStore() 是标准做法。

***

### Q34｜组件间状态共享的方案如何选型？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 父子/兄弟（层级浅）：props/emit + v-model；兄弟组件经由共同父组件中转。
- 任意层级注入：provide/inject 适合"上下文"（主题、当前用户、组件库配置）。
- 全局共享：Pinia 承担跨页面/跨组件树的状态（登录态、字典、购物车）。
- 服务端数据：优先"请求库缓存"思路（如 TanStack Query 类）管理请求态与缓存，避免把接口缓存一股脑塞进全局 store。

**详细解析**

决策树（从局部到全局）：

1. 状态只属于一个组件 → 组件内 ref/reactive。
2. 父子传递 → props/emit；子改父值 → v-model/defineModel。
3. 祖先 → 深层后代 → provide/inject（避免 props 钻孔）。
4. 跨路由、多组件树共享 → Pinia store，按领域拆分（见 Q35）。
5. 纯展示联动、无状态归属的广播 → mitt 总线（低频逃生口）。

反模式：

1. "一切皆 Pinia"：把表单临时状态、局部 UI 状态放全局 store，导致 store 臃肿、组件难以复用。
2. props 层级超过 3 层还不抽象 → 引入 provide/inject 或提升状态归属。
3. 用事件总线传递"业务数据流" → 依赖不可追溯，改用显式方案。

**高频追问**

- 为什么服务端数据不适合全放 Pinia？→ 它有独立的关注点（缓存、失效、重试、并发去重），交给请求缓存库管理更清晰；Pinia 适合"客户端状态"。

***

### Q35｜Pinia 的模块化 store 怎么设计？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**

- 按业务领域拆 store（user/order/cart/dict），一个领域一个文件，state 内聚、action 承载该领域的全部业务操作。
- 跨 store 协作：在 action 内部调用另一个 store（`const cart = useCartStore()`），不要在顶层互相 use（循环依赖风险）。
- store 文件结构：state 工厂 + getters + actions（或 setup 风格统一导出），类型单独导出供组件使用。
- 全局约定：store 只放"跨组件共享状态"，组件局部状态留在组件；字典类数据用 store 统一拉取缓存并支持失效重拉。

**详细解析**

```ts
// stores/order.ts
export const useOrderStore = defineStore('order', () => {
  const list = ref<Order[]>([]);
  const loading = ref(false);
  const userStore = useUserStore();           // setup 内引用其他 store：安全

  const pending = computed(() => list.value.filter((o) => o.status === 'PENDING'));

  async function fetchOrders() {
    loading.value = true;
    list.value = await api.getOrders(userStore.profile.id);
    loading.value = false;
  }
  return { list, loading, pending, fetchOrders };
});
```

1. 两种风格取舍：options 风格结构清晰、便于 \$reset；setup 风格更灵活（可写局部工具函数、组合其他 composable），团队统一即可。
2. 循环依赖规避：store A 的 action 里再调 useBStore() 是延迟调用，安全；模块顶层互相引用会造成初始化顺序问题。
3. 大型项目目录：`stores/index.ts` 统一注册 + 按领域文件；配合持久化插件按 store 配置 paths。

**高频追问**

- \$reset 在 setup 风格 store 里可用吗？→ 不可用（setup 风格需自行实现 reset action），需要"一键还原"语义的场景选 options 风格。

***

## 七、性能优化与工程实践

### Q36｜Vue 首屏加载优化有哪些手段？　`难度 ★★★★☆`　`频率 高频`

**答案速记**

- 路由懒加载 + 组件异步化：首屏只加载当前路由 chunk（见 Q30），弹窗/富文本等低频组件 defineAsyncComponent。
- 第三方依赖治理：按需引入组件库（unplugin-auto-import 等自动按需）、图标按需、大库 external 走 CDN、tree-shaking。
- 传输层：Gzip/Brotli（构建预压缩 + nginx gzip\_static）、HTTP/2、CDN、强缓存 + contenthash。
- 渲染层：骨架屏、关键 CSS、SSR/SSG（Nuxt）、preload 首屏资源、图片懒加载与格式升级。
- 度量闭环：Lighthouse + bundle 分析工具定位大头，优化后用 RUM 指标验证。

**详细解析**

分层清单：

| 层次 | 手段                                    | 关键点                                       |
| -- | ------------------------------------- | ----------------------------------------- |
| 依赖 | 按需引入、externals、去重复依赖                  | element-plus 的 unplugin 按需、echarts 按需注册组件 |
| 构建 | manualChunks 分包、压缩、去 console          | vendor 与业务分离，runtime 单独拆                  |
| 传输 | Brotli/Gzip、CDN、HTTP/2                | 预压缩产物，服务端直接发 .br/.gz                      |
| 渲染 | 骨架屏、SSR、preload、图片优化                  | LCP 元素 preload，critical CSS 内联            |
| 缓存 | contenthash + immutable + 入口 no-cache | 衔接浏览器原理 Q17                               |

1. 组件库按需引入是管理后台最常见的收益点：全量引入 element-plus 与按需引入的 JS 体积差数倍。
2. SSR 的决策成本：需要服务端/Nuxt 工程、生命周期约束与内存泄漏排查能力，纯后台系统收益低，C 端 SEO 场景才优先。
3. 骨架屏实现：结构简单的 CSS 骨架（避免用整个组件库渲染骨架）+ 数据到达后切换，注意防闪烁（delay 阈值）。

**高频追问**

- 首屏优化做完 LCP 仍超标，先查什么？→ LCP 元素是什么：若是大图，查 preload/CDN/格式；若是接口渲染的内容，查接口耗时与串行请求；用 Performance 看瓶颈在加载还是执行。

***

### Q37｜大数据量列表如何优化渲染？（虚拟滚动）　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**

- 虚拟滚动：只渲染"可视区 + 少量缓冲"的条目，用总高度占位、偏移量定位可视内容，DOM 数量恒定，万级数据也流畅。
- 三要素：总容器高度（条目数 × 行高，撑出滚动条）、可视窗口内起止索引（scrollTop / 行高）、偏移补偿（内容区 translateY 到可视位置）。
- 工具选型：@vueuse/core 的 useVirtualList、vue-virtual-scroller、TanStack Virtual；固定行高实现最简单，动态行高需要测量与缓存。
- 配套手段：分页/懒加载减少一次渲染量、单元格组件轻量化、避免每行重复创建大对象（computed 缓存）。

**详细解析**

```js
// 核心计算（固定行高版）
const rowH = 40, overscan = 5;
const start = Math.max(0, Math.floor(scrollTop / rowH) - overscan);
const end = Math.min(count, Math.ceil((scrollTop + viewportH) / rowH) + overscan);
const offsetY = start * rowH;   // 可视层 transform: translateY(offsetY)
```

1. 滚动事件用 rAF 节流，或用被动监听 + transform 更新，避免每帧重排（衔接浏览器原理 Q7）。
2. 动态高度方案：先按预估高度渲染，渲染后测量真实高度写缓存，滚动定位用"前缀和"查找；社区库已封装好，自研只用于特殊布局。
3. 表格场景（列多、行复杂）成本更高：优先冻结列 + 分页，虚拟滚动是量级真的下不来时的方案。

**高频追问**

- 虚拟滚动下如何实现"跳转到第 N 条"？→ 用行高缓存计算目标 offset 后 scrollTo；动态高度方案需要确保 N 之前的行已被测量过，否则用预估值并在渲染后校正。

***

### Q38｜v-if 与 v-show 的区别？编译产物有什么差异？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- v-if：真实创建/销毁组件与 DOM，惰性渲染（初始为 false 什么都不渲染），切换开销大；编译为三元表达式 + 注释占位节点（createCommentVNode）。
- v-show：始终渲染，靠切换 display:none 控制显隐，初始渲染成本固定；编译为 vShow 指令。
- 运行时差异：v-if 切换触发组件完整生命周期；v-show 只改样式，组件一直存活。
- 选型：条件很少改变 → v-if（省初始成本）；频繁切换（Tab、悬浮层）→ v-show。
- 附带规则：Vue3 中 v-if 优先级高于 v-for，且同元素上 v-if 无法访问 v-for 变量（Vue2 相反），官方禁止混用。

**详细解析**

```js
// 编译产物示意
// v-if="ok"  →  ok ? createVNode(Div) : createCommentVNode('v-if', true)
// v-show     →  withDirectives(createVNode(Div), [[vShow, ok]])  // 指令更新 display
```

1. v-if 家族：v-else-if/v-else 形成条件链；配合 `<template v-if>` 包裹多元素不产生多余节点。
2. 组件级影响：v-if 销毁组件会连带销毁其子组件与监听器；被 keep-alive 包住时 v-if 的"销毁"变成 deactivated。
3. 常见误用：用 v-show 隐藏重量级组件（内部定时器/请求仍在跑）→ 需要真正"不工作"就用 v-if，或组件内根据 visible 停副作用。

**高频追问**

- v-for 与 v-if 为什么不能同元素混用？→ Vue3 中 v-if 先执行，拿不到 v-for 的迭代变量（Vue2 是 v-for 先执行，导致每次遍历都判断，浪费且易错）；替代写法是外层 template v-for + 内层 v-if，或用 computed 先过滤数据。

***

### Q39｜Vue2 与 Vue3 的核心差异汇总？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- 响应式：defineProperty（全量递归 + \$set）→ Proxy（惰性、全拦截，见 Q1/Q2）。
- API 范式：Options API → Composition API / `<script setup>`（逻辑聚合与复用，见 Q15/Q22）。
- 生命周期：beforeDestroy/destroyed → beforeUnmount/unmounted；new Vue() → createApp()。
- 模板与编译：多根节点（Fragment）、静态提升/PatchFlag/Block 树编译优化（见 Q10）、v-model 支持多个（modelValue）。
- 移除项：filter、$on/$off 总线、$set/$delete、inline-template；新增内置组件：Teleport、Suspense、Transition 增强。
- 性能与 TS：diff 与运行时全面提速、更好的 tree-shaking、TypeScript 一等支持。

**详细解析**

| 类别      | Vue2                        | Vue3                               |
| ------- | --------------------------- | ---------------------------------- |
| 响应式     | defineProperty，数组/新增属性需特殊处理 | Proxy，原生覆盖全部读写                     |
| API 风格  | Options API                 | Composition API（Options 仍兼容）       |
| 根节点     | 单根（多根告警）                    | 支持多根 Fragment                      |
| v-model | value + input + .sync       | modelValue + update:modelValue，可多个 |
| 全局 API  | Vue.use/Vue.component       | app.use/app.component（实例级隔离）       |
| 总线      | $on/$off 可用                 | 移除，改用 mitt                         |
| 生命周期    | destroyed                   | unmounted                          |
| 编译优化    | 无                           | 静态提升/PatchFlag/Block 树             |

1. 全局 API 改为应用实例（createApp）：多个 app 互不污染全局配置，利于微前端与测试。
2. 迁移注意点：\$children 被移除（用 ref）、事件总线失效、插槽语法统一为 v-slot、render 函数写法变化（h 从 vue 导入）。
3. 面试表达建议：按"响应式 → API → 编译 → 生态"四条主线陈述，每条给一个可验证的差异点。

**高频追问**

- Vue3 为什么支持多根节点？→ 编译器为每个根节点隐式添加 Fragment；代价是 \$attrs 不再自动继承，需要显式绑定或声明 inheritAttrs: false，否则告警。

***

### Q40｜Vue3 项目中 Axios 封装与 token 刷新的最佳实践？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**

- createInstance 统一实例：baseURL、timeout、通用 Content-Type；请求拦截器注入 `Authorization: Bearer token`；响应拦截器统一剥壳（返回 data）与错误归一化。
- 错误处理分层：HTTP 层（401/403/500）在拦截器统一处理，业务层错误码按约定交给业务或统一弹窗；错误信息对用户友好、对日志完整。
- 401 刷新令牌：拦截器捕获 401 → 用 refresh token 调刷新接口 → 更新 token → 重放原请求；并发 401 用"刷新锁 + 等待队列"保证只刷新一次，其余请求挂起等待后重放。
- 工程配套：TS 泛型封装 `request<T>(config): Promise<T>`、请求取消用 AbortController（路由切换取消旧请求）、防止重复提交的节流开关。

**详细解析**

```ts
let refreshing: Promise<string> | null = null;
const pendingQueue: Array<(t: string) => void> = [];

service.interceptors.response.use(
  (res) => res.data,
  async (error) => {
    const { response, config } = error;
    if (response?.status === 401 && !config._retried) {
      config._retried = true;
      refreshing ??= refreshToken().finally(() => (refreshing = null)); // 单飞
      const newToken = await refreshing;          // 并发请求共享同一次刷新
      config.headers.Authorization = `Bearer ${newToken}`;
      return service(config);                     // 重放原请求
    }
    return Promise.reject(normalizeError(error));
  },
);
```

1. 刷新失败的兜底：refreshToken 也 401 → 清空本地登录态 → 跳转登录页（带 redirect 回跳），避免无限刷新循环。
2. 取消与竞态：搜索/切换 Tab 的旧请求用 AbortController 取消，或用"请求序号"丢弃过期响应，防止旧响应覆盖新状态。
3. 配合浏览器原理 Q20/Q24：token 放内存或 HttpOnly cookie、refresh token 不放 localStorage；错误上报与用户提示分开。
4. 封装边界：拦截器只做"横切关注点"（鉴权、错误、埋点），业务参数组装留在 API 层（api/user.ts 导出类型化函数）。

**高频追问**

- 为什么要"刷新锁 + 队列"而不是每个 401 都去刷新？→ 页面并发多个请求同时 401 时，各自刷新会导致 refresh token 被轮换失效（后端通常一次性使用），后续刷新全部失败；单飞 + 重放是标准解法。
