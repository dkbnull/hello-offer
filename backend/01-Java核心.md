# Java 核心面试八股

> 版本基准：JDK 17，涉及版本差异处均已注明

## 目录

- 一、语言基础与面向对象（8 题）
- 二、String 与不可变类（5 题）
- 三、集合框架（20 题）
- 四、异常体系（4 题）
- 五、泛型、反射与注解（5 题）
- 六、IO 与序列化（4 题）
- 七、Java 8+ 新特性（4 题）
- 八、设计模式（7 题）

---

## 一、语言基础与面向对象

### Q1｜== 与 equals 的区别　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `==` 对基本类型比较"值"，对引用类型比较"内存地址"（是否同一个对象）。
- `equals` 是 Object 的方法，默认实现（`return this == obj`）等价于 `==`，重写后才按业务语义比较内容。
- Integer、String 等常用类型都已重写 `equals`，应通过它比较内容，而不是 `==`。
- 包装类用 `==` 比较时可能因缓存"碰巧"返回 true（如 127），超缓存区间立即翻车，这是高频陷阱。
- 工程实践：字符串与包装类一律用 `equals`，可能为 null 时用 `Objects.equals(a, b)` 防 NPE。

**详细解析**
`Object.equals` 源码只有一行 `return (this == obj)`，即引用相等；`String.equals` 逐字符比较；`Integer.equals` 先判 `instanceof Integer` 再比较 `intValue`。二者语义差异：

| 维度 | == | equals |
|------|----|--------|
| 基本类型 | 比较数值 | 不能使用 |
| 引用类型 | 比较堆地址 | 默认同 ==，重写后比较内容 |
| 是否可重写 | 运算符不可重写 | 可重写 |
| null 处理 | 可以比较两个 null（返回 true） | 调用方为 null 直接 NPE |
| 典型用法 | 枚举、引用哨兵判断 | String、包装类、自定义实体 |

易错点：常量池复用让 `String s1 = "a"; s1 == "a"` 为 true，属于实现细节，不可作为判断依据；`new String("a")` 后再用 `==` 必然为 false。

**高频追问**
- 为什么包装类禁止用 == 比较？→ 引用地址比较，缓存区间内"碰巧"相等掩盖了语义错误，阿里《Java 开发手册》明确禁止。
- Objects.equals 的实现原理？→ `a == b \|\| (a != null && a.equals(b))`，规避调用方 NPE。
- == 相等与 equals 相等的包含关系？→ `==` 相等则 `equals` 必相等（同一对象）；`equals` 相等 `==` 不一定相等。

**代码示例**
```java
Integer a = 127, b = 127;
System.out.println(a == b);      // true（缓存区间，同一对象，勿依赖）
Integer c = 128, d = 128;
System.out.println(c == d);      // false（超出缓存，各自装箱）
System.out.println(c.equals(d)); // true
```

### Q2｜hashCode 与 equals 的约定，为什么重写 equals 必须重写 hashCode　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 官方约定：两个对象 `equals` 相等，则 `hashCode` 必须相等；`hashCode` 相等，`equals` 不一定相等（哈希冲突合法）。
- 只重写 equals 不重写 hashCode：两个"相等"对象 hash 值不同，在 HashMap/HashSet 中被散列到不同桶，出现"存进去查不到、Set 里去重失败"。
- hashCode 仅对散列容器有意义，HashMap 查找分两步：先靠 hashCode 定位桶，再靠 equals 精确匹配。
- 重写建议：字段与 equals 保持一致，直接用 `Objects.hash(a, b)` 生成。
- JDK 17 的 record 类型会自动生成符合约定的 equals/hashCode，可优先选用。

**详细解析**
以 HashSet.add 为例：先调用 `e.hashCode()` 经扰动与取模定位桶，桶内再用 `equals` 逐个比较。若 A、B 两个"业务相等"的对象 hashCode 不同，A 放入桶 3、B 定位到桶 7，则 `contains(A)` 在桶 3 中找不到 equals 相等的 B——去重与查找全部失效。等价地，HashMap 中以该对象作 key 时 get 返回 null。这说明"equals 相等 ⇒ hashCode 相等"是散列容器正确工作的前提，而非可选优化。反向不成立：hashCode 相等只意味着落桶相同，桶内 equals 允许不同（冲突），容器靠链表/红黑树处理。

易错点：重写 equals 使用了可变字段（如可修改的属性），对象放入 Set 后修改字段，再 remove 摘不掉——不可变字段才适合参与 equals/hashCode。

**高频追问**
- 为什么 String 重写 hashCode 还要缓存？→ String 不可变，首次计算后缓存在 `hash` 字段，后续直接返回，适配其高频做 HashMap key 的场景。
- 用 IDE 自动生成的 equals/hashCode 可靠吗？→ 可靠，注意勾选参与字段与 equals 一致；用 Lombok 的 @EqualsAndHashCode 同理。
- equals 返回 true 时 hashCode 一定相同吗？→ 按约定必须相同；违反约定代码不报编译错，但散列容器行为异常，属隐性 bug。

### Q3｜深拷贝与浅拷贝的区别及实现　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 浅拷贝：复制对象本身与基本类型字段，引用类型字段只复制引用，两个对象共享同一个引用目标。
- 深拷贝：递归复制引用链条上的所有对象，拷贝结果与原对象完全独立。
- Object.clone() 的默认行为是浅拷贝，需实现 Cloneable（空标记接口）并重写 clone。
- 深拷贝三种实现：逐层 clone、序列化/反序列化（JSON 或 Java 原生）、拷贝构造器/工厂方法。
- 工程实践推荐拷贝构造器：可控、类型安全；clone 与 Java 原生序列化均有设计缺陷。

**详细解析**
| 维度 | 浅拷贝 | 深拷贝 |
|------|--------|--------|
| 引用字段 | 共享同一对象 | 各自独立副本 |
| 实现成本 | clone 默认即得 | 需递归处理每层引用 |
| 风险 | 拷贝后一方修改影响另一方 | 循环引用、多态类型还原问题 |
| 适用 | 引用字段只读或不可变 | 引用字段可变且需隔离 |

浅拷贝隐患示例：Person 有 Address 引用字段，浅拷贝后修改副本的 `address.city`，原对象同步变化。深拷贝的序列化实现利用"序列化即完整图复制"的特性，但多态字段经 JSON 反序列化会丢失子类类型，循环引用会栈溢出，需按业务取舍。

**高频追问**
- 为什么 Effective Java 抵制 Cloneable？→ 它是无方法标记接口，clone 语义脆弱（final 字段不可靠、不变式易被破坏），建议拷贝构造器替代。
- Arrays.copyOf 是深拷贝还是浅拷贝？→ 对对象数组是浅拷贝（复制引用），对基本类型数组等效深拷贝。
- BeanUtils.copyProperties 属于哪类？→ 浅拷贝（逐字段引用赋值），且反射调用有性能与可维护性代价。

### Q4｜面向对象三大特性与开闭原则　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 封装：隐藏内部状态与实现细节，通过方法暴露契约，降低模块耦合。
- 继承：复用与扩展父类，表达 is-a 关系；工程上"组合优先于继承"。
- 多态：同一消息呈现不同行为，前提是继承/实现 + 方法重写 + 父类引用指向子类对象。
- 多态底层：invokevirtual 依据对象实际类型查虚方法表（vtable），运行期动态分派。
- 开闭原则：对扩展开放、对修改关闭，是 SOLID 的内核，靠抽象 + 多态落地（策略、模板方法等模式都是其实现）。

**详细解析**
多态分两类：静态分派（重载，编译期按引用类型与参数静态类型确定方法）与动态分派（重写，运行期按实际类型确定）。"编译看左、运行看右"概括了成员访问与方法的绑定规则——可访问的字段/方法由引用类型（左）决定，执行的具体行为由对象实际类型（右）决定，且字段访问不具备多态（子类同名字段隐藏父类字段）。开闭原则的典型落地：新增支付渠道不修改支付主流程，只新增 Strategy 实现并注册；这依赖主流程面向抽象接口编程。

**高频追问**
- 重载和重写分别体现哪种多态？→ 重载是编译期多态（静态分派）；重写是运行期多态（动态分派），日常说"多态"默认指后者。
- 为什么组合优于继承？→ 继承把子类与父类实现细节绑定（脆弱基类问题），组合只依赖接口契约，隔离变化。
- 多态在 JVM 层面如何实现？→ 类加载时为每个类建立方法表，子类重写方法覆盖表中父类槽位，invokevirtual 按槽位调用。

### Q5｜接口与抽象类的区别　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 抽象类表达 is-a 与"部分实现复用"，可含构造器、实例状态、具体方法；接口表达 can-do 的能力契约，无实例状态。
- 类单继承、接口多实现；接口字段隐含 public static final，方法隐含 public abstract（default/static/private 除外）。
- JDK 8 起接口支持 default 与 static 方法，JDK 9 起支持 private 方法，但"不能持有实例状态"的本质边界未变。
- 抽象类是模板与骨架的复用（AbstractList、AQS），接口是行为抽象与解耦契约（Comparable、List）。
- 设计顺序：先抽能力契约用接口；当多个实现出现公共状态与骨架逻辑，再引入抽象类承接。

**详细解析**
| 维度 | 接口 | 抽象类 |
|------|------|--------|
| 继承 | 多实现 | 单继承 |
| 实例状态 | 不允许（字段全是常量） | 允许成员变量 |
| 构造器 | 无 | 有（供子类链式调用） |
| 方法实现 | default/static/private（JDK 8/9+） | 任意 |
| 设计语义 | 能力契约、行为规范 | 模板复用、共性抽取 |
| 典型源码 | List、Comparable、AutoCloseable | AbstractList、AbstractMap |

易错点：接口 default 方法让"接口接近抽象类"，但接口无法保存 per-instance 状态，这是两者不可逾越的差异；一个类实现多个接口出现相同 default 方法时必须显式重写。

**高频追问**
- 两个接口有相同签名的 default 方法，实现类怎么办？→ 必须重写该方法，内部可用 `InterfaceA.super.method()` 显式选择实现。
- 接口为什么不能有构造器？→ 接口不能实例化、无实例状态，构造器无从生效。
- JDK 中接口 + 抽象类配合的经典案例？→ List 接口 + AbstractList 骨架：接口定契约，骨架类批量实现通用方法，自定义列表继承骨架即可省力。

### Q6｜final、static、this 关键字　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- final：修饰类不可继承（如 String）、方法不可重写、变量不可重新赋值；引用变量 final 只锁"指向"，不锁对象内容。
- static：成员属于类而非实例，静态方法无 this、不能直接访问实例成员；静态代码块随类加载执行一次。
- this：当前实例引用；`this(...)` 转调本类构造器必须位于首行；静态上下文中不可使用。
- final 变量与不可变对象是两件事：真正不可变还需类型本身不可变（如 final 引用指向 StringBuilder 仍可改内容）。
- static 方法被"重写"实际是隐藏（hiding）：按引用类型静态绑定，不参与多态。

**详细解析**
final 的深层语义：JMM 中 final 字段写与引用发布之间有禁止重排保证（safe publication），构造函数内初始化的 final 字段对其他线程可见时必已写入完成。static 的加载归属：静态变量随类存于方法区/元空间关联结构，生命周期等同类。this 的两个高频用法：区分成员与同名局部参数；构造器链式转调。易错点：`final List<String> list` 仍可 add/remove；匿名内部类/Lambda 捕获局部变量要求 effectively final，因为捕获的是值副本。

**高频追问**
- Lambda 中为什么要求局部变量 effectively final？→ Lambda 捕获的是值副本而非变量引用，若允许重新赋值会产生副本与原值不一致的歧义，编译器直接拒绝。
- static 方法能被重写吗？→ 不能，是隐藏：`Parent p = new Child(); p.staticMethod()` 调用 Parent 版本。
- private 方法能被重写吗？→ 不能，private 对子类不可见，子类同名方法是新方法，谈不上重写。

### Q7｜Java 是值传递还是引用传递　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- Java 只有值传递，不存在引用传递（引用传递指 C++ `&` 的别名语义，Java 没有）。
- 基本类型：传入的是值的副本，方法内修改不影响调用方。
- 引用类型：传入的是"引用的副本"（地址拷贝），方法内可通过副本修改对象内容，但不能改变调用方变量的指向。
- 经典证明是 swap 失败：方法内交换两个引用副本，调用方两个变量纹丝不动。
- 方法内 `param = new Object()` 只是让副本改指新对象，与原引用无关——这是最易混淆点。

**详细解析**
值传递的含义：实参的"值"被复制给形参。对基本类型，这个值就是数值本身；对引用类型，这个值是对象地址。因此副本与原引用指向同一对象——方法内 `param.setName("x")` 外部可见，`param = other` 外部不可见。判断口诀：改"对象的状态"生效，改"引用的指向"无效。想真正交换两个变量，只能通过返回值、包装容器（数组、AtomicReference、自定义 Holder）间接实现。

**高频追问**
- 为什么修改传入对象的字段外部能感知？→ 引用副本与原引用指向同一个堆对象，改状态是对同一对象的操作。
- String 参数"看起来传不进去修改"的原因？→ String 不可变，方法内任何"修改"都产生新对象并让副本改指，原引用不变。
- 如何让方法真正交换两个 int？→ 用返回值数组、成员变量/包装类，或重构为不依赖交换的写法。

**代码示例**
```java
static void swap(String x, String y) {  // x、y 是引用的副本
    String tmp = x; x = y; y = tmp;     // 仅交换副本的指向
}
public static void main(String[] args) {
    String a = "1", b = "2";
    swap(a, b);
    System.out.println(a + b);          // 12，未交换，证明无引用传递
}
```

