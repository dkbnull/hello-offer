# React 面试八股

> 版本基准：React 18（函数组件 + Hooks 为准，类组件仅作对比）

## 目录

- 一、核心概念（Q1~Q6）
- 二、Hooks（Q7~Q16）
- 三、Fiber 架构（Q17~Q21）
- 四、状态管理与数据流（Q22~Q26）
- 五、性能优化与生态（Q27~Q30）

---

## 一、核心概念

### Q1｜React 解决了什么问题？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 核心解决"状态与视图同步"问题：声明式渲染，`UI = f(state)`，开发者只改状态，React 负责把 UI 更新到正确形态。
- 命令式 DOM 操作（原生 JS / jQuery）在复杂交互下代码难以维护、容易状态不同步。
- 组件化：把 UI 拆成独立、可复用、可组合的单元，逻辑与视图封装在一起。
- 虚拟 DOM + Diff 算法：以 JS 对象描述 UI，计算最小变更集，最小化真实 DOM 操作。
- 一次学习随处编写：通过 ReactDOM（Web）、React Native（移动端）复用同一套编程模型。

**详细解析**

jQuery 时代的痛点：数据和视图是分离的，任何状态变化都要手动找到对应 DOM 节点做增删改，逻辑分散、容易漏改。React 的解题思路分三层：

1. **声明式**：只描述"某状态下界面长什么样"，不描述"如何一步步改 DOM"。状态变了，React 自动重算并更新视图，视图永远是状态的忠实映射。
2. **组件化**：以组件为最小复用单位，props 传入数据、state 管理内部状态，组合成树。
3. **性能层**：真实 DOM 操作昂贵（触发重排重绘），React 先在 JS 层用虚拟 DOM 做一次 diff，把 N 次 DOM 操作合并成最小变更集。

**高频追问**
- 虚拟 DOM 一定比直接操作 DOM 快吗？→ 不一定；它优化的是"开发者在复杂场景下写出正确的高性能代码"，框架 diff 有开销，简单单点更新直接改 DOM 更快。
- React 18 最重要的一句话概括？→ 以并发渲染（Concurrent Rendering）为核心：渲染可中断、可按优先级调度，配合自动批处理、Suspense、Transition 等特性。

---

### Q2｜JSX 的本质是什么？编译产物长什么样？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- JSX 是语法糖，不是合法 JS，必须经编译器转成函数调用，最终得到描述 UI 的 JS 对象（ReactElement）。
- 经典转换（React 17 之前）：编译为 `React.createElement(type, props, ...children)`，因此旧写法必须 `import React`。
- 新 JSX Transform（React 17+）：编译为从 `react/jsx-runtime` 引入的 `jsx(type, props, key)`，不再需要手动导入 React。
- ReactElement 是轻量对象：`type`（元素类型）、`props`（属性 + children）、`key`、`ref`；React 据此创建 FiberNode 并渲染。

**详细解析**

```jsx
// 源码
function App() {
  return <div className="box" onClick={handle}>Hello</div>;
}

// 经典 Transform（React 17 之前）
import React from 'react';
function App() {
  return React.createElement('div', { className: 'box', onClick: handle }, 'Hello');
}

// 新 JSX Transform（React 17+，Babel / SWC 自动注入）
import { jsx as _jsx } from 'react/jsx-runtime';
function App() {
  return _jsx('div', { className: 'box', onClick: handle, children: 'Hello' });
}
```

要点展开：

1. **children 是 props 的一部分**：子元素以 `children` 字段挂在 props 上，多个子元素按顺序传入。
2. **JSX 不是模板**：它就是 JS 表达式，可以参与运算、作为返回值、存进变量；这是与 Vue 模板编译路径的根本差异（模板可做静态分析优化，JSX 运行时表达力更强）。
3. **类型首字母约定**：小写开头的 `div` 编译为字符串（原生标签），大写 `App` 编译为变量引用（组件），这是 JSX 的类型判断规则。

**高频追问**
- 为什么 React 17 之后组件文件不再需要 `import React`？→ 新 JSX Transform 由编译器自动从 `react/jsx-runtime` 引入 `jsx` 函数，React 引用从"源码显式"变成"编译器注入"。
- JSX 防注入是怎么做的？→ 渲染文本前默认转义（`ReactDOM` 层做字符串转义），props 中的字符串不会当作 HTML 解析，`dangerouslySetInnerHTML` 是显式绕过。

---

### Q3｜虚拟 DOM 是什么？React 的 Diff 策略（三种假设）是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 虚拟 DOM 是用 JS 对象描述真实 DOM 树的轻量抽象；状态变化先 diff 新旧两棵虚拟树，算出最小补丁再更新真实 DOM。
- 策略一：不同类型的元素产生不同的树——类型变了直接销毁整棵子树重建。
- 策略二：同层比较——diff 只在同一层级进行，节点跨层移动视为"删除 + 新建"，不跨层复用。
- 策略三：同层子节点用 key 标识——key 相同且类型相同的节点可复用实例，key 用于在列表更新时匹配新旧节点。

**详细解析**

基于三种假设，diff 复杂度从理论 O(n³)（树编辑距离问题）降到 O(n)：

1. **树按层遍历（同层比较）**：React 只对比同一层级的子节点。DOM 实际使用中跨层移动极少（多为列表内同级移动），放弃跨层比较是性价比最高的取舍。
2. **同类型组件比较**：元素类型相同（如都是 `div`，或同一组件类），保留实例与 DOM，只更新变化的 props；类型不同（`div` → `span`，或 A 组件 → B 组件），直接卸载旧子树、重建新子树，其下所有状态丢失。
3. **key 标识子元素**：同层级列表 diff 时按 key 匹配，能识别"移动"而非"删除 + 新建"，保住组件状态与输入焦点等 DOM 状态。

对比类框架的差异点：React 是单向、从左往右顺序遍历的简单 diff（配合 key 与优先级调度）；Vue 2 是双端 diff，Vue 3 在双端基础上引入最长递增子序列减少节点移动，因此 Vue 的 diff 策略更激进，React 则换取了实现简单、可中断调度的结构。

**高频追问**
- 用数组下标做 key 有什么问题？→ 列表插入、删除、排序时下标与元素错位，React 会错误复用组件状态（如输入框内容串到别的行），且无法体现真实移动，应使用稳定唯一 id。
- diff 阶段发生在 React 渲染流程的哪一步？→ Reconcile（协调）阶段：比对新旧 Fiber 树、标记副作用 flags，之后由 Commit 阶段统一应用到 DOM。

---

### Q4｜函数组件与类组件的区别？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 形式差异：函数组件是接收 props 返回 JSX 的纯函数；类组件继承 React.Component，持有 this 与生命周期方法。
- 心智模型差异（面试关键）：函数组件每次渲染都是捕获当次 props/state 的"快照"，类组件通过 this 读到的永远是"最新值"。
- 逻辑复用：函数组件用自定义 Hook 复用（平铺、无嵌套）；类组件只能靠 HOC / render props，容易嵌套地狱。
- React 官方方向：React 18 并发特性面向函数组件设计，新项目一律函数组件 + Hooks，类组件仅维护存量。

**详细解析**

| 维度 | 函数组件 | 类组件 |
| --- | --- | --- |
| 定义 | 纯函数：`(props) => JSX` | 类，需 `render()` 方法 |
| 数据来源 | props 参数（每次渲染独立） | `this.props`（始终最新） |
| 状态 | useState 等 Hooks | this.state + setState |
| 生命周期 | useEffect 按"同步时机"建模 | componentDidMount 等生命周期钩子 |
| 逻辑复用 | 自定义 Hook | HOC / render props（嵌套层级深） |
| this | 无 this（避免绑定问题） | 依赖 this，存在指针绑定坑 |
| this 指向 | — | 事件回调需 bind 或箭头函数 |

"快照 vs 最新值"经典例子：

```jsx
function ProfilePage(props) {
  const showUser = () => alert(`Follow ${props.user}`); // 捕获当次渲染的 user
  return <button onClick={showUser}>Follow</button>;
}
// 类组件中 this.props.user 是"点击时刻"的最新值；
// 3 秒后点按钮，函数组件弹出的是"渲染时刻"的用户——行为不同。
```

