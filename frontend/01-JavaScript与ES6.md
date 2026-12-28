# JavaScript 与 ES6 面试八股

## 目录

- 一、类型与运算（Q1~Q7）
- 二、作用域与闭包（Q8~Q13）
- 三、this 与原型（Q14~Q21）
- 四、异步与事件循环（Q22~Q29）
- 五、ES6+ 核心特性（Q30~Q36）
- 六、函数式与工程惯用（Q37~Q40）

---

## 一、类型与运算

### Q1｜JavaScript 有哪些数据类型？typeof 有什么局限？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 共 8 种：7 种原始类型（Undefined、Null、Boolean、Number、String、Symbol、BigInt）+ 1 种引用类型 Object（含数组、函数、日期等）。
- typeof 返回值共 8 种：`'undefined'`、`'boolean'`、`'number'`、`'string'`、`'symbol'`、`'bigint'`、`'object'`、`'function'`。
- 局限一：`typeof null === 'object'`，是历史遗留 bug（低位类型标记全零被判为对象）。
- 局限二：数组和普通对象都返回 `'object'`，无法区分子类型。
- 函数返回 `'function'`，这是 typeof 能唯一精确识别的引用类型。

**详细解析**
原始类型按值存储在栈中，赋值时复制值本身；引用类型按引用存储，赋值时复制地址。typeof 的判断结果由值内部的类型标记（type tag）决定：对象标记为 `000`，而 null 在机器层面是全零指针，因此被误判为 `'object'`，且为兼容旧代码不会修复。`typeof 未声明变量` 不报错而返回 `'undefined'`，这是一个安全特性。

**高频追问**
- 为什么 `typeof null === 'object'` 不修复？→ 修复会破坏海量存量网站，TC39 提案被否决。
- 如何精确判断 null？→ `value === null` 或 `Object.prototype.toString.call(value) === '[object Null]'`。

### Q2｜null 和 undefined 有什么区别？　`难度 ★☆☆☆☆`　`频率 高频`

**答案速记**
- undefined 表示"未定义"：声明未赋值、函数缺省参数、函数无 return、访问不存在的属性。
- null 表示"空对象引用"，语义上由开发者主动置空。
- `null == undefined` 为 true（二者互相转换视为相等），`null === undefined` 为 false。
- `typeof undefined === 'undefined'`，`typeof null === 'object'`。
- 原型链的终点是 `null`（`Object.prototype.__proto__ === null`）。

**详细解析**
undefined 是系统级"缺失"信号，null 是业务级"空值"信号，工程上约定：该有值但暂时没有用 null 显式表达，未初始化让引擎自然产生 undefined。二者转 Number 时有差异：`Number(null)` 为 0，`Number(undefined)` 为 NaN。获取 undefined 的稳妥写法是 `void 0`，因为 undefined 在早期标准中不是保留字，可被全局赋值覆盖（现代环境已是只读属性，但习惯保留）。

**高频追问**
- `void 0` 是什么意思？→ void 运算符对任何表达式求值后都返回 undefined，用于安全获取 undefined。

### Q3｜隐式类型转换的规则是什么？`==` 有哪些经典陷阱？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 核心是三种抽象操作：ToNumber、ToString、ToBoolean（ falsy 值仅 6 个：false、0、''、null、undefined、NaN）。
- 特殊规则：`null == undefined` 为 true；NaN 与任何值（包括自身）都不相等；null、undefined 与其他任何值比较都为 false。
- 对象与原始值比较时，对象先经 ToPrimitive 转为原始值（先 valueOf 后 toString）。
- 经典陷阱：`[] == false` 为 true（`[] → '' → 0`）、`'' == 0` 为 true、`[] == ![]` 为 true。
- 工程准则：一律使用 `===`，唯一惯例例外是 `a == null` 同时判断 null 和 undefined。

**详细解析**
`[] == ![]` 的推导过程：`![]` 先转为 false；两侧类型不同（对象 vs 布尔）时布尔先转数字，变为 `[] == 0`；对象转原始值 `[] → '' → 0`，最终 `0 == 0` 为 true。这个例子综合了布尔转换、ToPrimitive、字符串转数字三条规则，是面试推导题的标准答案。`==` 的比较规则可记为：同类型直接比；null 和 undefined 相互相等；数字与字符串比时字符串转数字；布尔先转数字；对象转原始值再比。

**代码示例**

```js
console.log([] == false);   // true：[] → '' → 0，false → 0
console.log('' == 0);       // true：'' → 0
console.log(null == 0);     // false：null 只与 undefined 相等
console.log(NaN == NaN);    // false
```

**高频追问**
- `{} + []` 为什么是 0？→ 行首的 `{}` 被解析为空代码块，表达式实际是 `+[]`，即 `Number('')` 为 0。
- ToPrimitive 的转换顺序？→ 默认先调 valueOf，若结果仍是对象再调 toString，都不是原始值则抛 TypeError（Date 等内置对象顺序相反）。

### Q4｜为什么 0.1 + 0.2 !== 0.3？如何解决浮点精度问题？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- JS 的 Number 采用 IEEE 754 双精度浮点（64 位：1 符号位 + 11 指数位 + 52 尾数位）。
- 0.1 和 0.2 的二进制是无限循环小数，存储时被截断产生舍入误差，相加后误差放大，结果为 0.30000000000000004。
- 判断相等用 `Math.abs(a - b) < Number.EPSILON`。
- 工程方案：金额类运算转为整数（分为单位）计算；或使用 bignumber.js / decimal.js 类库。
- 安全整数范围是 `Number.MAX_SAFE_INTEGER`（2^53 - 1），超出后整数运算同样不精确。

**详细解析**
二进制无法精确表示 0.1（类似十进制无法精确表示 1/3），64 位浮点只能存储最近似值。误差在运算中累积导致 `0.1 + 0.2 !== 0.3`。但 `0.1` 打印出来仍是 `0.1`，这是因为 Number.prototype.toString 采用"最短循环表示法"，选取能唯一标识该浮点数的最短十进制串。toFixed 只是格式化显示，不改变浮点数本身，不能作为计算方案。

**高频追问**
- 为什么 `0.1 + 0.3 === 0.4` 反而成立？→ 两数误差恰好相抵后落在同一浮点数上，属于巧合，不可依赖。
- 如何计算 0.1 + 0.2 精确等于 0.3？→ `(0.1 * 10 + 0.2 * 10) / 10` 转整数运算，或用 decimal.js。

### Q5｜BigInt 是什么？解决什么问题？有哪些限制？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- BigInt 是第 7 种原始类型，用于表示任意精度整数，写法为整数字面量加 `n` 后缀或 `BigInt(value)`。
- 解决 Number 超过 2^53 - 1 后整数运算失真问题，典型场景是后端雪花算法 ID、加密运算。
- 不能与 Number 直接混合运算，会抛 TypeError；`1n == 1` 为 true 但 `1n === 1` 为 false。
- 不支持小数，不能用 Math 方法；`JSON.stringify(1n)` 直接抛 TypeError。
- typeof 结果为 `'bigint'`。