### Q8｜包装类缓存机制与自动装箱陷阱　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 自动装箱编译为 `Integer.valueOf(i)`，拆箱编译为 `intValue()`，是编译期语法糖。
- 缓存范围：Byte/Short/Integer/Long 均缓存 -128~127，Character 缓存 0~127，Boolean 缓存 TRUE/FALSE；Float/Double 不缓存。
- Integer 缓存上限可通过 `-XX:AutoBoxCacheMax=<n>`（或系统属性 `java.lang.Integer.IntegerCache.high`）调整，下限固定 -128。
- 两大陷阱：缓存区间内 `==` 比较碰巧为 true 掩盖错误；拆箱遇到 null 直接 NPE。
- 三元表达式混用 Integer 与 int 会触发强制拆箱，是最隐蔽的 NPE 来源。

**详细解析**
IntegerCache 是 Integer 的静态内部类，类加载时预生成 -128~high 的 Integer 数组，valueOf 命中区间直接返回缓存对象。缓存的意义：小整数高频复用，避免重复分配。陷阱一（== 误用）：`Integer i1 = 100, i2 = 100; i1 == i2` 为 true，开发者误以为语法正确，129 起返回 false，故障在压测或生产数据放大时才暴露。陷阱二（拆箱 NPE）：`Integer x = null; int y = x;` 抛 NPE；`flag ? 1 : integerVal` 中两侧类型不统一，编译器将 Integer 侧拆箱，若为 null 同样 NPE。陷阱三（性能）：循环内大量 `Long sum += i` 反复装箱分配对象，应改用基本类型或引入局部基本变量。

**高频追问**
- 为什么 Double/Float 不设缓存？→ 浮点取值连续且无限，无法枚举缓存，命中率收益为负。
- 缓存区间内 == 为 true 是可靠特性吗？→ 不是，是缓存实现带来的巧合，语义上仍应使用 equals。
- 集合泛型为什么只能用包装类？→ 泛型擦除到 Object，基本类型不是对象，只能装箱承载（Valhalla 项目旨在解决此开销）。

## 二、String 与不可变类

### Q9｜String 为什么设计成不可变　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- String 被 final 修饰（不可继承），内部存储数组私有且不暴露任何修改方法，创建后内容不可变。
- 原因一：字符串常量池共享的前提——内容可变则一处修改处处受影响，共享模型崩溃。
- 原因二：hashCode 可安全缓存（String 将 hash 缓存在字段中），适配 HashMap key 高频使用的场景。
- 原因三：天然线程安全，跨线程共享无需同步开销。
- 原因四：安全性——类加载路径、文件路径、网络参数等若可被篡改会引发严重漏洞。

**详细解析**
不可变类的实现套路：类声明 final（防止子类破坏不变式）；字段 private final；不提供 setter；构造时对可变入参做防御性拷贝；需要"可变版本"时另建 StringBuilder。存储结构版本差异：JDK 9 之前内部是 `char[]`（UTF-16，每字符 2 字节）；JDK 9 起（JEP 254，Compact Strings）改为 `byte[]` + coder 标记编码，纯 Latin-1 字符串内存占用减半，包含中文等 BMP 外字符时仍按 UTF-16 编码。不可变带来的其他收益：字符串可自由共享引用、缓存友好、GC 可对常量做去重优化。

**高频追问**
- String 真的绝对不可变吗？→ 反射拿到私有 value 数组仍可改内容，但这属于破坏封装的非法手段，且 JDK 9+ 受模块系统限制需 --add-opens。
- 不可变对象有什么工程好处？→ 无并发同步成本、可缓存复用、可作 Map key 且 hashCode 稳定。
- 如何设计一个不可变类？→ final 类 + final 私有字段 + 无修改方法 + 构造时防御性拷贝，JDK 17 可直接用 record。

### Q10｜String、StringBuilder、StringBuffer 对比　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- String 不可变，任何"拼接/替换"都产生新对象，频繁操作产生大量中间对象。
- StringBuilder 可变、非线程安全、性能最优，单线程拼接首选（JDK 5 引入）。
- StringBuffer 可变、线程安全（方法级 synchronized），并发写安全但开销大于 StringBuilder。
- StringBuilder/StringBuffer 默认初始容量 16，扩容为 `2n + 2`，超出则按实际所需长度。
- 预估结果长度并传入构造参数，可避免多次数组复制。

**详细解析**
| 维度 | String | StringBuilder | StringBuffer |
|------|--------|---------------|--------------|
| 可变性 | 不可变 | 可变 | 可变 |
| 线程安全 | 天然安全 | 不安全 | 安全（synchronized） |
| 性能 | 拼接场景最差 | 最优 | 次之 |
| 引入版本 | JDK 1.0 | JDK 5 | JDK 1.0 |
| 适用场景 | 固定内容、常量、Map key | 单线程拼接 | 多线程共享拼接（罕见） |

三者都实现 CharSequence。实际选型几乎没有争议：单线程一律 StringBuilder；多线程共享一个"可变拼接器"的需求本身就不合理，通常应改用消息队列或外部同步。易错点：`sb.length()` 与容量是两回事；循环内 `new StringBuilder()` 在循环体内声明等于放弃复用。

**高频追问**
- StringBuffer 的锁能被 JVM 优化吗？→ synchronized 经锁升级后无竞争时开销很小，但语义上仍是同步方法，无需时应用 StringBuilder。
- 为什么单线程场景仍有人用 StringBuffer？→ 历史遗留代码，属应重构项，无技术理由。
- 拼接 N 个字符串预估容量怎么给？→ 累加各段长度传入构造器；给不准时给上限，一次扩容好过多次。

### Q11｜字符串常量池与 intern 方法　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 字符串常量池（StringTable）存放编译期确定的字符串字面量；JDK 7 起从永久代移入堆，JDK 8 起永久代被元空间取代（常量池仍在堆）。
- intern()：池中已有等值字符串则返回池中引用；JDK 7+ 池中不存在时把堆中该字符串的引用放入池；JDK 6 是复制一个副本进永久代。
- 由此产生经典差异：`new String("a") + new String("b")` 后 intern，JDK 7+ 返回原对象（== 为 true），JDK 6 返回永久代副本（== 为 false）。
- StringTable 是哈希表，容量可由 `-XX:StringTableSize` 调整（JDK 7u40+ 默认 60013，JDK 9+ 默认 65536）。
- 字面量拼接 `"a" + "b"` 是编译期常量折叠，直接进池；变量拼接运行期产生新堆对象，不会自动入池。

**详细解析**
常量池的三层结构：class 文件常量池（编译期符号引用）→ 运行时常量池（类加载后解析）→ 字符串常量池（StringTable，全局共享）。类加载解析阶段，字面量对应的 String 对象被创建并登记进 StringTable；此后代码中相同字面量直接复用池中引用（LDC 指令）。intern 的工程价值：大量重复的动态字符串（如枚举名、状态码）入池后全局共享一份引用，可显著降低内存；但泛滥 intern 会增加 StringTable 的哈希冲突与查找成本，且池中对象不再受 Young GC 快速回收，需权衡。JDK 8u20 起 G1 另有 `UseStringDeduplication` 字符串去重机制，与 intern 无关。

**代码示例**
```java
String s1 = new String("a") + new String("b"); // 堆上新对象，"a""b"入池，"ab"未入池
String s2 = s1.intern();
System.out.println(s1 == s2);                  // JDK 7+ true（池存堆引用）；JDK 6 false

String s3 = new String("ab");                  // "ab" 已在池中
System.out.println(s3 == s3.intern());         // false（intern 返回池中已有引用）
```

**高频追问**
- "abc" 字面量何时进入常量池？→ 类加载的解析阶段（LDC 前确保池中存在），而非代码执行到该行时。
- intern 会造成内存问题吗？→ JDK 7+ StringTable 在堆中受 GC 管理，本身不会泄漏，但过量动态字符串入池会拖慢查找并长期占堆。
- `String s = "a" + "b"` 与 `new String("ab")` 的区别？→ 前者编译期折叠直接引用池中 "ab"；后者运行时必新建一个堆对象。

### Q12｜字符串 "+" 拼接的底层实现　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 编译期常量折叠：两个常量字面量相加在编译期直接合并为单个常量。
- 变量拼接：JDK 8 及以前，编译器自动改写为 StringBuilder 的 append 链。
- JDK 9 起（JEP 280）改用 invokedynamic + StringConcatFactory，运行期由 JDK 决定最优拼接策略，字节码更精简。
- 循环内使用 `+` 是反模式：每轮循环都新建拼接器或产生新对象，复杂度退化为 O(n²)；应把 StringBuilder 提到循环外。
- StringBuilder 扩容 `2n + 2`，不够时直接按所需长度分配。

**详细解析**
两种机制对比：JDK 8 方案在字节码中显式 new StringBuilder 并逐段 append，策略被写死在字节码中；JDK 9 的 indify 方案只在字节码中留下一个 invokedynamic 调用点，链接时由 StringConcatFactory 的 makeConcatWithConstants 生成 MethodHandle，JDK 可以在不重编译业务代码的前提下更换内部策略（如直接数组复制、编码感知合并），性能普遍优于旧方案。注意两点：其一，拼接结果含 null 引用时按 "null" 字符串处理，而 `String.concat` 遇 null 直接 NPE；其二，`+=` 在循环中每次都是独立拼接语句，编译器无法跨轮复用 StringBuilder。

**高频追问**
- 为什么 JDK 9 改用 invokedynamic？→ 把拼接策略与字节码解耦，JDK 升级即可优化策略，且字节码体积更小。
- StringBuilder.append 内部怎么工作？→ 容量检查后 System.arraycopy 把新内容拷入内部数组（JDK 9+ 按编码 coder 处理）。
- `+` 和 concat 怎么选？→ 固定少量拼接用 `+`（可读性）；循环或海量拼接用 StringBuilder；concat 仅单次精确连接场景。

### Q13｜new String("a") 创建了几个对象　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 严谨答案是"1 或 2 个"：`new` 必定创建一个堆对象；字面量 "a" 若池中尚无，则类加载解析阶段还会在池中创建一个。
- 若 "a" 已在池中（同类或他类已用过该字面量），运行时只创建 1 个堆对象。
- 面试说"2 个对象"需要补全条件：仅当该字面量首次被该类加载解析时成立。
- 变体 `new String("a") + new String("b")`：池中至多 2 个字面量对象 + 堆上 2 个 String + 1 个拼接结果，合计至多 5 个。
- 考点本质是类加载解析时机、常量池与对象创建流程的综合理解，不是背固定数字。

**详细解析**
对象创建时序：源码中的字面量在 class 文件常量池以符号形式存在；类加载的解析阶段把字符串字面量落实为堆对象并登记到 StringTable；`new` 指令在运行时无条件分配新堆对象并调用构造器。验证手段：javap -v 反编译观察 LDC 与 new 指令；或 JVM 参数调试观察对象分配。延伸考点：`String s = "a"` 创建 0 或 1 个对象（仅池对象）；`String s = "a" + "b"` 编译期折叠后同样只涉及池对象。

**高频追问**
- 为什么这题答案不能简单说 2 个？→ 池对象创建发生在类加载阶段而非 new 执行时，若池中已存在则只有 1 个堆对象。
- 如何用字节码验证？→ javap -v 中每个字符串字面量对应一条 LDC；new String 对应 new + dup + ldc + invokespecial。
- 该写法有何工程警示？→ 无意义地 new String 制造冗余对象，代码规范通常直接使用字面量。

---

## 三、集合框架

### Q14｜HashMap 的底层结构（JDK 8+）　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- JDK 8+：数组 + 链表 + 红黑树；JDK 7：数组 + 链表（无树化，扩容头插）。
- 数组即 table，元素类型 Node<K,V>（JDK 7 为 Entry<K,V>），空桶为 null，懒初始化。
- 桶定位：`(n - 1) & hash`；默认容量 16，负载因子 0.75，超过阈值扩容翻倍。
- 链表长度达到 8 且数组容量 ≥ 64 时树化为红黑树（TreeNode）；扩容拆分后节点数 ≤ 6 退化回链表。
- 树化的意义：哈希碰撞极端恶化时，把最坏 O(n) 的查找降为 O(log n) 兜底。

**详细解析**
Node 含 hash、key、value、next 四个字段；TreeNode 继承自 LinkedHashMap.Entry（进而继承 HashMap.Node），保留 next 指针，使同一桶内"树结构"与"链序"并存，便于退化与遍历。红黑树节点内存约为链表节点两倍，且维护需要旋转，因此树化只作为碰撞兜底而非常态。与 JDK 7 的关键差异：引入红黑树、尾插法替代头插法、hash 扰动简化、扩容优化（不再重算 hash）。

**高频追问**
- 为什么树化还要求容量 ≥ 64？→ 小容量下碰撞频发多因数组太小，扩容即可稀释碰撞，树化收益低于扩容（MIN_TREEIFY_CAPACITY = 64）。
- TreeNode 与 Node 的关系？→ TreeNode extends LinkedHashMap.Entry extends HashMap.Node，既有树指针又有链表 next。
- 为什么用红黑树而不是 AVL？→ 红黑树插入删除最多三次旋转，综合读写更均衡，工程界（Linux 内核、TreeMap）普遍采用。

### Q15｜HashMap 的 put 流程　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 第一步：计算 `hash(key)`，高 16 位异或低 16 位做扰动（null key 固定 hash 为 0）。
- 第二步：table 为空则先 resize() 初始化（默认容量 16）。
- 第三步：`(n - 1) & hash` 定位桶；桶为空直接构造新节点放入。
- 第四步：桶非空——头节点 key 相同（hash 相等且 equals 或同为 null）则覆盖；红黑树走树插入；否则遍历链表尾插，过程中遇相同 key 覆盖，链长达 8 触发树化判断。
- 第五步：插入完成后 `++size > threshold` 则 resize 扩容（先插入、后扩容）。