React 团队的解释：函数组件渲染时值被"冻结"在闭包里，渲染之间彼此隔离；类组件把可变数据挂在 this 上，时序上更难推理。这对并发渲染（渲染可中断、可重放）尤其重要——快照模型才能保证中断重放不产生脏数据。

**高频追问**
- 函数组件没有实例，性能会更差吗？→ 组件函数每次渲染重新执行、内部函数重新创建，但渲染成本差异很小，通过 memo/优化手段可控制；架构收益远大于这点开销。
- 类组件会被废弃吗？→ 不会移除（向后兼容），但不再获得新特性（React 18 的并发能力基本不向类组件开放）。

---

### Q5｜受控组件与非受控组件的区别？如何选型？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 受控组件：表单值由 React state 驱动，`value` + `onChange` 组合，数据流"状态 → 视图"，每一次输入都走一次 setState。
- 非受控组件：表单值由 DOM 自己持有，React 用 `ref` 按需读取，配合 `defaultValue` 设初值。
- 判别标准：数据的主人是谁——React state 是唯一数据源即受控；DOM 是数据源即非受控。
- 选型：需要即时校验、联动、提交前统一收集 → 受控；简单场景、性能敏感的大表单、文件选择 `<input type="file">`（只读，天然非受控）→ 非受控。

**详细解析**

```jsx
// 受控
function NameForm() {
  const [name, setName] = useState('');
  return <input value={name} onChange={e => setName(e.target.value)} />;
}

// 非受控
function NameFormUncontrolled() {
  const inputRef = useRef(null);
  const submit = () => console.log(inputRef.current.value);
  return <input ref={inputRef} defaultValue="hello" />;
}
```

| 维度 | 受控组件 | 非受控组件 |
| --- | --- | --- |
| 数据源 | React state | DOM 内部状态 |
| 每次输入 | setState → 重渲染 | 不触发渲染 |
| 即时校验 / 禁用提交 | 天然支持 | 需手动读值判断 |
| 与外部状态同步 | 容易（改 state 即可） | 难（要命令式操作 DOM） |
| 性能 | 大表单逐字 setState 有开销 | 更低 |
| 典型场景 | 搜索框、复杂表单 | file input、编辑器挂载点 |

受控组件的本质：React 接管了 DOM 的 value 属性，用户输入 → onChange → setState → 重渲染 → 新 value 写回 DOM，形成单向闭环。若只给 `value` 不给 `onChange`，输入会被"锁死"（每次渲染重置回 state 值），这是常见错误。

工程实践：复杂表单推荐 React Hook Form 这类库——内部用非受控 + ref 收集值降低渲染次数，对外提供受控式的 API。

**高频追问**
- `<input type="file">` 为什么只能非受控？→ 其值只能由用户通过文件选择器设定，出于安全浏览器不允许代码程序化设置文件路径，无法用 state 驱动。
- 受控组件逐字符 setState 性能差怎么办？→ 防抖校验、将表单拆成独立子组件缩小重渲染范围，或改用非受控/表单库。

---

### Q6｜React 18 的并发特性包含哪些？自动批处理是什么？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- React 18 核心是并发渲染（Concurrent Rendering）：渲染过程可中断、可恢复、可按优先级排队，底层由 Fiber + 调度器支撑。
- 开启方式：`createRoot`（来自 `react-dom/client`）；旧的 `ReactDOM.render` 仍以 Legacy 模式运行，不具备并发能力。
- 自动批处理（Automatic Batching）：18 之前只有 React 事件与生命周期内的更新会批处理；18 起在 promise、setTimeout、原生事件等任何场景默认批处理。
- 并发特性入口：`startTransition` / `useDeferredValue`（降低更新优先级）、`useSyncExternalStore`（外部 store 适配并发）、`useId`（SSR 安全 id）、Suspense 增强 + 流式 SSR（`renderToPipeableStream`）。

**详细解析**

```jsx
// 自动批处理对比
setTimeout(() => {
  setCount(c => c + 1);
  setFlag(f => !f);
  // React 17：两次更新、两次渲染（setTimeout 中不批处理）
  // React 18：合并为一次更新、一次渲染
}, 1000);

import { flushSync } from 'react-dom';
flushSync(() => setCount(c => c + 1)); // 强制立即同步渲染，退出批处理
```

1. **为什么批处理**：一次渲染合并多个状态变更，减少渲染次数；批处理不等于"异步 API"，setState 调用本身仍立即执行，只是"提交渲染"被合并调度。
2. **并发渲染的意义**：长列表、大组件树的渲染不再阻塞主线程——高优先级更新（输入、点击）可以打断低优先级渲染先行完成，保证交互响应。
3. **Transition 与普通更新的区别**：`startTransition` 内的更新被标记为可中断的低优先级，用户输入等紧急更新插队完成；这是 18 之前渲染"一旦开始不可打断"的根本改变。

**高频追问**
- `createRoot` 和 `ReactDOM.render` 的区别？→ 前者启用并发模式调度（Concurrent Rendering 生效的前提），后者走 Legacy 同步调度；18 升级第一步就是把入口换成 `createRoot`。
- StrictMode 在开发环境做了什么？→ 双调用组件函数与 effect（挂载-卸载-再挂载），用于暴露非纯渲染、缺失清理的副作用，不影响生产行为。

---

## 二、Hooks

### Q7｜useState 的原理是什么？什么是闭包陷阱？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- Hooks 状态保存在组件对应 FiberNode 的 `memoizedState` 链表上，按调用顺序逐个对应，这就是"不能放在条件/循环里"的根源。
- 函数组件每次渲染就是重新执行一次组件函数，当次渲染读到的 state 是该次渲染的快照（闭包捕获），渲染之间互相隔离。
- 闭包陷阱：setTimeout、事件回调等异步代码捕获的是"创建它那一次渲染"的旧 state。
- 解决：函数式更新 `setCount(c => c + 1)` 拿到最新值；或用 useRef 保存可逃逸闭包的可变引用。
- setter 函数引用稳定（同一实例），可通过 `useState` 惰性初始化 `useState(() => expensive())` 避免每次渲染重复计算。

**详细解析**

1. **存储结构**：FiberNode.memoizedState 指向一条单向 Hook 链表，每个 Hook 节点保存自己的状态；React 按"第 N 次调用 useState"读取链表第 N 个节点——Hooks 没有名字，只有顺序，这就是 Hooks 规则的本质（详见 Q15）。
2. **更新流程**：调用 setter → 创建/update 环形链表挂到当前 Hook 上 → 调度一次重渲染 → 重新执行组件函数时按顺序取出最新值。
3. **闭包陷阱示例**：

```jsx
function Counter() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setCount(count + 1);      // count 永远是首次渲染的 0 → 永远是 1
      // setCount(c => c + 1);  // 函数式更新：正确
    }, 1000);
    return () => clearInterval(id);
  }, []); // 依赖数组为空，effect 只跑一次，闭包被永久固化
  return <div>{count}</div>;
}
```

4. **为什么设计成快照**：渲染结果必须是纯的"状态到 UI"映射，并发渲染中断重放时才能保证一致性；若状态是全局可变的，渲染之间会互相污染。

**高频追问**
- `setCount(count + 1)` 连续调用两次为什么只加 1？→ 两次都基于同一次渲染的快照值计算，且批处理合并；改用 `setCount(c => c + 1)` 基于队列逐个计算即可累加。
- useState 初始值传值和传函数的区别？→ 传函数是惰性初始化，仅在首次渲染执行，适合初始化成本高（读 localStorage、大量计算）的场景；直接传值则每次渲染都会求值（虽然被丢弃）。

---

### Q8｜setState（useState 的 setter）是同步还是异步？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 准确说法：setter 调用是同步执行的，但由它触发的"重新渲染"被批处理合并、调度执行，表现出来像异步。
- React 17 及以前：React 合成事件与生命周期内批处理（读 state 得旧值）；setTimeout、Promise.then、原生事件中同步渲染（读 state 得新值）。
- React 18 `createRoot` 之后：自动批处理覆盖所有场景，promise、setTimeout、原生事件中同样合并渲染，读到的都是旧快照值。
- 需要立即拿到最新 DOM / 状态时：函数式更新读最新 state，`flushSync` 强制同步刷新渲染。