**详细解析**
BigInt 与 Number 是两套独立数值体系，转换必须显式进行（`Number(1n)`、`BigInt(1)`），转换可能丢失精度或抛错。序列化时需先转字符串再传输，后端返回的大整数 ID 常以字符串形式下发正是为规避此问题。除法 `5n / 2n` 结果为 `2n`，自动截断小数部分。

**高频追问**
- 后端返回超长数字 ID 前端如何处理？→ 让后端序列化为字符串，前端全程按字符串处理，避免 JSON.parse 时 Number 已丢精度。

### Q6｜Symbol 的用途是什么？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- Symbol 是第 6 种原始类型，调用 `Symbol(description)` 创建全局唯一的值，不能用 new 调用。
- 核心用途一：作为对象唯一属性键，防止属性名冲突。
- 核心用途二：使用内置 Symbol 定义对象行为，如 `Symbol.iterator`（自定义迭代）、`Symbol.toPrimitive`（自定义类型转换）。
- `Symbol.for(key)` 从全局注册表取值，同名复用；`Symbol()` 每次新建。
- 可用于模拟私有属性：常规遍历拿不到，需 `Object.getOwnPropertySymbols` 才能访问。

**详细解析**
Symbol 属性不可被 `for...in`、`Object.keys`、`JSON.stringify` 枚举，因此常用于给第三方对象打"隐藏标记"。内置 Symbol 是语言开放扩展点：实现 `Symbol.iterator` 后对象可用 for...of 遍历和展开；`Symbol.hasInstance` 可自定义 instanceof 行为。Symbol 值也可转换：String(sym) 合法，模板字符串拼接隐式转换会报错。

**高频追问**
- Symbol 属性是完全私有的吗？→ 不是，`Object.getOwnPropertySymbols` 与 `Reflect.ownKeys` 都能获取到。

### Q7｜判断数据类型的四种方法如何对比选择？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- typeof：适合判断原始类型和函数，无法区分对象子类，null 误判为 object。
- instanceof：沿原型链查找构造函数的 prototype，能区分对象子类，不能判断原始值，跨 iframe（跨全局环境）失效。
- Object.prototype.toString.call()：最通用准确，返回 `'[object Xxx]'`，所有类型都能判断。
- Array.isArray()：专判数组的权威方法，跨 iframe 可靠，优于 instanceof。

**详细解析**

| 方法 | 能判断原始类型 | 能区分数组/对象 | 跨 iframe | 典型局限 |
| --- | --- | --- | --- | --- |
| typeof | 是 | 否 | 是 | null、数组都返回 object |
| instanceof | 否 | 是 | 否 | 右侧必须是构造函数，跨窗口失效 |
| Object.prototype.toString | 是 | 是 | 是 | 无法识别自定义类实例 |
| Array.isArray | 仅数组 | — | 是 | 只能判断数组 |

通用判断函数的标准写法是 `Object.prototype.toString.call(value).slice(8, -1)`，得到 `Null`、`Array`、`Date` 等精确类型名。instanceof 失效的原因是每个 iframe 有独立的全局对象和原型体系，跨窗口对象的原型链互不相通，因此跨窗口判断数组必须用 Array.isArray。

**高频追问**
- 手写一个通用类型判断函数？→ 基于上述 slice 写法做映射：小写化后返回 `typeof v !== 'object' && typeof v !== 'function' ? typeof v : toString 结果`。

## 二、作用域与闭包

### Q8｜什么是词法作用域和作用域链？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 词法作用域（静态作用域）：作用域在代码书写/编译阶段就确定，与函数在哪里调用无关。
- JS 作用域分三层：全局作用域、函数作用域、块级作用域（ES6 let/const）。
- 作用域链：函数定义时捕获外层环境的引用（[[Environment]]），变量查找沿"自身 → 外层 → … → 全局"逐级向上，找到即停。
- 查找失败抛 ReferenceError；遍历到全局仍未找到时，非严格模式下赋值会隐式创建全局变量。
- JS 中只有 this 的绑定类似动态作用域（由调用方式决定），变量查找永远是词法的。

**详细解析**
经典对比：`var x = 10; function f(){ return x; } function g(){ var x = 20; return f(); } g()` 返回 10，因为 f 的作用域链在定义时就指向全局，与调用处 g 无关。作用域链本质是函数对象的内部引用链，闭包正是利用这一机制让内层函数长期持有外层变量。

**高频追问**
- JS 为什么是词法作用域而非动态作用域？→ 词法作用域可在编译期静态确定引用关系，利于优化和可读性；动态作用域难以推断。

### Q9｜var、let、const 的区别是什么？什么是暂时性死区？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- var：函数作用域；声明提升且初始化为 undefined；可重复声明；全局 var 挂到 window。
- let/const：块级作用域；有提升但提升后不初始化，声明前访问报 ReferenceError（暂时性死区 TDZ）；不可重复声明。
- const 声明时必须初始化，绑定不可重新赋值，但对象/数组的内容仍可修改。
- 工程规范：默认用 const，需重新赋值才用 let，禁用 var。
- 循环体中 let 每轮迭代创建新的绑定，是解决异步回调打印问题的标准手段。

**详细解析**

| 维度 | var | let | const |
| --- | --- | --- | --- |
| 作用域 | 函数 | 块级 | 块级 |
| 提升行为 | 提升并初始化为 undefined | 提升但不初始化（TDZ） | 提升但不初始化（TDZ） |
| 重复声明 | 允许 | 报错 | 报错 |
| 挂到全局对象 | 是 | 否 | 否 |

TDZ 指从块级作用域开始到声明语句执行之间的一段区域，期间访问变量（包括 typeof）都会抛 ReferenceError，这一设计使"先声明后使用"成为强制约定，减少隐蔽 bug。

**高频追问**
- const 定义的对象为什么还能改属性？→ const 锁的是"变量与值的绑定关系"（引用不可变），不锁值本身；需冻结内容用 Object.freeze。
- typeof 对 TDZ 中的变量会发生什么？→ 直接抛 ReferenceError，不再安全返回 undefined。

### Q10｜什么是闭包？有哪些应用场景？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 定义：函数与其词法作用域的组合；内层函数引用外层函数变量，即使外层函数已经返回，变量仍可访问。
- 本质：内层函数通过 [[Environment]] 持有外层变量环境的引用，阻止其被回收。
- 应用：封装私有变量（模块模式）、防抖节流、柯里化、回调与事件处理器保持状态。
- 判定要点：函数在定义作用域之外被调用，且引用了外层变量，才构成实用意义的闭包。

**详细解析**
最经典示例是计数器：外层函数返回内层函数，每次调用内层函数都在修改外层的 count，外部无法直接访问 count，实现了私有状态。ES6 之前，IIFE + 闭包是 JS 实现模块化和私有成员的唯一手段；ES Module 普及后，模块文件天然形成闭包，每个模块顶层变量外部不可见。

