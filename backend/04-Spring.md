# Spring 面试八股

> 版本基准：Spring Framework 6（Jakarta EE 9+，如涉及旧版本差异会单独标注）

## 目录

- 一、IoC 容器（Q1~Q8）
- 二、Bean 生命周期与作用域（Q9~Q15）
- 三、循环依赖（Q16~Q19）
- 四、AOP（Q20~Q25）
- 五、事务（Q26~Q33）
- 六、Spring MVC 与框架扩展（Q34~Q40）

---

## 一、IoC 容器

### Q1｜IoC 和 DI 的概念区别是什么？　`难度 ★☆☆☆☆`　`频率 高频`

**答案速记**
- IoC（控制反转）是一种设计思想：对象的创建与依赖装配的控制权，从程序代码反转给容器。
- DI（依赖注入）是实现 IoC 最主流的手段：容器在创建 Bean 时主动把它依赖的对象赋值进去。
- 两者关系：IoC 是"目的/理念"，DI 是"手段/实现"，面试时一句话说清层次即可。
- 实现控制反转还有一种方式是依赖查找（DL），Spring 同时支持（如 `BeanFactory#getBean`），但 DI 是主流。

**详细解析**

传统写法中对象自己 `new` 依赖对象，调用方与被依赖方强耦合。IoC 容器接管后：

1. **谁控制谁**：容器控制 Bean 的创建（而不是调用方）。
2. **控制什么**：控制对象的生命周期与依赖装配。
3. **为何反转**：依赖对象的获取方式被反转，从"主动创建"变成"被动接收注入"。
4. **好处**：解耦（面向接口编程，实现类可替换）、便于测试（可注入 Mock）、生命周期统一管理。

DI 的三种具体形态：构造器注入、Setter 注入、字段注入（详见 Q4）。

**高频追问**
- Spring 中依赖查找和依赖注入哪个更常用？→ 依赖注入为主，依赖查找主要用于框架内部与 `ObjectProvider#getObject` 这类惰性获取场景。

---

### Q2｜BeanFactory 和 ApplicationContext 的区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- BeanFactory 是 Spring IoC 的底层接口与最基础容器，提供延迟加载的 Bean 管理。
- ApplicationContext 是 BeanFactory 的超集，功能更完整，是日常使用的容器。
- 核心差异：ApplicationContext 默认启动即预实例化所有单例；额外提供国际化（MessageSource）、事件发布（ApplicationEventPublisher）、资源加载（ResourcePatternResolver）、环境抽象（Environment）等能力。
- 实现类层面：`DefaultListableBeanFactory` 同时是 BeanFactory 的完整实现，而 `AnnotationConfigApplicationContext`/`GenericApplicationContext` 内部组合了它。

**详细解析**

| 维度 | BeanFactory | ApplicationContext |
| --- | --- | --- |
| 定位 | 底层容器接口 | 高级容器，面向应用 |
| 单例加载时机 | 懒加载，首次 `getBean` 才创建 | 容器 refresh 完成时预实例化非懒加载单例 |
| 国际化 | 不支持 | 支持 `MessageSource` |
| 事件机制 | 不支持 | 支持 `ApplicationEventPublisher`/`ApplicationListener` |
| 资源访问 | 基础 Resource | `ResourcePatternResolver` 支持 Ant 通配符 |
| 环境抽象 | 无 | `EnvironmentCapable`（profile/propertySource） |
| AOP/后置处理自动注册 | 需手动注册 | 自动注册 `BeanPostProcessor` 等 |
| 典型实现 | `DefaultListableBeanFactory` | `AnnotationConfigApplicationContext`、`AnnotationConfigServletWebServerApplicationContext` |

延迟 vs 预实例化的取舍：预实例化可以在启动阶段暴露配置错误（fail-fast），代价是启动时间；懒加载启动快但错误推迟到运行期。Spring Boot 中通过 `spring.main.lazy-initialization` 可全局切为懒加载。

**高频追问**
- 为什么说 `DefaultListableBeanFactory` 很重要？→ 它是 Spring 内部真正的 Bean 注册中心，`ApplicationContext` 内部都持有它，`refresh()` 中 `obtainFreshBeanFactory` 拿到的就是它。
- ApplicationContext 如何做到"既是高级容器又复用 BeanFactory"？→ 组合模式：它内部持有一个 `DefaultListableBeanFactory`，把 Bean 管理委托给后者，自己负责高级功能。

---

### Q3｜BeanDefinition 是什么？容器 refresh() 的核心步骤？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- BeanDefinition 是 Bean 在容器中的"元数据/图纸"：类名、作用域、构造参数、属性值、懒加载、初始化销毁方法、依赖等。
- 注册阶段只存图纸不造对象；实例化发生在 `finishBeanFactoryInitialization` 阶段（或首次 getBean）。
- `AbstractApplicationContext#refresh()` 是容器启动的总入口，共十几个步骤，核心是：加载 BeanDefinition → 执行 BeanFactoryPostProcessor → 注册 BeanPostProcessor → 预实例化单例 → 发布刷新完成事件。

**详细解析**

`refresh()` 核心步骤（按执行顺序，重点加粗）：

1. `prepareRefresh`：初始化前的准备，记录启动时间、设置 active 标志、初始化占位符属性源。
2. `obtainFreshBeanFactory`：创建（或刷新）`DefaultListableBeanFactory` 并加载 BeanDefinition——XML 走 `XmlBeanDefinitionReader`，注解走 `AnnotatedBeanDefinitionReader` + `ClassPathBeanDefinitionScanner`。
3. `prepareBeanFactory`：给 BeanFactory 配置类加载器、SpEL 解析器，注册框架级 BeanPostProcessor（如 `ApplicationContextAwareProcessor`）、忽略 Aware 自动装配接口等。
4. `postProcessBeanFactory`：留给子类扩展的钩子。
5. **`invokeBeanFactoryPostProcessors`：执行所有 BeanFactoryPostProcessor。最关键是 `ConfigurationClassPostProcessor`，它解析 `@Configuration`/`@ComponentScan`/`@Import`/`@Bean`，把注解配置翻译成新的 BeanDefinition 注册进容器**。
6. **`registerBeanPostProcessors`：注册 BeanPostProcessor 到容器，供后续 Bean 创建时增强（AOP、`@Autowired` 都依赖这一步注册的处理器）**。
7. `initMessageSource` / `initApplicationEventMulticaster`：初始化国际化和事件广播器。
8. `onRefresh`：模板方法，Spring Boot 的内嵌 Web 服务器就在这里创建（Web 服务器相关内容见 Spring Boot 专题）。
9. `registerListeners`：把静态 `ApplicationListener` 注册到广播器。
10. **`finishBeanFactoryInitialization`：实例化所有非懒加载单例 Bean（走完整生命周期）**。
11. `finishRefresh`：初始化 LifecycleProcessor 并触发 `SmartLifecycle#start`，发布 `ContextRefreshedEvent`。

易错点：`ConfigurationClassPostProcessor` 本身是 `BeanDefinitionRegistryPostProcessor`（是 BFPP 的子接口），它在第 5 步先执行，所以注解扫描出的 BeanDefinition 都出现在第 10 步实例化之前。

**高频追问**
- BeanFactoryPostProcessor 和 BeanPostProcessor 的区别？→ 前者在 Bean 实例化之前操作 BeanDefinition（容器级、只执行一次）；后者在每个 Bean 创建过程中介入，分初始化前/后两个回调（Bean 级、每个 Bean 都执行）。
- 为什么 BeanPostProcessor 必须先于普通 Bean 注册？→ Bean 创建时会按类型回调 BPP，若 BPP 本身还没注册，则错过该 Bean 的增强。

---

### Q4｜三种依赖注入方式的对比与推荐？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 构造器注入：Spring 官方推荐；依赖不可变（final）、必需依赖明确、避免 NPE、便于单元测试。
- Setter 注入：适合可选依赖。
- 字段注入（`@Autowired` 直接加字段）：简洁但依赖隐藏、无法在构造期使用、脱离容器无法单测、不能声明 final。
- Spring 4.3+ 单构造器场景可省略 `@Autowired`；多构造器必须显式标注并配合 `@Qualifier` 消歧。

**详细解析**

| 维度 | 构造器注入 | Setter 注入 | 字段注入 |
| --- | --- | --- | --- |
| 可变性 | 不可变（可 final） | 可变 | 不可变但反射可改 |
| 依赖必需性 | 强制（缺依赖启动失败） | 可选 | 强制但不易察觉 |
| 依赖数量 | 构造参数过多可闻的"坏味道" | 不明显 | 不明显（易滥用） |
| 单元测试 | 直接 new 传 Mock | setter 注入 | 必须反射或容器 |
| 循环依赖 | 启动即失败（利于暴露问题） | 支持（三级缓存可解） | 支持 |
| IDE 告警 | 有（依赖爆炸可见） | 无 | 无 |

构造器注入被推荐的根本原因：**依赖关系在编译期/启动期就完整可见**，对象处于完全初始化状态，符合"不可变对象更安全"的原则；同时字段注入的主要缺点是"绕过对象契约直接改内部状态"，测试和复用都受影响。

**高频追问**
- 构造器注入为什么能更早暴露循环依赖？→ 依赖发生在实例化阶段，对象还没造出来就被要求递归创建，直接抛 `BeanCurrentlyInCreationException`，而不是等到属性填充才暴露。
- Lombok 的 `@RequiredArgsConstructor` 怎么配合构造器注入？→ 用它生成 final 字段的构造器，替代手写构造器，保持推荐姿势的同时减少模板代码。

**代码示例**

```java
@Service
@RequiredArgsConstructor
public class OrderService {
    private final OrderRepository orderRepository; // final + 构造器注入
    private final PaymentClient paymentClient;
}
```

---

### Q5｜@Autowired 和 @Resource 的区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `@Autowired` 是 Spring 提供的注解，默认 byType；类型有多个候选时回退到名称匹配（字段名/方法参数名），可配 `@Qualifier` 精确指定，可设 `required=false` 允许缺失。
- `@Resource` 是 JSR-250 标准注解（JDK 11+ 需引入 `jakarta.annotation-api`），默认先 byName，按名称找不到再退回 byType。
- 注入点支持范围不同：`@Autowired` 可用于构造器、方法、参数、字段；`@Resource` 只支持字段和 setter 方法，不支持构造器。

**详细解析**

| 维度 | @Autowired | @Resource |
| --- | --- | --- |
| 来源 | Spring 框架 | JSR-250（JDK 标准化，Spring 6 需 jakarta 包） |
| 匹配策略 | 先按类型，多候选时按名称 | 先按名称（name 属性），失败再按类型 |
| 消歧手段 | `@Qualifier`、`@Primary` | 自带 `name` 属性指定 Bean 名 |
| 可选依赖 | `required = false` | 不支持（找不到直接抛异常） |
| 构造器注入 | 支持 | 不支持 |
| 与标准解耦 | 绑定 Spring API | 换容器（如 JSR-330 实现）更通用 |