**详细解析**

```jsx
function handleClick() {
  setCount(1);
  console.log(count); // 0：批处理未提交，快照仍是旧值
  setCount(2);        // 覆盖前值，最终渲染 2
}
```

1. **批处理的目的**：一次事件里改 3 个 state，合并成一次渲染，避免中间态闪烁与重复渲染；"异步"是调度表现，不是 API 语义（返回值不是 Promise，也没有回调）。
2. **18 之前的行为差异**：批处理逻辑绑定在 React 的合成事件与批量更新标识上，绕开 React 的入口（setTimeout 等）就会同步刷新——行为不一致是 18 做自动批处理的动机。
3. **flushSync**：某些场景必须在两次状态变更之间同步拿到 DOM（如测量布局），用 `flushSync(fn)` 打断批处理，代价是放弃合并优化，应少量使用。

**高频追问**
- 为什么 setState 后立刻读 state 是旧值，而读 DOM 有时却是新的？→ 渲染在微任务/调度器后续批次提交，同一同步代码块内 state 快照必然是旧的；useEffect/useLayoutEffect 内才保证读到提交后的值。
- React 17 里 setTimeout 中 setState"同步"的具体含义？→ 每次调用立即触发一次同步渲染与提交，没有合并，这是旧模型的不一致性，18 统一为批处理。

---

### Q9｜useEffect 的执行时机与依赖数组的规则？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 执行时机：本次渲染提交到 DOM 之后异步执行（不阻塞浏览器绘制），对应"组件已出现在屏幕上"之后。
- 依赖数组：React 用 `Object.is` 逐项浅比较；省略依赖 = 每次渲染后执行；空数组 `[]` = 仅挂载后执行、卸载前执行清理。
- 清理函数 cleanup：在下一次 effect 执行前、以及组件卸载前调用，用于取消订阅、清除定时器、中止请求。
- 开发环境 StrictMode 下 effect 会"挂载 → 清理 → 再挂载"执行两遍，用于暴露缺清理的副作用，生产不发生。
- 依赖中引用不稳定（内联对象/函数每次新引用）是 effect 反复执行的常见原因。

**详细解析**

1. **心智模型**：effect 是"让组件与外部系统同步"的机制（订阅、定时器、DOM API、日志），每轮渲染后按需重新同步，不是"生命周期钩子"的替代品——按"哪些值变化需要重新同步"声明依赖。
2. **依赖比较是浅比较**：

```jsx
useEffect(() => {
  fetchData(userId);
}, [userId]); // userId 是原始值：值变了才重跑

useEffect(() => {
  fetchData(options); // 若 options 每次渲染是新对象 → 每次渲染都执行
}, [options]);
```

3. **常见错误与对策**：
   - 漏写依赖导致闭包读到旧值 → 补齐依赖或函数式更新 / useRef；
   - 每次渲染新对象/新函数 → `useMemo`/`useCallback` 稳定引用，或把对象字面量拆成原始值依赖；
   - 只想挂载执行一次又要读最新 state → 空依赖 + 函数式更新，或 `useRef` 保存最新值。
4. **清理函数的执行序**：组件更新时先执行上一轮 cleanup，再执行新一轮 effect；卸载时只执行 cleanup。事件订阅场景必须成对，否则内存泄漏与重复订阅。

**高频追问**
- useEffect 和 componentDidUpdate 的区别？→ 类组件的更新钩子不区分"首次"，需手写 `mounted` 标记；useEffect 声明式覆盖首渲染与更新，且天然拿到当次渲染快照。
- effect 里请求接口，快速切换时旧请求覆盖新结果怎么办？→ cleanup 中置 `cancelled` 标志忽略过期响应，或用 AbortController 中止——本质是竞态处理。

---

### Q10｜useEffect 与 useLayoutEffect 的区别？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- useEffect：DOM 提交后异步执行，不阻塞浏览器绘制。
- useLayoutEffect：DOM 变更完成后同步、在浏览器绘制前执行，会阻塞绘制。
- 使用场景：需要在绘制前同步读取/修改 DOM 布局（测量尺寸、避免闪烁）才用 useLayoutEffect，默认用 useEffect。
- SSR 场景 useLayoutEffect 会产生警告（服务端没有 DOM 与绘制时机），如需通用应改用 useEffect。

**详细解析**

执行顺序（一次更新）：组件函数执行 → React 计算 Diff → 更新 DOM → useLayoutEffect 同步执行 → 浏览器绘制 → useEffect 异步执行。

```jsx
// 经典闪烁场景：气泡定位
function Tooltip() {
  const ref = useRef(null);
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const { height } = ref.current.getBoundingClientRect();
    setTop(window.innerHeight - height); // 绘制前改好位置，用户看不到跳变
  }, []);
  return <div ref={ref} style={{ position: 'fixed', top }}>...</div>;
}
// 若换成 useEffect：先按 top=0 绘制一帧再跳到正确位置，肉眼可见闪烁。
```

| 维度 | useEffect | useLayoutEffect |
| --- | --- | --- |
| 执行时机 | 绘制后异步 | 绘制前同步 |
| 是否阻塞渲染 | 否 | 是（内部大量计算会造成卡顿） |
| 典型用途 | 订阅、请求、日志 | 测量/同步修改布局 |
| SSR | 安全 | 有警告 |

**高频追问**
- 为什么 useLayoutEffect 会阻塞绘制？→ 它在 commit 阶段同步回调，主线程不交还给浏览器，必须执行完才进入绘制流程。
- 两者能混用的坑？→ useLayoutEffect 里 setState 会立即触发同步重渲染（绘制前再走一轮），逻辑不当会造成渲染循环卡死。

---

### Q11｜useMemo 与 useCallback 的区别？为什么不能滥用？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `useMemo(fn, deps)` 缓存"计算结果值"；`useCallback(fn, deps)` 缓存"函数引用"，等价于 `useMemo(() => fn, deps)`。
- 正确用途：① 昂贵计算；② 作为其他 Hook 的依赖项；③ 传给被 memo 包裹的子组件 / 作为依赖其他 Hook 的参数，维持引用稳定。
- 滥用代价：缓存本身要比较依赖 + 占内存，简单计算包一层反而更慢、代码更难读。
- 默认不记忆化，出现真实性能问题（Profiling 证实）再加；React 官方也在推进 React Compiler 让记忆化自动化。

**详细解析**

```jsx
// 有意义：昂贵计算
const sorted = useMemo(() => bigList.toSorted(complex), [bigList]);

// 有意义：引用稳定，配合 memo 子组件
const onSelect = useCallback(id => open(id), []);
<memoizedChild onSelect={onSelect} />

// 滥用：缓存一次加法
const sum = useMemo(() => a + b, [a, b]); // 比较依赖的开销 > 计算本身
```

判定标准（可直接背诵）：
1. 计算是否真的昂贵（万级数组过滤/排序、复杂递归）？不昂贵就不包。
2. 值是否要传给 memo 子组件或作为依赖？不是就别用 useCallback。
3. 依赖是否变化频繁？频繁变化的依赖让缓存命中率极低，等于白白付费。

反模式：为了"消除 lint 警告"而到处包 useMemo/useCallback——依赖该修正就修正，缓存解决不了逻辑错误，只会掩盖问题。

**高频追问**
- React.memo、useMemo、useCallback 三者的分工？→ memo 是组件级浅比较拦截重渲染（HOC）；useMemo 缓存值；useCallback 缓存函数引用；后两者常为前者服务。
- 为什么 memo 子组件的 props 里传内联箭头函数会失效？→ 每次渲染产生新引用，浅比较判定 props 变化，memo 形同虚设，需 useCallback 稳定引用。

---

### Q12｜useRef 的三个用途是什么？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 用途一：引用 DOM 节点（`<div ref={ref} />`），读取尺寸、聚焦、调用原生方法。
- 用途二：保存可变值容器（`ref.current = x`），修改不触发重渲染。
- 用途三：跨渲染保存信息（上一次的值、定时器 id、是否首次渲染标记），在"需要记录但不影响视图"的场景替代 state。