**代码示例**

```js
function createCounter() {
  let count = 0;            // 被闭包持有的私有变量
  return function () {
    return ++count;
  };
}
const counter = createCounter();
counter(); // 1
counter(); // 2
```

**高频追问**
- 闭包一定导致内存泄漏吗？→ 不是。闭包只是延长了变量生命周期；只有闭包本身不再被使用却仍被引用，且持有大对象/DOM 时才构成泄漏。

### Q11｜闭包如何导致内存泄漏？如何释放？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- GC 采用可达性分析：从根对象出发，引用链不可达的对象被回收；闭包让被引用变量持续"可达"，无法回收。
- 典型泄漏场景：闭包长期持有大数组/DOM 节点；定时器闭包引用外部组件；事件监听器未解绑。
- 释放手段：不再使用时将闭包引用置 null、clearTimeout/clearInterval、removeEventListener。
- 现代浏览器已修复"闭包意外持有 DOM 导致的泄漏"等老式问题，重点仍在不必要的长期引用。
- 排查方式：Chrome DevTools 的 Memory 面板做堆快照对比，观察 Detached 节点。

**详细解析**
一个常被引用的细节：内层函数只引用外层的某一个变量时，V8 可能只保留该变量而非整个变量环境（由作用域分析决定），但不能依赖此优化。养成习惯：回调注册与注销成对出现；长生命周期对象（全局单例、组件实例）引用短生命周期闭包时，及时断开。

**高频追问**
- GC 有哪些主流算法？→ 标记-清除（主流，V8 新生代用 Scavenge/复制算法、老生代用标记-清除+整理）、引用计数（循环引用无法回收，已基本弃用）。

### Q12｜什么是立即执行函数 IIFE？　`难度 ★☆☆☆☆`　`频率 低频`

**答案速记**
- 定义：声明后立即执行的函数，标准写法 `(function(){})()` 或 `(function(){}())`。
- 作用：创建独立函数作用域，避免变量污染全局，ES5 时代的模块化基石。
- ES6 后其"模拟块级作用域"职能被 let/const 取代，"模块封装"职能被 ES Module 取代。
- 箭头函数同样可用：`(() => { ... })()`。
- 可接收参数与返回值，常配合命名使用：`(function init(){ ... })()`。

**详细解析**
必须用括号包裹的原因：解析器读到行首的 `function` 会将其视为函数声明，声明不能被立即调用，直接报语法错误；括号使其成为表达式。IIFE 的一个历史价值是解决循环闭包陷阱：在每轮循环中用 IIFE 捕获当时的 i 值（ES6 后由 let 取代）。

**高频追问**
- IIFE 与模块模式什么关系？→ IIFE 返回一个暴露少量 API 的对象，内部变量靠闭包隐藏，这就是 ES5 的模块模式。

### Q13｜循环中使用 var 配合 setTimeout 为什么输出异常？如何解决？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 现象：`for(var i=0;i<3;i++) setTimeout(()=>console.log(i))` 输出 3、3、3 而非 0、1、2。
- 原因：var 是函数作用域，三次回调共享同一个 i；回调入宏任务队列，执行时同步循环已结束，i 已自增到 3。
- 标准解法：将 var 改为 let，每轮迭代生成一个新的块级绑定。
- 兼容解法：IIFE 传参捕获当前值；或利用 setTimeout 的第三个参数 `setTimeout(fn, 0, i)`。
- 本质是"共享变量 vs 独立绑定"的区别，async/await 循环中同理。

**详细解析**
let 方案的底层机制：for 循环每次迭代会创建一个新的词法环境，把上一轮的 i 值复制进新绑定，回调捕获的是各自那轮的 i，因此输出 0、1、2。这一题同时考察作用域、事件循环和闭包三个知识点，是高频综合题。

**代码示例**

```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log(i)); // 3 3 3
for (let j = 0; j < 3; j++) setTimeout(() => console.log(j)); // 0 1 2
```

**高频追问**
- 把 setTimeout 换成 Promise.then 会怎样？→ 结论一致：同步循环先跑完，微任务读到的 i 仍是 3，与队列类型无关。

## 三、this 与原型

### Q14｜this 的绑定规则有哪些？优先级如何？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 默认绑定：独立函数调用，非严格模式指向 window，严格模式为 undefined。
- 隐式绑定：`obj.fn()` 指向调用者 obj；注意隐式丢失——赋值、传参、解构后调用会退回默认绑定。
- 显式绑定：call/apply/bind 指定 this。
- new 绑定：指向构造出的新对象。
- 箭头函数：没有自己的 this，捕获定义处外层的 this，call/apply 均无法修改。
- 优先级：new > 显式绑定 > 隐式绑定 > 默认绑定。

**详细解析**
隐式丢失是面试重灾区：`const f = obj.fn; f()` 中 fn 已脱离 obj 独立调用，this 变为 window/undefined；把对象方法作为回调传入 setTimeout 同理。箭头函数的 this 在定义时确定且不可变，因此不能作为对象方法（拿不到对象）、不能当构造函数（不能 new）、也没有 arguments。

**代码示例**

```js
const obj = { name: 'A', get() { return this.name; } };
const lost = obj.get;
obj.get();        // 'A'：隐式绑定
lost();           // undefined（严格模式报错）：默认绑定
const arrow = () => this;
obj.arrow = arrow;
obj.arrow() === window; // true：箭头函数捕获定义处的 this
```

**高频追问**
- setTimeout(fn) 里 fn 的 this 是什么？→ 默认绑定，浏览器指向 window；修复方式是 bind 或改用箭头函数包裹。
- 显式绑定 null 会怎样？→ 非严格模式下 this 落到全局对象（或被忽略），实际等于放弃指定。

### Q15｜call、apply、bind 有什么区别？手写 bind 怎么实现？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- call(thisArg, arg1, arg2...)：立即调用，参数逐个传入。
- apply(thisArg, argsArray)：立即调用，参数以数组/类数组传入。
- bind(thisArg, ...)：不立即调用，返回永久绑定 this 并可预设参数的新函数。
- bind 后的新函数再 call/apply 也不能改 this；用 new 调用 bind 返回的函数时，new 优先（this 指向新实例）。
- 手写 bind 的两个关键：用闭包保存 thisArg 与参数；用中转原型保持对原函数原型的继承以兼容 new。

**详细解析**
call/apply 的选择只看参数形态：参数已知且少用 call，参数来自数组/arguments 用 apply。bind 常用于事件回调、setTimeout 的 this 固化，以及柯里化（先传部分参数）。

**代码示例**

```js
Function.prototype.myBind = function (ctx, ...outer) {
  const fn = this;
  function bound(...inner) {
    // new 调用时 this 是新实例，应指向实例而非 ctx
    return fn.apply(this instanceof bound ? this : ctx, [...outer, ...inner]);
  }
  // 中转原型，避免直接 bound.prototype = fn.prototype 造成误改
  const Middle = function () {};
  Middle.prototype = fn.prototype;
  bound.prototype = new Middle();
  return bound;
};
```