**详细解析**
putVal 源码骨架可拆为"初始化 → 定位 → 三分支插入 → 计数扩容"四段。三分支细节：头节点命中直接 `e.value = value`；TreeNode 分支调用 putTreeVal（保持红黑树性质并可能在桶内拆链）；链表分支尾插并计数 binCount，当 `binCount >= TREEIFY_THRESHOLD - 1`（即插入前已有 7 个节点、将成第 8 个）时 treeifyBin——内部先检查容量不足 64 则改走 resize。返回值语义：put 返回被覆盖的旧值，无覆盖返回 null。并发下该流程无任何同步，多线程同时定位同一空桶会互相覆盖。

**高频追问**
- putIfAbsent 与 put 的区别？→ putIfAbsent 在 key 已存在时不覆盖并返回现值；put 总是覆盖并返回旧值。
- 树化发生在插入前还是插入后？→ 链表插入过程中达阈值即转树化，之后仍以树结构完成本次插入。
- 为什么先插入再扩容？→ 保证本次操作原子完成，扩容只影响后续定位；代价是扩容瞬间桶内元素可能超阈值。

### Q16｜HashMap 扩容机制与 JDK 8 的优化　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 负载因子默认 0.75（空间与碰撞概率的折中），阈值 threshold = 容量 × 负载因子。
- 元素数超过阈值触发 resize：容量翻倍（左移一位），上限 MAXIMUM_CAPACITY = 1 << 30。
- JDK 8 优化：扩容不重算 hash，用 `(hash & oldCap) == 0` 判断节点留在原位或迁移到"原下标 + oldCap"。
- JDK 7 头插法并发扩容可形成环形链表导致 get 死循环（CPU 100%）；JDK 8 改尾插消除成环，但并发写仍不安全。
- 扩容是全表 rehash，代价 O(n)；预估容量传入构造器（期望元素数 ÷ 0.75 后向上取 2 的幂）可避免多次扩容。

**详细解析**
`(hash & oldCap)` 判断的原理：oldCap 的二进制是单个 1（如 10000），该位与 hash 相与的结果恰好取决于 hash 在"新增的那一位"上是 0 还是 1——是 0 则新下标不变，是 1 则新下标 = 原下标 + oldCap。迁移时按此把每个桶拆成 loHead（低位链）与 hiHead（高位链）两条链，保持相对顺序（尾插保证），无需逐节点重算 hash。JDK 7 的环形成因：头插法在两线程同时 transfer 时，链表指针被颠倒，B 线程把已迁移节点再次头插造成 A→B→A 环。JDK 17 行为与 JDK 8 一致。

**高频追问**
- 为什么负载因子是 0.75？→ 泊松分布参数 λ = 0.5（平均每桶 0.5 个节点）时的经验值：再大碰撞概率陡增，再小空间浪费明显。
- 扩容后链表如何拆分？→ 每桶按 `(hash & oldCap)` 拆为低位、高位两条链，各自整体挂接，顺序保持。
- HashMap 能无限扩容吗？→ 容量达 1<<30 后不再翻倍，threshold 置为 Integer.MAX_VALUE，碰撞只能靠树化兜底。

### Q17｜为什么 HashMap 的容量必须是 2 的幂　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 取模优化：n 为 2 的幂时 `(n - 1) & hash` 等价于 `hash % n`，位运算远快于除法取模。
- 散列均匀：n - 1 的二进制低位全 1（如 15 = 1111），按位与可把 hash 低位完整映射到桶下标；非 2 幂则部分桶恒空、碰撞集中。
- 构造器通过 tableSizeFor 把任意 initialCapacity 向上取整为最近的 2 的幂（传 17 实际容量 32）。
- 容量在扩容时翻倍，始终维持 2 的幂不变式。
- 对比：Hashtable 初始容量 11、扩容 2n + 1，用的是普通取模。

**详细解析**
若容量非 2 的幂（如 10），`n - 1 = 1001`，与运算后第 2、3 位恒为 0，对应下标（如 2、5、6）的桶永远为空，散列质量崩坏。2 的幂让"与运算"同时承担取模与均匀映射两个职能，这是 JDK 8 下 `(n-1) & hash` 能替代 `%` 的根本原因。tableSizeFor 实现：先 `cap - 1`，连续五次无符号右移按位或，把最高位 1 以下全部置 1，再加 1，得到 ≥ cap 的最小 2 的幂；先减 1 是为了 cap 本身就是 2 的幂时不再翻倍。

**高频追问**
- 为什么不直接用 % 运算符？→ 取模编译为除法指令，CPU 周期远高于 AND；位运算还免除了符号处理。
- 传入 initialCapacity = 1000 会怎样？→ tableSizeFor 取整为 1024；若想存 1000 个元素不扩容，应传 1000/0.75 + 1 ≈ 1334（取整后 2048）。
- 2 的幂方案有什么代价？→ 扩容必须翻倍，容量增长颗粒度粗，内存利用率不如按需增长，属工程折中。

### Q18｜HashMap 的 hash 扰动函数　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- JDK 8 的扰动：`hash = h ^ (h >>> 16)`，即 hashCode 高 16 位异或低 16 位。
- 目的：桶定位只用低位，扰动让高位信息参与低位运算，减少"低位相同、高位不同"造成的碰撞。
- JDK 7 扰动更重（多次移位异或与与运算混合），JDK 8 简化为一次，实测分散度足够且更快。
- null key 的 hash 固定为 0，天然落在 table[0] 桶，因此 HashMap 最多存一个 null key。
- 扰动只影响桶定位，桶内 equals 匹配仍以 key.hashCode() 与 equals 判定。

**详细解析**
设容量 16，`(n - 1) & hash` 只保留 hash 的低 4 位，若 hashCode 质量差（低位雷同，如连续递增的 id），碰撞率会异常高。右移 16 位异或后，原高 16 位的信息被"注入"低 16 位，相当于免费提升了低位随机性。成本仅一条移位 + 一条异或。JDK 7 的扰动链（h ^= (h >>> 20) ^ (h >>> 12); h ^= h >>> 7 ^ h >>> 4）在泊松分布实测下并无显著增益，JDK 8 依源码注释"speed, utility, and quality"三者权衡取单次异或。

**高频追问**
- 为什么只异或一次而不是多次？→ 实测单次即可把碰撞压到泊松分布理想区间，更多次纯属浪费 CPU 周期。
- 扰动为什么不做成乘法散列？→ 简单异或已足够，乘法会引入更多延迟且收益边际递减。
- key 为 null 时如何定位？→ hash = 0，走常规 putVal 流程落在 table[0]，与 hashCode 为 0 的对象同桶共存。

### Q19｜树化阈值为什么是 8，退化阈值为什么是 6　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- TREEIFY_THRESHOLD = 8：单桶链长达到 8 且容量 ≥ 64 才树化。
- 依据泊松分布：负载因子 0.75 下（λ = 0.5），单桶链长达到 8 的概率约 0.00000006（约六千万分之一），树化是针对极端碰撞的罕见兜底。
- UNTREEIFY_THRESHOLD = 6：扩容拆分后子链节点数 ≤ 6 退化回链表。
- 8 与 6 之间留缓冲带：若两阈值相同，节点数在临界值附近反复增删会造成树化↔退化来回抖动，代价高昂。
- 树节点内存约为链表节点两倍，正常负载下绝大多数桶停留在链表形态。

**详细解析**
源码注释给出推演：理想散列下单桶节点数服从泊松分布（λ = 0.5），k = 8 的概率 6e-8，即树化在" hashCode 被恶意构造或 key 实现缺陷"时才触发。为什么链表到 8 就值得树化：O(n) 查找在 n 增大时退化严重，红黑树 O(log n) 保证上界。退化发生在 resize 拆分（红黑树拆成子树后节点少则 untreeify）与 remove 之后。另需注意树化双条件缺一不可：容量 < 64 时 treeifyBin 直接 resize，不建树。

**高频追问**
- 为什么不是链长到 8 概率最低的 7？→ 8 与 6 双阈值是为防抖动；8 本身兼顾"泊松尾部概率足够小"与"退化为链表的合理长度"。
- 恶意构造 hashCode 会怎样？→ 攻击者让大量 key 落同一桶，JDK 8 前可造成 O(n) 查找的 DoS；树化把上界压到 O(log n) 缓解。
- 树化后原链表结构还在吗？→ 在，TreeNode 保留 next 指针维持链序，树只是叠加的检索结构，退化时直接复用。

### Q20｜HashMap 线程不安全的表现　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 并发 put 丢失：两个线程同时定位到同一空桶，后写覆盖先写，数据静默丢失。
- JDK 7 并发扩容头插法可形成环形链表，后续 get 触发死循环、CPU 100%（经典线上事故）。
- JDK 8 改尾插消除成环，但覆盖丢失、size 不准、扩容期间读到中间态等问题依旧存在。
- 迭代期间其他线程（或本线程）结构性修改集合，抛 ConcurrentModificationException（fail-fast）。
- 替代方案：并发场景首选 ConcurrentHashMap；Collections.synchronizedMap 全局单锁吞吐差；Hashtable 已淘汰。

**详细解析**
不安全的根源是"无同步的多步操作"：put 包含定位、比较、插入多步，线程间穿插即产生丢失更新；resize 与读并发时，读者可能访问已迁移或半迁移的桶结构。JDK 7 环形链表成因：transfer 中头插 `e.next = newTable[i]`，两线程交替执行后链表指针成环。JDK 8 尾插保持插入顺序，成环消失，但"检查-再行动"竞态未消除。因此"JDK 8 修复了线程安全问题"的说法是错误的，只修复了死循环这一症状。唯一正解是并发容器或外部同步。

**高频追问**
- JDK 8 的 HashMap 死循环还存在吗？→ 成环问题消失，但数据覆盖等线程不安全仍在，不能并发写。
- 为什么不推荐 Collections.synchronizedMap？→ 所有方法竞争同一把互斥锁，读读也互斥，高并发吞吐急剧下降。
- 线程安全 Map 如何选型？→ 高并发通用选 ConcurrentHashMap；需排序用 ConcurrentSkipListMap；读极多写极少的小表也可考虑写时复制方案。

### Q21｜ConcurrentHashMap 在 JDK 7 与 JDK 8 中的实现演进　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- JDK 7：Segment 分段锁，Segment 继承 ReentrantLock，默认并发度 16（可构造指定），锁粒度是"段"，段内才是 HashEntry 数组 + 链表。
- JDK 8：放弃分段锁，改为 Node 数组 + CAS + synchronized，锁粒度细化到单个桶的头节点，结构与 HashMap 同源（链表 + 红黑树）。
- 写路径：桶空时 CAS 放置头节点；桶非空时 synchronized 锁住头节点再做链表尾插或树插入。
- get 全程无锁：Node.val 与 next 声明为 volatile，volatile 读保证可见性；扩容期间通过 ForwardingNode 转发到 nextTable。
- 并发扩容：多线程通过 transferIndex 领取迁移区间协助搬迁（helpTransfer），扩容吞吐远优于 JDK 7。

**详细解析**
演进动因：分段锁并发度固定（默认 16，超过 16 线程写必然排队），且 Segment、HashEntry 两层结构内存开销大。JDK 8 把锁压到桶级：并发度 = 数组长度，随扩容自动提升；synchronized 依赖 JVM 锁升级优化（无竞争时轻量锁），配合桶头节点竞争概率低的现实，整体优于显式 ReentrantLock，还节省了每段一个锁对象的内存。读一致性：volatile 读保证不读到半初始化节点；`get` 中若读到 ForwardingNode 说明该桶已迁移，转去 nextTable 读取。size 统计采用 baseCount + CounterCell[] 的分段计数（LongAdder 思路），见下一题。

**高频追问**
- 为什么 JDK 8 用 synchronized 而不是 ReentrantLock？→ 锁粒度已细化到单桶、竞争概率低，synchronized 经优化开销可接受，且免去每节点额外 AQS 开销与解锁编码负担。
- 扩容期间读与写分别如何处理？→ 读经 ForwardingNode 转发 nextTable；写遇到 ForwardingNode 先 helpTransfer 再重试放置。
- JDK 7 的并发度能动态提高吗？→ 不能，Segment 数构造后固定，这是其结构性缺陷，也是 JDK 8 重构的主要动因之一。

### Q22｜ConcurrentHashMap 的 size 是如何统计的　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- JDK 8 采用与 LongAdder 同思路的分段计数：baseCount + CounterCell[] 数组。
- 写入时（addCount）先 CAS 更新 baseCount；CAS 失败说明有竞争，落到随机选取的 CounterCell 上累加。
- size() 返回 sumCount：baseCount 加上所有 CounterCell 之和。
- size 是统计瞬间的估计值（弱一致快照），调用后仍可能有并发修改；mappingCount() 返回 long 防溢出。
- 需要精确原子计数时不能依赖 size()，应自行同步或改用其他并发结构。

**详细解析**
JDK 7 的方案：遍历各 Segment 的 count 求和，先无锁尝试两次，结果不一致再对全部 Segment 加锁重统计。JDK 8 把"计数热点"与"数据写入"解耦：低竞争时单变量 baseCount 的 CAS 成本最低；高竞争时 CounterCell 把写压力摊到 CPU 缓存行级别的多个单元上，避免 CAS 自旋风暴。这与 LongAdder 的设计（AtomicLong → LongAdder）完全同构，是"空间换时间 + 分散热点"的教科书案例。由于求和过程各单元仍在变化，sumCount 只能保证"某个历史时刻之后的近似值"。