**详细解析**

1. **本质**：useRef 返回一个在组件整个生命周期内保持同一引用的普通对象 `{ current: 初始值 }`。它与 `useState` 的关键差异：改 current 不触发渲染；读 current 拿到的永远是最新值（对象引用不随渲染重新创建，天然逃逸闭包）。
2. **state 与 ref 的选择标准**（React 官方口径）：会影响渲染输出的用 state；仅内部记录、不进视图的用 ref。渲染期间不应读写其他组件的 ref（破坏纯渲染原则），副作用/effect/事件处理器里随便用。

```jsx
function Timer() {
  const timerRef = useRef(null);        // 定时器 id：不需要驱动视图
  const prevRef = useRef();             // 记录上一次 props
  useEffect(() => { prevRef.current = value; });

  const start = () => { timerRef.current = setInterval(tick, 1000); };
  const stop  = () => clearInterval(timerRef.current);
}
```

3. **扩展**：自定义组件的 ref 需要转发（函数组件默认没有实例），React 19 之前用 `forwardRef`，配合 `useImperativeHandle` 可自定义暴露的实例方法；React 19 起函数组件可直接接收 `ref` prop。

**高频追问**
- ref.current 在渲染期间修改有什么问题？→ 渲染必须保持纯函数，读写 ref 会让同一渲染产生不同结果，并发模式下中断重放会出错；应在事件处理器或 effect 中修改。
- useRef 和在组件外定义普通变量有什么区别？→ 组件外变量是模块级共享，所有实例共用一份数据；useRef 是组件实例级别的隔离容器。

---

### Q13｜useContext 的作用与性能问题？如何优化？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- useContext 解决 props 逐层透传（props drilling）：Provider 提供值，任意后代用 useContext 消费，无需中间层转发。
- 性能问题一：value 变化时，所有消费该 context 的组件无条件重渲染，React.memo 拦不住（context 更新不经过 props 比较）。
- 性能问题二：Provider 每次渲染若传入新对象/新函数作为 value，会触发全部消费者更新，即使内容没变。
- 优化：value 用 useMemo 稳定；按业务拆分多个小 context；children 作为 props 下传（children 引用稳定，绕过 context 更新）；频繁更新的高频数据改用状态库的选择器订阅。

**详细解析**

```jsx
const UserContext = createContext(null);

function App() {
  const [user, setUser] = useState(null);
  const value = useMemo(() => ({ user, setUser }), [user]); // 稳定引用
  return (
    <UserContext.Provider value={value}>
      <Layout />  {/* 不消费该 context 的部分不受影响 */}
    </UserContext.Provider>
  );
}
const Avatar = memo(function Avatar() {
  const { user } = useContext(UserContext); // user 变化必重渲染，memo 拦不住
});
```

1. **适用边界**：低频变化的全局数据（主题、语言、当前登录用户）适合 context；高频变化数据（输入框内容、鼠标位置）不适合——每次更新推送给整棵消费树。
2. **children 模式**：`<ThemeProvider>{children}</ThemeProvider>` 中 children 是 App 渲染时传入的固定 ReactElement，Provider 重渲染时 children 引用不变，其子树整体跳过重渲染，是 context 性能优化的重要手法。
3. **规则**：useContext 只能在组件函数或自定义 Hook 顶层调用；订阅的是"最近的"上层 Provider，脱离 Provider 得到 createContext 的默认值。

**高频追问**
- 为什么 memo 无法阻止 context 更新引起的重渲染？→ memo 只比较 props；context 变化走独立的更新通道（Fiber 上的 context 依赖链），消费组件会被直接调度更新。
- context 与 Redux/Zustand 的本质差异？→ context 是"依赖注入 + 全量分发"，没有选择器粒度；状态库提供按切片订阅，只有被选中的切片变化才更新对应组件。

---

### Q14｜如何设计一个自定义 Hook？举例 useDebounce 与 useRequest？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 自定义 Hook 是"以 use 开头、内部调用其他 Hook"的函数：复用的是有状态逻辑（state + effect + 行为），而不是状态本身——每个调用方持有独立状态。
- 设计原则：单一职责、参数语义清晰、返回值稳定（元组或对象）、内部处理清理与竞态。
- useDebounce：值防抖，内部 `useState + useEffect + setTimeout`，cleanup 清除上一次定时器。
- useRequest：封装请求状态机（loading/data/error），处理卸载取消与竞态（忽略过期响应）。

**详细解析**

```jsx
// useDebounce：输入防抖
function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id); // value 变化先清旧计时器
  }, [value, delay]);
  return debounced;
}

// useRequest：请求状态机 + 竞态处理
function useRequest(fn, deps) {
  const [state, setState] = useState({ loading: false, data: null, error: null });
  useEffect(() => {
    let cancelled = false;
    setState(s => ({ ...s, loading: true }));
    fn().then(data => !cancelled && setState({ loading: false, data, error: null }))
        .catch(error => !cancelled && setState({ loading: false, data: null, error }));
    return () => { cancelled = true; }; // 忽略过期响应
  }, deps);
  return state;
}
```

1. **Hook 只复用逻辑不复用状态**：两个组件调用同一 Hook，各自拥有独立 state 副本——这是它与"把状态放进 Context/全局 store"的根本区别。
2. **常见封装清单**：useDebounce/useThrottle、useLocalStorage、useEventListener、usePrevious（useRef 实现）、useMediaQuery。封装价值：把 cleanup、竞态、边界条件收敛到一处，业务组件保持声明式。
3. **规范**：内部 Hook 同样要遵守调用顺序规则；ESLint 的 react-hooks 插件同样校验自定义 Hook。

**高频追问**
- 自定义 Hook 和工具函数（普通 JS 函数）的区别？→ 工具函数无法持有 Hooks（不能调 useState/useEffect）；自定义 Hook 能把"状态 + 副作用 + 生命周期"一起复用。
- useRequest 为什么需要 cancelled 标志？→ deps 快速变化时多个请求并发在途，后完成者覆盖新结果造成竞态；cleanup 置标志让过期响应被丢弃。

---

### Q15｜Hooks 的两条使用规则是什么？为什么必须这样？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 规则一：只在函数最顶层调用 Hook——不能在循环、条件判断、嵌套函数中调用。
- 规则二：只能在 React 函数组件或自定义 Hook 中调用——普通 JS 函数、类组件中不可调用。
- 根本原因：Hook 状态以链表形式按"调用顺序"存储在 Fiber 上，没有名字与标识，顺序即身份；条件调用会使顺序错位、状态串号。
- `eslint-plugin-react-hooks` 在编译前静态检查这两条规则，违反直接报错。

**详细解析**

1. **链表机制**：首次渲染时按调用顺序创建 Hook 节点串成链表挂在 FiberNode.memoizedState；后续渲染按同样顺序逐个取出。若某次渲染因 if 分支少调了一个 useState：

```jsx
function Form() {
  const [name, setName] = useState('');
  if (error) {
    const [msg, setMsg] = useState(''); // 错误：错误分支可能多一个 Hook
  }
  const [age, setAge] = useState(0);    // 该 Hook 在两次渲染中序号不同 → 取错状态
}
```

2. **为什么不用 Map/名字标识**：顺序链表实现简单、分配 O(1)、GC 友好；React 团队的选择是把约束交给 lint 工具保证静态可分析。
3. **规则二的边界**：自定义 Hook 内可以调用其他 Hook（本质仍是组件渲染中执行）；事件处理器、setTimeout 回调、类组件方法中调用都是非法的——它们不在"渲染"这条调用链上，无法挂到正确 Fiber。
4. **衍生规则**：不要在 Hook 内部再套渲染期条件调用自定义 Hook；把条件逻辑移到 Hook 内部（如 `useEffect(() => { if (x) {...} }, [x])`）是标准改法。