**高频追问**
- 为什么手写 bind 要做原型中转？→ 直接让 bound.prototype 指向 fn.prototype，后续修改 bound.prototype 会连带污染原函数原型；中转一层实现安全继承。

### Q16｜new 操作符的执行过程是什么？如何手写 new？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 第一步：创建一个空对象。
- 第二步：将空对象的隐式原型指向构造函数的 prototype，即 `obj.__proto__ = F.prototype`。
- 第三步：以该对象为 this 执行构造函数，为实例添加属性。
- 第四步：确定返回值——构造函数显式返回对象时用它，否则返回新对象。
- 四步与构造函数-原型-实例关系图绑定记忆：实例的 __proto__ 指向构造函数的 prototype。

**详细解析**
第四步是易错点：构造函数 `return {a:1}` 会覆盖默认返回的新对象；返回原始值（数字、字符串）则被忽略，仍返回新对象。这也解释了为什么普通函数加 new 也能当构造函数用。现代等价写法是 `Reflect.construct(F, args)`。

**代码示例**

```js
function myNew(F, ...args) {
  const obj = Object.create(F.prototype); // 建立原型链接
  const result = F.apply(obj, args);      // 绑定 this 执行
  return result instanceof Object ? result : obj;
}
```

**高频追问**
- 箭头函数能被 new 调用吗？→ 不能，箭头函数无 [[Construct]] 内部方法，new 直接抛 TypeError。

### Q17｜什么是原型和原型链？查找机制是怎样的？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 每个函数都有 prototype（显式原型），每个对象都有 [[Prototype]]（可用 __proto__ 访问的隐式原型）。
- 关系式：`实例.__proto__ === 构造函数.prototype`。
- 属性访问沿 `__proto__` 逐级向上查找：实例自身 → 构造函数.prototype → ... → Object.prototype → null，终点是 null。
- `Object.prototype.__proto__ === null` 是原型链终点；`Function.__proto__ === Function.prototype` 是特殊自环。
- 修改原型链末端对象的属性会影响所有共享该原型的实例。

**详细解析**
原型链是 JS 实现继承的唯一底层机制。两个特殊对象：Function 是自己的实例（所有函数包括 Function 都由 Function 构造）；Object.prototype 是所有普通原型链的顶端。属性写入不会沿链向上（写入只发生在对象自身），但读取会；这就是"属性屏蔽"——实例属性覆盖原型同名属性。判断自有属性用 hasOwnProperty，它存在于 Object.prototype 上。

**高频追问**
- __proto__ 与 prototype 的区别？→ prototype 是函数才有的属性，用于被实例链接；__proto__ 是实例查找原型的链接（标准接口是 Object.getPrototypeOf）。
- 为什么 `Function instanceof Object` 为 true？→ Function.__proto__ 即 Function.prototype 的原型是 Object.prototype，链上可达。

### Q18｜构造函数、原型、实例三者是什么关系？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- `构造函数.prototype === 实例.__proto__`：二者指向同一个原型对象。
- `原型.constructor === 构造函数`：原型通过 constructor 反指构造函数。
- `实例 instanceof 构造函数`：沿实例原型链查找是否存在该构造函数的 prototype。
- 三者构成三角关系图，是理解继承与 new 的基础。
- 替换构造函数.prototype 后，旧实例仍指向旧原型对象（实例保存的是引用）。

**详细解析**
constructor 指针位于原型对象上而非实例上，实例读取 constructor 是沿原型链向上找到的，因此实例能查到其构造函数。若直接重写 `Fn.prototype = {...}`，会丢失 constructor 指针，需手动补回。instanceof 与三者关系绑定：它只在原型链上找 prototype 引用，不检查 constructor 属性。

**高频追问**
- 重写 prototype 后新实例与旧实例有何不同？→ 新实例指向新原型，旧实例指向旧原型，二者不再共享方法；这就是"先 new 后改原型"陷阱的根源。

### Q19｜JS 继承方式如何演进？各自的优缺点是什么？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- 原型链继承：`Child.prototype = new Parent()`；优点是能继承原型方法，缺点是引用类型属性被所有子类实例共享、无法向父类传参。
- 借用构造函数继承：在 Child 中 `Parent.call(this)`；优点是实例属性独立、可传参，缺点是不能继承父类原型方法、方法无法复用。
- 组合继承：原型链 + 借用构造函数，功能完整但父类构造函数被调用两次。
- 寄生组合继承（最优）：`Child.prototype = Object.create(Parent.prototype)`，只调用一次父类构造函数，是 ES5 继承的标准答案。
- ES6 class extends：语法糖，底层等价于寄生组合继承。

**详细解析**
组合继承调用两次的浪费在于：`new Parent()` 给 Child.prototype 挂了一份父类实例属性，`Parent.call(this)` 又在子类实例上创建同名的实例属性，后者屏蔽前者。寄生组合继承用 Object.create 创建一个仅继承 Parent.prototype 的干净对象作为 Child.prototype，避免了多余实例属性。

**代码示例**

```js
function Parent(name) { this.name = name; }
Parent.prototype.say = function () { return this.name; };
function Child(name, age) {
  Parent.call(this, name);              // 借用构造函数：独立实例属性
  this.age = age;
}
Child.prototype = Object.create(Parent.prototype); // 寄生组合：干净继承原型
Child.prototype.constructor = Child;
```

**高频追问**
- class extends 和 ES5 继承的实现差异？→ 子类构造函数必须先调用 super 才能使用 this（父类先于子类构建实例）；类方法不可枚举；class 内部强制严格模式。

### Q20｜class 的本质是什么？静态成员和私有成员怎么用？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- class 是基于原型的语法糖：实例方法仍挂在 prototype 上，继承仍走原型链。
- 与 ES5 差异：类声明存在 TDZ 不提升；类体自动严格模式；prototype 上的方法不可枚举；类必须 new 调用，直接调用报错。
- 静态成员用 static 声明，挂在类本身上，实例不可访问；子类可通过 extends 访问父类静态成员。
- 私有成员用 `#field` 声明（ES2022），语言级私有，外部访问直接报错。
- ES2022 还支持 static 初始化块，用于类加载时执行一次的逻辑。

**详细解析**
`typeof class 表达式 === 'function'`，类本质上仍是构造函数。静态方法中的 this 指向类本身（调用时所在类），因此静态方法内不能用实例属性。`#field` 是硬私有（编译期强隔离），与以前下划线约定的软私有完全不同，且在继承链上各层类的同名字段相互独立。

**高频追问**
- 类方法为什么设计为不可枚举？→ 与 ES5 构造函数区分，避免实例方法被 for...in/展开运算符意外枚举，保持 API 表面干净。