**高频追问**
- 为什么不直接用 volatile int + CAS？→ 高并发下所有线程争抢同一变量，CAS 失败重试的空转严重，吞吐崩塌。
- LongAdder 为什么比 AtomicLong 快？→ 分段累加消除单点竞争，代价是 sum 非精确瞬时值——读少写多场景完胜，读多场景优势缩小。
- ConcurrentHashMap 里 CounterCell 何时创建？→ 首次 CAS baseCount 失败时懒创建并扩容为 2 的幂数组，最多扩到接近 CPU 核数。

### Q23｜ArrayList 的扩容机制　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 懒初始化：无参构造只创建空数组（JDK 8+），首次 add 时才扩到默认容量 10。
- grow() 核心公式：`newCapacity = oldCapacity + (oldCapacity >> 1)`，即 1.5 倍增长。
- 1.5 倍仍小于所需最小容量（minCapacity）时，直接取 minCapacity；上限为 `Integer.MAX_VALUE - 8`（部分 JVM 预留对象头字）。
- 扩容通过 Arrays.copyOf 完成（底层 System.arraycopy），整组复制，代价 O(n)。
- 已知规模的场景应在构造时指定初始容量或调用 ensureCapacity，避免反复复制。

**详细解析**
1.5 倍的选择：增长过慢则扩容频繁（整体摊还成本上升），过快则内存浪费明显；`oldCapacity >> 1` 一条移位指令即可完成，且 1.5 倍让容量序列 10→15→22→33……有足够缓冲。与 HashMap 的 2 倍不同，ArrayList 无"2 的幂"约束，可自由选择增长率。add(int, E) 指定位置插入还需 `System.arraycopy` 后移元素，复杂度 O(n)。扩容触点：ensureCapacityInternal → ensureExplicitCapacity → grow，modCount 同步自增，迭代器据此做 fail-fast 校验。

**高频追问**
- 默认容量 10 是什么时候分配的？→ 首次 add 时 grow 分配；构造器阶段不分配（懒加载省内存）。
- 为什么是 1.5 倍而不是 2 倍？→ 1.5 倍在扩容频率与内存浪费之间更均衡，且无 2 的幂约束；HashMap 因位取模必须 2 倍。
- ArrayList 最大能装多少元素？→ 数组长度上限 Integer.MAX_VALUE - 8，超出抛 OutOfMemoryError（Requested array size exceeds VM limit）。

### Q24｜ArrayList 与 LinkedList 的对比　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- ArrayList 基于动态数组：随机访问 O(1)，尾部添加均摊 O(1)，中间插删 O(n)（元素整体移动）。
- LinkedList 基于双向链表：头尾插删 O(1)，随机访问 O(n)，每个节点额外 prev/next 两个引用。
- ArrayList 内存连续，CPU 缓存命中率与预取友好；链表节点散落堆中，指针跳转缓存 miss 频繁。
- 工程结论：绝大多数场景 ArrayList 全维度占优，"LinkedList 插入快"只在特定前提下成立（见下一题）。
- 需要双端队列语义时选 ArrayDeque，而非 LinkedList（更快、内存更省）。

**详细解析**
| 维度 | ArrayList | LinkedList |
|------|-----------|------------|
| 底层结构 | Object[] 动态数组 | 双向链表 Node |
| 随机访问 get(i) | O(1) | O(n)（从近端二分遍历） |
| 尾部插入 | 均摊 O(1)（偶发扩容复制） | O(1)（每次新分配节点） |
| 头部插入 | O(n)（整体后移） | O(1) |
| 指定位置插入 | 定位 O(1) + 移动 O(n) | 定位 O(n) + 挂链 O(1) |
| 内存 | 连续、紧凑 | 节点开销大、不连续 |
| 缓存友好 | 高 | 低 |

易错点：把"理论 O(1) 插入"当成 LinkedList 的普适优势；实际中定位成本与缓存效应常使 ArrayList 更快。LinkedList 同时实现 List 与 Deque，但其队列/栈角色已被 ArrayDeque 更好覆盖。

**高频追问**
- LinkedList 是单向还是双向链表？→ 双向（Node 含 item/next/prev），头尾操作均为 O(1)。
- RandomAccess 标记接口的作用？→ 标记支持高效随机访问，Collections 的二分查找等工具按它选择算法路径。
- 什么场景才真正考虑 LinkedList？→ 频繁在头部增删且同时需要 List 语义的边缘场景；一般用 ArrayDeque 替代。

### Q25｜LinkedList 的插入真的比 ArrayList 快吗　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- "链表插入 O(1)"的前提是已经拿到目标位置的节点引用；按索引插入必须先 O(n) 遍历定位。
- 尾部插入：ArrayList 均摊 O(1)（偶发扩容），LinkedList O(1) 但每插一个分配一个节点，实测并不占优。
- 中间插入：ArrayList 定位 O(1) + 移动 O(n)；LinkedList 定位 O(n) + 挂链 O(1)，复杂度同级，而数组的连续内存实际更快。
- 真正的优势区仅是头部插入/删除：ArrayList O(n) 整体移动 vs LinkedList O(1)。
- 基准测试结论：常规使用模式（尾插、随机插、遍历）ArrayList 几乎全面更快，选型勿迷信教科书结论。

**详细解析**
性能差异的深层原因在微架构层面：数组元素的地址可由首地址 + 下标 × 步长直接计算，且连续内存与 CPU 缓存行、硬件预取高度配合；链表每次访问节点都需解引用 next/prev 指针，节点内存不连续导致缓存命中率低。大 O 复杂度相同甚至占优的算法，常数因子与缓存效应可能造成数倍实测差距。因此面试回答应分三层：承认头部场景 LinkedList 确实占优；指出按索引插入需先定位、复杂度并不占优；给出"默认 ArrayList"的工程结论。

**高频追问**
- 头部连续插入 1 万个元素谁快？→ LinkedList 明显更快，ArrayList 每次头部插入要移动全部既有元素。
- 为什么复杂度相同实测差距还很大？→ 大 O 忽略常数与访存模式，缓存 miss 的代价往往是指令执行成本的数十倍。
- 如果必须频繁头插又要 List 语义怎么办？→ 逆序构建后一次性反转，或改用 ArrayDeque 再转换，避免逐个头插。

### Q26｜CopyOnWriteArrayList 的原理与适用场景　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 写时复制：写操作持 ReentrantLock，复制出新数组完成修改后，再把 volatile 的 array 引用替换为新数组。
- 读操作完全无锁，直接读取当前 array 快照；读写互不阻塞。
- 适用：读极多、写极少、列表规模小——监听器列表、配置快照、黑白名单等。
- 代价：写时内存翻倍（短时间内新旧两份数组共存）、单次写 O(n)、读到的可能是写入前的旧数据（弱一致性）。
- 迭代器基于创建时的数组快照，不支持 add/remove/set（抛 UnsupportedOperationException），因此不会抛 ConcurrentModificationException。

**详细解析**
一致性模型：写者修改副本数组，替换引用瞬间对读者原子可见（volatile 写 + 引用替换），读者始终看到某个完整版本——要么旧版要么新版，绝不出现中间态。这正是"快照语义"。弱一致的含义：读者 A 拿到旧数组后，写者替换了新数组，A 的后续读取仍在旧数组上进行。不适合的原因清单：写频繁时每次复制整组元素，CPU 与 GC 压力剧增；列表大时复制成本与内存峰值不可控。与 ConcurrentHashMap 的差异：COWList 牺牲写性能换取读的绝对无锁，Map 场景因写粒度是单桶无法照搬全量复制。

**高频追问**
- 为什么读可以不加锁？→ array 引用 volatile，且数组内容发布后不再修改，读到的快照天然一致。
- 写写并发如何保证安全？→ 同一把 ReentrantLock 串行化所有写操作，复制与替换都在锁内完成。
- 为什么迭代器不支持修改？→ 快照已脱离原集合，修改快照无意义且易误导调用方，直接拒绝修改是明确的设计取舍。

### Q27｜fail-fast 与 fail-safe 机制　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- fail-fast：迭代时校验 `modCount != expectedModCount`，不一致立即抛 ConcurrentModificationException。
- 属于 ArrayList、HashMap 等非线程安全集合的"尽力而为"检测，目的是尽早暴露并发或结构性修改 bug，不是线程安全承诺。
- fail-safe：在副本或并发容器上迭代，不抛异常，但不保证看到最新数据（CopyOnWriteArrayList 快照迭代器、ConcurrentHashMap 弱一致迭代器）。
- 单线程内迭代中调用集合自身的 add/remove 同样触发 fail-fast，并非多线程专属。
- modCount 记录结构性修改（增删、扩容），set 覆盖元素不算结构修改、不触发异常。

**详细解析**
fail-fast 的实现：迭代器创建时把集合的 modCount 拷贝为 expectedModCount，每次 next/nextNode 前比对。设计哲学是"快速失败优于带病运行"：与其在损坏的结构上返回错误结果，不如立即报错。文档明确其不保证可靠（modCount 非 volatile、校验时机有限），不可作为程序正确性依据。fail-safe 的两种实现路线：快照路线（COWList 迭代旧数组）与弱一致路线（CHM 迭代器允许并发修改，能看到创建时刻之后的部分更新）。工程启示：并发环境中的遍历要么复制快照，要么使用并发容器迭代器并接受弱一致。

**高频追问**
- modCount 为什么不声明为 volatile？→ fail-fast 只是尽力检测机制，规范层面不承诺线程安全，加 volatile 也无法实现完整的并发校验。
- 单线程 foreach 里 remove 为什么必抛异常？→ 集合自身 remove 只改 modCount，迭代器的 expectedModCount 未同步，下一次 next 校验失败。
- fail-safe 迭代器有什么共性代价？→ 要么多占一份内存（快照），要么数据不是最新（弱一致），两者都是用一致性换安全性。

### Q28｜迭代中删除元素的正确姿势　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 遍历中删除必须用 `iterator.remove()`：它删除 lastRet 指向的元素并同步 expectedModCount。
- foreach 中调用 `list.remove(i)` 必抛 ConcurrentModificationException（foreach 底层就是迭代器）。
- 仅删一个元素：`iterator.next()` 之后立刻 `iterator.remove()`；remove 前必须先 next，否则抛 IllegalStateException。
- 批量条件删除首选 `list.removeIf(predicate)`（JDK 8），内部有针对 ArrayList 的批量删除优化路径。
- for-i 倒序删除可行但易错；正序删除需游标补偿（i--），不推荐手写。

**详细解析**
CME 的触发链条：`list.remove(i)` 令 modCount 自增，而当前迭代器的 expectedModCount 停留在创建时刻，下一次 next() 的校验 `checkForComodification` 失败即抛异常。`iterator.remove()` 的实现：调用 ArrayList.this.remove(lastRet) 后执行 `expectedModCount = modCount`，重新对齐计数，因此合法。removeIf 的 ArrayList 专用实现：先用 BitSet 标记待删下标，再一次性移动元素收缩数组，全程不经过迭代器校验路径，性能 O(n) 且无逐次移动的浪费。ConcurrentHashMap 等并发容器迭代安全，但语义删除仍建议用其原子方法（如 `map.remove(k, v)`）。

**高频追问**
- iterator.remove 与 list.remove 的本质区别？→ 前者同步 expectedModCount 并维护游标状态，后者只改集合自身计数，破坏迭代器契约。
- removeIf 为什么不会触发 fail-fast？→ 它不走 Iterator 协议，而是集合内部批量结构修改，结束后 modCount 统一自增一次。
- 迭代中 add 可以吗？→ 普通 Iterator 不支持 add；ListIterator 提供 add/set 且会同步计数。

### Q29｜Arrays.asList 的陷阱　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 返回的是 `java.util.Arrays$ArrayList`（Arrays 的私有内部类），不是 `java.util.ArrayList`。
- 定长视图：add/remove/clear 等结构修改抛 UnsupportedOperationException；set 替换元素可用，但会反映到底层数组。
- 视图语义：列表元素与原数组共享，改数组列表变、改列表数组变。
- 传基本类型数组会被整体当成一个元素：`Arrays.asList(intArr)` 得到 `List<int[]>` 且 size = 1。
- 需要独立可变列表：`new ArrayList<>(Arrays.asList(arr))`；需要不可变集合（JDK 9+）：`List.of(...)`。

**详细解析**
固定长度的根源：Arrays$ArrayList 继承 AbstractList 且未重写 add/remove，AbstractList 的默认实现直接抛 UnsupportedOperationException；它只重写了 set（写穿底层数组）与 size/get。基本类型陷阱的根源：可变参数 `asList(T... a)` 要求 T 为引用类型，int[] 无法拆为 Integer[]，只能作为单个数组对象装入。JDK 9 的 List.of 与 Arrays.asList 的差异：List.of 完全不可变（连 set 都拒绝）、拒绝 null 元素、持有独立副本。三者选型：只读常量 → List.of；临时转集合再加工 → new ArrayList<>(...)；明确要写穿原数组 → Arrays.asList。

**高频追问**
- 为什么 set 不抛异常而 add 抛？→ 内部类重写了 set 直接改写底层数组；add/remove 是定长语义不允许的结构修改。
- 如何规避基本类型数组陷阱？→ 先转包装数组（IntStream.of(arr).boxed() 等）或使用流处理。
- 传入 null 数组会怎样？→ 方法签名先 NPE；单个 null 元素（Arrays.asList((Object) null)）会生成 size=1 含 null 的列表，与 List.of 拒绝 null 不同。

### Q30｜HashSet 是如何去重的　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- HashSet 内部持有一个 HashMap（`E → 静态 PRESENT 占位对象`），add(e) 即 `map.put(e, PRESENT)`。
- 去重分两步：先 hashCode 经扰动定位桶，再在桶内用 equals 精确比较，两者都"相等"才判定重复。
- 因此自定义对象入 Set 必须同时重写 hashCode 与 equals，缺一不可。
- LinkedHashSet 在 HashMap 之上维护双向链表保留插入顺序；TreeSet 基于红黑树，按比较器去重并排序。
- TreeSet 的重复判定只依赖 compareTo 返回 0，与 equals/hashCode 解耦，是易混淆点。