**高频追问**
- 为什么 useState 不能放进 if，而依赖数组里写条件就可以？→ 依赖数组只是值，Hook 调用本身仍在顶层；需要"条件执行 effect"时在 effect 内部判断，而不是条件调用 Hook。
- Hooks 链表与 React 18 并发渲染如何配合？→ 每次"重放"渲染都按相同顺序遍历链表，快照模型保证中断重放状态一致，前提就是调用顺序稳定。

---

### Q16｜列表渲染中 key 的作用？为什么不能用数组索引？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- key 是同层级子元素的"身份标识"，diff 时用它匹配新旧节点：key + 类型都相同则复用实例与 DOM，只更新变化内容。
- 用 index 的问题：插入/删除/排序后下标与元素错位，React 会把 A 的状态错配给 B（非受控输入内容串行、动画错乱），且无法识别真实移动。
- key 必须在同层级兄弟间稳定且唯一，禁止 `Math.random()` / `Date.now()`（每次渲染变化等于全部重建）。
- key 是保留属性，不会作为 props 传入子组件内部（需要值时应另传 id prop）。

**详细解析**

```jsx
// 场景：列表头部插入一条
// 用 id 做 key：旧节点 [a, b, c] → 新节点 [d, a, b, c]，a/b/c 复用，d 新建
// 用 index 做 key：0:a→d、1:b→a、2:c→b、新增 3:c
//   → 所有节点被"就地更新内容"，状态（输入框、展开态）随下标错乱
```

1. **不写 key 的后果**：开发环境警告；运行时退化为按下标逐位比较，等价于 index key 的行为。
2. **何时 index 可接受**：列表纯静态（不增删排序）、或元素无状态且无 memo 优化需求时，index 不会出错——但习惯上仍建议语义 id。
3. **key 与性能**：正确的 key 让 React 只处理变化的节点；错误 key 会让整个列表重渲染甚至重建 DOM。配合 React.memo 时，key 稳定是复用生效的前提。

**高频追问**
- key 会不会传到子组件的 props 里？→ 不会，key 与 ref 是保留字段；子组件需要 id 时必须显式声明并传递同值 prop。
- key 的比较范围？→ 仅在同一父节点的直接子元素之间比较，不同层级 key 相同不影响复用逻辑（diff 不跨层）。

---

## 三、Fiber 架构

### Q17｜Fiber 是什么？FiberNode 上有哪些关键字段？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- Fiber 架构是 React 16 引入的新协调器（Reconciler），目标是让渲染可拆分、可中断、可恢复、可按优先级调度。
- Fiber 同时指一种数据结构：FiberNode，每个组件实例对应一个，保存组件类型、状态、props、副作用与调度信息。
- 结构字段：`return`（父）、`child`（第一个子节点）、`sibling`（兄弟）——用链表表达的树；`alternate` 指向双缓冲的另一棵树。
- 数据字段：`type` / `key`（节点类型）、`stateNode`（对应 DOM 实例或类组件实例）、`memoizedProps` / `memoizedState`（上次渲染的 props 与 Hooks 链表）。
- 调度字段：`lanes`（优先级集合）、`flags`（副作用标记：插入/更新/删除），commit 阶段按 flags 处理。

**详细解析**

1. **为什么重写**：旧 Stack Reconciler 递归遍历虚拟 DOM，一旦开始无法中断，大组件树渲染会长时间占用主线程，掉帧卡顿。Fiber 把递归改成"链表 + 循环 + 消息调度"，每个 FiberNode 是一个可恢复的工作单元。
2. **链表化树的遍历**：传统递归深度不可控；Fiber 用 child/sibling/return 三指针把树"扁平化"，workLoop 循环处理：深入 child → 无 child 则找 sibling → 都没有则沿 return 回溯，任意两点间都能暂停恢复。
3. **FiberNode 与 ReactElement**：Element 是描述 UI 的不可变对象（每次渲染重新生成）；Fiber 是持有实例与状态的持久工作节点（尽量复用），diff 过程就是新旧 Element 驱动下对 Fiber 树的更新。

**高频追问**
- Fiber 双关含义怎么回答最稳？→ 先说架构（新协调器），再说数据结构（FiberNode），两者一体：架构靠这套链表结构才可实现中断恢复。
- memoizedState 里存的是什么？→ 函数组件的 Hooks 链表（useState 的值、useEffect 的回调等都在这条链上），这是 Hooks 顺序规则的载体。

---

### Q18｜可中断渲染与时间切片是如何实现的？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- 渲染分两阶段：Render/Reconcile 阶段（diff 计算）可中断、可恢复、可放弃重做；Commit 阶段（改 DOM）同步不可中断。
- 时间切片：把长渲染任务切成约 5ms 的小片，每片处理若干 Fiber 节点，片间检查 `shouldYield()` 让出主线程，把机会留给高优先级任务与浏览器绘制。
- 调度循环：`workLoopConcurrent` 中 `while (workInProgress !== null && !shouldYield())` 逐节点执行 performUnitOfWork。
- 恢复方式：不是"保存栈帧"，而是靠 Fiber 链表记住当前处理到哪个节点（workInProgress），下一次从该节点继续。

**详细解析**

1. **两阶段划分**：
   - Render 阶段：beginWork / completeWork 递归构建 workInProgress 树、标记 flags。纯计算无副作用，中断丢弃重算没有风险（这也是函数组件必须纯的原因）。
   - Commit 阶段：一次性应用所有 flags 到 DOM、执行生命周期/effect。若中途被打断，用户会看到"更新了一半"的破碎 UI，所以同步快速完成。
2. **shouldYield 依据**：对比当前时间与帧的截止时间（Scheduler 维护），帧内时间用尽则让出；让出期间浏览器可处理输入、动画、绘制。
3. **高优先级插队**：低优先级渲染让出后，若有更高优先级更新到达，React 会放弃当前渲染（连同未完成的 workInProgress），优先完成高优先级渲染，之后再带着新状态重做低优先级渲染——因为 Render 阶段无副作用，丢弃是安全的。

**高频追问**
- 时间切片会让整体渲染变慢吗？→ 单次渲染总耗时略增（调度开销 + 让出），但换来交互响应（TTI/输入延迟）大幅提升，是面向用户感知的取舍。
- 为什么 Render 阶段可以随便中断而数据不乱？→ 组件函数是纯的：输入（props/state 快照）不变则输出不变，重算幂等。

---

### Q19｜React 为什么不直接用 requestIdleCallback 实现调度？　`难度 ★★★★☆`　`频率 低频`

**答案速记**
- rIC 的回调时机不可控：触发频率不稳定（如滚动、触摸时可能一直不触发），无法保证渲染任务的及时性。
- 兼容性问题：Safari 长期不支持；React 需要跨端（RN 环境）一致的调度能力。
- React 自研 Scheduler：用 `MessageChannel`（宏任务）驱动任务循环，配合帧时间估算实现切片，内部用小顶堆按优先级管理任务队列。
- 优先级体现为"过期时间"：优先级越高过期越早，越早被调度；过期任务同步执行防止饿死。

**详细解析**

1. **rIC 的语义是"空闲才做"**：适合日志上报等可无限延迟的任务；渲染低优先级更新虽可延迟，但必须有"最迟什么时候必须做"的保证，rIC 给不了。
2. **Scheduler 的实现要点**：
   - 宏任务源选择：`MessageChannel`（postMessage）延迟稳定且比 setTimeout(4ms 下限) 更快；降级 setImmediate / setTimeout。
   - 帧对齐：通过 requestAnimationFrame 回调记录帧开始时间，据此计算当前帧剩余时间，实现"每片约 5ms、不超帧预算"。
   - 任务队列：两个小顶堆（按到期时间 / 按插入序），支持插队与取消。
3. **对接 Fiber**：Scheduler 按优先级调度 performUnitOfWork 的执行权，isInputPending 等浏览器新 API 在 React 内部也有融合考虑。

**高频追问**
- setTimeout 为什么不被选作切片载体？→ 嵌套 setTimeout 有 4ms 最小间隔限制，频繁切片时开销放大；MessageChannel 延迟更低且不受限流影响。

---