### Q21｜instanceof 的原理是什么？如何手写？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 原理：沿左侧对象的原型链逐级查找，若某一级的原型与右侧构造函数的 prototype 全等则返回 true，走到 null 为止。
- 手写核心循环：`obj = Object.getPrototypeOf(obj); if (obj === C.prototype) return true`。
- 原始值（除包装对象）直接返回 false；右侧不是构造函数抛 TypeError。
- 跨 iframe 失效：两套全局环境原型不同，应用 Array.isArray 替代。
- 可通过 `Symbol.hasInstance` 自定义 instanceof 行为。

**详细解析**
instanceof 只回答"原型链上是否存在某个 prototype"，与"是否由该构造函数构造"没有必然关系——手动改写 __proto__ 可以骗过 instanceof。因此它适合判断复杂类型，不适合做严格身份校验。

**代码示例**

```js
function myInstanceof(obj, C) {
  if (typeof C !== 'function') throw new TypeError('右侧必须是构造函数');
  let proto = Object.getPrototypeOf(obj);
  while (proto) {
    if (proto === C.prototype) return true;
    proto = Object.getPrototypeOf(proto);
  }
  return false;
}
```

**高频追问**
- 如何让普通对象 `obj instanceof B` 返回 true？→ 把 B.prototype 插入 obj 的原型链，或在 B 类中定义 `static [Symbol.hasInstance](obj) { return true }`。

## 四、异步与事件循环

### Q22｜浏览器事件循环机制是怎样的？宏任务与微任务如何区分？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- JS 单线程，异步依赖事件循环：执行同步代码（调用栈）→ 清空全部微任务 → 取出一个宏任务 → 再清空全部微任务，如此循环。
- 宏任务：script 整体代码、setTimeout/setInterval、I/O、UI 事件；微任务：Promise.then/catch/finally、queueMicrotask、MutationObserver。
- 每轮宏任务之间浏览器可能进行渲染（requestAnimationFrame 在渲染流程前执行）。
- 微任务在当前宏任务结束后立即全部清空，因此微任务总在下一个 setTimeout 之前执行。
- 经典执行顺序题：同步代码 → Promise.then（微任务）→ setTimeout（宏任务）。

**详细解析**
判断顺序题的固定套路：先按代码顺序走一遍同步语句（包括 new Promise 执行器内同步部分）；遇到 then 注册微任务、遇到 setTimeout 注册宏任务；同步结束后先清微任务队列（先进先出，注意 then 内又产生的微任务也在此轮清空），再进入宏任务。误区提醒：`new Promise((resolve)=>{...})` 的执行器是同步执行的，不算异步。

**代码示例**

```js
console.log(1);
setTimeout(() => console.log(2));
Promise.resolve().then(() => console.log(3));
console.log(4);
// 输出：1 4 3 2
```

**高频追问**
- 微任务里再创建微任务会怎样？→ 仍在本轮微任务阶段被清空，可能出现微任务"插队"饿死渲染。
- requestAnimationFrame 属于宏任务吗？→ 不属于，它是渲染前回调，时机在每轮宏任务之后的渲染步骤中，与帧率对齐。

### Q23｜浏览器和 Node 的事件循环有什么差异？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- Node 基于 libuv，事件循环分阶段：timers → pending callbacks → poll → check → close callbacks。
- setImmediate 在 check 阶段执行，process.nextTick 有独立队列且优先级最高（清完才走下一阶段）。
- Node 11+ 对齐浏览器行为：每执行完一个宏任务就清空微任务队列；旧版本是每阶段结束才清微任务。
- 主模块中 `setTimeout(fn, 0)` 与 `setImmediate(fn)` 顺序不确定；在 I/O 回调中 setImmediate 恒先于 setTimeout。
- process.nextTick 与 Promise.then 同轮比较：nextTick 队列先清空。

**详细解析**
timers 阶段处理到期的定时器，poll 阶段轮询 I/O 并可阻塞等待，check 阶段执行 setImmediate。`setTimeout(fn, 0)` 实际会被 Node 规范为 1ms，与 setImmediate 相比谁先取决于进入循环时的时刻，故顺序不确定；但在 I/O 回调内部，循环正处在 poll 之后，必然先走 check（setImmediate），这是确定性考点。

**高频追问**
- Node 里 setTimeout(fn, 0) 最小延迟是多少？→ 会被修正为 1ms；浏览器中嵌套 5 层以上的 setTimeout 最小间隔被强制为 4ms。

### Q24｜Promise 的三种状态与链式调用机制是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 三种状态：pending（等待）、fulfilled（成功）、rejected（失败）；状态只能从 pending 单向变更一次，不可逆。
- then/catch/finally 都返回一个新 Promise，这是链式调用的基础。
- then 回调的返回值决定新 Promise 的状态：返回普通值则 fulfilled，抛出异常则 rejected，返回 Promise 则采纳其状态。
- 错误会沿链条向后冒泡，直到被某个 catch 捕获，类似同步 try/catch。
- then 回调中返回非 thenable 值会被包装为 resolved Promise；无返回值等价于返回 undefined。

**详细解析**
值穿透：`promise.then(x).then(v => ...)`，若中间某个 then 未传回调，状态与值会直接透传给下一个 then。finally 不改变链上的值，常用于清理副作用。链上任何一环抛出异常都会跳过后续成功的回调直接进入 catch，因此"错误处理集中在链条尾部"是常见写法，但中间环节若自行 catch 返回普通值则错误被消化，冒泡终止。

**高频追问**
- then 中返回一个 rejected 的 Promise 会怎样？→ 后续 then 的成功回调被跳过，最近的 catch 收到该错误。
- Promise 链中间的 catch 会"截胡"吗？→ 会，catch 处理后若返回普通值，链条恢复 fulfilled 状态继续向后。

### Q25｜Promise.all / race / allSettled / any 的区别是什么？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- all：全部成功才成功（结果按传入顺序排列），任一失败立即 rejected，结果为该失败原因。
- race：第一个 settled 的结果获胜，无论是成功还是失败，常配合定时器做超时控制。
- allSettled：等全部结束，永远成功，返回 `{ status, value | reason }` 数组，适合批量容错。
- any：第一个成功的结果获胜，全部失败时抛 AggregateError。
- 静态方法接收"可迭代对象"，非 Promise 值会被 Promise.resolve 包装。

**详细解析**
四个方法覆盖四种聚合语义："全成则成、一败即败"用 all；"只要一个"用 race/any；"全都要结果"用 allSettled。all 失败即短路意味着其余任务仍在后台运行但结果被丢弃，需要可控失败时应使用 allSettled 或自行包装。

**代码示例**

```js
const timeout = (ms) => new Promise((_, rej) => setTimeout(rej, ms, '超时'));
Promise.race([fetchData(), timeout(3000)]); // 3 秒未返回则超时
```

**高频追问**
- 如何用 Promise 实现超时控制？→ 用 race：请求与一个定时 reject 的 Promise 竞速，先 settled 的胜出。
- all 失败后其他请求还在跑吗？→ 在跑，但 all 已 rejected，结果不再收集；需停掉请求要用 AbortController。

- all 失败后其他请求还在跑吗？→ 在跑，但 all 已 rejected，结果不再收集；需停掉请求要用 AbortController。