**详细解析**
PRESENT 是 `private static final Object PRESENT = new Object()`，全局共享一份占位，避免每个元素都分配无意义的 value。去重链条的失效模式：只重写 equals 不重写 hashCode → 两个"相等"对象散列到不同桶，Set 出现重复；只重写 hashCode 不重写 equals → 同桶但 equals 不等，依然重复。TreeSet 的特殊之处：判断重复用 `compare(e1, e2) == 0`，若 compareTo 与 equals 语义不一致（如 compareTo 仅按 id、equals 比全部字段），会出现"Set 认为重复、equals 认为不等"的反直觉行为。

**高频追问**
- 只重写 equals 不重写 hashCode 的后果？→ HashMap/HashSet 查找与去重失效，属高频线上 bug。
- HashSet 有序吗？→ HashSet 无序（哈希散列）；LinkedHashSet 保插入序；TreeSet 保比较序。
- PRESENT 为什么是 static final？→ 全局唯一占位对象，所有 HashSet 实例共享，零额外内存。

### Q31｜TreeMap 与红黑树　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- TreeMap 基于红黑树实现 NavigableMap，key 按自然顺序（Comparable）或构造器传入的 Comparator 排序。
- put/get/remove/containsKey 均为 O(log n)；提供 firstKey、ceilingKey、floorKey、headMap、subMap 等范围导航 API。
- 红黑树五性质：节点非红即黑；根为黑；红节点的子必为黑；任一节点到其叶子路径的黑高相同；由此最长路径不超过最短路径两倍。
- 与 AVL 的取舍：AVL 更严格平衡、查找略快；红黑树插入删除至多三次旋转、维护成本低，综合读写更均衡。
- 自然排序下不允许 null key（比较即 NPE），null value 允许；key 不可比较时 put 抛 ClassCastException。

**详细解析**
红黑树的平衡策略：不追求 AVL 那样的严格平衡（左右子树高差 ≤ 1），只保证"最长路径 ≤ 2 × 最短路径"，通过插入/删除时变色与旋转（插入至多两次旋转，删除至多三次）维持性质。工程界（Linux 内核 epool、Java HashMap 树化、TreeMap）偏爱红黑树，因为修改操作远比"极致查找"常见，维护成本主导选择。TreeMap 的典型用途：需要按 key 有序遍历、范围查询（如按时间区间取数据）、带权重的调度结构。对比 ConcurrentHashMap 家族的有序版本是 ConcurrentSkipListMap（跳表），并非红黑树——跳表更易实现无锁化。

**高频追问**
- 红黑树为什么选择近似平衡而非完全平衡？→ 完全平衡的维护（AVL）旋转与高度更新代价高，红黑树以小幅查找代价换取大幅修改收益。
- TreeMap 和 ConcurrentSkipListMap 怎么选？→ 单线程有序用 TreeMap；并发有序用 ConcurrentSkipListMap（跳表支持无锁读、弱一致迭代）。
- null key 为什么被拒绝？→ 排序需要调用 comparator.compare，null 直接 NPE，与其设计相悖。

### Q32｜LinkedHashMap 与 LRU 缓存的实现　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- LinkedHashMap 继承 HashMap，节点额外维护 before/after 指针，把全部节点串成双向链表。
- 链表顺序由 accessOrder 控制：false 为插入序（默认），true 为访问序（get/put 命中后节点移至链尾）。
- 重写 `removeEldestEntry(Map.Entry eldest)` 返回 true 即可淘汰链头最老元素，十余行代码实现 LRU。
- 迭代性能优于 HashMap：沿双向链表顺序访问，只与 size 相关，不必遍历空桶。
- 生产环境建议使用 Caffeine 等成熟缓存（含 LFU、过期、并发优化），手写 LRU 主要用于展示原理。

**详细解析**
访问序实现要点：构造 `super(16, 0.75f, true)` 开启 accessOrder；get 后调用 afterNodeAccess 把节点摘下挂到链尾，链头即"最久未访问"；afterNodeInsertion 在 put 后询问 removeEldestEntry 决定是否删除链头。容量控制：缓存上限与 HashMap 容量是两回事，需自行在 removeEldestEntry 中比较 `size() > maxEntries`。复杂度：get/put/remove 均为 O(1)（继承 HashMap 定位 + O(1) 链表摘挂）。易错点：get 也会触发淘汰（访问序下 get 使链头变化），删除操作要重写；线程不安全，并发场景需包一层锁或改用 Caffeine。

**代码示例**
```java
class LruCache<K, V> extends LinkedHashMap<K, V> {
    private final int maxEntries;

    LruCache(int maxEntries) {
        super(16, 0.75f, true);              // accessOrder = true，访问序
        this.maxEntries = maxEntries;
    }

    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > maxEntries;          // 超容量时淘汰链头（最久未访问）
    }
}
```

**高频追问**
- accessOrder 参数的具体含义？→ false 按插入顺序迭代；true 按访问顺序迭代，get 与 put 都会把节点移到链表尾部。
- 为什么 HashMap 迭代要扫 table 而 LinkedHashMap 不用？→ 后者直接沿双向链表从头到尾走，跳过所有空桶，与容量无关。
- 手写 LRU 与工业级缓存的差距？→ 缺少并发控制、过期策略、命中率统计与 frequency 信息（Caffeine 的 W-TinyLFU）。

### Q33｜Collections.emptyList 的注意点　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- emptyList 返回全局共享的单例不可变空列表，add/remove/set 全部抛 UnsupportedOperationException。
- 相比 new ArrayList<>() 零对象分配，适合表达"无结果"的返回值与默认参数。
- JDK 9+ 推荐等价写法 List.of()（同理 emptyMap/emptySet 对应 Map.of()/Set.of()）。
- 最大陷阱：调用方把它当普通列表继续填充，运行时抛异常；接口契约需明确返回列表的"可变性预期"。
- 工程规范：返回空集合而非 null，调用方免判空、语义更清晰。

**详细解析**
emptyList 是泛型友好的单例：`public static final <T> List<T> emptyList()` 借助泛型推断让同一实例适配任意类型参数（EMPTY_LIST 旧式常量保留兼容）。不可变性保证其可安全共享，无并发风险。与 `new ArrayList<>(0)` 的差异：前者全局唯一、零分配；后者每次分配含数组的对象，但可变。与 `Arrays.asList()` 的差异：后者返回 Arrays 内部类实例、同样不可变但非同一单例。设计意图上，emptyList 表达"这个方法此刻没有结果但结果类型是列表"，而不是"给你一个可扩展的空容器"。

**高频追问**
- 单例被多处持有会互相影响吗？→ 不会，不可变对象无状态可被破坏，这正是单例 + 不可变组合的安全前提。
- emptyList() 与 new ArrayList<>() 的选型原则？→ 只读空值场景用 emptyList/List.of()；后续要添加元素必须用可变集合。
- 返回 null 还是空集合？→ 空集合。null 迫使调用方判空且易触发 NPE，空集合天然支持遍历与 size。

---

## 四、异常体系

### Q34｜Error 与 Exception 的区别　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 二者都继承 Throwable，是 Java 异常体系仅有的两个直接子类。
- Error：JVM 级严重错误，程序不应捕获处理——OutOfMemoryError、StackOverflowError、NoClassDefFoundError。
- Exception：程序可预感、可捕获、可恢复的异常情形，是业务异常处理的聚焦对象。
- Exception 分支再分：checked（编译期强制处理）与 unchecked（RuntimeException 及其子类）。
- 捕获 Error 通常无意义：OOM 后堆状态已不可信，正确做法是排查泄漏、调整参数、快速失败。

**详细解析**
Throwable 顶层的公共能力：message、cause（异常链）、getStackTrace。Error 的典型来源：堆耗尽（OOM 各变种：Java heap space、GC overhead limit exceeded、Metaspace）、栈耗尽（StackOverflowError）、类加载失败（NoClassDefFoundError、ExceptionInInitializerError）。工程规则：框架只在"最外层兜底"（如线程池、全局异常处理器）记录 Throwable，业务代码 catch Error 属于掩盖故障。高频混淆对：NoClassDefFoundError 是 Error（类在编译期存在、运行期缺失或静态初始化失败后不可用），ClassNotFoundException 是 checked Exception（反射/动态加载按名字找不到类）。

**高频追问**
- StackOverflowError 何时出现、怎么办？→ 无出口递归或调用过深；改递归为迭代、修正终止条件、必要时调 -Xss。
- 能 catch Throwable 吗？→ 语法允许；仅建议在框架兜底层使用，并避免吞掉 OOM 后继续运行。
- 异常链（cause）的作用？→ 保留根因：捕获低层异常包装成业务异常重新抛出时，把原始异常作为 cause 传入，排查时不断链。

### Q35｜checked 异常与 unchecked 异常　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- checked：Exception 中非 RuntimeException 的子类，编译期强制 try-catch 或 throws 声明——IOException、SQLException。
- unchecked：RuntimeException 及其子类与 Error，编译器不强制——NPE、IndexOutOfBoundsException、IllegalArgumentException。
- 设计哲学：可预期、可恢复的外部故障用 checked（强制调用方面对）；编程缺陷用 unchecked（修代码而不是 catch）。
- checked 的现实代价：污染方法签名、lambda 不友好、层层包装，主流框架（Spring）已全面转向 unchecked。
- 工程规范：业务异常继承 RuntimeException 携带错误码，用全局异常处理器统一转换响应。

**详细解析**
checked 的本意是"把可恢复故障纳入类型系统"，典型如文件不存在可以让用户重选。但过度使用导致 throws SQLException 泄露实现细节、破坏接口抽象。unchecked 的本意是"这是 bug，catch 了也修不好"。Spring 的 DataAccessException 体系是教科书式实践：把各类底层 checked 异常统一翻译成 unchecked 异常层次，上层代码既不必层层 try-catch，又能按异常类型精准处理。易错点：catch 后既不记日志也不重抛的"异常吞噬"，故障被静默掩盖；catch 块里吞掉 InterruptedException 会破坏线程中断协作机制。

**高频追问**
- 接口方法 throws 太宽有什么问题？→ 调用方无法针对性处理，且接口被实现细节绑架，重构困难。
- 自定义异常选 checked 还是 unchecked？→ 默认 unchecked；仅当调用方"大概率能恢复"且漏处理会造成资损时才考虑 checked。
- 为什么 catch InterruptedException 后要恢复中断标志？→ catch 掉中断等于吞掉取消信号，标准做法是 `Thread.currentThread().interrupt()` 重置后再退出或重抛。

### Q36｜try-with-resources　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- JDK 7 引入：try 后括号内声明的资源（实现 AutoCloseable）在块结束时自动调用 close，无需手写 finally。
- 多资源按声明的相反顺序关闭；close 抛出的异常作为 suppressed exception 附加在主异常上，主异常不丢失。
- 编译器等价展开为 try-finally + 异常抑制逻辑，比手写 finally 更简洁且语义更正确。
- JDK 9 增强：try 括号内可直接使用 effectively final 的变量引用，不必在括号里重新声明。
- JDK 内置 IO/流/连接资源全部支持；自定义资源实现 AutoCloseable 即可接入。

**详细解析**
手写 finally 的两个经典缺陷：其一，close 再抛异常会"顶掉"try 块中的主异常，根因被掩盖；其二，多个资源需要嵌套 try-finally，代码冗长。try-with-resources 生成的字节码通过 Throwable.addSuppressed 保留所有异常：主异常由最终抛出方决定，close 异常挂入 suppressed 数组，可经 getSuppressed() 检查。Closeable 与 AutoCloseable 的关系：Closeable 继承 AutoCloseable，close 只声明 IOException；AutoCloseable.close 可抛 Exception，适用面更广。典型资源顺序：先开连接后开流，关闭时反序（后开先关），符合栈式生命周期。

**高频追问**
- 与 try-finally 相比的核心优势？→ 代码简洁 + 异常抑制：finally 中 close 抛异常会掩盖主异常，TWR 不会。
- 两个资源都抛异常怎么处理？→ 先发生的是主异常，后发生的（通常是 close 阶段）进入 suppressed，主次分明。
- 为什么推荐所有资源管理统一用 TWR？→ 消除"忘记 close"与"close 异常覆盖主异常"两类事故，编译器保证释放路径。

### Q37｜finally 的执行时机与返回值陷阱　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- finally 在 try/catch 执行完、方法返回值确定但尚未真正返回前执行，几乎必然执行。
- 不执行的例外：System.exit、JVM 崩溃、守护线程随主线程终止、finally 内无限阻塞。
- finally 中 return 会覆盖 try/catch 的返回值并吞掉其中抛出的异常（编译器给出警告），严禁使用。
- try 中 return 表达式先求值并暂存：finally 修改基本类型局部变量不影响暂存值；修改引用类型对象的内容会生效。
- 最佳实践：finally 只做资源释放（优先 try-with-resources），不写 return/break/continue。

**详细解析**
"暂存"机制：执行 return 语句时，返回值表达式已经求值并压入栈帧的局部存储，finally 的修改只作用于局部变量本身，无法触碰已暂存的返回值——因此基本类型例中返回 1 而非 99。但引用类型返回的是引用值，finally 若调用 `obj.setField()` 修改对象内容，调用方拿到的是同一对象，修改可见。finally return 的危害：try/catch 中抛出的异常被静默丢弃（异常表的控制流被 finally 的 return 短路），线上排查时"明明抛了异常却看不到"，是恶性反模式。