细节：`@Resource` 若不显式指定 `name`，以字段名作为名称查找；`@Autowired` 的名称回退发生在"类型匹配出多个候选"之后，先用字段名/参数名过滤，仍不唯一再比较 `@Primary` 与优先级。

**高频追问**
- 类型多个候选且名称都不匹配时 @Autowired 会怎样？→ 抛 `NoUniqueBeanDefinitionException`；除非有 `@Primary` 或 `@Qualifier`。
- @Resource 找得到名字但类型不对会怎样？→ 直接抛 `BeanNotOfRequiredTypeException`，不会退回 byType（匹配顺序是名称优先且命中即校验类型）。

---

### Q6｜@Qualifier 与 @Primary 如何解决多个候选 Bean 的歧义？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- `@Primary`：定义侧注解，把某个候选设为"默认首选"，冲突时的兜底答案，全局生效。
- `@Qualifier("beanName")`：注入侧注解，按限定符精确指定候选，优先级高于 `@Primary`。
- 消歧顺序：`@Qualifier` 精确匹配 → `@Primary` → 字段名/参数名匹配。
- `@Qualifier` 可作为元注解自定义语义化注解（如 `@PaymentChannel`），避免魔法字符串。

**详细解析**

典型场景：`PaymentService` 接口有 `AlipayService`、`WechatPayService` 两个实现。

- 全局默认用支付宝：在 `AlipayService` 上加 `@Primary`，所有按类型注入的地方默认拿到它。
- 个别位置用微信支付：在注入点加 `@Qualifier("wechatPayService")`。
- 想按"渠道"语义注入而不是 Bean 名：定义 `@Qualifier` 元注解派生注解，实现类与注入点都标注它，类型安全且支持 IDE 跳转。

注意细节：`@Qualifier` 匹配的是限定符（默认即 Bean 名）；`@Primary` 不能与 `@Qualifier` 同时解决"既要默认又要例外"的问题时二者是配合关系。数组/集合注入（`List<PaymentService>`、`Map<String, PaymentService>`）不受 `@Primary` 影响，会注入全部实现。

**高频追问**
- List 注入的顺序如何控制？→ 实现类上加 `@Order(n)`（或实现 `Ordered` 接口），值越小越靠前。
- 什么场景必须用 @Qualifier 而不是 @Primary？→ 同一个注入点需要与全局默认不同的实现时。

**代码示例**

```java
// 定义语义化限定符
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Qualifier
public @interface WechatChannel {}

@Service
@WechatChannel
public class WechatPayService implements PaymentService {}

@Service
public class OrderService {
    public OrderService(@WechatChannel PaymentService paymentService) { ... }
}
```

---

### Q7｜XML、注解扫描、JavaConfig 三种配置方式的演进与选择？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- XML 方式（`<bean>` + `<context:component-scan>`）：Spring 1.x~2.x 主流，与代码分离，现在遗留系统仍在维护。
- 注解方式（`@Component` 系 + `@ComponentScan`）：把声明式配置下沉到类上，配置类用 `@Configuration` 承载扫描入口。
- JavaConfig（`@Configuration` + `@Bean`）：类型安全、可编程、IDE 友好，Spring 4 起官方主推，Spring Boot 全面基于它。
- 本质统一：三种方式最终都产出 BeanDefinition 注册进同一个 `DefaultListableBeanFactory`。

**详细解析**

选择原则：

1. 自己写的类 → 注解扫描（`@Service`/`@Repository` 等），侵入小、成本低。
2. 第三方类 → JavaConfig 的 `@Bean` 方法，因为无法在别人的源码上加注解，且可以在方法内写创建逻辑（读取配置、条件构造）。
3. 需要按环境切换实现 → `@Profile` 配合 JavaConfig。
4. `@Configuration(proxyBeanMethods = false)`：lite 模式跳过 CGLIB 代理拦截，`@Bean` 方法之间不互相走容器单例保障，启动更快；需要 `@Bean` 方法互调返回同一单例时保持默认 full 模式。

易错点：`@ComponentScan` 默认只扫当前类所在包及子包；`@Component` 与 `@Bean` 的差异——`@Component` 作用于类（编译期确定），`@Bean` 作用于方法（运行期执行方法体，可注册任何返回对象）。

**高频追问**
- @Configuration 类上 CGLIB 代理的作用？→ full 模式下容器给配置类生成子类代理，拦截 `@Bean` 方法调用，保证类内互调 `@Bean` 方法时返回容器中的同一单例，而不是每次 new。
- 一个 Bean 能否同时被 XML 和注解定义？→ 能，同名时后注册的覆盖先注册的（`allowBeanDefinitionOverriding`，Spring Boot 2.1+ 默认禁止覆盖并抛异常）。

---

### Q8｜懒加载怎么开启？有哪些坑？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- Bean 级：`@Lazy`（或 XML `lazy-init="true"`）；全局级：`spring.main.lazy-initialization=true`（Spring Boot 2.2+）。
- 懒加载把 Bean 的实例化推迟到首次被使用时，启动更快、内存更省。
- 主要坑：启动期不再 fail-fast，配置错误被推迟到运行期才爆；首次请求延迟变高；`@Scheduled` 定时任务在 Bean 未实例化时不会启动调度。

**详细解析**

开启方式汇总：

1. 单个 Bean：`@Component`/`@Bean` 方法上加 `@Lazy`。
2. 注入点：`@Autowired @Lazy` 会注入一个代理，真正调用方法时才解析目标 Bean（这个特性也是解循环依赖的手段之一，见 Q19）。
3. 全局：`spring.main.lazy-initialization=true`，个别 Bean 用 `@Lazy(false)` 反向豁免。

坑点详解：

- **fail-fast 丧失**：配置缺失、依赖注入失败等问题从启动日志转移到线上请求报错，排障成本上升。
- **定时任务失效**：`@Scheduled` 的注册依赖 Bean 被创建（`ScheduledAnnotationBeanPostProcessor` 在初始化后注册任务），全局懒加载下没有 Bean 实例就没有调度。
- **首次调用抖动**：初始化开销集中到首个请求，线上毛刺。
- **隐蔽的内存问题**：看似省内存，实际把所有 Bean 全部用到时总量不变。

适用场景：批处理工具类、极少使用的功能模块、启动耗时敏感的应用（如 Serverless 冷启动）。

**高频追问**
- @Lazy 注入的代理对象是什么类型？→ CGLIB 生成，首次调用方法时通过容器 `getBean` 解析真实 Bean 再委托调用。
- 懒加载和 Q2 中 BeanFactory 懒加载是一回事吗？→ 语义相同，只是 Spring Boot 把开关提升到了全局配置层面。

---

## 二、Bean 生命周期与作用域

### Q9｜描述一个 Bean 的完整生命周期　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 主线：BeanDefinition 注册 → 实例化 → 属性填充 → Aware 回调 → 初始化前处理 → 初始化（@PostConstruct → afterPropertiesSet → init-method）→ 初始化后处理 → 使用 → 销毁（@PreDestroy → destroy() → destroy-method）。
- 两大扩展点贯穿全程：`InstantiationAwareBeanPostProcessor`（实例化前后、属性填充前后）与 `BeanPostProcessor`（初始化前/后）。
- AOP 代理对象通常在 `BeanPostProcessor#postProcessAfterInitialization` 阶段生成（`AnnotationAwareAspectJAutoProxyCreator`）。

**详细解析**

按步骤展开（`AbstractAutowireCapableBeanFactory#doCreateBean` 为源码主线）：

1. **实例化（Instantiation）**：`createBeanInstance`，通过构造器/工厂方法反射创建原始对象。实例化前 `InstantiationAwareBeanPostProcessor#postProcessBeforeInstantiation` 若返回非 null 可短路整个创建（`AbstractAutoProxyCreator` 对 targetSource 场景的提前代理）。
2. **属性填充（Populate）**：`populateBean`，回调 `postProcessProperties` 完成 `@Autowired`/`@Resource` 注入（由 `AutowiredAnnotationBeanPostProcessor`、`CommonAnnotationBeanPostProcessor` 实现）。
3. **Aware 回调**：`BeanNameAware`→`BeanClassLoaderAware`→`BeanFactoryAware` 由容器直接回调；`ApplicationContextAware`、`EnvironmentAware` 等由 `ApplicationContextAwareProcessor`（作为 BeanPostProcessor）在初始化前回调。
4. **初始化前**：`BeanPostProcessor#postProcessBeforeInitialization`。
5. **初始化**：依序执行 `@PostConstruct` → `InitializingBean#afterPropertiesSet` → 自定义 `init-method`（顺序原因见 Q10）。
6. **初始化后**：`BeanPostProcessor#postProcessAfterInitialization`——**Spring AOP 在这里把原始对象替换为代理**。
7. **使用**：单例放一级缓存；原型每次获取新建。
8. **销毁**：容器关闭时对单例执行 `@PreDestroy` → `DisposableBean#destroy` → `destroy-method`。原型 Bean 的销毁由使用者负责，容器不管理。

记忆口诀：**实例化 → 属性填充 → Aware → 前处理 → 初始化 → 后处理 → 使用 → 销毁**，扩展点挂在"前/后"。

**高频追问**
- @Autowired 是在哪一步生效的？→ 属性填充阶段，由 `AutowiredAnnotationBeanPostProcessor#postProcessProperties` 反射注入。
- Aware 回调为什么要分两类处理？→ 基础三个（Name/ClassLoader/Factory）与容器解耦、容器内直接回调；容器相关的 Aware 属于高级容器能力，用 `ApplicationContextAwareProcessor` 统一处理，避免底层 BeanFactory 依赖 ApplicationContext。

---

### Q10｜@PostConstruct、InitializingBean、init-method 的执行顺序与取舍？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 执行顺序固定：`@PostConstruct` → `InitializingBean#afterPropertiesSet` → `init-method`。
- 销毁对称：`@PreDestroy` → `DisposableBean#destroy` → `destroy-method`。
- 选择建议：首选 `@PostConstruct`（标准注解、无框架耦合）；`init-method` 适合第三方类（不能改源码）；`InitializingBean` 与 Spring API 强耦合，一般不用。

**详细解析**

顺序固定的原因：三种机制由不同组件实现，容器初始化流程中依次调用——

1. `@PostConstruct`/`@PreDestroy`：由 `CommonAnnotationBeanPostProcessor`（其父类 `InitDestroyAnnotationBeanPostProcessor`）在 `postProcessBeforeInitialization` 中反射调用。JSR-250 标准注解，一个类可有多个（不同方法）。
2. `afterPropertiesSet`：`InitializingBean` 接口方法，在初始化流程中显式调用，语义是"属性填充完毕后的检查点"。
3. `init-method`：通过 BeanDefinition 指定的方法名，反射调用，与 Spring API 完全解耦。

同一方法被同时声明为三种方式之一不会重复执行吗？会重复——若把同一个方法既标 `@PostConstruct` 又配 `init-method` 会执行两次，实际项目应各司其职。