### Q20｜双缓冲树是什么？为什么 Commit 阶段不可中断？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- React 同时维护两棵 Fiber 树：current 树（映射当前屏幕显示的内容）与 workInProgress 树（内存中构建的新树），节点间通过 alternate 互相指向。
- 更新时只在 workInProgress 树上工作，完成后 Commit 阶段把 root 的 current 指针切到新树，实现"原子替换"。
- Render 阶段构建新树时大量复用 alternate 指向的旧节点（更新代替重建，节省对象分配）。
- Commit 不可中断的原因：DOM 修改、生命周期、ref 挂载必须一次完成，中断会造成"半更新"的可见破碎状态；且 Commit 只处理"已收集好的副作用清单"，本身很快。

**详细解析**

1. **双缓冲的意义**：屏幕上永远是一棵完整的 current 树，中断的渲染只影响内存里的 workInProgress 树，用户始终看不到中间态——这是可中断渲染在视觉上安全的前提。
2. **Commit 三步**（按序同步执行）：
   - beforeMutation：读取 DOM 前（如 getSnapshotBeforeUpdate 的对应逻辑）；
   - mutation：执行 DOM 插入/更新/删除，切换 ref；
   - layout：DOM 已更新，执行 useLayoutEffect、生命周期对应回调，然后 root.current 指向新树。
   - useEffect 属于"被动 effect"，在 paint 之后异步调度。
3. **副作用收集**：Render 阶段的 completeWork 把有变更的节点打上 flags 并沿 effectList/子树收集，Commit 阶段按序遍历执行——把"计算"与"应用"彻底分离。

**高频追问**
- 渲染中断后新树会不会污染 current？→ 不会，两棵树物理隔离；被放弃的 workInProgress 在下一轮渲染中基于最新 state 重建（节点可复用 alternate 复位）。
- useLayoutEffect 为什么在 layout 阶段同步执行？→ 它要求"浏览器绘制前 DOM 已是最终形态"，必须插在 mutation（DOM 完成）与 paint 之间。

---

### Q21｜Lane 优先级模型是什么？相比旧方案好在哪？　`难度 ★★★★☆`　`频率 低频`

**答案速记**
- Lane 模型用 31 位二进制位表示优先级：一个 lane 是一个置 1 的位，lanes 是若干位的集合（位掩码），位运算完成合并、比较、剔除。
- 大致分层（从高到低）：SyncLane（同步离散输入）→ InputContinuousLane（连续输入如拖拽）→ DefaultLane → TransitionLane（startTransition 的更新）→ RetryLane（suspense 重试）→ IdleLane / OffscreenLane。
- 相比旧的 expirationTime 模型：单个数字只能表达一个优先级与超时时间，Lane 用位集合可同时表达"多个批次/混合优先级"，且位运算性能好。
- 高优先级渲染会打断低优先级渲染；被打断的低优先级任务会带着新状态以更高优先级（合并 lane）重做。

**详细解析**

1. **位的语义**：同一层内多位表示同优先级的多个并发批次（如多个 Transition 更新各自占一位，可分批渲染）；不同层保证高者先处理。
2. **运作流程**：更新产生时按来源赋 lane 并合并进 root.pendingLanes → 调度器取最高优先级 lane 处理 → renderLanes 记录本轮处理的集合；处理中若出现更高 lane，进入中断重做逻辑。
3. **与用户体验的对应**：输入（Sync）最优先保证跟手；Transition 更新可被随时打断——这就是 `startTransition` 大列表不卡输入的底层支撑。

**高频追问**
- 位运算带来什么实际收益？→ 比较（`lane & lanes !== 0`）、合并（按位或）、清除（按位与非）都是 O(1)，比数字比较表达力强得多；面试点到"位掩码表达集合"即可。

---

## 四、状态管理与数据流

### Q22｜单向数据流与状态提升是什么？　`难度 ★☆☆☆☆`　`频率 高频`

**答案速记**
- 单向数据流：数据只能从父组件经 props 流向子组件；子组件要改数据，只能通过回调通知父组件修改——数据"向下"，事件"向上"。
- 状态提升（Lifting State Up）：多个组件需要共享同一状态时，把它移到二者最近的公共父组件，父组件下发数据与更新函数。
- 好处：单一数据源，状态变化可追溯，避免多副本不同步。
- 代价：层级加深后产生 props drilling（逐层透传），此时引入 context 或状态库，而不是破坏单向流（子组件直接改父数据）。

**详细解析**

```jsx
// 温度转换示例：CelsiusInput 与 FahrenheitInput 共享 temperature
function Parent() {
  const [temp, setTemp] = useState('');
  return (
    <>
      <CelsiusInput value={temp} onChange={setTemp} />
      <FahrenheitInput value={temp} onChange={setTemp} />
    </>
  );
}
```

1. **判断是否提升**：两个条件——多个组件需要读取同一状态；需要在彼此间联动。只属于单个组件的状态就留在局部（状态就近原则），盲目提升会让顶层组件臃肿。
2. **React 对可变共享的排斥**：不允许子组件直接修改传入对象（props 只读），所有变更必须经由拥有该状态的组件执行，保证"谁拥有谁修改"，这与 Redux 的"reducer 纯函数修改"一脉相承。

**高频追问**
- props drilling 严重时怎么办？→ 跨层级低频数据用 useContext；全局共享、高频更新的业务状态引入 Zustand/Redux 等外部 store，用选择器订阅避免大范围重渲染。

---

### Q23｜Redux 的核心三原则与数据流？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 原则一：单一数据源——整个应用的 state 存在唯一 store 的对象树中。
- 原则二：state 只读——改变 state 的唯一途径是 `dispatch(action)`，action 是描述"发生了什么"的普通对象。
- 原则三：纯函数修改——reducer 是 `(previousState, action) => newState` 的纯函数，禁止副作用与直接修改，必须返回新对象（不可变更新）。
- 数据流：View 触发 `dispatch(action)` → middleware 处理副作用（异步）→ reducers 依次计算新 state → store 更新并通知订阅者 → 连接层（useSelector 等）触发视图更新。
- 异步处理：store.dispatch 只接受同步 action，异步逻辑放在中间件（redux-thunk 的函数 action / redux-saga 的 generator 副作用模型）。

**详细解析**

```jsx
// reducer 必须纯：返回新状态，不改旧状态
function todosReducer(state = [], action) {
  switch (action.type) {
    case 'todos/added':
      return [...state, action.payload];      // 新数组
    case 'todos/removed':
      return state.filter(t => t.id !== action.payload);
    default:
      return state;                            // 未知 action 必须返回原 state
  }
}
```

1. **为什么强制不可变**：视图层靠浅比较（引用是否变化）判断是否重渲染，直接改属性引用不变导致 UI 不更新；同时不可变历史使时间旅行调试、undo/redo 成为可能。
2. **reducer 组合**：大 reducer 按 state 分片拆成多个小 reducer，`combineReducers` 合并，各管各的切片。
3. **订阅机制**：`store.subscribe(listener)`；React 场景由 react-redux 的 Provider + useSelector 封装——useSelector 内部 store 订阅 + 浅比较选择结果决定是否重渲染。

**高频追问**
- 为什么 reducer 必须是纯函数？→ 可预测（同输入同输出）、可测试、可重放（时间旅行）；副作用一律推到中间件层，这是 Redux 架构复杂度可控的根基。
- action 为什么要求 type 可序列化？→ action 是对"事件"的描述而非调用，可序列化才能被日志、DevTools 记录重放，也利于跨端/持久化。

---

### Q24｜Redux Toolkit 与 RTK Query 解决了什么问题？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 原生 Redux 的痛点：样板代码多（actionTypes/actions/reducers 三件套）、不可变更新繁琐、配置中间件与 DevTools 麻烦。
- Redux Toolkit（RTK）是官方推荐的写法集：`configureStore` 开箱集成 thunk 与 DevTools、默认校验不可变与可序列化；`createSlice` 一个函数生成 reducer + action creators，内置 Immer 允许"看似可变"的写法。
- `createAsyncThunk` 标准化异步流程，自动派发 pending/fulfilled/rejected 三种 action。
- RTK Query 面向"服务端状态"：`createApi` 声明式定义端点，自动管理请求缓存、去重、标签失效（invalidatesTags）、轮询与自动生成的 hooks，消灭手写 loading/error 模板。