**代码示例**
```java
static int f() {
    int i = 1;
    try {
        return i;      // 返回值 1 已求值暂存
    } finally {
        i = 99;        // 修改局部变量不影响暂存值
    }                  // 实际返回 1
}

static int g() {
    try {
        return 1;
    } finally {
        return 2;      // 覆盖返回值，实际返回 2；若 try 抛异常也会被吞掉
    }
}
```

**高频追问**
- try 里 return i，finally 里 i++，返回多少？→ 返回暂存的旧值（基本类型），finally 的自增无效。
- finally 里修改返回对象的内容呢？→ 生效：返回的是引用，finally 中对对象状态的修改调用方可见。
- try 中 System.exit(0)，finally 还执行吗？→ 不执行，JVM 进程直接终止，这是少数确定的例外。

---

## 五、泛型、反射与注解

### Q38｜类型擦除与桥接方法　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 泛型是编译期检查机制：运行期 List<String> 与 List<Integer> 的 Class 对象都是 List.class，泛型实参不保留在对象中。
- 擦除规则：无边界 `<T>` 擦为 Object；有边界 `<T extends Comparable>` 擦为上界类型 Comparable。
- 运行期限制：无法 new T()、无法 T.class、无法创建泛型数组、instanceof 不能匹配泛型参数。
- 桥接方法：编译器为保持多态自动生成的合成方法——实现 `Comparator<String>` 时额外生成 `compare(Object, Object)`，内部强转后转调 `compare(String, String)`。
- 参数化类型信息仍可通过反射 Signature 读取：getGenericSuperclass / getGenericInterfaces / Field.getGenericType。

**详细解析**
擦除的动因是兼容性：泛型（JDK 5）必须与旧版本类库二进制兼容，运行期不允许引入新类型结构。擦除导致的编译期禁止项：`new T[]`（无法保证元素类型安全，可能堆污染）、两个仅泛型实参不同的重载（擦除后签名相同）、`catch (MyEx<String> e)`（同一 class 不能被两个 catch 匹配）。桥接方法的价值：泛型引入前，子类重写父类方法以精确参数签名匹配；擦除后父类方法签名变成 Object 参数，若不生成桥接方法，子类的 compare(String,String) 无法覆盖 compare(Object,Object)，多态即失效。可通过 `Method.isBridge()` 识别；反射拿泛型实参的典型场景是"匿名子类继承参数化类型"（如 `new TypeReference<List<String>>() {}`）。

**高频追问**
- 为什么运行期不能 new T()？→ T 在字节码中已擦除为边界类型，JVM 不知道具体类型；需传入 Class<T> 或 Supplier<T>。
- List<String> 和 List<Integer> 能作为重载区分吗？→ 不能，擦除后参数类型都是 List，编译报错。
- 如何在运行时获得泛型实参？→ 反射读取 Signature 属性：父类/接口用 getGenericSuperclass 拿 ParameterizedType，匿名内部类是常见载体。

### Q39｜PECS 原则　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- PECS = Producer Extends, Consumer Super：从结构读取数据（生产者）用 `? extends T`；向结构写入数据（消费者）用 `? super T`。
- `? extends T`：可以安全读取为 T，不能写入（除 null）。
- `? super T`：可以安全写入 T，读取时只能当作 Object。
- 典型范例：`Collections.copy(List<? super T> dest, List<? extends T> src)`——src 是生产者、dest 是消费者。
- 读写兼有的结构不用通配符，直接用精确类型。

**详细解析**
协变与逆变的语言机制：数组是协变的（String[] 可赋给 Object[]，运行期才校验，存在 ArrayStoreException 隐患）；泛型是不变的（List<String> 与 List<Object> 互不兼容），通配符是"使用处协变/逆变"的补偿手段。extends 不能写入的推理：`List<? extends Number>` 可能是 List<Integer> 或 List<Double>，编译器无法保证写入的类型与该列表的实际元素类型兼容，只能拒绝（null 除外，null 可赋给任何引用类型）。super 读取受限的推理：`List<? super Integer>` 可能是 List<Number> 或 List<Object>，唯一确定的公共上界是 Object。JDK API 中广泛运用：`Stream.map(Function<? super T, ? extends R>)`、`Predicate<? super T>` 等。

**高频追问**
- 为什么 extends 列表不能 add？→ 编译器只知道元素类型是 T 的某个未知子类，写入任何具体类型都可能破坏类型一致性，一律拒绝。
- 为什么 super 列表读出来是 Object？→ 容器可能装 T 的任意父类实例，唯一可靠的上界是 Object。
- 举两个 JDK 中的 PECS 应用？→ Collections.copy 的 src/dest 参数；Comparator.comparing 返回 `Comparator<T>` 依赖 `Function<? super T, ? extends U>`。

### Q40｜通配符与泛型的其他限制　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- 无界通配符 `?`：未知类型集合，可读取为 Object，不能写入；常用于只关心 size/contains 的通用 API。
- 不能创建泛型数组：`new T[]`、`new List<String>[]` 均编译错误（变通方案存在但引入堆污染风险）。
- 泛型类的静态成员不能使用类的类型参数 T（静态上下文先于任何实例存在）。
- 泛型类不能继承 Throwable：无法 `catch (MyException<String> e)`，擦除后无法区分。
- 基本类型不能作泛型实参：`List<int>` 非法，必须 List<Integer>（存在装箱开销）。

**详细解析**
泛型不变性的动机：若 List<String> 是 List<Object> 的子类型，则可向"声明为 List<Object> 的引用（实际指向 List<String>）"写入 Integer，读取时崩溃——数组正是这个漏洞的现实案例（ArrayStoreException）。堆污染的定义：把参数化类型变量指向与其参数类型不一致的对象，编译期被压制（原始类型混用、unchecked 警告），运行期在取值处才抛 ClassCastException。泛型数组的深层问题：数组携带运行期组件类型（协变校验依赖它），擦除后无法提供，故被禁止。Valhalla 项目（尚未发布）计划通过值类型/特化泛型解决基本类型装箱问题。

**高频追问**
- 什么是堆污染（heap pollution）？→ 参数化类型变量指向类型不匹配的对象，检查延迟到运行期取值处，典型诱因是原始类型与泛型混用。
- 为什么 catch 不能用泛型异常？→ 擦除后 catch(MyEx<String>) 与 catch(MyEx<Integer>) 是同一个类，JVM 无法区分分支。
- 数组协变、泛型不变的原因各是什么？→ 数组协变是历史设计缺陷（运行期类型校验补救）；泛型不变是编译期安全模型（用通配符补偿）。

### Q41｜反射的获取与调用　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 获取 Class 三途径：`Class.forName("全限定名")`（触发静态初始化）、`X.class` 字面量、`obj.getClass()`。
- getFields/getMethods 只返回 public（含继承）；getDeclaredXxx 返回本类声明的所有访问级别成员（不含继承）。
- 访问 private 成员前必须 `setAccessible(true)`；JDK 9+ 模块系统下，未 opens 的包跨模块反射抛 InaccessibleObjectException。
- 调用：`method.invoke(obj, args)`、`field.get/set(obj, value)`、`constructor.newInstance(args)`。
- 性能要点：反射比直接调用慢（查找、安全检查、装箱、无法内联），热点路径应缓存 Method/Field 对象或改用 MethodHandle。

**详细解析**
反射是框架的基石：Spring 依赖注入、MyBatis Mapper 代理、Jackson 序列化、JUnit 测试发现都依赖运行期元数据访问。成本构成：方法/字段查找（内部遍历数组，可缓存消除）、invoke 的参数装箱与 Object[] 包装、安全检查（setAccessible 后可关闭部分检查）、JIT 无法把反射调用优化为直调。JDK 层面的替代品：MethodHandle（invokeExact，静态类型检查 + JIT 友好）、LambdaMetafactory（Java 8 内部机制，把方法调用编译为函数式接口实现）。注解处理器、字节码工具（ASM）与反射的分工：编译期处理、字节码生成、运行期访问。

**代码示例**
```java
Class<?> clazz = Class.forName("com.demo.User");
Object user = clazz.getDeclaredConstructor().newInstance();
Field field = clazz.getDeclaredField("name");   // 本类声明，含 private
field.setAccessible(true);                       // 绕过访问检查
field.set(user, "hello");
Method method = clazz.getMethod("getName");      // public，含父类
System.out.println(method.invoke(user));
```

**高频追问**
- 反射破坏了什么？→ 封装性（绕过 private）、编译期类型安全（运行期才报错）、启动性能（动态解析）。
- 如何优化反射热点？→ 缓存元数据对象、一次性 setAccessible、高频调用换 MethodHandle 或生成字节码。
- getDeclaredField 与 getField 的差异？→ 前者限本类声明（含私有），后者只找 public 且沿父类/接口向上查找。

### Q42｜注解的元注解与运行时解析　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 五个元注解：@Target（可用位置）、@Retention（生命周期）、@Documented、@Inherited、@Repeatable（JDK 8，可重复注解）。
- RetentionPolicy 三档：SOURCE（仅源码，编译即丢，如 @Override）、CLASS（留在字节码但反射读不到，默认值）、RUNTIME（反射可读）。
- 只有 RUNTIME 注解能被框架在运行期解析生效——Spring 的 @Component/@Autowired 全部是 RUNTIME。
- 解析 API：`isAnnotationPresent(X.class)`、`getAnnotation(X.class)`、`getDeclaredAnnotations()`、`getAnnotationsByType()`（支持 @Repeatable）。
- 注解本身不带行为，"生效"完全依赖解析方：框架扫描注解后执行 AOP 增强、依赖注入等逻辑。

**详细解析**
CLASS 档的价值：供字节码工具（ASM、字节码增强 agent、构建期字节码扫描）读取，反射 API 看不见。@Inherited 的局限：仅当注解标注在"类"上且子类未显式标注时，子类可通过反射拿到父类的该注解；方法、字段上的注解不被继承，接口实现亦不继承——Spring 通过 AnnotatedElementUtils 提供更宽松的语义查找来弥补。@Repeatable 要求定义"容器注解"，运行期 getAnnotationsByType 会自动展开。自定义注解生效的三步：定义（RUNTIME）→ 拦截/扫描（AOP 环绕通知或 BeanPostProcessor）→ 执行增强逻辑。

**代码示例**
```java
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface Log {
    String value() default "";
}

// 运行时解析
Method m = clazz.getMethod("doSomething");
if (m.isAnnotationPresent(Log.class)) {
    Log log = m.getAnnotation(Log.class);
    System.out.println(log.value());
}
```

**高频追问**
- @Inherited 能继承方法上的注解吗？→ 不能，只对类的注解生效；方法被重写后注解不会自动带过去。
- Spring 如何让 @Transactional 生效？→ AOP 代理拦截方法调用，读取 RUNTIME 注解决定是否开启事务，本质是"注解 + 解析器"分工。
- 注解的默认值有什么限制？→ 只支持编译期常量：基本类型、String、枚举、Class、注解及一维数组，不支持 null。

---

## 六、IO 与序列化

### Q43｜BIO、NIO、AIO 的对比　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- BIO 同步阻塞：read/write 阻塞线程直到完成，"一连接一线程"，连接数大时线程爆炸。
- NIO 同步非阻塞（多路复用）：单线程经 Selector 管理大量 Channel，就绪事件驱动处理，是 Netty 的基础（JDK 1.4 引入）。
- AIO 异步非阻塞（Proactor）：发起 IO 后立即返回，内核完成后回调 CompletionHandler（JDK 7 引入）。
- Linux 生态中 AIO 收益有限（epoll 已足够高效），主流高性能网络框架仍基于 NIO 多路复用。
- 概念区分："同步/异步"看数据从内核到用户空间是否需要调用方等待；"阻塞/非阻塞"看调用是否立即返回。

**详细解析**
| 模型 | 发起方 | 等待方式 | 线程模型 | 适用场景 |
|------|--------|----------|----------|----------|
| BIO | 用户线程阻塞等待 | 一直等 | 一连接一线程 | 连接少、传输时间长 |
| NIO | 用户线程注册事件，轮询就绪 | 立即返回，事件驱动 | 单/少量线程管海量连接 | 高并发长连接（IM、网关） |
| AIO | 用户发起，内核完成 | 完全异步回调 | 回调线程池 | 理论最优，实际 JVM 应用少 |

NIO 的"同步"属性：Selector.select 返回后，数据从内核缓冲拷贝到用户空间仍由用户线程完成（或靠多轮非阻塞读写），不是内核全程代劳。BIO 的合理场景：连接数少（如内部 RPC 常驻连接池），线程阻塞模型简单可靠。AIO 在 Linux 上的实现实质是基于 epoll 的模拟，Windows 上是 IOCP 原生支持；Netty 曾实现 AIO 后移除，官方理由是 epoll 性能已足够且 AIO 抽象增加复杂度。

**高频追问**
- 同步/异步与阻塞/非阻塞的组合关系？→ 两个独立维度：同步可以非阻塞（NIO），异步必非阻塞；BIO 是同步阻塞。
- NIO 一定比 BIO 快吗？→ 不绝对：少量连接、高吞吐场景 BIO 更简单且性能不差；NIO 的优势在连接规模与线程成本。
- Netty 为什么不用 AIO？→ 官方结论：Linux 下 epoll 已足够高效，AIO 的抽象层反而增加复杂度且无显著收益。