**高频追问**
- 如果初始化方法抛异常会怎样？→ Bean 创建失败，单例场景下启动直接失败（`BeanCreationException`），符合 fail-fast 预期。
- @PostConstruct 里能安全使用 @Autowired 注入的依赖吗？→ 能。属性填充先于初始化，`@PostConstruct` 执行时依赖已就绪，这也是"初始化逻辑放 @PostConstruct"的原因。

---

### Q11｜Spring 有哪些作用域？单例与原型有什么本质区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 常用作用域：`singleton`（默认，容器内唯一实例）、`prototype`（每次 `getBean` 新建）；Web 作用域：`request`、`session`、`application`、`websocket`。
- 本质区别：**容器是否管理完整生命周期**。单例由容器创建、初始化、销毁全程托管；原型容器只负责创建与装配，销毁由使用者负责。
- 原型依赖单例：正常；单例依赖原型：注入的原型不会随之刷新，需 `proxyMode` 或 `ObjectProvider`。

**详细解析**

| 作用域 | 实例粒度 | 销毁回调 | 备注 |
| --- | --- | --- | --- |
| singleton | 每 BeanDefinition 一个 | 容器关闭时执行 | 默认；缓存在 `singletonObjects` |
| prototype | 每次获取新建 | 容器不管理 | 容器只在创建时回调 BPP |
| request | 每 HTTP 请求一个 | 请求结束销毁 | Web 环境 |
| session | 每 Web 会话一个 | 会话过期销毁 | Web 环境 |
| application | 每 ServletContext 一个 | 应用关闭销毁 | 本质是全局单例 |
| websocket | 每 WebSocket 会话一个 | 连接关闭销毁 | WebSocket 环境 |

单例 ≠ 系统全局单例：单例的边界是**一个容器实例**，同一 JVM 里多个容器可以有同名的多个单例 Bean。

单例依赖原型的解法（三选一）：

1. 注入点用 `@Scope(proxyMode = ScopedProxyMode.TARGET_CLASS)` 声明原型，注入的是代理，每次调用都取当前实例。
2. 注入 `ObjectProvider<T>`，用 `getObject()` 按需获取。
3. 实现 `ApplicationContextAware` 每次手动 `getBean`（不推荐，破坏注入语义）。

**高频追问**
- 为什么原型 Bean 不需要考虑线程安全？→ 每次获取都是新实例，天然隔离；代价是创建开销与资源占用。
- request/session 作用域 Bean 注入到单例 Controller 会怎样？→ 不加代理会在启动时抛异常或行为错误，必须配合 `proxyMode`，让代理在请求线程中解析当前请求的实例。

---

### Q12｜单例 Bean 含可变成员变量会有线程安全问题吗？怎么处理？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 会有。单例 Bean 是全体请求线程共享的，可变成员变量的读写存在并发竞争。
- 但 Spring MVC 的 Controller/Service 若**无状态**（成员只有无状态依赖或只读配置），天然线程安全——这也是绝大多数业务 Bean 的形态。
- 解决思路：无状态化、把状态放进 ThreadLocal、使用并发容器、改用 prototype 作用域（最后手段）。

**详细解析**

问题本质不在 Spring 而在 Java 并发：Spring 不对单例 Bean 做任何同步保护，并发正确性是开发者的责任。

错误示范：在 Service 里定义 `private int count = 0;` 做"计数"——多线程下丢失更新；定义 `private SimpleDateFormat sdf` 做解析——`SimpleDateFormat` 非线程安全，会错乱或异常。

处理方案对比：

| 方案 | 做法 | 适用 |
| --- | --- | --- |
| 无状态化 | 成员只放 final 依赖、方法内局部变量 | 绝大多数业务（推荐） |
| ThreadLocal | 状态绑定线程（如当前用户上下文） | 请求维度隔离 |
| 并发容器 | `ConcurrentHashMap`、`AtomicLong` | 需要共享计数/缓存 |
| 加锁 | `synchronized`/`Lock` | 共享可变状态且必须串行 |
| prototype | `@Scope("prototype")` | 有状态且生命周期短（慎用，资源开销大） |

**高频追问**
- 为什么 Controller 无状态就线程安全？→ 每个请求独立的只是方法栈帧（局部变量），成员字段才是共享点；无共享可变状态就没有竞争。
- prototype 注入到单例 Controller 还有意义吗？→ 意义有限：注入只发生一次，Controller 拿到的仍是同一个原型实例，必须配合 ScopedProxy 或 ObjectProvider 才真正"每次新实例"。

---

### Q13｜@Scope 的 proxyMode 是做什么的？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- `proxyMode` 控制该 Bean 注入给别人时是否包一层作用域代理：`TARGET_CLASS`（CGLIB，类代理）、`INTERFACES`（JDK，接口代理）、`DEFAULT`（有接口用接口代理否则 CGLIB）、`NO`（不代理）。
- 作用：实现"单例持有作用域 Bean"时的延迟解析——代理每次被调用时从对应作用域（request/session/prototype）取当前实例。
- 这是 Web 作用域与 prototype 能被单例安全引用的关键机制。

**详细解析**

工作原理：容器为带 proxyMode 的 Bean 注册一个 `ScopedProxyFactoryBean`，生成 CGLIB 子类，其内部持有 `TargetSource`（`SimpleBeanTargetSource`），`getTarget()` 每次调用 `beanFactory.getBean(beanName)` 去对应作用域解析真实对象。

典型配置：

```java
@Component
@Scope(value = WebApplicationContext.SCOPE_REQUEST, proxyMode = ScopedProxyMode.TARGET_CLASS)
public class RequestContextBean { ... }
```

细节与易错点：

1. 代理是"方法级转发"，`this` 指向代理对象本身，与目标类不是同一实例（`instanceof` 目标类可以通过，因为 CGLIB 是子类）。
2. `proxyMode=TARGET_CLASS` 要求目标类可被继承，final 类不行。
3. 注入 `@Autowired` 拿到的是代理；若直接 `getBean(真实类.class)` 反而可能拿到真实实例——统一用接口或依赖注入。
4. Spring Boot 的 `@ConfigurationProperties` 绑定类若声明 request 作用域等，同样依赖该机制。

**高频追问**
- 为什么不直接每次注入新对象？→ 注入发生在单例初始化时只有一次机会，"每次请求都要新实例"必须靠代理在调用时重新解析。
- CGLIB 代理的构造器会被调用两次吗？→ 会，一次是父类（原始类）构造，一次是代理实例化时 SuperClass 构造；这也是 Q20 中 CGLIB 特性考点。

---

### Q14｜FactoryBean 和 BeanFactory 的区别？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- BeanFactory 是 IoC 容器本身；FactoryBean 是一种特殊的 Bean——它能生产（工厂模式）暴露给容器使用的对象。
- 通过类型获取时拿到的是 `getObject()` 产出的对象；想拿 FactoryBean 本身需在名字前加 `&`（如 `getBean("&sqlSessionFactoryBean")`）。
- 典型应用：MyBatis 的 `SqlSessionFactoryBean`、Feign 的 `FeignClientFactoryBean`、Spring 自身大量集成框架靠它屏蔽复杂构建过程。
- `isSingleton()` 决定产出对象是否纳入单例缓存；`isEagerInit()` 控制是否提前初始化。

**详细解析**

解决的问题：某些对象的构造过程复杂（读配置、建连接、动态生成类），不适合用简单构造器声明。把复杂构建封装在 FactoryBean 里，对使用者暴露的仍是干净的业务类型。

生命周期位置：FactoryBean 本身先被容器创建（走完整生命周期），其 `getObject()` 返回的对象由 `FactoryBeanRegistrySupport` 管理（缓存在 `factoryBeanObjectCache`）。

与 AOP 的联动：FactoryBean 产出的对象同样会被 `BeanPostProcessor` 增强（MyBatis Mapper 的代理即由 MapperFactoryBean 产出后再被处理），所以 Mapper 接口虽然"没有实现类"也能注入使用。

**高频追问**
- FactoryBean 产出对象与直接 @Bean 方法返回对象有什么区别？→ 语义都可用，但 FactoryBean 支持 `getObject` 类型探测（容器在按类型注入时调用 `getObjectType`）、支持惰性产出与缓存控制；@Bean 更简单直接，一般场景优先 @Bean。
- 循环依赖场景下 FactoryBean 有什么特殊处理？→ 涉及 `getEarlyBeanReference` 对 FactoryBean 的提前暴露判断（详见 Q17）。

**代码示例**

```java
public class MyClientFactoryBean implements FactoryBean<MyClient> {
    @Override
    public MyClient getObject() { return new MyClientImpl(buildConfig()); } // 复杂构建逻辑
    @Override
    public Class<?> getObjectType() { return MyClient.class; }
    @Override
    public boolean isSingleton() { return true; }
}
```

---

### Q15｜SmartLifecycle 与容器启动/停止钩子是什么关系？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- `Lifecycle` 接口提供 `start()`/`stop()`/`isRunning()`；`SmartLifecycle` 增强：自动启动（`isAutoStartup`）、阶段排序（`getPhase`）、优雅停止（`stop(Runnable callback)`）。
- 容器 `refresh()` 完成时由 `DefaultLifecycleProcessor#onRefresh` 自动回调所有 SmartLifecycle 的 `start()`；容器关闭时按 phase 逆序执行 `stop()`。
- 典型用途：Netty 服务端启停、消息消费者连接、延迟任务引擎——即"容器就绪后才开始工作、关闭前先优雅停下"的组件。

**详细解析**

与相邻钩子的区分：

| 钩子 | 触发时机 | 特点 |
| --- | --- | --- |
| `@PostConstruct`/`InitializingBean` | Bean 初始化时 | 单个 Bean 生命周期内 |
| `ApplicationRunner`/`CommandLineRunner` | 容器刷新完成后（Spring Boot `callRunners`） | 启动后执行一次任务，非启停控制 |
| `SmartInitializingSingleton` | 所有单例预实例化完毕后回调 `afterSingletonsInstantiated` | 全量就绪后的初始化（如缓存预热） |
| `SmartLifecycle` | refresh 完成 start / 关闭时 stop | 有启停语义、可排序、可优雅停 |
| `ContextRefreshedEvent`/`ContextClosedEvent` | 事件发布点 | 事件驱动，监听器处理 |

phase 语义：值小的先启动、后停止（关闭时逆序回滚启动顺序），可表达依赖层级，如"先停消息生产者再停消费者"。

`stop(Runnable callback)` 语义：实现方应在异步停止完成后调用 `callback.run()` 通知 LifecycleProcessor 继续下一阶段，配合 `lifecycle.timeout-per-shutdown-phase`（Spring Boot 配置）实现优雅停机。

**高频追问**
- SmartLifecycle 和 ApplicationRunner 都在启动后跑，区别？→ Runner 只在 Spring Boot 启动流程中执行一次，无停止语义；SmartLifecycle 由 LifecycleProcessor 管理，支持动态 start/stop 与容器事件联动。
- isAutoStartup 返回 false 会怎样？→ 不参与 onRefresh 的自动启动，需要显式调用 `LifecycleProcessor#start` 或手动 `context.start()`。