### Q26｜async/await 的原理是什么？错误如何处理？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- async/await 是 Promise 的语法糖：async 函数必然返回一个 Promise，返回值成为其 resolved 值。
- await 暂停函数执行，等待 Promise 落定；非 Promise 值会被包装，await 后续代码相当于注册到 then 的微任务。
- 原理：基于 Promise + 生成器/协程思想，await 把异步流程写成同步形式，执行权由引擎代为调度。
- 错误处理：await 一个 rejected Promise 会抛出，用 try/catch 捕获，或在 Promise 后接 .catch。
- 多个 await 顺序书写是串行执行；并行需先创建 Promise 再 await，或用 Promise.all。

**详细解析**
async 函数体内的 return 会被包装为 Promise，throw 会包装为 rejected。两个关键差异点：其一，await 表达式之后的代码从"同步函数体"变成了微任务，因此 async 函数中 await 后的代码执行时机晚于同步代码；其二，循环中逐个 await 会串行阻塞，性能敏感场景必须并行化。

**代码示例**

```js
// 串行（慢）：总耗时 = a + b
const x = await fetchA();
const y = await fetchB();
// 并行（快）：总耗时 = max(a, b)
const [x2, y2] = await Promise.all([fetchA(), fetchB()]);
```

**高频追问**
- await 后面的代码是宏任务还是微任务？→ 微任务，等价于 then 回调。
- try/catch 能捕获 async 函数外的错误吗？→ 不能，调用方也需 await + try/catch 或 .catch 接住，否则错误变成 unhandled rejection。

### Q27｜如何用 Promise 实现并发数限制？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 核心思路：维护"进行中任务计数"和"待执行队列"，计数未满直接执行，满了先入队。
- 每个任务结束时计数减一，并从队列取出下一个任务执行，形成流水线。
- 整体返回一个 Promise，在全部任务完成时 resolve，通常用计数器或 Promise.all 包装池内任务实现。
- 场景：批量图片上传、批量接口调用、爬虫限流。
- 本质是"生产者-消费者 + 信号量"模型。

**详细解析**
简易实现只需十几行：pendingCount 计数、tasks 队列、run 函数负责出队执行并在 finally 中递补。也可以用 Promise.all + 分片、或 p-limit 类库。面试中手写时注意：先填满并发槽位再递归递补，避免一次性触发全部任务。

**代码示例**

```js
function limitRun(tasks, limit) {
  let index = 0;
  return new Promise((resolve) => {
    let done = 0;
    const next = () => {
      if (done === tasks.length) return resolve();
      if (index >= tasks.length) return;
      const cur = tasks[index++];       // 取任务
      Promise.resolve().then(cur).finally(() => { done++; next(); });
    };
    for (let i = 0; i < Math.min(limit, tasks.length); i++) next();
  });
}
```

**高频追问**
- 为什么浏览器对同域请求限制并发？→ HTTP/1.1 下 Chrome 限制同域 6 个 TCP 连接，超出的请求排队；HTTP/2 多路复用可缓解。

### Q28｜什么是回调地狱？解决方案如何演进？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- 回调地狱：多个异步任务存在依赖时，回调函数层层嵌套，形成"右箭头"金字塔。
- 问题：可读性差、错误只能在每层回调内处理、无法用 return/throw 组织流程、复用困难。
- 演进路径：命名函数拆分 → Promise 链式调用 → generator + yield（配合 co 类库）→ async/await。
- async/await 是终极形态：同步书写方式 + try/catch 错误处理 + 原生支持。
- 根因：用"回调传递后续逻辑"表达异步依赖，控制流被打散。

**详细解析**
Promise 解决了嵌套问题（链式代替嵌套）和错误统一处理（冒泡到 catch），但仍需链式书写；generator/yield 曾用协程思想把异步写成同步形态，但需执行器（如 co）驱动；async/await 把执行器内置到语言，成为标准方案。理解演进有助于回答"为什么 await 能写同步风格"。

**高频追问**
- Promise 和回调相比解决了什么？→ 控制反转问题：回调由调用方决定何时执行，Promise 状态由内部保证、只 settle 一次，且可链式组合。

### Q29｜如何理解 setTimeout(fn, 0)？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 含义：0 毫秒不是立即执行，而是"尽快放入宏任务队列，等当前同步代码与全部微任务结束后执行"。
- 浏览器会将 0 修正为最小延迟（嵌套 5 层以上强制 4ms），因此永远不是真正"零延迟"。
- 用途：拆分长任务避免阻塞渲染、把操作推迟到当前调用栈清空后（如读取刚更新的 DOM）。
- 与 Promise.then 相比必然更晚：微任务先于宏任务。
- setInterval 同理，且回调堆积时会"跳帧"合并，不应依赖其精确计时。

**详细解析**
经典应用是"分片渲染"：大数据列表分批 setTimeout 插入，让出主线程使页面可响应。另一个高频场景是：输入框同步事件中先 setState/更新 DOM，再用 setTimeout(fn, 0) 读取浏览器完成布局后的尺寸。理解其"队列优先级"本质即可覆盖所有变体提问。

**高频追问**
- setTimeout(fn,0) 与 requestAnimationFrame 的执行顺序？→ 不保证相邻关系：rAF 绑定渲染帧，setTimeout 绑定宏任务循环；连续调用两者通常 setTimeout 先注册、rAF 在下一渲染帧前执行。

## 五、ES6+ 核心特性

### Q30｜解构赋值和函数默认参数怎么用？有哪些易错点？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 数组解构按位置，对象解构按属性名；均支持嵌套、重命名（`{ a: b }`）、默认值（`{ a = 1 }`）。
- 函数默认参数在"实参为 undefined"时生效，传入 null 不会触发默认值。
- 解构 + 默认值组合的标准写法：`function f({ name = 'x', age = 0 } = {})`，外层 `= {}` 防止调用时漏传整体报错。
- 默认参数惰性求值：每次调用时才计算，且可以引用前面的参数实现联动。
- 易错点：对 null/undefined 解构会抛 TypeError（右侧不可迭代或不可解构）。

**详细解析**
解构的声明上下：`let {a} = obj` 声明；`({a} = obj)` 圆括号起头的赋值（避免行首大括号被解析为代码块）。常见应用：交换变量 `[a, b] = [b, a]`、函数返回多个值、遍历 `for (const [k, v] of map)`、跳过元素 `[, second]`。默认参数比 arguments 时代的 `a = a || 1` 更精确，后者会把 0、''、false 也误替换。

**高频追问**
- `let { a: { b } } = { a: null }` 会怎样？→ 抛 TypeError，因为对 null 取属性解构失败；嵌套解构不自动兜底，需内层设默认值。