### Q44｜NIO 核心组件：Channel、Buffer、Selector　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- Buffer：数据容器，核心属性 position（读写游标）、limit（可操作上限）、capacity（容量），mark 供回退；flip() 把写模式切为读模式。
- Channel：双向通道（流是单向），FileChannel、SocketChannel、ServerSocketChannel、DatagramChannel，均可与 Buffer 交互。
- Selector：单线程监听多个 Channel 的就绪事件（OP_ACCEPT/OP_CONNECT/OP_READ/OP_WRITE），select 返回就绪的 SelectionKey 集合。
- 直接内存：allocateDirect 分配堆外内存，省去"堆内数组拷贝到内核缓冲"的中间步骤，适合高频 IO；回收依赖 Cleaner，注意泄漏。
- 零拷贝：FileChannel.transferTo 走 sendfile 系统调用，减少用户态与内核态之间的数据拷贝。

**详细解析**
Buffer 操作序列（写→读）：写模式写满后 flip()（limit = position，position = 0），读模式读取至 limit；clear() 清空重写（position = 0，limit = capacity），compact() 保留未读数据并切回写模式，rewind() 重读。Channel 与流的差异：可读可写、可异步、可配合 MappedByteBuffer 实现内存映射文件。Selector 在 Linux 底层是 epoll（JDK 自动探测），Windows 是 select；事件注册经 SelectionKey 关联 interestOps。堆内 Buffer 的额外拷贝：GC 可能移动对象，内核直接操作堆内存不安全，故 JDK 先把堆内数据复制到临时直接缓冲再交给内核——这正是高频 IO 用堆外 Buffer 的原因。

**高频追问**
- flip、clear、compact 各做什么？→ flip 写转读；clear 全清转写；compact 压缩未读数据到头部并转写，适合半包续读。
- Selector 底层用什么实现？→ Linux 下 epoll（多路复用，O(1) 就绪通知），Windows 下 select。
- 为什么堆外内存要谨慎使用？→ 分配/释放成本高、绕过常规 GC 统计（受 -XX:MaxDirectMemorySize 限制），泄漏难排查，需显式管理生命周期。

### Q45｜Java 序列化的注意事项（serialVersionUID、transient）　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 实现 Serializable 才可原生序列化；不显式声明 serialVersionUID 时编译器按类结构自动生成，类一旦改动就可能 InvalidClassException。
- 应显式声明 `private static final long serialVersionUID = 1L` 并纳入版本管理：兼容"新增字段"类演进，不兼容删除/改型字段。
- transient 字段不参与序列化（密码等敏感字段必加），反序列化后为类型默认值；需要恢复逻辑时自定义 writeObject/readObject。
- static 字段属于类而非对象，不参与序列化；父类未实现 Serializable 时，其字段需有无参构造器负责恢复。
- 原生序列化的现实问题：体积大、仅限 Java、反序列化漏洞风险——生产环境传输层普遍改用 JSON/Protobuf。

**详细解析**
serialVersionUID 的匹配规则：反序列化时对比流中的版本号与本地类定义，不一致直接失败；一致则容忍结构差异（新增字段填默认值）。默认生成的 UID 基于类名、接口、字段、方法等摘要，任何改动都会变化——这是"忘记声明 UID 导致升级后反序列化失败"的根因。自定义序列化钩子：writeObject(ObjectOutputStream)/readObject(ObjectInputStream) 私有方法被反射调用，可实现加密、版本迁移、transient 字段重建；readResolve 可在反序列化后返回指定实例（单例防护）。安全警示：ObjectInputStream 反序列化不可信数据是经典攻击面（gadget 链），对外接口禁止原生序列化。

**高频追问**
- 不写 serialVersionUID 会怎样？→ 编译器自动生成，类结构一变 UID 即变，跨版本反序列化抛 InvalidClassException。
- 反序列化会调用构造器吗？→ 不调用（首个未实现 Serializable 的父类除外），这也是单例可能被序列化破坏、枚举被特殊处理的原因。
- 如何防止单例被序列化破坏？→ 实现 readResolve 返回同一实例；或直接用枚举单例，JVM 保证枚举序列化语义。

### Q46｜Java 对象在内存中的布局　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 对象由三部分组成：对象头 + 实例数据 + 对齐填充，整体按 8 字节对齐。
- 对象头含 Mark Word（8 字节：哈希码、GC 分代年龄、锁标志位）与类型指针 Klass Pointer（开启压缩指针时 4 字节）。
- 数组对象的对象头额外包含 4 字节数组长度。
- 压缩指针 UseCompressedOops 在 JDK 17 默认开启：堆 ≤ 32GB 时引用字段 4 字节，超过则退化为 8 字节。
- Mark Word 随锁状态复用：无锁（hash + 分代年龄）、轻量级锁（栈上锁记录指针）、重量级锁（monitor 指针）；偏向锁自 JDK 15 起废弃并默认禁用。

**详细解析**
内存布局示例（64 位 JVM、开启压缩指针）：`new Object()` 占 16 字节（Mark Word 8 + 类型指针 4 + 填充 4）；带一个 int、一个引用字段的对象 = 12（头）+ 4（int）+ 4（引用）= 20，对齐后 24 字节。Mark Word 的复用设计是锁升级的基础：无竞争时锁信息存线程栈帧的 Lock Record；竞争加剧膨胀为重量级锁，锁信息挪到与对象关联的 ObjectMonitor。为什么需要填充：CPU 按缓存行（64 字节）与对齐地址访问内存最高效，未对齐访问可能触发额外总线周期或异常。查看工具：OpenJDK 的 JOL（Java Object Layout）。

**高频追问**
- new Object() 到底占多少字节？→ 16 字节（压缩指针开启时：8 头 + 4 指针 + 4 填充）。
- 对象一定分配在堆上吗？→ 常规是；JIT 逃逸分析后可标量替换（拆为局部基本量，等效栈上分配），属优化而非规范保证。
- 压缩指针的阈值为什么是 32GB？→ 4 字节可寻址 2^32 个 8 字节块（对象按 8 对齐），即 32GB；超过必须用 8 字节指针。

---

## 七、Java 8+ 新特性

### Q47｜Lambda 与方法引用的本质　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- Lambda 在编译期生成外围类的私有方法（如 lambda$main$0），调用点通过 invokedynamic + LambdaMetafactory 在首次执行时动态生成函数式接口实现类。
- 与匿名内部类的区别：不额外生成 class 文件、Lambda 内 this 指向外围类而非自身实例。
- 捕获的局部变量必须 effectively final：Lambda 持有值副本而非变量引用，避免副本与原值不一致的歧义。
- 方法引用四种形式：静态方法 `Class::staticMethod`、特定对象 `obj::method`、任意实例的类型方法 `String::length`、构造器 `X::new`。
- 方法引用是 Lambda 的等价简写，编译产物一致，可读性优先选用。

**详细解析**
为什么不用匿名内部类实现 Lambda：匿名内部类每个使用点生成独立 class 文件，类元数据膨胀，且实例化有固定开销。invokedynamic 方案把"如何实现函数式接口"推迟到运行期首次链接：LambdaMetafactory.metafactory 生成实现类（Hidden Class），同一 Lambda 点重复执行直接复用已生成的 CallSite，JIT 可将其内联优化为直调。值捕获语义：`int i; Runnable r = () -> System.out.println(i); i++;` 编译失败，因为副本无法同步外部修改；字段（实例变量）不要求 final，因为通过 this 引用访问，语义等价普通字段读写。

**高频追问**
- 为什么 Lambda 内变量要 effectively final？→ 值捕获语义下修改外部变量与副本产生分裂，编译器直接禁止，规则简单且无歧义。
- Lambda 与匿名内部类的 this 差异？→ 匿名内部类 this 是自身实例；Lambda 的 this 是外围类实例。
- invokedynamic 相比匿名内部类的优势？→ 无类文件膨胀、实现策略运行期可选、JIT 内联友好，性能更好。

### Q48｜Stream 的常用操作与惰性求值　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 中间操作惰性：filter/map/flatMap/sorted/distinct/peek 只构建管道不执行；终端操作 forEach/collect/reduce/count/findFirst 触发整条流水线。
- 一次消费：Stream 终端操作后即失效，重用抛 IllegalStateException。
- 短路操作 findFirst/anyMatch/limit 可提前终止，配合 generate/iterate 无限流使用。
- collect 是最常用终端：Collectors.toList/toMap/groupingBy/partitioningBy/joining；toMap 键冲突必须提供 merge 函数，否则抛 IllegalStateException。
- parallelStream 默认跑在 ForkJoinPool.commonPool：IO 型任务会阻塞公共池、异常处理与顺序性复杂，需谨慎评估。

**详细解析**
惰性求值的价值：中间操作只是记录操作链（Stage 链表），终端操作时把多级循环"融合"为一次遍历（无中间集合落盘）并可短路。peek 的定位是调试观察，若无终端操作或被短路跳过则不保证执行——不要用 peek 做业务副作用。toMap 的两个坑：键重复抛异常（需显式 `Map.merge` 函数）；value 为 null 时内部走 Map.merge 路径直接 NPE。groupingBy 默认 HashMap 无序，需有序指定 LinkedHashMap 工厂。parallelStream 适合 CPU 密集、数据量大、任务粒度均匀的场景；容器/IO 场景应使用专用线程池（如对每步用 CompletableFuture 自定义 executor）。

**高频追问**
- 惰性求值带来了哪些优化？→ 循环融合省去中间集合、短路提前结束、按需计算（无限流）。
- peek 为什么不保证执行？→ 它是非干扰性观察操作，管道优化（短路、融合）可能跳过它，仅限调试。
- Collectors.toMap 遇 null value 会怎样？→ NPE：实现基于 Map.merge，而 merge 不允许 null value，需先过滤或用 collect(HashMap::new, ...) 手写。

### Q49｜Optional 的正确用法　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 定位是"返回值可能缺失"的显式类型表达，禁止用作字段与方法参数（JDK 设计意图）。
- 创建：ofNullable（可能为 null）、of（断言非 null，null 直接 NPE）、empty。
- 链式处理：map/flatMap/filter 串联替代层层判空；取值终端 orElse/orElseGet/orElseThrow。
- orElse 的默认值表达式无论是否有值都会求值（含副作用陷阱），惰性场景必须用 orElseGet。
- 反模式：isPresent + get 的命令式组合（等于没改善判空）、无条件 get()。

**详细解析**
orElse 与 orElseGet 的差异是最高频考点：`optional.orElse(expensiveDefault())` 中 expensiveDefault 每次调用都执行，即便值存在；`optional.orElseGet(() -> expensiveDefault())` 仅在空时执行。取值规范：必非空用 orElseThrow()（JDK 10+ 无参版本抛 NoSuchElementException，语义清晰）；有默认用 orElse/orElseGet；应抛业务异常用 orElseThrow(Supplier)。链式判空示例：`user.map(User::getAddress).map(Address::getCity).orElse("unknown")` 一次表达式替代三层 if-null。作为字段的问题：可序列化性差（Optional 未实现 Serializable）、两个状态（有值/空）却包装一层容器、增加内存。作为参数的问题：把"可能为 null"的复杂度转嫁给调用方，不如重载方法或 @Nullable 注解。

**高频追问**
- orElse 与 orElseGet 的性能差异？→ orElse 总是执行默认值表达式；orElseGet 惰性，仅在空时调用 Supplier。
- Optional 能增强可读性吗？→ 能：返回类型即文档，编译期提醒调用方处理缺失分支，替代"靠注释说明可能为 null"。
- 为什么不推荐 Optional 作字段？→ 未实现 Serializable、增加无谓容器层，字段应表达业务状态而非包装器。

### Q50｜接口默认方法与函数式接口　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- default 方法解决接口演进难题：接口可新增方法而不破坏既有实现类——Collection.stream 即范例。
- 冲突规则：类优先（父类具体方法胜过接口 default）；多接口同签名 default 必须重写，内部可用 `InterfaceA.super.method()` 显式选择。
- 接口还支持 static 方法（工具入口），JDK 9 起支持 private 方法（复用 default 内部逻辑）。
- 函数式接口：仅含一个抽象方法（default/static 及 Object 公有方法不算）；@FunctionalInterface 是编译期校验辅助注解。
- 内置四大类：Function<T,R>（转换）、Consumer<T>（消费）、Supplier<T>（供给）、Predicate<T>（判断），其余多为变体与组合器。

**详细解析**
default 的菱形继承处理：类同时实现 A、B 且都提供 `void m()` 的 default 时编译报错，实现类必须重写；若只想用 A 的实现，写 `A.super.m()`。类优先规则的含义：具体继承链的方法永远压过接口 default，保证既有类行为不被接口演进改变。函数式接口的抽象方法计数：Comparator 只有 compare 是抽象的——equals 虽在接口中声明，但它来自 Object 的公有方法，不计数。内置接口的选择：需要返回值用 Function，无返回用 Consumer，无入参用 Supplier，布尔判断用 Predicate；二元操作 BiFunction、原始特化 IntFunction/ToIntFunction 避免装箱。

**高频追问**
- 实现两个含相同 default 方法的接口怎么办？→ 必须重写；可用 `A.super.m()` 显式委托其一，编译器强制消除歧义。
- default 方法与抽象类方法差在哪？→ default 无实例状态、无构造器，只是行为默认实现；抽象类可承载状态与模板逻辑。
- 为什么 Comparator 是函数式接口？→ compare 是唯一抽象方法；equals 来自 Object 公有方法不计入，reversed/thenComparing 均为 default。

---

## 八、设计模式

### Q51｜单例模式的几种写法与双重检查锁　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 饿汉式：静态字段直接初始化，类加载时创建，线程安全、实现简单；缺点是无懒加载，初始化抛异常会使类不可用。
- 懒汉式：方法级 synchronized，安全但每次读取都加锁，性能差。
- DCL（双重检查锁）：volatile + 两次判空 + synchronized，兼顾懒加载与性能，是高频考点（volatile 不可省，见下一题）。
- 静态内部类：利用 JVM 类初始化机制（首次使用才加载且 clinit 有锁保证）实现懒加载 + 线程安全，推荐写法。
- 枚举：Effective Java 首推，天然防反射创建与防序列化破坏，JVM 层面保证单实例。