---

## 三、循环依赖

### Q16｜什么是循环依赖？Spring 能解决哪些、不能解决哪些？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 循环依赖：A 创建依赖 B，B 创建又依赖 A，形成闭环。
- 可以解决：**单例 + 字段/Setter 注入**的循环依赖（靠三级缓存提前暴露引用）。
- 无法解决：构造器注入循环依赖（对象未实例化完，无法提前暴露）；原型作用域循环依赖（不走缓存，直接抛 `BeanCurrentlyInCreationException`）。
- 版本变化：Spring Boot 2.6+ 默认禁止循环依赖（`spring.main.allow-circular-references=false`），出现即启动失败，需重构或显式放开。

**详细解析**

分类判断矩阵：

| 注入方式 | 单例 | 原型 |
| --- | --- | --- |
| 字段/Setter | 三级缓存可解 | 无解（抛异常） |
| 构造器 | 无解（同上异常） | 无解 |
| @Lazy 注入点 | 可解（代理延迟） | 基本规避 |

能否解决的判定标准只有一条：**闭环中每个 Bean 在"还没轮到填充它的属性"时，能否给对方一个可用的引用**。单例字段注入满足——实例化完成后就能提前暴露半成品；构造器注入不满足——引用必须等构造完成，而构造完成又依赖对方先存在，逻辑上死锁。

生产建议：循环依赖几乎总是"职责划分有问题"的信号，首选重构（提取公共逻辑到第三个类、事件解耦、接口隔离），而不是开 `allow-circular-references`。

**高频追问**
- Spring Boot 2.6 为什么默认禁止？→ 循环依赖依赖提前暴露的"半成品"语义，与 AOP/懒加载组合存在隐蔽 bug；默认禁止推动开发者做更好的设计。
- 除了报错信息，如何快速定位循环依赖？→ 启动日志会打印 "The dependencies of some of the beans in the application context form a cycle" 并列出闭环链路。

---

### Q17｜详细讲讲三级缓存解决循环依赖的流程　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 三级缓存：一级 `singletonObjects`（成品）、二级 `earlySingletonObjects`（提前暴露的早期引用）、三级 `singletonFactories`（`ObjectFactory` 工厂，可产出代理）。
- 流程：A 实例化后把"能产出 A（或 A 的代理）"的工厂放入三级缓存 → A 填充属性触发创建 B → B 填充属性要 A → 从三级缓存的工厂产出 A 的早期引用（如有 AOP 则此刻生成代理），放入二级缓存、删除三级 → B 完成 → A 拿到 B 后完成初始化，最终成品进一级缓存。
- 关键角色：`DefaultSingletonBeanRegistry#getSingleton(String, boolean allowEarlyReference)`、`SmartInstantiationAwareBeanPostProcessor#getEarlyBeanReference`。

**详细解析**

以 A（被 B 依赖）、B（依赖 A）为例，完整时序：

1. `getBean(A)` → `doGetBean` → `createBean` → A 实例化完成（原始对象）。
2. A 加入"创建中"集合（`singletonsCurrentlyInCreation`），并把 `() -> getEarlyBeanReference(A)` 工厂放入**三级缓存**。
3. A 进入属性填充，发现依赖 B → 触发 `getBean(B)`。
4. B 实例化完成，同样把自己的工厂放入三级缓存。
5. B 属性填充需要 A → `getSingleton("A")`：一级没有 → 二级没有 → 命中**三级缓存**工厂，调用 `getEarlyBeanReference`：若 A 需要 AOP，此刻提前生成代理（保证后续 B 持有的与最终暴露的是同一对象）；把产物放入**二级缓存**，删除三级工厂。
6. B 拿到 A 的早期引用，完成属性填充与初始化，B 成品进入**一级缓存**。
7. 回到 A 的流程，A 填充到 B，完成初始化。此时 A 在二级缓存有早期引用，`getSingleton` 会取二级并放入一级，二级清空。
8. 若 A 需要代理，初始化后的正常代理逻辑会发现"已提前代理"（`earlyProxyReferences` 记录），不再重复生成。

AOP 提前代理的意义：保证**单例语义**——B 持有的引用与最终容器暴露的必须是同一个对象，否则出现"B 拿原始对象、容器给代理对象"的分裂。

**高频追问**
- 早期引用放进二级缓存后，为什么不直接用二级、还要三级？→ 见 Q18，核心是"延迟决定是否生成代理"。
- 属性填充和初始化哪个先发生？→ 先属性填充后初始化，这也是循环依赖能解的前提——注入发生在初始化之前，提前暴露的对象"字段还没赋值但引用可用"。

---

### Q18｜为什么需要三级缓存？两级不行吗？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 功能上：不用 AOP、不追求严格单例语义时，两级（成品缓存 + 早期对象缓存）确实够用。
- 设计上：三级缓存的 `ObjectFactory` 让"是否提前生成 AOP 代理"**延迟到真正发生循环依赖时**才决定，避免把所有 Bean 都提前代理。
- 若只有两级并想支持 AOP，就必须在实例化后立刻为每个 Bean 生成代理放入缓存——违背"AOP 在初始化后生成"的设计原则，且会破坏 Bean 的生命周期语义。

**详细解析**

两级方案的困境：

- 二级若只存"原始对象引用"：B 拿到的是原始 A，最终容器暴露的是代理 A，**出现两个不同对象**，破坏单例。
- 二级若存"代理对象"：就必须在实例化后立刻代理——但代理生成依赖完整初始化（某些代理逻辑读取初始化后的状态），且无循环依赖的 Bean 本不该提前代理，白白损耗性能并改变语义。

三级缓存把"生成代理"封装成 `ObjectFactory`（内部委托 `getEarlyBeanReference`）：

1. 无循环依赖时：工厂不会被调用，Bean 正常走"初始化后代理"，零额外开销。
2. 有循环依赖时：工厂被调用，此刻提前代理并升级到二级缓存，保证唯一性与正确性。
3. 第三级承担"工厂登记"，第二级承担"已解析引用的复用"（同一 Bean 的早期引用只生成一次）。

一句话总结：**三级缓存不是为了"多一级"，而是用工厂对象把"代理生成时机"推迟到必要时**。

**高频追问**
- 二级缓存只存早期引用，工厂放哪级？→ 工厂在三级，解析成功后从三级删除、产物放二级，避免重复调用工厂产生不同对象。
- 提前生成的代理和初始化后生成的代理有区别吗？→ 代理对象本身一样，区别只是生成时机；为防重复代理，`AbstractAutoProxyCreator` 用 `earlyProxyReferences` 记录已代理的 BeanName。

---

### Q19｜构造器循环依赖为什么无解？@Lazy 是怎么解决的？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 构造器注入发生在**实例化阶段**，此时对象尚未创建完成，三级缓存里还没有可暴露的工厂——提前暴露的前提（"实例化完成、属性未填充"）不成立。
- `@Lazy` 的思路：注入点不注入真实对象，而是注入一个占位代理；首次真正调用其方法时才去容器解析目标 Bean，把依赖延迟到运行期，打破启动期的闭环。
- 其他解法：改 Setter 注入、`ObjectProvider` 惰性获取、重构职责。

**详细解析**

构造器循环依赖的死锁链：创建 A 需要先有 B（构造参数）→ 创建 B 需要先有 A → A 还没实例化完 → 无法暴露 → 死锁。Spring 的做法是直接抛 `BeanCurrentlyInCreationException` 并打印闭环。

`@Lazy` 原理拆解：`@Lazy` 注入点由 `ContextAnnotationAutowireCandidateResolver` 处理，生成 `TargetSource`（`LazyResolutionTargetSource`），CGLIB 代理包装；调用 `lazyBean.anyMethod()` 时回调 `getBean(真实名)` 完成延迟解析。因此：

1. A 构造时拿到的只是代理，不触发 B 的创建 → 启动不循环。
2. A 首次调用 B 的方法时，B 已创建完毕 → 正常执行。
3. 注意：如果 B 的初始化过程中又要回调 A 的方法（真正的启动期双向调用），仍会失败——@Lazy 只是把时序错开，不是消除依赖。

`ObjectProvider` 方式：

```java
public OrderService(ObjectProvider<InventoryService> inventoryProvider) {
    this.inventoryProvider = inventoryProvider; // 用的时候 getObject()
}
```

**高频追问**
- @Lazy 与 Setter 循环依赖（三级缓存）哪种更可控？→ @Lazy 显式声明"这里是延迟点"，语义清晰；三级缓存方案是容器隐式行为，Spring Boot 2.6+ 已默认关闭，显式 @Lazy 更符合新版本预期。
- @Lazy 能否解决原型 Bean 的循环依赖？→ 能在"启动期注入"层面规避，但运行期若双向递归调用依然栈溢出，本质问题仍在设计。

---

## 四、AOP

### Q20｜AOP 的核心概念与术语？Spring AOP 与 AspectJ 的区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 核心术语：连接点 JoinPoint（可被拦截的点，Spring 中是方法执行）、切点 Pointcut（匹配连接点的表达式）、通知 Advice（拦截后执行的动作）、切面 Aspect（切点+通知的组合）、织入 Weaving（把切面应用到目标对象的过程）、目标对象 Target。
- Spring AOP：**运行期动态代理**实现，只支持方法级拦截，功能是 AspectJ 的子集。
- AspectJ：完整 AOP 实现，编译期/类加载期织入，支持字段、构造器、静态方法等更细粒度连接点。
- Spring 使用 AspectJ 的**注解与表达式语法**（@AspectJ 风格），但织入用自己的动态代理。

**详细解析**

| 维度 | Spring AOP | AspectJ |
| --- | --- | --- |
| 实现方式 | JDK 动态代理 / CGLIB | 编译期织入（ajc）/ LTW |
| 连接点粒度 | 仅方法执行 | 方法、字段访问、构造器、静态块等 |
| 性能 | 代理调用开销 | 编译后无代理开销 |
| 依赖 | 无需额外编译器 | 需要 ajc 编译器或 LTW agent |
| 使用场景 | 应用级横切（事务、日志） | 需要超细粒度或绕开代理限制时 |

术语串联记忆：切面 Aspect 里写 Advice，Advice 用 Pointcut 表达式筛选 JoinPoint，容器启动时 Weaving 生成代理。

**高频追问**
- Spring AOP 是编译期还是运行期织入？→ 运行期；创建 Bean 时由 `AnnotationAwareAspectJAutoProxyCreator`（BeanPostProcessor）在初始化后判断是否需要代理。
- 什么时候需要上 AspectJ？→ 需要拦截 final/private 方法、字段访问、构造器，或同类自调用也想被拦截时（AspectJ 直接改字节码，无代理限制）。

---