### Q31｜展开运算符与剩余参数的区别和使用场景？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 同一符号两种角色：在函数实参/数组字面量/对象字面量位置是展开（spread），在函数形参/解构位置是剩余（rest）。
- 展开场景：数组拷贝与合并、对象拷贝与覆盖、函数传参 `fn(...args)`。
- 剩余场景：收集不确定数量的实参为数组（替代 arguments）、解构时收集剩余项。
- 展开运算符是浅拷贝：只复制一层，嵌套对象仍共享引用。
- 只能展开可迭代对象（数组、字符串、Map、Set、NodeList）；普通对象仅对象字面量内支持展开。

**详细解析**
rest 参数是真正的数组，拥有 map/filter 等方法，与类数组 arguments 的本质区别在于此，且箭头函数中必须用 rest（没有 arguments）。对象展开 `{...a, ...b}` 后写的属性覆盖先写的，常用于"默认配置 + 用户配置合并"。注意展开 Set/Map 到数组是常用转换手段：`[...new Set(arr)]` 去重。

**高频追问**
- 展开运算符能做深拷贝吗？→ 不能，一层浅拷贝；嵌套引用仍共享，需 structuredClone 或递归深拷贝。

### Q32｜模板字符串有哪些能力和场景？　`难度 ★☆☆☆☆`　`频率 中频`

**答案速记**
- 用反引号包裹，`${}` 内可放任意表达式（含函数调用、三元、嵌套模板）。
- 支持多行字符串与保留缩进空白，换行即真实换行。
- 标签模板：函数名后跟模板字符串，函数可拿到字符串片段与表达式值数组，用于自定义处理。
- 典型场景：HTML 拼接、styled-components（标签模板）、国际化与防 XSS 的字符串过滤。
- ${} 内返回对象默认调用 toString（[object Object]），需自行格式化。

**详细解析**
标签模板签名是 `tag(strings, ...values)`：strings 是按表达式切分的静态片段数组，values 是各表达式求值结果。styled-components 正是用它生成带插值的 CSS。拼接用户输入的 HTML 时必须在标签模板内转义，否则存在 XSS 风险。

**高频追问**
- 标签模板和普通调用函数有什么不同？→ 传参方式固定：第一个参数是冻结的字符串数组（含 raw 属性），后续参数是插值结果。

### Q33｜ES Module 和 CommonJS 有什么区别？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 加载时机：ESM 是编译时静态加载（import 在编译期解析），CJS 是运行时动态加载（require 可写在任何位置）。
- 导出本质：ESM 导出的是"值的引用（绑定）"，导出值变化实时反映；CJS 导出的是"值的拷贝"，导出后不再联动。
- 循环依赖：ESM 靠静态依赖图 + 变量提升可拿到未初始化的绑定（访问过早报 TDZ 错）；CJS 拿到的是部分完成的对象。
- ESM 静态结构使 Tree-shaking（无用代码剔除）成为可能；CJS 难以静态分析。
- ESM 顶层 this 是 undefined，CJS 顶层 this 是 module.exports。

**详细解析**
"值引用 vs 值拷贝"是核心考点：CJS `exports.a = 1` 后再改内部 a，外部已拿到的快照不变；ESM 的 import 绑定指向原模块内的变量，原模块修改后 import 方读取的是新值。两者混用时注意打包工具的处理策略（如 Node 对 ESM 的 default 互操作）。

**高频追问**
- 为什么只有 ESM 能 Tree-shaking？→ import/export 是静态声明，构建时能完整绘制依赖图并判定未使用的导出；CJS 的 require 是运行时调用，无法可靠静态分析。
- ESM 能否条件导入？→ 顶层不能，但可用动态 import()（返回 Promise）实现按需加载。

- ESM 能否条件导入？→ 顶层不能，但可用动态 import()（返回 Promise）实现按需加载。

### Q34｜Proxy 和 Reflect 的作用是什么？Vue3 为什么改用 Proxy？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- Proxy 用于创建对象的代理，拦截 13 种基本操作（get、set、has、deleteProperty、apply、construct 等）。
- Reflect 的方法与 Proxy 的 trap 一一对应，提供对象的默认行为，便于在 trap 中转发并保留返回值语义。
- Vue2 用 Object.defineProperty 劫持属性，缺陷：无法监听新增/删除属性、无法监听数组索引和 length、需要递归初始化深层对象。
- Vue3 用 Proxy：天然覆盖增删属性与数组操作、惰性递归代理（访问到哪层代理哪层）、性能更好。
- 代价：Proxy 不兼容 IE11，需降级方案。

**详细解析**
set trap 中必须返回 true，否则严格模式赋值抛 TypeError；get trap 用 receiver 传递 this 保证 getter 正确。Reflect 把"默认行为"封装为函数，避免在 trap 里手写还原逻辑，也是元编程规范化的产物。Proxy 拦截的是对象操作而非单个属性，这是它能覆盖数组与新增属性的根本原因。

**代码示例**

```js
const proxy = new Proxy(target, {
  get(target, key, receiver) {
    track(key);                       // 依赖收集
    return Reflect.get(target, key, receiver);
  },
  set(target, key, value, receiver) {
    const result = Reflect.set(target, key, value, receiver);
    trigger(key);                     // 派发更新
    return result;
  },
});
```

**高频追问**
- defineProperty 为什么监听不了数组？→ 劫持的是"属性"的读写，数组索引变化与 length 修改无法穷举劫持，Vue2 只能重写数组七个原型方法绕过。

### Q35｜迭代器与生成器是什么？有什么关系？　`难度 ★★★★☆`　`频率 低频`

**答案速记**
- 迭代协议两部分：Iterable（实现 [Symbol.iterator] 返回迭代器）与 Iterator（有 next()，返回 { value, done }）。
- for...of、展开运算符、解构数组都基于迭代协议；数组、字符串、Map、Set、NodeList 默认可迭代，普通对象不可。
- 生成器 function* 声明，yield 暂停，next() 恢复并返回下一次的 { value, done }。
- 生成器天然实现迭代协议：generator 函数返回的对象既是迭代器也可被 for...of 消费。
- 应用：惰性序列、无限序列（配合 break）、状态机、协程式异步控制（async/await 的前身思想）。

**详细解析**
next(value) 可向生成器内部传值，成为 yield 表达式的返回值，这是双向通信的关键。`yield*` 委托给另一个可迭代对象。生成器保存执行现场（局部变量、执行位置），是 JS 中最接近协程的原语。

**代码示例**

```js
function* counter() { yield 1; yield 2; yield 3; }
const it = counter();
it.next(); // { value: 1, done: false }
for (const n of counter()) console.log(n); // 1 2 3
```

**高频追问**
- for...of 遍历普通对象为什么报错？→ 对象没有 [Symbol.iterator]；想遍历对象可用 Object.keys/entries 转数组，或自定义 Symbol.iterator。

### Q36｜可选链 ?. 和空值合并 ?? 怎么用？与 || 有什么区别？　`难度 ★☆☆☆☆`　`频率 高频`