**详细解析**

```jsx
// createSlice：Immer 让你"直接改"，底层产出不可变新状态
const counterSlice = createSlice({
  name: 'counter',
  initialState: { value: 0 },
  reducers: {
    incremented(state) { state.value += 1; }, // Immer 代理，实际返回新对象
  },
});
export const { incremented } = counterSlice.actions;
export default counterSlice.reducer;
```

1. **createSlice 的价值**：以切片为单位收敛"action 定义 + reducer 逻辑"，消除字符串常量与三文件结构；Immer 把不可变更新的心智负担降到最低。
2. **RTK Query 的服务端状态观**：接口数据本质是"服务端状态的本地缓存"，应有缓存键、新鲜度、失效策略——RTK Query 用 tags 声明数据依赖（`providesTags: ['Posts']`），变更成功后 `invalidatesTags: ['Posts']` 自动重取相关查询。
3. **选型建议**：新项目用 Redux 就直接 RTK，不再手写原始 Redux 样板；纯服务端数据缓存甚至可以跳过全局 store，只用 RTK Query / TanStack Query。

**高频追问**
- Immer 写法"直接改"会不会违反 Redux 不可变原则？→ 不会，Immer 基于 Proxy 记录变更并生成结构共享的新状态，最终产物仍是不可变对象；dev 环境还会检测"真突变"并报错。

---

### Q25｜Zustand 与 Redux 如何选型？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- Zustand：极简 hook 式状态库，`create((set, get) => ({...}))` 一个函数定义 store；无 Provider、无 action/reducer 样板；基于 `useSyncExternalStore` 实现选择器订阅。
- 订阅粒度：`useStore(s => s.count)` 按选择器订阅，切片不变不重渲染；支持中间件 persist（持久化）、devtools（时间旅行）。
- Redux（RTK）：强约定架构（单一 store、纯 reducer、中间件生态），适合大型团队协作与复杂副作用治理，DevTools 与生态成熟。
- 选型口径：中小项目、追求开发效率 → Zustand；大型项目、需要严格规范与统一数据流、复杂异步编排 → Redux Toolkit。两者可共存（全局业务状态 Redux + 局部模块状态 Zustand 并不冲突，但建议团队统一）。

**详细解析**

```jsx
// Zustand：三行一个全局 store
import { create } from 'zustand';

const useCounter = create(set => ({
  count: 0,
  inc: () => set(s => ({ count: s.count + 1 })),
}));

function Counter() {
  const count = useCounter(s => s.count); // 只有 count 变化才重渲染
  const inc = useCounter(s => s.inc);
  return <button onClick={inc}>{count}</button>;
}
```

| 维度 | Zustand | Redux Toolkit |
| --- | --- | --- |
| 心智模型 | 极简 store + set | 单向数据流、action/reducer 强约定 |
| 样板量 | 极低 | 中（RTK 已大幅缩减） |
| 订阅粒度 | 选择器级 | useSelector 选择器级 |
| Provider | 不需要 | 需要（react-redux） |
| 异步 | 直接 async 函数内 set | thunk / saga / RTK Query |
| 调试 | devtools 中间件 | DevTools 生态最强 |
| 适用 | 中小型、快速迭代 | 大型、多人、强规范 |

**高频追问**
- Zustand 为什么不需要 Provider？→ store 是模块级单例（create 时创建，挂在组件外），Hook 直接引用该单例并通过 useSyncExternalStore 订阅，不依赖 React Context 传递。
- 两者如何处理"选择器返回新对象导致渲染风暴"？→ Zustand 提供 `useShallow`（浅比较包裹）；react-redux 的 useSelector 默认做浅比较——共同口径是"选择器尽量返回原始值或稳定引用"。

---

### Q26｜服务端状态管理（TanStack Query）的核心概念？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 核心思想：服务端数据不是"客户端状态"，而是"客户端缓存"——它有所有者（服务端）、会过期、多组件共享，用状态管理库维护是错位方案。
- Query Key：缓存的唯一身份，`['todos', { page: 1 }]`；key 变化即视为新查询，key 结构化相等则命中同一缓存（天然请求去重）。
- 新鲜度与回收：`staleTime`（数据保持"新鲜"的时长，期内不重新请求）、`gcTime`（无组件使用后缓存保留时长，默认 5 分钟，再次挂载瞬间展示缓存后台重取）。
- 失效与重取：变更（mutation）成功后 `invalidateQueries` 使相关 key 失效触发重取；内置重试 retry、窗口聚焦重取 refetchOnWindowFocus、分页/无限滚动/乐观更新。
- 自动管理 loading/error/data，消灭手写请求状态机与竞态（同 key 并发只保留最新）。

**详细解析**

```jsx
const { data, isLoading, error } = useQuery({
  queryKey: ['todos', page],
  queryFn: () => fetchTodos(page),
  staleTime: 60_000,   // 1 分钟内视为新鲜，不重发
  gcTime: 300_000,     // 缓存保留 5 分钟（v4 称 cacheTime）
});

const mutation = useMutation({
  mutationFn: addTodo,
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['todos'] }),
});
```

1. **缓存生命周期**：组件挂载 → 有缓存且新鲜则直接用；有缓存但过期则"先返回缓存（后台重取）"；无缓存则请求。卸载后缓存按 gcTime 保留，期间再挂载零请求成本——这是与手写 useEffect 请求的本质差距。
2. **与 RTK Query 的关系**：同属"服务端状态库"，RTK Query 与 Redux 生态深度绑定；TanStack Query 独立框架无关（React/Vue/Solid 均可），搭配 Zustand 管客户端状态是当前常见组合："服务端状态归 Query，客户端状态归轻量 store"。
3. **面试要点**：能说出"缓存 + 失效 + 重试 + 去重"四件套，并举出 staleTime/gcTime 两个时间参数的区别，基本覆盖考点。

**高频追问**
- staleTime 和 gcTime 的区别？→ staleTime 管数据"要不要重新请求"（新鲜度），gcTime 管"没人用了以后缓存留多久"（内存回收）。
- 为什么不把接口数据放进 Redux/Zustand？→ 缺缓存语义（新鲜度、失效、去重、重试都要手写），且无组件订阅时数据持久与回收策略难处理——Query 把这些固化为库能力。

---

## 五、性能优化与生态

### Q27｜React 性能优化的常用手段有哪些？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 减少不必要的渲染：React.memo 包裹纯展示子组件、props 引用稳定（useMemo/useCallback）、状态就近下沉避免顶层状态扩散。
- 列表优化：稳定唯一的 key；大列表虚拟滚动（react-window 等），只渲染可视区。
- 拆分与懒加载：路由级 React.lazy + Suspense 代码分割；重型组件条件渲染时延迟加载。
- 降低更新优先级：非紧急更新用 startTransition / useDeferredValue，保证输入类交互不卡顿。
- state 设计：避免把高频变化状态放在大范围共享层（context/store 顶层），用选择器订阅缩小更新面；不可变更新用 Immer 防止浅比较失效。
- 工程手段：生产构建、Profiling（React DevTools Profiler）定位真实瓶颈后优化，不做无证据的记忆化。

**详细解析**

1. **方法论先行**：先用 Profiler 测量（录制交互 → 看哪些组件渲染、耗时多少），再针对性优化；盲目 memo/useMemo 是最常见的"负优化"。
2. **状态设计三问**：这个状态谁用（就近）？变化多频繁（低频才进 context/store）？是否驱动视图（不驱动就用 useRef）？
3. **常见反模式**：
   - 父组件 render 中创建内联对象/箭头函数传给 memo 子组件 → memo 失效；
   - context 顶层放输入框状态 → 全树重渲染，应下沉到叶子组件或改用局部 state；
   - 列表项渲染函数内再定义子组件（每次渲染新类型）→ 整列表重建。
4. **不可变更新陷阱**：`state.items.push(x)` 引用不变 → memo/依赖比较全部失效；统一用展开、filter/map 或 Immer。
5. **DOM/资源层**：图片懒加载、防抖搜索输入、Web Worker 处理重计算、CDN 与 gzip/br 压缩——超出 React 但常被追问"整体页面优化"。