### Q21｜JDK 动态代理与 CGLIB 的原理区别？Spring 如何选择？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- JDK 动态代理：基于**接口**，运行时生成实现接口的代理类（`java.lang.reflect.Proxy` + `InvocationHandler`），目标必须实现接口。
- CGLIB：基于**继承**，运行时生成目标类的子类并覆写方法（Spring 6 内嵌 `org.springframework.cglib`），不能代理 final 类/final 方法/private 方法，构造器会被调用两次。
- Spring 选择策略：`proxyTargetClass=true` 强制 CGLIB；否则目标类**实现了接口**用 JDK 动态代理，没实现接口用 CGLIB。
- **Spring Boot 2.x 起默认 `spring.aop.proxy-target-class=true`，即统一走 CGLIB**（Spring Boot 3 沿用），避免"有无接口导致代理行为不一致"的坑。

**详细解析**

原理对比：

| 维度 | JDK 动态代理 | CGLIB |
| --- | --- | --- |
| 实现机制 | 反射实现接口 | ASM 字节码生成子类 |
| 前提 | 必须有接口 | 可代理无接口的类 |
| 限制 | 只能代理接口方法 | final 类/方法、private、static 不可覆写 |
| 调用方式 | `InvocationHandler#invoke` 反射调用 | 子类方法覆写 + `MethodInterceptor`，FastClass 机制避免反射 |
| 构造器调用 | 目标构造器不重复执行（代理持有目标引用） | 生成子类实例时父类构造器会执行（Spring 用 Objenesis 绕过常规实例化） |
| 依赖 | JDK 自带 | Spring 内嵌，无需额外依赖 |

Spring 策略源码要点：`DefaultAopProxyFactory#createAopProxy`——`isJdkDynamicProxy`（配置了 interfaces 且未强制 CGLIB）→ JDK；否则 `ObjenesisCglibAopProxy`（Objenesis 用于绕过构造器实例化，减少一次构造调用）。

Boot 统一 CGLIB 的动机：业务代码里"有接口走 JDK、没接口走 CGLIB"会导致注解（如 `@Transactional` 在类上）在两种代理下的行为差异，统一 CGLIB 降低心智负担。

**高频追问**
- CGLIB 为什么不能代理 final 方法？→ 代理靠覆写实现拦截，final 方法无法被覆写，调用会直接执行原方法导致通知丢失。
- JDK 动态代理的 invoke 里为什么要传 method.invoke(target)？→ 代理类只承载拦截逻辑，真正业务在 target 对象上执行，不 invoke 就不会执行业务方法。

**代码示例**

```java
// JDK 动态代理最小结构
UserService proxy = (UserService) Proxy.newProxyInstance(
        loader, new Class[]{UserService.class},
        (p, method, args) -> {
            logBefore(method);
            return method.invoke(target, args);
        });
```

---

### Q22｜五种通知类型及执行顺序？多个切面如何排序？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 五种：`@Around`（环绕）、`@Before`（前置）、`@After`（后置/finally）、`@AfterReturning`（返回后）、`@AfterThrowing`（抛异常后）。
- 单切面顺序（Spring 5.2.7+ / Spring 6）：@Around 前段 → @Before → 目标方法 →（正常）@AfterReturning → @After → @Around 后段；（异常）@AfterThrowing → @After → @Around 后段（异常继续抛出）。
- 多切面排序：切面类实现 `Ordered` 或标 `@Order(n)`，值小的外层（先执行前置、后执行后置）。

**详细解析**

把通知想象成洋葱模型：

```
@Around 前段
  @Before
    目标方法
  @AfterReturning（正常返回才走）
  @After（finally 语义）
@Around 后段（可拿到返回值/处理异常）
```

两个版本差异（易错点）：

- Spring 4.x/5.0：`@After` 在 `@AfterReturning` **之前**执行。
- Spring 5.2.7+（含 6.x）：改为 `@AfterReturning`/`@AfterThrowing` 先于 `@After`，对齐 AspectJ 语义。老资料顺序不同就是这个原因。

异常路径：目标方法抛异常 → `@AfterThrowing` 捕获（不吞异常）→ `@After` → `@Around` 后段若未 catch 则异常继续向上传播。`@Around` 中必须调用 `ProceedingJoinPoint#proceed()`，否则业务方法不执行；`proceed()` 不调用或吞异常会改变整个链路行为。

**高频追问**
- @AfterReturning 里能修改返回值吗？→ 不能直接改（方法签名收到的返回值只是引用参数），改返回值要用 @Around 并返回新值。
- @Around 与 @Before 同时存在时谁先？→ @Around 的前段先执行，proceed() 内部才触发 @Before。

---

### Q23｜常用切点表达式怎么写？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 主力是 `execution`：`execution(修饰符? 返回类型 包名.类名.方法名(参数) 异常?)`，如 `execution(* com.demo.service..*.*(..))` 匹配 service 包及子包全部方法。
- 常用指示器：`@annotation`（匹配标注指定注解的方法）、`@within`（类上有注解）、`within`（类型/包限定）、`bean()`（按 Bean 名）、`args`/`@args`（参数匹配）、`this`/`target`（代理/目标类型）。
- 组合：`&&`、`||`、`!` 逻辑运算，实际项目常"包名 + 注解"组合精确收敛。

**详细解析**

`execution` 通配符：`*` 任意一段（返回类型/类名/方法名/一个参数）；`..` 任意层级包（包名中）或任意个数参数（参数中）。

常用范式：

```java
// 业务层所有 public 方法
@Pointcut("execution(public * com.demo.service..*.*(..))")
// 标注了 @Log 的方法（最常用：注解驱动切面）
@Pointcut("@annotation(com.demo.annotation.Log)")
// 某个类型及其子类的所有方法
@Pointcut("within(com.demo.service.OrderService+)")
// 按 Bean 名
@Pointcut("bean(*Service)")
// 组合：业务包内标注 @Log 的方法
@Pointcut("execution(* com.demo.service..*.*(..)) && @annotation(com.demo.annotation.Log)")
```

绑定参数：切点表达式与通知参数绑定——`@Before("@annotation(log)")` 中 `log` 与方法参数 `Log log` 对应；`args(id, ..)` 可直接绑定第一个参数值。

**高频追问**
- @annotation 与 @within 的区别？→ @annotation 只匹配方法上标注的方法；@within 匹配类上标注的类的所有方法。
- execution 里 private 方法能匹配到吗？→ 表达式能写，但代理模式下 private 方法无法被代理增强（见 Q24），写了也不生效。

---

### Q24｜AOP 失效（切面不生效）的常见场景有哪些？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 同类自调用：`this.method()` 走的是原始对象不是代理，通知不触发——最高频的失效原因。
- 目标方法/类不可代理：final 方法（CGLIB 无法覆写）、private 方法、static 方法。
- 对象没走容器：`new` 出来的对象没有代理；`@Transactional`/`@Async` 同理失效。
- 内部创建的新线程里通过 this 调用，以及 `exposeProxy` 未开启时 `AopContext.currentProxy()` 抛异常。

**详细解析**

失效根因只有一个：**Spring AOP 是代理机制，只有"通过代理对象发起的调用"才会走拦截链**。

场景清单与解法：

| 场景 | 现象 | 解法 |
| --- | --- | --- |
| 自调用 | A.method() 里调 A.method2()，method2 的切面丢失 | ① 拆类；② 注入自身（`@Autowired` 自身类型，注意用 `@Lazy`）；③ `AopContext.currentProxy()`（需 `@EnableAspectJAutoProxy(exposeProxy = true)`）；④ AspectJ 织入 |
| final 方法 | 通知不执行 | 去掉 final 或改用接口代理 |
| private 方法 | 通知不执行 | 改 public，或拆逻辑 |
| static 方法 | 通知不执行 | 改实例方法 |
| new 对象 | 完全没有代理 | 交给容器管理 |
| 事务注解在接口上 + CGLIB | 注解不生效（Boot 默认 CGLIB 不代理接口） | 注解放到实现类方法上 |

自调用解法示例：

```java
@Service
public class OrderService {
    @Autowired @Lazy
    private OrderService self; // 注入代理

    public void create() {
        self.doPay(); // 通过代理调用，切面生效
    }
    @Transactional
    public void doPay() { ... }
}
```

**高频追问**
- 为什么 final 方法失效而 JDK 接口代理没有这个问题？→ JDK 代理拦截的是"接口方法调用入口"，与 final 无关；CGLIB 靠覆写，final 不可覆写。Boot 默认 CGLIB，所以更容易踩到。
- exposeProxy 的实现原理？→ 代理创建时把代理对象绑定到 ThreadLocal，`AopContext.currentProxy()` 从当前线程取回代理用于自调用转发。

---

### Q25｜AOP 在项目中的典型应用场景？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 日志与审计：方法出入参、耗时、操作留痕（`@Around` + `@annotation`）。
- 声明式事务：`@Transactional` 本身就是 AOP（`TransactionInterceptor`）。
- 权限/鉴权、限流、幂等：注解驱动，切面统一拦截校验。
- 缓存：`@Cacheable`/`@CacheEvict` 由 AOP 实现，方法级透明缓存。
- 接口加解密/脱敏、接口幂等锁、监控埋点（Micrometer `@Timed`）。

**详细解析**

设计模式：注解驱动切面（自定义注解 + 切点 `@annotation`）是工程上最可控的形态——注解即配置，语义显式，便于按需开关。

幂等切面示例骨架：

```java
@Around("@annotation(idempotent)")
public Object around(ProceedingJoinPoint pjp, Idempotent idempotent) throws Throwable {
    String key = buildKey(pjp, idempotent);            // 用户+方法+参数摘要
    Boolean ok = redisTemplate.opsForValue()
            .setIfAbsent(key, "1", idempotent.ttl());  // 占位
    if (Boolean.FALSE.equals(ok)) {
        throw new BizException("请勿重复提交");
    }
    return pjp.proceed();
}
```

选型提醒：能收敛为"注解 + 单一职责切面"的横切逻辑优先 AOP；需要"请求级"语义（如 CORS、编码）用 Filter，"Handler 级"（登录态解析）用 Interceptor（对比见 Q38）。

**高频追问**
- 切面里抛异常会怎样？→ 异常沿代理链向上传播，若外层有 @Transactional 且异常满足回滚规则则回滚事务——切面顺序与事务拦截器的叠加顺序由 @Order 决定。
- @Transactional 和自定义切面的默认顺序？→ 事务拦截器默认 `Ordered.LOWEST_PRECEDENCE`，自定义切面不指定时也在低优先级；要控制"先鉴权再开事务"需显式设置 @Order。

---

## 五、事务

### Q26｜Spring 的七种事务传播行为分别是什么含义？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 以"当前是否存在事务"为轴：REQUIRED（默认，有则加入、无则新建）、SUPPORTS（有则加入、无则非事务执行）、MANDATORY（必须有事务，否则抛 `IllegalTransactionStateException`）。
- 以"必须没有事务"为轴：NEVER（有事务则异常）、NOT_SUPPORTED（挂起当前事务、非事务执行）。
- 独立事务：REQUIRES_NEW（挂起当前、新建完全独立的事务）。
- 嵌套事务：NESTED（在当前事务内打保存点 Savepoint，内层可独立回滚到保存点，外层回滚会连带内层）。