**详细解析**
| 写法 | 懒加载 | 线程安全 | 防反射 | 防序列化 | 评价 |
|------|--------|----------|--------|----------|------|
| 饿汉式 | 否 | 是（类加载） | 否 | 否（需 readResolve） | 简单直接 |
| 懒汉式（方法锁） | 是 | 是 | 否 | 否 | 性能差 |
| DCL | 是 | 是（需 volatile） | 否 | 否 | 面试高频 |
| 静态内部类 | 是 | 是（clinit 锁） | 否 | 否 | 推荐日常使用 |
| 枚举 | 否（类加载即建） | 是 | 是（反射创建抛异常） | 是 | 最完备 |

各写法防御性补充：普通类可被反射用 Constructor.newInstance 强行创建多个实例（可在构造器中计数拦截）；可被序列化反序列化复制（需 readResolve 返回同一实例）；枚举两者免疫——Constructor.newInstance 对枚举直接抛 IllegalArgumentException，序列化由 JVM 特殊处理。

**代码示例**
```java
class Singleton {
    private static volatile Singleton instance;   // volatile 必不可少

    private Singleton() {}

    public static Singleton getInstance() {
        if (instance == null) {                   // 第一次判空：多数读免加锁
            synchronized (Singleton.class) {
                if (instance == null) {           // 第二次判空：防止并发重复创建
                    instance = new Singleton();
                }
            }
        }
        return instance;
    }
}
```

**高频追问**
- 饿汉式的隐患？→ 无懒加载、启动即分配资源；若静态初始化抛异常会 ExceptionInInitializerError，类从此不可用。
- 静态内部类为什么线程安全？→ JVM 保证类初始化（clinit）只执行一次且全程持锁，首次访问 Holder 时才触发。
- 单例被反射/序列化破坏怎么办？→ 反射：构造器第二次调用抛异常；序列化：readResolve；最彻底是用枚举。

### Q52｜双重检查锁为什么需要 volatile　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- `new Singleton()` 非原子，编译为三步：分配内存 → 初始化对象 → 引用赋值；第 2、3 步可能被 JIT/CPU 重排。
- 无 volatile 时：线程 A 执行到"引用已赋值、对象未初始化"的中间态；线程 B 第一次判空非 null，直接拿到半成品对象。
- volatile 的双重作用：写后读的可见性保证 + 禁止上述指令重排（happens-before 规则）。
- 两次判空缺一不可：第一次避免每次读都进锁；第二次防止两个线程同时通过第一次判空后重复创建。
- 工程替代：静态内部类 Holder 或枚举，从根上回避重排心智负担。

**详细解析**
重排的具体危害路径：线程 A 在同步块内执行 `instance = new Singleton()`，若重排为"分配 → 赋值 → 初始化"，在赋值完成、初始化未做时被抢占；线程 B 走到第一次 `if (instance == null)` 读到非 null 引用并直接返回，调用其方法时字段仍是默认值，产生逻辑错误且难复现。volatile 写与后续 volatile 读建立 happens-before：A 的 volatile 写（引用赋值）之前的所有初始化操作，对 B 的 volatile 读之后可见，且编译器不得把初始化移到赋值之后。注意 DCL 精确性问题：没有 volatile 的 DCL 在某些平台可能碰巧正确，但属未定义行为，不可依赖。

**代码示例**
```java
private static class Holder {
    static final Singleton INSTANCE = new Singleton(); // clinit 由 JVM 加锁，天然线程安全
}
public static Singleton getInstance() {
    return Holder.INSTANCE;                            // 首次访问触发 Holder 初始化，懒加载达成
}
```

**高频追问**
- 没有 volatile 的 DCL 一定出错吗？→ 不一定，重排是平台相关的概率性行为，但这正是问题所在——正确性不能依赖运气。
- final 字段的 safe publication 是什么？→ JMM 保证：构造函数中对 final 字段的写不会与对象引用发布重排，引用可见则字段必已初始化。
- 为什么第二次判空在锁内？→ 两个线程可能同时通过第一次判空，只有锁内再校验才能保证仅创建一次。

### Q53｜简单工厂、工厂方法与抽象工厂　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 简单工厂：静态方法按参数分支创建产品，调用方免 new；新增产品需修改工厂分支，违反开闭原则。
- 工厂方法：定义工厂接口，每类产品配一个具体工厂；新增产品 = 新增产品类 + 工厂类，完全符合开闭。
- 抽象工厂：创建"产品族"——一组配套产品（如 UI 工厂同时产出按钮 + 输入框 + 对话框）。
- 抽象工厂的代价：新增"产品等级结构"（族里加一种产品）需改抽象接口与全部具体工厂；新增"产品族"（换个主题）只需新增一个工厂类。
- 选型：单一产品扩展用工厂方法；成套配套切换用抽象工厂；Spring 的 BeanFactory/ApplicationContext 是工厂思想的工业级体现。

**详细解析**
三者是演进关系而非并列关系：简单工厂是"集中 switch"的封装；工厂方法把创建延迟到子类（工厂子类），把"新增"从修改变为扩展；抽象工厂进一步把"一族相关对象"的创建约束在一个工厂内，保证产品间的配套一致性（不能出现 Windows 按钮配 Mac 输入框）。工厂方法的核心价值：调用方依赖抽象工厂接口与产品接口，具体类型只在装配处出现——这正是依赖倒置在创建维度的应用。Spring IoC 容器本质是通用化的工厂：BeanDefinition 描述"如何创建"，容器按配置装配，用户代码只声明依赖。

**高频追问**
- 简单工厂违反开闭原则吗？→ 违反：新增产品必须改工厂内部分支；但分支少且稳定的场景下其直观性仍有价值。
- 抽象工厂如何新增一种产品？→ 必须修改抽象工厂接口及所有具体工厂实现，这是其结构性代价；所以抽象工厂适合"产品族稳定"的场景。
- 工厂模式与单例怎么配合？→ 无状态工厂常用静态方法或单例；工厂本身是创建者，产品是否单例由工厂内部策略决定。

### Q54｜代理模式：静态代理、JDK 动态代理与 CGLIB　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 静态代理：手写代理类持有目标引用，逻辑直观，但每目标一代理，类爆炸、通用性差。
- JDK 动态代理：运行时生成实现目标接口的代理类（$ProxyN），调用统一转发到 InvocationHandler；前提是目标必须实现接口。
- CGLIB：运行时生成目标类的子类，方法拦截走 MethodInterceptor；final 类与 final 方法无法被代理（不可继承/不可重写）。
- Spring AOP 默认策略：Spring Framework 中目标实现了接口用 JDK 代理，否则 CGLIB；Spring Boot 2.x 起默认强制 CGLIB（proxy-target-class=true）。
- 应用场景：Spring 事务（@Transactional）、AOP 切面、RPC 客户端桩、MyBatis Mapper 接口代理。

**详细解析**
JDK 动态代理的机制：Proxy.newProxyInstance 依接口列表在运行时生成代理类字节码（JDK 16+ 内部已改用 Hidden Class/MethodHandle 优化实现），代理类继承 Proxy 并实现全部接口，每个方法调用转发 invoke(handler, method, args)。CGLIB 的机制：生成目标子类，重写非 final 方法插入拦截逻辑，FastClass 为索引化直调优化反射开销。选型差异的根源：JDK 代理受"单继承 + Proxy 基类"限制只能实现接口；CGLIB 以子类换灵活性，但构造逻辑、final 限制与生成成本是其代价。经典面试题：@Transactional 同类内部调用不生效——事务增强发生在代理对象上，`this.method()` 绕过代理直达原始对象，切面拦截不到。

**高频追问**
- JDK 动态代理为什么只能代理接口？→ 代理类已继承 Proxy，Java 单继承决定了复用只能走接口实现路线。
- @Transactional 内部调用失效的原理？→ 事务由代理增强，this 调用不经代理对象，事务切面无法介入，必须通过代理引用调用或拆类。
- CGLIB 能代理 final 类吗？→ 不能，生成子类必须继承目标类，final 类与 final/private 方法都无法被增强。

### Q55｜模板方法模式　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 父类用（通常 final 的）方法定义算法骨架，可变步骤声明为抽象方法交给子类实现。
- 钩子方法：父类提供默认实现的可覆盖方法，让子类微调流程分支（如是否跳过某步骤）。
- 体现"好莱坞原则"：别调用我们，我们会调用你——控制流在父类，扩展点在子类。
- JDK/Spring 经典案例：JdbcTemplate（连接/异常/资源管理固定，SQL 处理回调）、AQS（acquire 骨架固定，tryAcquire 由子类定制）、HttpServlet.service 分发。
- 与策略模式的区别：模板方法是继承层面的"骨架复用 + 步骤定制"；策略是组合层面的"整体算法替换"。

**详细解析**
模板方法的适用判断：流程结构稳定、个别步骤可变——把不变的上提固化，变化的抽象下放。优点：消除子类重复代码、控制反转使流程集中可审计；缺点：继承耦合强，父类改动影响全部子类，层次过深难维护。AQS 是理解模板方法的高价值案例：acquire 声明了"尝试获取 → 入队 → 自旋阻塞"的完整流程，独占锁（ReentrantLock）、共享锁（Semaphore）分别实现 tryAcquire/tryAcquireShared，骨架从不被子类改变。JdbcTemplate 把 JDBC 模板化的收益：异常翻译、资源释放、Statement 构建全部统一，业务只写回调。

**高频追问**
- 钩子方法是什么？→ 父类提供默认实现、子类可选择性覆盖的方法，用于在骨架中插入开关或微调，区别于必须实现的抽象方法。
- 模板方法的主要缺点？→ 强依赖继承：父类演进牵连所有子类，且子类只能定制"预留下的步骤"，灵活性受限。
- 为什么说 JdbcTemplate 是模板方法？→ execute/query 流程固定（获取连接、执行、释放），用户仅回调 RowMapper/Callback 定制数据处理。

### Q56｜策略模式消除 if-else　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 定义策略接口 + 多实现 + 上下文（注册中心），运行时按 key 从 Map<类型, 策略> 路由，替代长 if-else/switch。
- 消除的本质不是消灭分支，而是把"新增分支要改主干"变成"新增策略类 + 注册"，符合开闭原则。
- Spring 环境常用注入 List<Strategy> 后转 Map（key 由策略自述方法提供），新策略自动被发现。
- 不是所有 if-else 都要消除：两三个稳定分支硬套策略模式属于过度设计。
- JDK 应用：Comparator、ThreadPoolExecutor 四种拒绝策略、命名 ThreadFactory。

**详细解析**
改造步骤范式：抽取分支共性定义策略接口（handle + supports/matchKey）；每个分支一个实现类；注册中心构建 key → 策略映射（构造时静态注册，或 Spring 注入收集）；主干只保留"按 key 取策略并调用"。类爆炸的缓解手段：分支逻辑极薄时用枚举策略或 `Map<String, Function>` 注册 Lambda，避免一个分支一个类的仪式感。与状态机的边界：策略是"外部选定算法一次执行"；状态机是"内部状态迁移决定行为"，业务上有状态流转时优先考虑状态机而非堆策略。

**代码示例**
```java
public interface OrderStrategy {
    OrderType type();                       // 策略自述身份
    Order handle(Order order);
}

// 注册：Spring 注入 List<OrderStrategy> 转为 Map<OrderType, OrderStrategy>
public Order process(Order order) {
    return strategies.get(order.type()).handle(order);   // 查表替代 if-else 链
}
```

**高频追问**
- 策略模式与工厂怎么配合？→ 注册中心/工厂持有 Map，调用方给 key 领策略，调用方完全不感知具体实现类。
- 什么情况下保留 if-else 更合理？→ 分支少、稳定、无独立状态与扩展预期时，硬抽象反而增加阅读成本。
- 策略太多导致类爆炸怎么办？→ 枚举策略、Lambda 注册 Map，或按业务域合并为配置驱动。

### Q57｜观察者模式　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 主题维护观察者列表，状态变化时遍历通知；推模型直接发数据，拉模型只发事件由观察者自取。
- 核心价值：主题与观察者解耦，只依赖抽象接口，支持运行期动态增删观察者。
- JDK 内置的 java.util.Observable 已在 JDK 9 标记废弃（紧耦合、串行通知、并发弱），实际应自建或用框架机制。
- 工业级实现：Spring 事件机制（ApplicationEvent + @EventListener，支持泛型事件路由与异步）、Guava EventBus。
- 观察者与发布-订阅的区别：观察者模式主题与观察者直接关联；发布-订阅引入事件总线/中间件，双方互不感知。

**详细解析**
实现要点：通知遍历时的并发安全——遍历中增删观察者会 ConcurrentModificationException，应快照遍历或使用并发集合；同步通知会阻塞主题（一个观察者慢拖垮全部），耗时观察者应异步化（线程池或 @Async）。Spring 事件的工程价值：领域事件解耦业务模块（下单后发 OrderCreatedEvent，库存/积分模块各自监听），配合 @TransactionalEventListener 可实现"事务提交后才执行"的事件语义，避免半提交状态被下游读到。设计取舍：观察者链过长时排查困难（隐式调用链），需配合可观测性手段（日志、trace）。

**高频追问**
- 观察者模式有哪些并发问题？→ 遍历时增删观察者抛 CME；同步通知被慢观察者阻塞；应快照遍历 + 异步分发。
- Spring 事件属于观察者模式吗？→ 属于发布-订阅形态的观察者：ApplicationEventPublisher 是主题，@EventListener 是观察者，事件类型充当路由键。
- 通知顺序有保证吗？→ 默认按注册顺序遍历但无语言级契约；对顺序敏感的业务应显式设计（如分阶段事件或编排引擎）。