**高频追问**
- memo 为什么有时"包了也没用"？→ props 中存在每次渲染都变化的引用（内联对象/函数/新数组），浅比较必失败；必须配合引用稳定手段，或自定义比较函数。
- 怎么定位一个组件"为什么渲染了"？→ React DevTools Profiler 的 "Why did this render" / 渲染高亮（React 18 Profiler 记录渲染原因：props/state/hooks/context 变化）。

---

### Q28｜React.lazy 与代码分割怎么做？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- `React.lazy(() => import('./Heavy'))` 声明一个懒加载组件：首次渲染到它时才发起动态 import，加载对应 chunk。
- 必须配合 `<Suspense fallback={<Loading />}>` 处理加载态；否则渲染报错。
- import() 是 Webpack/Vite 的代码分割触发点，构建产物按"异步边界"拆出独立 chunk，实现按需加载。
- 典型场景：路由级懒加载（每个页面一个 chunk）、重型库（图表、编辑器）按需加载、弹窗内容懒加载。
- 限制：lazy 只支持默认导出，命名导出需中间转换；SSR 场景有额外要求（Next.js 用 next/dynamic）。

**详细解析**

```jsx
import { lazy, Suspense } from 'react';
const Chart = lazy(() => import('./Chart'));   // 命名导出写法：
// const Chart = lazy(() => import('./Chart').then(m => ({ default: m.Chart })));

function Dashboard() {
  return (
    <Suspense fallback={<Spinner />}>
      <Chart />
    </Suspense>
  );
}
```

1. **分割粒度策略**：路由级收益最大（首屏只加载当前页）；组件级用于重且低频的功能；库级（`import('echarts')`）避免把大库打进首屏 bundle。
2. **加载体验**：fallback 提供骨架屏；配合预加载提示（Webpack 魔法注释 `/* webpackPrefetch: true */` 空闲时预取）平衡"首屏小"与"后续跳转快"。
3. **易错点**：Suspense 边界太小会造成大量局部 loading 闪烁，通常以"页面/布局"为单位包一层；懒加载组件在 Suspense 内嵌套数据请求时注意请求瀑布（数据请求与代码请求串行），可用并行预取缓解。

**高频追问**
- React.lazy 和直接动态 import() 的区别？→ 动态 import 是模块层的按需加载；lazy 把它包装成可声明式渲染的组件并接入 Suspense 加载态，是组件层的封装。
- 首屏该不该过度分割？→ 不该：chunk 过碎会增加请求数与瀑布延迟，按路由 + 大型依赖分割即可，小模块合并优化（splitChunks 配置）。

---

### Q29｜React 与 Vue 的核心差异？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 响应式模型：React 是"不可变 + 重渲染"——setState 后整个组件函数重新执行，靠 diff 找差异；Vue 是"响应式依赖追踪"——修改即精准通知用到该数据的组件/视图更新。
- 模板与优化时机：React 用 JSX，运行时表达力强但编译期优化空间小；Vue 用模板 + 编译期优化（静态提升、PatchFlag、Block Tree），运行时 diff 更轻。
- Diff 策略：React 单向从左到右比较（配 Fiber 可中断调度）；Vue 2 双端比较，Vue 3 双端 + 最长递增子序列减少移动。
- 状态修改风格：React 必须不可变更新；Vue 直接改响应式对象（Proxy 拦截）。
- 生态：React 胜在生态广度与跨端（React Native、Next.js）；Vue 胜在官方全家桶一致性（Router/Pinia/Vite 官方维护）。

**详细解析**

| 维度 | React | Vue |
| --- | --- | --- |
| 设计哲学 | UI = f(state)，重渲染 + diff，库 | 响应式数据驱动，渐进式框架 |
| 更新粒度 | 组件级：本组件重渲染，子组件靠 memo | 组件级 + 依赖追踪：精准到依赖该数据的更新 |
| 数据可变性 | 不可变（浅比较检测变化） | 可变（Proxy 依赖收集） |
| 模板 | JSX（JS 表达式） | SFC 模板（编译期静态分析） |
| 编译优化 | 少（React Compiler 自动记忆化在推进） | 静态提升、PatchFlag、缓存事件处理器 |
| Diff | 单向、Fiber 可中断 | 双端比较 + 最长递增子序列 |
| 状态管理 | Redux/Zustand/Jotai 等 | Pinia（官方） |
| 服务端状态 | TanStack Query / RTK Query | TanStack Query |
| 路由 | React Router / Next.js | Vue Router（官方） |
| 跨端 | React Native | uni-app 等（非官方直接方案） |

1. **为什么 React 不做依赖追踪**：快照式渲染保证"输入不变输出不变"，与并发渲染（可中断重放）天然契合；依赖追踪的可变模型在并发中断场景下一致性更难保证——这是架构取舍，不是能力高低。
2. **Vue 3 编译优化的意义**：模板语法受限但静态可分析，编译期把"哪些节点永远不变、哪些属性可能变"打上标记，运行时 diff 跳过静态部分，因此同样数据规模 Vue 的 diff 更快。
3. **面试口径**：先讲清两个哲学（不可变重渲染 vs 响应式精准更新），再讲 diff 与编译优化差异，最后落生态——避免陷入"哪个更好"的口水战。

**高频追问**
- React 为什么不引入 Vue 式的精准更新？→ 并发渲染需要"渲染可重放"的纯函数模型，精准响应式与可中断调度结合复杂度高；React 选择用 Transition/调度器在架构层解决性能问题。

---

### Q30｜startTransition 与 useDeferredValue 的区别和用法？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 两者都是 React 18 并发特性：把"非紧急更新"降级为可中断、可被插队的 Transition 更新，保证输入等紧急更新始终优先。
- `startTransition(fn)`：标记作用域——fn 内的所有 setState 都是低优先级；适用于"我自己知道这次更新不紧急"的场景（切 Tab、列表过滤）。
- `useDeferredValue(value)`：派生一个"延迟值"——紧急渲染先用旧值快速完成，随后再用新值后台重渲染；适用于"组件内消费一个外部传入的高频值"。
- 配套 `isPending` 标识过渡进行中，用于展示 loading；区别一句话：startTransition 管的是"更新源头"，useDeferredValue 管的是"消费端取值"。

**详细解析**

```jsx
// startTransition：搜索框输入（紧急）+ 结果列表（非紧急）
const [query, setQuery] = useState('');
const [list, setList] = useState([]);
const [isPending, startTransition] = useTransition();

function onChange(e) {
  setQuery(e.target.value);                       // 紧急：输入框立即更新
  startTransition(() => {
    setList(filterBigList(e.target.value));       // 非紧急：可被下一次输入打断
  });
}
return isPending ? <Spinner /> : <ResultList list={list} />;

// useDeferredValue：组件内部拿到"延迟版本"的输入
function ResultList({ query }) {
  const deferredQuery = useDeferredValue(query);  // 旧值先渲染，新值低优先级跟上
  const list = useMemo(() => bigFilter(deferredQuery), [deferredQuery]);
  return <ResultList presentational list={list} />;
}
```

1. **工作机制**：Transition 更新被赋予 TransitionLane，渲染过程中若新的紧急更新到达，当前渲染被放弃、紧急更新先行，随后以最新状态重做 Transition 渲染——用户输入始终跟手。
2. **与防抖的区别**：防抖是"时间维度"延迟（固定等待）；Transition 是"优先级维度"延迟（不丢帧、不固定延时，渲染资源空闲立刻做），且保留中间状态可控（isPending）。
3. **使用注意**：必须由 setState 触发才生效（它是调度优先级标记，不是异步 API）；Transition 更新仍是同步状态更新，只是渲染可中断。

**高频追问**
- 什么场景必须用 Transition 而防抖做不到？→ 大列表/重计算过滤时既要输入零延迟又要结果尽快更新——防抖引入固定等待且丢中间输入，Transition 让渲染让路但不延迟输入本身。
- isPending 从哪里来？→ `useTransition()` 返回 `[isPending, startTransition]`；useDeferredValue 场景可用返回值与输入比较或用 `useTransition` 同样获得。