**详细解析**

| 传播行为 | 当前有事务 | 当前无事务 | 关键点 |
| --- | --- | --- | --- |
| REQUIRED（默认） | 加入 | 新建 | 最常用；内外同一事务，一损俱损 |
| SUPPORTS | 加入 | 非事务 | 适合"有事务就跟随"的查询 |
| MANDATORY | 加入 | 抛异常 | 强制约束"必须在事务中被调用" |
| REQUIRES_NEW | 挂起后新建 | 新建 | 内外独立提交/回滚，两个物理事务 |
| NOT_SUPPORTED | 挂起，非事务执行 | 非事务 | 适合事务内执行耗时非库操作时隔离 |
| NEVER | 抛异常 | 非事务 | 与 MANDATORY 相反 |
| NESTED | 保存点嵌套 | 同 REQUIRED（新建） | 同一物理事务，保存点回滚 |

记忆分组：三个"跟随"（REQUIRED/SUPPORTS/MANDATORY 区别在于对无事务的态度）、两个"拒绝"（NOT_SUPPORTED/NEVER）、两个"新开"（REQUIRES_NEW 物理独立 / NESTED 逻辑嵌套）。

挂起的实现：`TransactionSynchronizationManager` 解绑当前资源，把连接放回挂起资源栈，内层事务拿新连接；结束后恢复。因此 REQUIRES_NEW 存在连接占用翻倍的问题（连接池要留足）。

**高频追问**
- NESTED 需要什么支持？→ JDBC 保存点（`SavepointManager`），`DataSourceTransactionManager` 支持；JPA 的 `JpaTransactionManager` 不支持 NESTED。
- REQUIRES_NEW 外层回滚会影响内层吗？→ 不会，内层已独立提交；反过来内层异常若传播出去才会导致外层回滚。

---

### Q27｜事务失效的常见场景有哪些？（十二连问汇总）　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 代理层失效：①同类自调用；②方法非 public；③类未被 Spring 管理（new 出来）；④注解标注在接口上而代理是 CGLIB。
- 事务语义失效：⑤异常被 try-catch 吞掉；⑥抛的是受检异常但未配 `rollbackFor`（默认只回滚 RuntimeException/Error）；⑦propagation 配错（如 NOT_SUPPORTED/NEVER）；⑧`@Transactional` 加在类上但被 `@Async` 组合改变线程。
- 环境/线程失效：⑨多线程中开启事务（事务绑定 ThreadLocal，子线程无事务上下文）；⑩数据库引擎不支持事务（MyISAM）；⑪多数据源未指定正确的 `TransactionManager`；⑫内层 REQUIRED 抛异常被外层 catch 后外层提交，抛 `UnexpectedRollbackException`（全局回滚标记已打）。

**详细解析**

逐条要点（按排查频率排序）：

1. **自调用**：根因同 Q24，只有代理调用才走 `TransactionInterceptor`。解法：拆类、注入自身代理、`AopContext.currentProxy()`。
2. **非 public**：Spring 代理模式下仅 public 方法支持事务拦截（`TransactionAttributeSource` 默认只检索 public），非 public **静默不生效**，无报错——最隐蔽。Spring 6 依旧如此（AspectJ 织入模式才支持非 public）。
3. **异常被吞**：拦截器只看"业务方法抛出的异常"，catch 后不抛等于没异常。
4. **默认回滚规则**：`RuntimeException` 和 `Error` 回滚；受检异常（如 `IOException`、自定义 checked 异常）默认提交，需 `@Transactional(rollbackFor = Exception.class)` 或让异常继承 RuntimeException。
5. **UnexpectedRollbackException**：内层（REQUIRED 加入同一事务）抛异常时已打全局 `rollback-only` 标记，外层 catch 后尝试提交，事务管理器发现标记只能回滚并抛出该异常——表现为"明明 catch 了还报错"。
6. **多线程**：事务资源绑定 `TransactionSynchronizationManager` 的 ThreadLocal；`@Async` 方法、自建线程池执行库操作都不在同一事务。
7. **接口注解 + CGLIB**：注解在接口上时 Spring 的注解事务检测能沿接口层级查找（`AnnotationTransactionAttributeSource` 支持 public 方法上的接口注解），但 CGLIB 代理场景下多数版本行为不可靠，**统一把注解写在实现类的方法上**。
8. **引擎与数据源**：MyISAM 无事务；多数据源要 `@Transactional(transactionManager = "xxx")` 指定。

**高频追问**
- 排查事务失效的第一步做什么？→ 确认调用链是否经过代理（是否自调用/是否容器管理），再看方法可见性与异常路径，最后查传播行为与异常类型匹配。
- readOnly=true 加了却还写入成功？→ readOnly 是优化建议，是否禁止写取决于底层实现（JPA 会拒绝，纯 JDBC 驱动可能只是提示），不能作为业务约束依赖。

---

### Q28｜REQUIRES_NEW 与 NESTED 的区别？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- REQUIRES_NEW：**两个独立物理事务**，内层挂起外层、拿新连接；内层提交/回滚互不影响外层（外层回滚不影响已提交的内层）。
- NESTED：**同一物理事务 + 保存点**；内层回滚只回滚到保存点，外层可捕获继续；外层回滚则内层连带回滚；内层不能先于外层独立提交。
- 资源占用：REQUIRES_NEW 需要额外数据库连接，连接池压力大；NESTED 无额外连接。
- 支持范围：NESTED 需要 JDBC 保存点支持（DataSourceTransactionManager），JPA 下不可用。

**详细解析**

语义选择：

- 内层是"必须成功的独立动作"（如记录操作日志、扣减短信额度，失败也不能拖累主流程，且主流程失败也不能撤销它）→ REQUIRES_NEW。
- 内层是"主事务的可选分支，失败了主流程可继续"（批量导入中单条失败跳过）→ NESTED。

```java
@Transactional
public void batchImport(List<Row> rows) {
    for (Row row : rows) {
        try {
            self.importOne(row);           // REQUIRED + 保存点 或 NESTED
        } catch (DataAccessException e) {
            // NESTED：仅回滚当前行，前面的行不受影响
            // REQUIRED：全局已打回滚标记，最终整体回滚！
        }
    }
}
```

上例体现核心差异：**同样 catch 内层异常，NESTED 能"部分成功"，REQUIRED 会整体回滚**。用 REQUIRES_NEW 则每行独立事务，逐行成败互不影响，但每行一个事务+连接，成本最高。

**高频追问**
- NESTED 在无事务上下文时行为？→ 退化为 REQUIRED（新建事务）。
- 为什么 JPA 不支持 NESTED？→ 保存点语义依赖 JDBC 连接的直接控制，JPA 的 EntityManager/事务资源包装下 `SavepointManager` 不可用。

---

### Q29｜@Transactional 的实现原理？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 本质：AOP + 事务抽象。`@EnableTransactionManagement` 注册 `InfrastructureAdvisorAutoProxyCreator`，为标注 `@Transactional` 的 Bean 生成代理，方法调用进入 `TransactionInterceptor`。
- 拦截器流程：按注解+传播行为决定事务开启方式（`getTransaction`）→ 执行业务 → 按异常是否匹配回滚规则决定 `commit`/`rollback`。
- 事务内"复用同一个连接"靠 **ThreadLocal**：`TransactionSynchronizationManager` 把 `ConnectionHolder` 绑定到当前线程，MyBatis/JdbcTemplate 通过 `DataSourceUtils.getConnection` 取到同一连接。

**详细解析**

核心组件链：

1. **事务管理器** `PlatformTransactionManager`（`getTransaction`/`commit`/`rollback`）：JDBC 场景实现是 `DataSourceTransactionManager`，JPA 是 `JpaTransactionManager`。
2. **事务定义** `TransactionDefinition`：传播行为、隔离级别、超时、只读——对应 `@Transactional` 属性。
3. **事务状态** `TransactionStatus`：标记新事务/保存点/回滚只读等运行态。

`DataSourceTransactionManager#doBegin` 关键动作：

```
Connection conn = dataSource.getConnection();
conn.setAutoCommit(false);                 // 关闭自动提交
TransactionSynchronizationManager.bindResource(ds, new ConnectionHolder(conn));
```

MyBatis-Spring 的 `SpringManagedTransaction` 打开连接时调 `DataSourceUtils.getConnection(dataSource)`，内部先查 ThreadLocal——**有绑定就复用事务连接，所以 Mapper 操作与事务处于同一连接**；无绑定则每次新连接（无事务状态）。

提交/回滚后 `cleanupAfterCompletion` 解绑 ThreadLocal、归还连接、恢复挂起的外层事务资源（REQUIRES_NEW 场景）。

**高频追问**
- 为什么子线程拿不到事务？→ 连接绑定在 ThreadLocal，线程栈切换后上下文不可见；需要事务跨线程只能用编程式事务分别管理。
- 事务方法内部再调用另一个 @Transactional 方法（REQUIRED）会发生什么？→ 拦截器发现已有事务，直接加入（不新建连接），只更新事务状态的参与计数。

---

### Q30｜只读事务与事务超时的作用与原理？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- `readOnly=true`：向底层提示"只做读"，JPA/Hibernate 会将 FlushMode 设为 `MANUAL` 跳过脏检查、部分驱动开启只读优化；**是优化提示不是强制约束**（纯 JDBC 场景写入可能不报错）。
- `timeout=n`（单位秒）：从事务开始计时，超时抛 `TransactionTimedOutException`；底层通过在 `DataSourceUtils#applyTransactionTimeout` 校验剩余时间实现。
- 两者都只在**新事务**生效——加入已有事务（REQUIRED 命中已有事务）时配置被忽略。

**详细解析**

readOnly 的实际收益：

1. Hibernate/JPA：跳过快照与脏检查，查询型方法显著减少内存与比较开销。
2. MySQL JDBC 驱动：`useLocalSessionState` 等优化、部分场景设置 `SET SESSION TRANSACTION READ ONLY`。
3. 语义自文档化：读方法集中标注，团队约定清晰。

timeout 细节：校验点在各次 `Statement` 创建时（`applyTimeout`），并非数据库侧强制；真正的 SQL 级超时还要配合 `mybatis.default-statement-timeout`/`spring.jpa.properties.jakarta.persistence.query.timeout` 等语句级超时。

**高频追问**
- readOnly=true 时写入一定失败吗？→ 不一定，取决于实现：JPA 会抛异常（事务只读），DataSourceTransactionManager + 原生 JDBC 多数情况下只是提示。
- 事务超时和数据库锁等待超时是什么关系？→ 前者是应用侧逻辑计时（整个事务），后者是数据库行锁等待（单条语句），两者独立，都要配。

---