**答案速记**
- `a?.b`：a 为 null/undefined 时短路返回 undefined，不再取属性；还支持 `a?.()` 调用与 `a?.[k]` 取下标。
- `a ?? b`：仅当 a 为 null 或 undefined 时取 b，0、''、false 都会保留。
- `a || b`：a 为任意 falsy 值都取 b，0 与 '' 会被误覆盖——这是与 ?? 的本质区别。
- ?? 与 &&、|| 混用必须加括号，否则语法错误（避免优先级歧义）。
- 链式可选 `a?.b?.c?.()` 逐级短路，常用于处理深层不确定的数据结构。

**详细解析**
二者组合覆盖了"安全取值 + 安全兜底"两大场景：`user?.profile?.age ?? 0`。注意赋值目标不能是可选链（`a?.b = 1` 非法）。短路后返回的是 undefined，而后续代码若期待布尔值需自行转换。在表单数值、计数器等"0 是合法值"的场景必须用 ?? 替代 ||。

**高频追问**
- `0 ?? 1` 和 `0 || 1` 分别是多少？→ 0 和 1，原因即 ?? 只认 null/undefined。
- `a?.b?.c` 每一级都判断了吗？→ 是，任一环节短路则整体返回 undefined，不执行后续取值。

## 六、函数式与工程惯用

### Q37｜什么是纯函数和副作用？为什么提倡纯函数？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 纯函数：相同输入永远得到相同输出，且不产生可观察的外部影响。
- 副作用：修改外部变量或入参、I/O（网络、控制台、DOM）、依赖系统时间/随机数等一切"对外可观察的影响"。
- 好处：可测试（无隐藏依赖）、可缓存（纯输入映射输出，可 memoize）、可并发、可预测。
- 工程实践：数组用 map/filter/slice 等不可变方法，避免 push/splice 直接改原数据。
- 现实约束：完全无副作用的程序没有意义，目标是把副作用收敛到边界层集中管理。

**详细解析**
前端框架把纯函数推到核心地位：React 组件渲染应是纯函数（props → UI），useEffect 明确标注副作用；Redux 要求 reducer 纯函数（禁止直接改 state），依赖不可变更新来保证可追溯。可复用思想是"纯计算核心 + 薄副作用外壳"，计算核心天然易测。

**高频追问**
- reducer 为什么必须纯？→ 框架依赖同一输入产生同一新状态做重放与时间旅行调试；修改入参会破坏不可变数据结构比较。

### Q38｜什么是高阶函数和柯里化？手写柯里化怎么实现？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 高阶函数：接收函数作为参数或返回函数的函数，如 map/filter/reduce、防抖、节流。
- 柯里化：把多参函数 f(a, b, c) 转化为可逐次传参的 f(a)(b)(c)，参数攒够才执行。
- 用途：参数复用（预置固定配置）、延迟执行、函数组合与管道。
- 手写思路：递归收集参数，凑够原函数形参数量（或以 fn.length 判断）时调用，否则返回新函数继续收集。
- 柯里化是偏函数（partial application）的特例：偏函数只固定部分参数，不要求逐个传入。

**详细解析**
`fn.length` 是函数形参数量（不含 rest 参数与带默认值的参数），手写柯里化常以它为执行阈值。JS 中箭头函数也可以天然柯里化书写：`const add = a => b => c => a + b + c`。

**代码示例**

```js
function curry(fn) {
  return function curried(...args) {
    if (args.length >= fn.length) return fn(...args);
    return (...rest) => curried(...args, ...rest);
  };
}
const add3 = (a, b, c) => a + b + c;
curry(add3)(1)(2)(3); // 6
curry(add3)(1, 2)(3); // 6
```

**高频追问**
- 柯里化的实际工程价值？→ 复用固定参数生成专用函数，如 `const logErr = log('ERROR')`；配合函数组合提升表达力。

### Q39｜防抖和节流的区别是什么？如何手写？各适用什么场景？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 防抖：事件停止触发 n 秒后才执行一次；期间再次触发则重新计时。适合搜索框输入、resize 结束、表单校验。
- 节流：n 秒内最多执行一次；高频触发时按固定频率执行。适合 scroll、mousemove、按钮防连点。
- 共同实现：闭包保存定时器/时间戳；防抖用 setTimeout 重置，节流用时间戳或定时器闸门。
- 变体：防抖有立即执行版（先执行后冷却）、节流有首次立即/末次补发两种取舍。
- 记忆口诀：防抖"等你停下来"，节流"按节奏来"。

**详细解析**

| 维度 | 防抖 | 节流 |
| --- | --- | --- |
| 执行时机 | 停止触发后延迟执行 | 间隔内固定执行一次 |
| 连续触发时 | 一次都不执行（直到停） | 周期性执行 |
| 典型场景 | 搜索联想、自动保存 | 滚动加载、拖拽跟随 |

**代码示例**

```js
function debounce(fn, delay) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}
function throttle(fn, interval) {
  let last = 0;
  return function (...args) {
    const now = Date.now();
    if (now - last >= interval) { last = now; fn.apply(this, args); }
  };
}
```

**高频追问**
- 防抖"立即执行版"怎么改？→ 到期前首次触发先执行并进入冷却期，冷却期内的触发仅重置定时器不执行。
- 二者能组合吗？→ 可以（如 lodash debounce 的 maxWait），兼顾"响应及时"与"结束必执行"。

### Q40｜深拷贝有哪些实现方案？循环引用怎么处理？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- JSON 方案：`JSON.parse(JSON.stringify(obj))`，简单但丢失函数、undefined、Symbol、原型链，Date 变字符串，循环引用直接报错。
- 递归方案：逐层复制并对 Date/RegExp/Map/Set 特判，用 WeakMap 缓存"原对象 → 拷贝对象"解决循环引用。
- 原生方案：structuredClone()，支持循环引用、内建类型与 ArrayBuffer，但同样不支持函数、DOM，且丢失原型链。
- 框架级方案：lodash.cloneDeep 兼顾类型覆盖与性能，工程首选。
- 原则：业务对象若只有纯数据，JSON 方案够用；含循环引用或特殊类型选 structuredClone/类库。

**详细解析**
循环引用的处理是手写题的核心得分点：进入递归前先在 WeakMap 登记，遇到已登记的对象直接返回缓存副本，从而打破无限递归。选择 WeakMap 的原因是键为弱引用，不阻止源对象被回收。浅拷贝手段回顾：展开运算符、Object.assign、Array.prototype.slice/concat。

**代码示例**

```js
function deepClone(obj, map = new WeakMap()) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (map.has(obj)) return map.get(obj);          // 命中缓存：循环引用出口
  const copy = Array.isArray(obj) ? [] : {};
  map.set(obj, copy);
  for (const key of Reflect.ownKeys(obj)) {
    copy[key] = deepClone(obj[key], map);
  }
  return copy;
}
```

**高频追问**
- WeakMap 为什么适合做缓存？→ 键是弱引用，源对象销毁后缓存自动失效，不引发内存泄漏。
- structuredClone 不能拷贝什么？→ 函数、DOM 节点、Symbol 属性、Error 细节，且原型链被抹平为普通对象。