### Q31｜什么是大事务？如何优化？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 大事务：事务范围过长/过宽——事务内包含 RPC 调用、MQ 发送、文件 IO、大结果集查询等，导致连接长时间占用、锁范围扩大、主从延迟、回滚代价高。
- 优化主线：**缩小事务边界**——把非 DB 操作移出事务，DB 写操作聚合紧凑化。
- 手段：编程式事务精确圈定范围、批量拆分分批提交、`@Transactional` 下的 MQ 消息用事务消息/本地消息表、只读操作移出并单独 readOnly。

**详细解析**

典型反例与改法：

```java
// 反例：整个方法被事务包裹
@Transactional
public void syncData() {
    rpcCall();                       // 事务内远程调用：连接被白白占用
    List<Row> all = queryHuge();     // 事务内大查询
    rows.forEach(row -> mapper.update(row)); // 循环单条更新
}

// 正解：事务只圈住写操作
public void syncData() {
    var dto = rpcCall();
    var rows = queryHuge();
    transactionTemplate.executeWithoutResult(status ->
        batchMapper.updateBatch(rows));   // 一次批量写，事务极短
    mqSendAfterCommit(dto);               // 事务外发送，或用事务同步器
}
```

补充手段：

1. **事务提交后再发 MQ**：`TransactionSynchronizationManager.registerSynchronization` 的 `afterCommit` 回调，避免"消息发了事务却回滚"。
2. **分批提交**：每 500 条一个事务，控制单事务行数与锁持有时间。
3. **事务内禁止事项清单**：RPC、HTTP、MQ 同步发送、文件/Redis 大 IO、`Thread.sleep`。
4. **监控**：慢事务日志（如 Druid `transactionMillisThreshold`）、`show engine innodb status` 中的长事务。

**高频追问**
- 如何发现线上大事务？→ MySQL `information_schema.innodb_trx` 查 `trx_started` 久远的事务；应用侧用 Micrometer 计录事务耗时 P99。
- 拆分事务后一致性怎么办？→ 单库内短事务 + 消息表/事务消息保证最终一致，或补偿任务兜底。

---

### Q32｜编程式事务怎么用？什么场景优于声明式？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 首选 `TransactionTemplate`（Spring 提供回调式封装，自动提交/回滚/释放）；底层是 `PlatformTransactionManager` 手动 `getTransaction`/`commit`/`rollback`。
- 优于声明式的场景：只把方法中的一小段纳入事务、事务范围由运行时条件决定、需要精确控制回滚粒度。
- 代价：代码侵入；大规模使用可读性下降。

**详细解析**

```java
@Bean
public TransactionTemplate transactionTemplate(PlatformTransactionManager tm) {
    return new TransactionTemplate(tm);
}

// 使用
transactionTemplate.execute(status -> {
    orderMapper.insert(order);
    if (!stockEnough()) {
        status.setRollbackOnly();      // 手动标记回滚，无需抛异常
        return null;
    }
    return order.getId();
});
```

对比声明式：

| 维度 | @Transactional | TransactionTemplate |
| --- | --- | --- |
| 粒度 | 整个方法 | 代码块级别 |
| 自调用失效 | 存在 | 不存在（无代理参与） |
| 回滚控制 | 异常驱动 | 异常驱动或 `setRollbackOnly` |
| 可读性 | 高 | 一般 |

注意：`TransactionTemplate` 是线程安全的，可作为单例注入复用；默认传播行为 REQUIRED，可通过 `setPropagationBehavior` 定制。

**高频追问**
- 编程式事务还会有自调用问题吗？→ 不会，它不走代理，直接调用事务管理器，方法内任意位置都能圈事务。
- setRollbackOnly 和抛异常的区别？→ 前者"安静地回滚"不产生异常栈；后者同时把异常向上传播给调用方。

---

### Q33｜@Transactional 的隔离级别如何设置？与数据库隔离级别如何配合？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 注解：`@Transactional(isolation = Isolation.REPEATABLE_READ)`；`DEFAULT` 表示采用数据库默认（MySQL 默认 RR，PostgreSQL/Oracle/SQL Server 默认 RC）。
- 隔离级别只在**开启新事务**时通过连接设置生效；REQUIRED 加入已有事务时设置不生效。
- 事务回滚默认规则与隔离级别相互独立：回滚看异常类型，隔离看并发可见性。

**详细解析**

Spring 的 `Isolation` 枚举与标准四级一一对应，额外提供 `DEFAULT`。设置路径：`DataSourceTransactionManager#doBegin` 中 `con.setTransactionIsolation(level)`——**新物理事务才会执行这行**，因此：

1. REQUIRED 且当前无事务 → 生效。
2. REQUIRED 且加入已有事务 → 该属性被忽略（沿用外层）。
3. REQUIRES_NEW/NESTED（新建）→ 生效（NESTED 同一连接上保存点，隔离级别沿用外层，实际上对同一连接再次 set 隔离级别不影响当前事务，以新建事务语义为准）。

并发问题的对应关系（结合 DB 专题）：读未提交→脏读；读已提交→不可重复读；可重复读→幻读（MySQL RR 通过间隙锁较大程度避免）；串行化→完全隔离。业务上 MySQL 常用 RR 兜底，热点计数用原子更新（`UPDATE ... SET x = x - 1 WHERE stock > 0`）代替依赖隔离级别。

**高频追问**
- 为什么不建议随意提升隔离级别？→ 隔离级别越高锁与 MVCC 版本链开销越大，并发性能下降明显；正确路径通常是"低隔离 + 乐观锁/原子 SQL"。
- isolation 配置不生效怎么排查？→ 先确认方法是否真的新开了事务（传播行为、自调用），再看数据源是否被连接池覆盖（部分池化组件有 transactionIsolation 默认值）。

---

## 六、Spring MVC 与框架扩展

### Q34｜Spring MVC 处理一个请求的完整流程？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 入口是 `DispatcherServlet#doDispatch`，主线九步：查 HandlerMapping → 得 HandlerExecutionChain（Handler + 拦截器）→ 选 HandlerAdapter → 拦截器 preHandle → 执行 Handler（参数解析、调用 Controller）→ 返回值处理（@ResponseBody 直接写响应 / ModelAndView 走视图渲染）→ 拦截器 postHandle → 渲染/写出 → 触发 afterCompletion。
- 异常统一交给 `HandlerExceptionResolver` 体系（含 `@ExceptionHandler`）处理。
- Spring 6 中 `@RequestMapping` 方法封装为 `HandlerMethod`，参数绑定/消息转换由 `RequestMappingHandlerAdapter` 协调。

**详细解析**

详细流程（`doDispatch` 内部顺序）：

1. `getHandler(request)`：遍历 `HandlerMapping`（`RequestMappingHandlerMapping` 按 URL+方法+produces 匹配 `@RequestMapping`），返回 `HandlerExecutionChain`（目标 HandlerMethod + 一组 `HandlerInterceptor`）。
2. `getHandlerAdapter(handler)`：遍历 `HandlerAdapter`，`RequestMappingHandlerAdapter` 支持 `HandlerMethod` 类型。
3. 依次执行拦截器 `preHandle`（true 放行，false 短路并触发已执行拦截器的 afterCompletion）。
4. `ha.handle(...)`：参数解析（`HandlerMethodArgumentResolver` 27+ 种，`@RequestParam`/`@RequestBody`/`@PathVariable` 等）、数据校验（`WebDataBinder` + `@Valid`）、反射调用 Controller 方法。
5. 处理返回值（`HandlerMethodReturnValueHandler`）：`@ResponseBody` 由 `RequestResponseBodyMethodProcessor` 经 `HttpMessageConverter` 序列化写出；页面跳转返回 `ModelAndView`。
6. 异常：业务抛出后进入 `processDispatchResult` → `HandlerExceptionResolverComposite` 按优先级解析（`ExceptionHandlerExceptionResolver` 即 `@ExceptionHandler` 最先）。
7. 拦截器 `postHandle`（渲染前）→ 视图渲染或响应已写出 → `triggerAfterCompletion`（finally 语义，异常也执行）。

**高频追问**
- preHandle 返回 false 后会走哪些回调？→ 后续拦截器不再执行，已执行的 preHandle 对应的 afterCompletion 会逆序触发。
- 请求找不到 Handler 会怎样？→ 404（`NoHandlerFoundException` 只有开启 `spring.mvc.throw-exception-if-no-handler-found` 且关闭静态资源兜底时才抛成异常进入异常处理体系）。

---

### Q35｜HandlerMapping 与 HandlerAdapter 的体系设计意图？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- HandlerMapping 负责"URL → 谁来处理"的映射；HandlerAdapter 负责"统一方式调用不同形态的 Handler"，两者都是策略接口、可插拔。
- 典型 Mapping：`RequestMappingHandlerMapping`（注解）、`BeanNameUrlHandlerMapping`（Bean 名 /hello 形式）、`RouterFunctionMapping`（函数式端点）；Boot 默认使用 RequestMappingHandlerMapping 为主。
- 设计意图是**适配器模式**：DispatcherServlet 只认 Adapter，新增一种 Handler 形态（如函数式）只需新增一对 Mapping+Adapter，核心流程不变。

**详细解析**

协作流程：`getHandler` 返回的 Handler 是"任意类型"（HandlerMethod、RouterFunction、Controller 接口实现等），`getHandlerAdapter` 用 `supports()` 逐个探测，找到能执行它的 Adapter。这就是开放扩展的核心：`HandlerAdapter` 屏蔽 Handler 形态差异。

Spring 6 要点：

- `@RequestMapping` 方法统一封装为 `HandlerMethod`（Bean + Method 的载体），跨功能复用（拦截器可拿到方法注解做鉴权）。
- 内嵌容器是 Servlet 栈（DispatcherServlet）；WebFlux 是 `DispatcherHandler`（Reactive 栈，同名机制移植）——两者接口体系平行，不要混淆。

**高频追问**
- 拦截器里如何知道目标方法上的注解？→ `preHandle` 的 `handler` 参数强转 `HandlerMethod`，`getMethodAnnotation(XXX.class)` 获取注解——拦截器因此比 Filter 更"懂 MVC"。
- 自定义 HandlerMapping 有什么用？→ 特殊路由（如按租户动态路由、灰度分发），注册自定义 Mapping 并设置 `@Order` 排在默认 Mapping 之前。

---

### Q36｜@ControllerAdvice 全局异常处理怎么工作？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `@RestControllerAdvice`（= `@ControllerAdvice` + `@ResponseBody`）承载 `@ExceptionHandler` 方法，统一捕获所有 Controller 抛出的异常。
- 匹配顺序：Controller 本类的 `@ExceptionHandler` 优先于 Advice；Advice 之间按异常类型的匹配精确度（继承深度）优先。
- Spring 6 新增 `ProblemDetail`（RFC 9457/7807 标准）支持标准化错误响应体。

**详细解析**

执行链：异常被 `ExceptionHandlerExceptionResolver` 捕获 → 用 `ExceptionHandlerMethodResolver` 在"本类 + Advice"中寻找参数类型最匹配的方法 → 反射调用（支持注入 `HttpServletRequest`、异常对象、绑定参数）→ 返回值写响应。

典型模板：

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BizException.class)
    public ProblemDetail handleBiz(BizException e) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("业务异常");
        pd.setProperty("code", e.getCode());
        return pd;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValid(MethodArgumentNotValidException e) {
        var pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setProperty("errors", e.getBindingResult().getFieldErrors());
        return pd;
    }
}
```

易错点：

1. Advice 捕获的是 **MVC 阶段**的异常；过滤器阶段异常（如鉴权 Filter）到不了这里，需要 `ErrorPageFilter`/自定义 ErrorController。
2. `@Transactional` 场景下异常处理器的执行不影响已回滚的事务（事务在 AOP 层已结束）。
3. 返回值若想统一响应结构，注意别把 `HttpMessageNotWritableException` 再次抛入死循环（Spring 会检测并跳过）。

**高频追问**
- 多个 Advice 的优先级如何控制？→ `@Order` 值小的 Advice 先被检索；同 Advice 内按异常继承距离最近者胜出。
- @ExceptionHandler 能拦截拦截器 preHandle 抛的异常吗？→ 能。doDispatch 会捕获整个执行流程的异常（含 preHandle），并交给 HandlerExceptionResolver 链处理，`@ControllerAdvice` 的 `@ExceptionHandler` 可正常命中；注意此时目标方法尚未执行。

---

### Q37｜参数解析与消息转换的机制？如何自定义 Converter？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 参数解析：`HandlerMethodArgumentResolver` 策略链，`@RequestParam`/`@PathVariable` 走 `RequestParamMethodArgumentResolver` 等，`@RequestBody` 走 `RequestResponseBodyMethodProcessor`（组合了消息转换 + 校验）。
- 消息转换：`HttpMessageConverter` 接口，请求反序列化与响应序列化统一走它（JSON 用 `MappingJackson2HttpMessageConverter`，基于 Jackson）。
- 自定义转换两条路：类型转换用 `Converter<S,T>` 注册进 `FormatterRegistry`（表单/路径参数），请求体 JSON 定制用 `HttpMessageConverter` 或直接定制 Jackson `ObjectMapper`。

**详细解析**

区分两个"转换"：

1. **类型转换**：String → 目标类型（表单参数、路径变量），如 `2024-01-01` → `LocalDate`。实现 `Converter<String, LocalDate>`，通过 `WebMvcConfigurer#addFormatters` 注册（Spring Boot 下 `ApplicationConversionService` 已自动装配，也可 `@Component` 让其被收集）。
2. **内容协商转换**：请求体/响应体与 Java 对象的序列化，走 `HttpMessageConverter`。常见定制：改 ObjectMapper（`Jackson2ObjectMapperBuilderCustomizer`）、增删 Converter（`configureMessageConverters` 追加、`extendMessageConverters` 在默认之后调整）。

校验联动：`@Valid`/`@Validated` 失败抛 `MethodArgumentNotValidException`（@RequestBody）或 `BindException`（表单），由 Q36 的全局异常统一处理。

**高频追问**
- @RequestBody 能否自己写 ArgumentResolver 替代？→ 可以，实现 `HandlerMethodArgumentResolver` 并注册 `WebMvcConfigurer#addArgumentResolvers`，典型用于"自定义注解解析当前登录用户"。
- 请求 Content-Type 不匹配会怎样？→ 415 Unsupported Media Type；可接受类型由 Controller `consumes` 与 Converter `supports` 共同决定。

**代码示例**

```java
@Component
public class StringToLocalDateConverter implements Converter<String, LocalDate> {
    @Override
    public LocalDate convert(String source) {
        return LocalDate.parse(source, DateTimeFormatter.ofPattern("yyyy-MM-dd"));
    }
}
```

---

### Q38｜拦截器、过滤器、AOP 的区别与执行顺序？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 过滤器 Filter：Servlet 规范组件，容器级，拦截**所有请求**（含静态资源），在 DispatcherServlet 之前；基于回调链 `doFilter`。
- 拦截器 HandlerInterceptor：Spring MVC 组件，只拦截进入 DispatcherServlet 的 Handler 请求，可拿到 HandlerMethod；是 Spring Bean，可注入依赖。
- AOP：方法级代理增强，粒度最细，面向 Bean 的任意方法（不限于 Web 层）。
- 执行顺序：Filter → DispatcherServlet → Interceptor.preHandle → AOP → Controller → AOP 后置 → postHandle → 视图/响应 → afterCompletion → Filter 出栈。

**详细解析**

| 维度 | Filter | Interceptor | AOP |
| --- | --- | --- | --- |
| 规范来源 | Jakarta Servlet | Spring MVC | Spring AOP |
| 生效范围 | 全部请求 | 进入 MVC 的请求 | 任意 Bean 方法 |
| 能否拿到 Handler 信息 | 不能 | 能（HandlerMethod） | 能（切点元数据） |
| 能否注入 Spring Bean | 能（容器管理的 Filter） | 能 | 能 |
| 是否受异常处理体系管 | 否（靠 ErrorPage） | postHandle 后可走异常解析 | 异常向调用方传播 |
| 典型用途 | 编码、CORS、安全链 | 登录态、日志、权限预处理 | 事务、缓存、审计 |

选型原则：**离协议近的用 Filter，离业务近的用 AOP，中间地带（Handler 相关前置逻辑）用 Interceptor**。比如 Spring Security 的鉴权在 Filter 层（`springSecurityFilterChain`），登录用户解析在 Interceptor，操作日志与事务在 AOP。

**高频追问**
- 拦截器 postHandle 对 @ResponseBody 生效吗？→ 几乎无效：响应体在 Handler 执行时已通过 MessageConverter 写出（`@ResponseBody` 场景），postHandle 修改 ModelAndView 无意义；要改响应应使用 ResponseBodyAdvice。
- Filter 之间如何排序？→ 实现 `Ordered` 或用 `FilterRegistrationBean#setOrder`；`springSecurityFilterChain` 默认很靠前。

---

### Q39｜Spring 事件机制怎么用？与事务、异步如何配合？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 三要素：`ApplicationEventPublisher#publishEvent` 发布、事件对象（继承 `ApplicationEvent` 或任意 POJO，Spring 4.2+ 支持任意对象）、`@EventListener` 监听。
- 默认**同步**执行：监听器与发布者在同一线程，串行；需要异步用 `@Async` + `@EnableAsync`。
- 事务联动用 `@TransactionalEventListener(phase = AFTER_COMMIT)`：事务提交后才处理监听逻辑，避免"事务回滚了副作用已发生"。

**详细解析**

典型场景：订单创建成功后发通知、清缓存、同步 ES——用事件解耦主流程与下游动作。

```java
@Service
@RequiredArgsConstructor
public class OrderService {
    private final ApplicationEventPublisher publisher;

    @Transactional
    public void create(Order order) {
        orderMapper.insert(order);
        publisher.publishEvent(new OrderCreatedEvent(order.getId())); // 同一事务内发布
    }
}

@Component
public class OrderEventHandler {
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCreated(OrderCreatedEvent event) { ... } // 提交后才执行
}
```

细节：

1. `@EventListener` 直接标注在方法上，参数类型即事件类型；支持条件表达式 `condition = "#event.amount > 100"`（SpEL）。
2. 容器生命周期事件：`ContextRefreshedEvent`（refresh 完成）、`ContextClosedEvent`（关闭）等，监听它们做启动后初始化/停机清理。
3. 同一事务内普通 `@EventListener` 与主流程同生共死（同事务、同步）；`AFTER_COMMIT` 监听器**不能再参与该事务**（已提交），其内部的 DB 操作会新开事务。
4. `@Async` 监听器抛异常只会进 `AsyncUncaughtExceptionHandler`，不影响主流程——需要失败兜底就自己 catch。

**高频追问**
- 事件发布是在事务提交前还是提交后？→ publishEvent 调用点在事务内就是"提交前"，AFTER_COMMIT 监听器保证逻辑在提交后执行；顺序敏感的逻辑必须用 TransactionPhase 显式声明。
- 事件监听器之间有顺序吗？→ 监听器方法实现 Ordered 或加 @Order 可排序；同一事件的多监听器同步模式下按序执行。

---

### Q40｜Spring 有哪些常用的扩展点？（盘点）　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 容器级：`BeanFactoryPostProcessor`（改 BeanDefinition）、`BeanDefinitionRegistryPostProcessor`（注册新定义，如 `ConfigurationClassPostProcessor`）、`ImportSelector`/`ImportBeanDefinitionRegistrar`（编程式导入）。
- Bean 级：`BeanPostProcessor`（初始化前后增强，AOP 的载体）、`InstantiationAwareBeanPostProcessor`（实例化/属性填充介入）、Aware 系列回调、`InitializingBean`/`DisposableBean`。
- 应用级：`ApplicationListener`/`@EventListener`、`SmartLifecycle`、`FactoryBean`、`ApplicationRunner`。
- Spring Boot 专属：`EnvironmentPostProcessor`（环境准备前改配置）、`ApplicationContextInitializer`、自动配置体系本身。

**详细解析**

按"介入时机"排序的扩展点全景：

| 时机 | 扩展点 | 典型实现 |
| --- | --- | --- |
| 环境准备 | `EnvironmentPostProcessor`、`ApplicationContextInitializer` | 日志系统初始化、配置解密 |
| BeanDefinition 阶段 | `BeanDefinitionRegistryPostProcessor` → `BeanFactoryPostProcessor` | 配置类解析、`@MapperScan` 注册 |
| Bean 创建阶段 | `InstantiationAwareBeanPostProcessor`、`Aware`、`BeanPostProcessor` | `@Autowired` 注入、AOP 代理 |
| 初始化阶段 | `@PostConstruct` → `InitializingBean` → init-method | 自定义初始化 |
| 就绪阶段 | `SmartInitializingSingleton`、`SmartLifecycle#start`、Runner、`ContextRefreshedEvent` | 缓存预热、定时任务启动 |
| 运行期 | `ApplicationEventPublisher`/`@EventListener`、`BeanNameAware` 动态 getBean | 领域事件解耦 |
| 关闭阶段 | `@PreDestroy`、`SmartLifecycle#stop`、`ContextClosedEvent` | 资源释放、优雅停机 |

使用原则：**能用现成注解就不写 BPP**；实现 BPP/BFPP 时注意它是全局组件，必须轻量、无状态，且避免在 BPP 里过早触发 Bean 创建（破坏懒加载与依赖时序）。

**高频追问**
- BeanFactoryPostProcessor 与 BeanPostProcessor 执行顺序？→ 所有 BFPP（含 RegistryPostProcessor）在 Bean 实例化前执行完；BPP 注册好后随每个 Bean 的创建回调。
- 为什么 BPP 里不要依赖普通业务 Bean？→ BPP 自身也走生命周期且注册很早，直接注入业务 Bean 会提前实例化它们，破坏容器规划；需要时用 ObjectProvider 惰性获取。
