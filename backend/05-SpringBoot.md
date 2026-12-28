# Spring Boot 面试八股

> 版本基准：Spring Boot 3.x（基于 Spring Framework 6 / Java 17+，涉及 2.x 差异时单独标注）

## 目录

- 一、自动装配（Q1~Q8）
- 二、启动流程（Q9~Q13）
- 三、配置与外部化（Q14~Q18）
- 四、Web 与内嵌容器（Q19~Q23）
- 五、监控与运维（Q24~Q30）

---

## 一、自动装配

### Q1｜Spring Boot 相对 Spring 解决了什么问题？　`难度 ★☆☆☆☆`　`频率 高频`

**答案速记**
- 约定优于配置：提供大量默认配置，把"装配"从开发者手里接管。
- 起步依赖（starter）：一套依赖聚合方案，统一管理版本，避免依赖冲突。
- 自动装配：按 classpath 与已注册 Bean 的条件，自动注册框架所需的 Bean。
- 内嵌 Servlet 容器：应用打成 jar 直接 `java -jar` 运行，摆脱外部容器部署。
- 生产就绪特性：Actuator 提供监控端点、metrics、健康检查。

**详细解析**

Spring 时代的痛点与 Boot 的解法映射：

| Spring 痛点 | Spring Boot 方案 |
| --- | --- |
| 大量 XML/JavaConfig 样板 | 自动装配（@EnableAutoConfiguration） |
| 依赖版本手工对齐、冲突频发 | starter 依赖（spring-boot-starter-web 等） |
| 需要外部 Tomcat + war 包 | 内嵌 Tomcat/Undertow，fat jar 直接运行 |
| 配置分散难管理 | application.yml 统一外部化配置 + profile |
| 缺乏生产监控 | Actuator + Micrometer |

本质：Spring Boot 没有替代 Spring 的核心（IoC/AOP/MVC 一脉相承），它是在 Spring 之上的**约定与自动化层**，核心价值是"把整合工作标准化"。

**高频追问**
- Spring Boot 是怎么做到"开箱即用又可定制"的？→ 自动配置全部基于条件注解，用户自定义的 Bean 存在时（@ConditionalOnMissingBean）自动配置让位，即"用户配置优先"。
- Spring Boot 3 相比 2.x 最显著的变化？→ javax→jakarta、Java 17 基线、自动配置注册从 spring.factories 迁移到 AutoConfiguration.imports、可观测体系升级（Micrometer Tracing）、AOT/原生镜像支持。

---

### Q2｜@SpringBootApplication 由哪些注解组成？各自作用？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `@SpringBootConfiguration`：本质是 `@Configuration`，标识主类是配置类（proxyBeanMethods 默认 false 的轻量语义）。
- `@EnableAutoConfiguration`：打开自动装配开关，触发 AutoConfigurationImportSelector 加载候选配置。
- `@ComponentScan`：组件扫描，默认扫描主类所在包及子包的 `@Component` 系注解。

**详细解析**

三个注解的协作关系：

1. `@ComponentScan` 负责**用户自己的 Bean**（Controller/Service/Repository/自定义配置类）。主类必须放在根包（或用 `scanBasePackages` 显式指定），否则扫描不到。
2. `@EnableAutoConfiguration` 负责**框架的 Bean**（DispatcherServlet、ObjectMapper、数据源、模板引擎等），扫描的是 jar 包内 `AutoConfiguration.imports` 文件中的配置类。
3. `@SpringBootConfiguration` 让主类同时可写 `@Bean` 方法。

常用定制：

```java
@SpringBootApplication(exclude = {DataSourceAutoConfiguration.class})
@SpringBootApplication(scanBasePackages = "com.demo")
```

注意：`exclude` 只能排除自动配置类，不能排除组件扫描；`@ComponentScan(excludeFilters = ...)` 才管扫描排除。

**高频追问**
- 主类放在包层级不规范的包里会发生什么？→ 扫描范围不对，部分 Bean 丢失，典型报错是依赖注入失败（Bean 不存在），排查第一步就是确认主类位置或显式 scanBasePackages。
- 自动配置类和自己写的 @Configuration 会冲突吗？→ 一般不会：自动配置用 @ConditionalOnMissingBean 等条件，用户 Bean 先注册则自动配置让位；冲突场景多为 Bean 名重复或条件失效，可通过 exclude 排除自动配置解决。

---

### Q3｜自动装配的原理是什么？（核心必考）　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 入口：`@EnableAutoConfiguration` 通过 `@Import(AutoConfigurationImportSelector.class)` 导入选择器。
- 候选加载：从所有 jar 的 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 读取全限定类名（每行一个）；Spring Boot 2.7 之前是 `META-INF/spring.factories` 的 `EnableAutoConfiguration` key，**3.0 起自动装配只认 imports 文件**。
- 过滤与排序：先用 `@AutoConfiguration`（组合 `@Configuration`）标注，再经 `OnClassCondition` 等 `@Conditional` 条件过滤、按 `@AutoConfigureBefore/After` 与 `@AutoConfigureOrder` 排序。
- 执行时机：AutoConfigurationImportSelector 是 **DeferredImportSelector**，在所有用户配置类解析完之后才执行——保证条件评估（尤其是 @ConditionalOnMissingBean）时用户 Bean 定义已存在。

**详细解析**

完整链路：

```
@SpringBootApplication
  └─ @EnableAutoConfiguration
       └─ @Import(AutoConfigurationImportSelector.class)   // DeferredImportSelector
            ├─ getCandidateConfigurations()  → 读 AutoConfiguration.imports
            ├─ 去重、exclude 排除、AutoConfigurationImportListener 回调
            ├─ ConfigurationClassFilter + OnClassCondition 初筛（字节码层面查类是否存在）
            └─ AutoConfigurationGroup#sortAutoConfigurations 排序后注册为普通配置类
                 └─ 各自动配置类内部再经 @ConditionalOnBean/@ConditionalOnMissingBean 等精筛
```

关键设计点：

1. **DeferredImportSelector 的延迟性**：配置类解析分两批——普通 `@Import` 立即处理，DeferredImportSelector 收集到 `process` 完成后的 `selectImports` 阶段统一处理。这让自动配置"最后上场"，能看到完整的用户 BeanDefinition 集合。
2. **两阶段过滤**：类路径级过滤（`OnClassCondition`，避免加载不存在的类触发 NoClassDefFoundError）与 Bean 级过滤（`OnBeanCondition`，需 BeanDefinition 就绪）分离，分别对应可行性判断与优先级判断。
3. **Spring Boot 3 的 `@AutoConfiguration`**：取代裸 `@Configuration`，内置 `proxyBeanMethods = false`，并承载 before/after 语义。

**高频追问**
- 为什么自动配置类几乎都是 @ConditionalOnMissingBean？→ 实现"用户配置优先、框架兜底"：用户自定义了 `ObjectMapper`，Jackson 自动配置就不重复注册，避免覆盖。
- spring.factories 在 Boot 3 中彻底废除了吗？→ 自动配置注册废除（迁移到 imports 文件），但 spring.factories 仍用于少量非自动配置扩展（如部分 Listener/EnvironmentPostProcessor 注册），注意区分。

---

### Q4｜@Conditional 条件注解的实现原理与常用派生注解？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 核心是 `@Conditional(XxxCondition.class)`，容器在注册 BeanDefinition 前回调 `matches(ConditionContext, AnnotatedTypeMetadata)`，false 则跳过注册。
- 常用派生：`@ConditionalOnClass`/`OnMissingClass`（类路径）、`@ConditionalOnBean`/`OnMissingBean`（容器 Bean）、`@ConditionalOnProperty`（配置属性）、`@ConditionalOnWebApplication`/`OnMissingWebApplication`（应用类型）、`@ConditionalOnResource`、`@ConditionalOnExpression`。
- 实现层面：`OnClassCondition` 用 ASM 读取字节码元数据判断类存在性（避免真实 ClassLoader 加载）；`OnBeanCondition` 依赖 BeanDefinition 注册顺序，自动配置类评估时用户 Bean 已就绪。

**详细解析**

ConditionContext 提供四样判断素材：`BeanFactory`（查 Bean/注册器）、`ClassLoader`（查类）、`Environment`（查配置）、`Registry`（读 BeanDefinition 的注解元数据）。

派生注解语义速查：

| 注解 | 含义 | 典型用途 |
| --- | --- | --- |
| @ConditionalOnClass | 类路径存在指定类 | 依赖存在才启用该功能（自动装配的可行性开关） |
| @ConditionalOnMissingBean | 容器中无该类型 Bean | 用户配置优先 |
| @ConditionalOnBean | 容器中已有该类型 Bean | 依赖其他 Bean 存在（顺序敏感） |
| @ConditionalOnProperty | 配置满足 name/havingValue/matchIfMissing | 功能开关（如 xx.enabled） |
| @ConditionalOnWebApplication | Servlet/Reactive 环境 | Web 相关组件 |
| @ConditionalOnExpression | SpEL 表达式为真 | 复杂组合条件 |

易错点：`@ConditionalOnBean` 在**用户配置类**中使用不可靠——用户配置解析早于自动配置，此刻很多 Bean 还没注册；它设计上主要用于自动配置类内部。多条件注解并存时是 AND 关系，OR 需要自定义 Condition 或 `@ConditionalOnExpression`。

**高频追问**
- 为什么 @ConditionalOnClass 不直接 Class.forName？→ 可能抛 ClassNotFoundException/LinkageError，Boot 用 ASM 读 .class 元数据判断，且配合 FilteringSpringBootCondition 在读取 imports 阶段就先过滤一遍。
- 如何自定义条件注解？→ 实现 Condition 接口 + 定义组合 @Conditional 的注解；匹配失败时建议实现 `getMatchOutcome`（继承 SpringBootCondition）让 --debug 报告可读。

---

### Q5｜如何写一个自定义 starter？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 命名约定：官方是 `spring-boot-starter-xxx`，第三方是 `xxx-spring-boot-starter`。
- 推荐双模块：`xxx-autoconfigure`（配置逻辑）+ `xxx-spring-boot-starter`（仅聚合依赖，依赖 autoconfigure 模块）。
- 核心三件套：`@AutoConfiguration` 配置类（组合条件注解）、`@ConfigurationProperties` 属性类、`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 注册文件。

**详细解析**

步骤拆解：

1. **属性类**：`@ConfigurationProperties(prefix = "demo.sms")`，承载用户可配项。
2. **服务实现类**：普通组件，构造器注入属性类。
3. **自动配置类**：

```java
@AutoConfiguration
@ConditionalOnClass(SmsClient.class)
@EnableConfigurationProperties(SmsProperties.class)
public class SmsAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public SmsClient smsClient(SmsProperties properties) {
        return new SmsClient(properties);
    }
}
```

4. **注册文件**：`src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`，内容一行：

```
com.demo.sms.SmsAutoConfiguration
```

5. **starter 模块**：`pom.xml` 只声明对 autoconfigure 模块和运行必需依赖的聚合，无代码。

使用方引入 starter 依赖 → 自动装配生效 → 用户可用 `@ConfigurationProperties` 配置、也可自己定义 `SmsClient` Bean 覆盖默认实现（@ConditionalOnMissingBean 让位）。

**高频追问**
- 为什么 starter 本身不写代码？→ 职责分离：starter 只是"依赖说明书"，便于版本升级时分别演进配置逻辑与依赖清单。
- 属性类如何在 IDE 中获得提示？→ 引入 `spring-boot-configuration-processor` 注解处理器，编译期生成 `spring-configuration-metadata.json`。

---

### Q6｜自动装配如何排除？如何排查自动装配不生效？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 排除方式：`@SpringBootApplication(exclude = XxxAutoConfiguration.class)`（按类）、`excludeName`（按类名，应对类不在 classpath）、配置文件 `spring.autoconfigure.exclude=com.x.A,com.x.B`。
- 排查利器：`--debug` 启动或日志级别调 `org.springframework.boot.autoconfigure=DEBUG`，输出 **CONDITIONS EVALUATION REPORT**。
- 报告四段：Positive matches（命中）、Negative matches（未命中及原因）、Exclusions（显式排除）、Unconditional classes（无条件注册）。

**详细解析**

排查思路链：

1. **先确认候选是否加载**：报告里搜配置类名，Negative 会给出具体失败条件（如 `@ConditionalOnClass did not find required class 'org.x.Y'`）——多半是依赖没引入。
2. **再确认 Bean 是否被覆盖**：`@ConditionalOnMissingBean` 因用户已注册同类型 Bean 而跳过，属正常让位。
3. **属性问题**：`@ConditionalOnProperty` 不满足（name 拼写错、havingValue 不匹配、默认 matchIfMissing=false 而未配置）。
4. **顺序问题**：自动配置 A 依赖 B 的 Bean，但 B 排在 A 之后注册，`@ConditionalOnBean` 失败——用 `@AutoConfigureBefore/After` 纠正。
5. **排除即失效**：确认 `spring.autoconfigure.exclude` 里是否误写了业务配置类。

**高频追问**
- exclude 一个不在 classpath 的自动配置类会怎样？→ 直接按类引用写会编译不过/启动报错，应使用 `excludeName` 写全限定字符串。
- --debug 的输出会不会影响性能？→ 报告在启动时生成一次，仅日志开销，线上不建议常开。

---

### Q7｜@Import 的三种用法分别是什么？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 导入普通配置类：`@Import(UserConfig.class)`，效果等同把该类纳入容器（不受 @ComponentScan 包范围限制）。
- 导入 `ImportSelector` 实现：返回全限定类名数组，批量/条件化导入（自动装配的底层机制）。
- 导入 `ImportBeanDefinitionRegistrar` 实现：拿到 `BeanDefinitionRegistry` 编程式注册 BeanDefinition（`@MapperScan`、`@EnableFeignClients` 的实现方式）。
- Spring 还允许 `@Import` 直接导入普通 `@Component` 类与 `ImportBeanDefinitionSelector` 混合使用。

**详细解析**

三者的能力梯度：

| 用法 | 能力 | 典型应用 |
| --- | --- | --- |
| @Configuration 类 | 静态导入一组 Bean | 模块化拆分配置 |
| ImportSelector | 动态决定导入哪些类（可读注解元数据、环境） | @EnableAutoConfiguration、@EnableAsync |
| ImportBeanDefinitionRegistrar | 完全编程式：任意逻辑生成 BeanDefinition | @MapperScan 扫描 Mapper 接口并注册 MapperFactoryBean |

ImportSelector 进阶：实现 `DeferredImportSelector`（见 Q3）可延迟到配置解析末尾执行；`selectImports` 的入参 `ImportMetadata` 可拿到 `@Import` 所在类的注解（如 `@EnableFeignClients(basePackages)` 的属性读取）。

Registrar 示例骨架：`registerBeanDefinitions(AnnotationMetadata, BeanDefinitionRegistry)` 中用 `ClassPathBeanDefinitionScanner`/手工 `GenericBeanDefinition` 注册——这是"扫描接口生成代理 Bean"类需求的标准解法。

**高频追问**
- @Import 与 @ComponentScan 的区别？→ Scan 按包路径扫注解类；Import 显式指定类，能导入不在扫描范围内的类，且支持动态/编程式导入。
- @EnableXxx 注解的本质？→ 组合 @Import 的"开关注解"，把某套基础设施的装配封装成一行注解，@EnableScheduling/@EnableCaching/@EnableAsync 皆是。

---

### Q8｜@ConfigurationProperties 与 @Value 的区别？如何选择？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `@ConfigurationProperties`：批量绑定前缀下所有属性，支持 relaxed binding（kebab/camel/下划线互通）、类型安全、可嵌套对象与集合、支持 JSR-303 校验、Duration/DataSize 单位换算。
- `@Value`：单值注入，支持 SpEL；不支持批量绑定与 relaxed binding（属性名必须精确匹配）。
- 启用方式：`@EnableConfigurationProperties(Xxx.class)` 或全局 `@ConfigurationPropertiesScan`（2.2+）。
- 构造器绑定（2.2+）：配置类只有一个构造器时自动绑定且不可变（3.0 起无需 @ConstructorBinding 注解）。

**详细解析**

| 维度 | @ConfigurationProperties | @Value |
| --- | --- | --- |
| 绑定粒度 | 整个前缀批量 | 单个属性 |
| 松散绑定 | 支持（my-flag ↔ myFlag ↔ MY_FLAG） | 不支持 |
| SpEL | 不支持 | 支持 |
| 校验 | 支持 @Validated + JSR-303 | 不支持 |
| 嵌套/集合 | 支持 List/Map/嵌套类 | 手工逐个写 |
| 元数据提示 | 配置提示自动生成 | 无 |
| 适用 | 一组相关配置（对象化） | 零散单值、运行期表达式 |

relaxed binding 的实际意义：环境变量只有大写+下划线形式（`MY_APP_TIMEOUT`），yml 用 kebab-case（`my-app-timeout`），两者指向同一属性——统一由 `ConfigurationPropertyName` 规范化完成。

构造器绑定示例：

```java
@ConfigurationProperties(prefix = "sms")
@Validated
public record SmsProperties(
        @NotBlank String accessKey,
        @DefaultValue("3s") Duration timeout) {
}
```

record + 构造器绑定实现不可变配置类，Spring Boot 3 的推荐写法。

**高频追问**
- @Value 拿不到配置会怎样？→ 无默认值时启动抛 `IllegalArgumentException`（占位符无法解析）；`${key:default}` 提供默认值。
- 两个 ConfigurationProperties 前缀相同会冲突吗？→ Bean 名冲突（同前缀不同类可同名共存会覆盖或报错），实践中保持前缀唯一，前缀即命名空间。

---

## 二、启动流程

### Q9｜SpringApplication.run 的执行流程？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 构造阶段（new SpringApplication）：推断应用类型（SERVLET/REACTIVE/NON）、从 spring.factories 加载 `ApplicationContextInitializer` 与 `ApplicationListener`、定位主类。
- run 阶段主线：创建 `DefaultBootstrapContext` 并发布 starting 事件 → 准备 Environment（加载配置源）→ 打印 Banner → 创建 ApplicationContext → prepareContext（加载主类为 BeanDefinition）→ **refresh（Spring 容器核心启动，含自动装配与 Bean 实例化）** → afterRefresh → 发布 started 事件 → 执行 `ApplicationRunner`/`CommandLineRunner` → 发布 ready 事件。
- 全程由 `SpringApplicationRunListeners` 广播事件，失败发布 failed 事件。

**详细解析**

按 `SpringApplication#run` 顺序展开：

1. `new SpringApplication(primarySources)`：`WebApplicationType.deduceFromClasspath()` 依据 classpath 是否有 DispatcherServlet/Flux 类推断类型；`spring.factories` 读取 initializer/listener。
2. `run(args)`：启动 `StopWatch` 计时。
3. `prepareEnvironment`：创建 `StandardServletEnvironment`，加载命令行/系统变量/yml 等 PropertySource，触发 `ApplicationEnvironmentPreparedEvent`（EnvironmentPostProcessor 在此介入）。
4. `printBanner`：控制台 Banner（可自定义 banner.txt）。
5. `createApplicationContext`：按应用类型创建容器——SERVLET 对应 `ServletWebServerApplicationContext`，REACTIVE 对应 `ReactiveWebServerApplicationContext`，否则 `GenericApplicationContext`。
6. `prepareContext`：注册 `BeanDefinitionRegistryPostProcessor`（负责把主类注册为 BeanDefinition，触发后续组件扫描）。
7. **`refreshContext` → `refresh()`**：进入 Spring Framework 的容器启动流程（Q3 in Spring 专题），自动装配在 `invokeBeanFactoryPostProcessors` 中完成，内嵌 Tomcat 在 `onRefresh` 中启动。
8. `afterRefresh`：预留钩子（2.x 后基本为空实现）。
9. `callRunners`：先 `ApplicationRunner`（入参为解析后的 `ApplicationArguments`）后 `CommandLineRunner`（原始 String 数组），按 `@Order` 排序执行。
10. 事件收尾：`ApplicationStartedEvent` → runners 执行完 → `ApplicationReadyEvent`。

**高频追问**
- refresh 和 run 阶段的职责边界？→ refresh 前是"Boot 层"（环境、容器选择、事件），refresh 内是"Spring 层"（装配、Bean 生命周期）；内嵌容器属于 refresh 的 onRefresh 一步。
- ApplicationRunner 与 CommandLineRunner 区别？→ 入参形态不同（ApplicationArguments 已解析带 option 值 vs String[]），执行时机相同，都在 ready 事件之前。

---

### Q10｜SpringApplicationRunListeners / 事件发布机制在启动中的作用？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- `SpringApplicationRunListener` 是启动过程的"阶段广播器"，默认实现 `EventPublishingRunListener`，在每个阶段发布对应事件：starting → environmentPrepared → contextPrepared → contextLoaded → started → ready（failed）。
- 监听者三类：`ApplicationListener`（启动全程）、`EnvironmentPostProcessor`（environmentPrepared 阶段）、`BootstrapRegistryInitializer` 等。
- 价值：把启动流程"切片开放"，框架组件（日志初始化、配置加载、内嵌容器）无需侵入 run() 主流程即可介入。

**详细解析**

事件与介入点对照：

| 事件 | 触发时机 | 典型消费者 |
| --- | --- | --- |
| ApplicationStartingEvent | run 开始 | 日志系统初始化 |
| ApplicationEnvironmentPreparedEvent | Environment 就绪 | EnvironmentPostProcessor（如 spring.config 加载）、配置加密 |
| ApplicationContextInitializedEvent | 容器创建、主类加载前 | ApplicationContextInitializer |
| ApplicationPreparedEvent | BeanDefinition 加载完 | 启动前的容器调整 |
| ApplicationStartedEvent | refresh 完成 | 无副作用启动完成通知 |
| ApplicationReadyEvent | Runner 执行完 | 预热任务、就绪探针 |
| ApplicationFailedEvent | 异常退出 | FailureAnalyzer 输出诊断 |

实现细节：`EventPublishingRunListener` 在容器创建前通过一个"临时事件广播器"（`SimpleApplicationEventMulticaster`）发布早期事件（starting/environmentPrepared）；容器创建后切换为容器自身的事件广播器——所以监听 EnvironmentPreparedEvent 的组件必须在 spring.factories 注册（那时还没有容器）。

**高频追问**
- EnvironmentPostProcessor 为什么必须在 spring.factories 声明而不能用 @Component？→ 它在 Environment 阶段执行，早于容器创建与组件扫描，只能静态注册。
- 如何在启动完成后执行一次性任务？→ 优先 ApplicationRunner/`ApplicationReadyEvent` 监听；不要用 `ContextRefreshedEvent`（父子容器/多上下文会触发多次）。

---

### Q11｜Banner 与启动日志能定制什么？事件顺序怎么用日志观察？　`难度 ★☆☆☆☆`　`频率 低频`

**答案速记**
- Banner：classpath 放 `banner.txt`，或 `spring.main.banner-mode=off/log/console` 关闭与切换输出位置。
- 启动日志关键行：`Starting XxxApplication using Java x on host` → 条件评估（debug 模式）→ `Tomcat started on port 8080` → `Started XxxApplication in x.xx seconds`。
- 事件顺序观察：给多个阶段事件打日志（或在 listener 中打印），可验证 Q10 的事件链——面试常考"Runner 与 Started/Ready 事件的先后"。

**详细解析**

banner.txt 支持占位符：`${spring-boot.version}`、`${application.version}`（MANIFEST 实现）、ANSI 颜色变量（`${AnsiColor.BRIGHT_BLUE}`）。

事件与日志对应关系（记忆锚点）：

```
Starting ...                    ← starting
The following 1 profile is active: prod   ← environmentPrepared 后
Tomcat initialized / started    ← refresh 期间（内嵌容器启动）
Started DemoApplication in 2.3s ← started
(Applied runners...)            ← Runner 执行
Ready in ...                    ← ready
```

**高频追问**
- 为什么 Banner 打印早于配置加载完成？→ Banner 在 environmentPrepared 之后、容器创建前输出，此时环境已就绪所以能读到部分属性。
- 关闭启动日志的办法？→ 日志级别控制 `logging.level.root=WARN` 或 banner-mode=off + logback 配置，而非改源码。

---

### Q12｜Spring Boot 3 的 AOT 与 GraalVM 原生镜像是什么？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- AOT（Ahead-of-Time）：构建期把运行时才做的装配、代理生成、反射注册**提前固化**为 Java 代码/元数据。
- GraalVM native-image：基于 AOT 产物把应用编译为原生可执行文件——启动毫秒级、内存占用低、无 JIT 预热。
- 限制：反射/动态代理/资源加载需 `RuntimeHints` 显式注册；CGLIB 运行期生成子类受限（AOT 中改为预生成代理类）；峰值性能无 JIT 长跑优势。
- JVM 模式也能用 AOT：`spring.aot.enabled=true` 时 JVM 运行同样受益于启动加速。

**详细解析**

解决的问题：传统 Spring 依赖大量运行时反射与字节码生成，与原生镜像"封闭世界"假设冲突（native 编译期无法知道运行期会反射哪些类）。AOT 引擎在构建时：

1. 解析 BeanDefinition、条件评估，直接生成注册代码（不再运行期解析 imports 文件）。
2. 预生成 CGLIB 代理类源码并编译。
3. 收集反射/资源/序列化提示（`RuntimeHintsRegistrar`、`@RegisterReflectionForBinding`）。

适用判断：Serverless/FaaS 冷启动敏感、容器密度要求高、命令行工具 → 原生镜像收益大；常规长驻后端服务 → JVM 模式 + 启动优化即可，无需付迁移成本。

**高频追问**
- 业务代码里哪些写法会破坏 native 兼容？→ 运行期动态生成类、未注册的反射（如自己写的 ClassUtils）、JNI、运行期读取未打包资源。
- AOT 后 @Profile/@Conditional 还生效吗？→ 条件在**构建期**评估并固化，运行期不再重新评估——环境差异需通过不同构建或环境变量在构建时注入。

---

### Q13｜Spring Boot 启动加速有哪些手段？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 懒加载：`spring.main.lazy-initialization=true`，把 Bean 实例化推迟到首次使用（注意定时任务/启动即需的 Bean 要豁免）。
- 精简自动装配：exclude 用不到的自动配置类；收敛 `scanBasePackages` 范围。
- AOT：JVM 模式开启 `spring.aot.enabled=true`，跳过运行期条件评估与 BeanDefinition 处理。
- CDS（Class Data Sharing）：Spring Boot 3.3+ 官方支持，把类加载元数据预存共享档案，JVM 启动免重复类解析（配合 `-XX:SharedArchiveFile`）。
- 其他：减少日志输出、延迟连接（数据源懒初始化）、避免启动期同步远程调用。

**详细解析**

收益量级参考：懒加载可省 30%+ 启动时间（取决于 Bean 数量）；AOT JVM 模式通常再省一截；CDS 在大依赖应用上可减 20%~40% 类加载时间。三者可叠加。

实施注意：

1. 懒加载的坑（同 Spring 专题 Q8）：fail-fast 丧失、`@Scheduled` 不启动、首次请求毛刺——豁免用 `@Lazy(false)` 或显式非懒 Bean。
2. CDS 流程（Boot 3.3+）：`java -Djarmode=tools -jar app.jar extract` 解包 → 试运行生成 `.jsa` 档案 → 正式运行加 `-XX:SharedArchiveFile=app.jsa`。Spring Boot 提供 `spring.context.exit=onRefresh` 配合生成阶段。
3. 诊断工具：`-Dspring.insight...`（无此 API，勿引用）——正确做法是看 StopWatch 输出与 `ApplicationStartedEvent` 时间戳、Actuator startup endpoint（`ApplicationStartup` 指标，Spring Boot 3 提供 startup step 追踪）。

**高频追问**
- 排除自动配置为什么能加速？→ 减少条件评估与无效 BeanDefinition 解析；更根本的是避免实例化不需要的 Bean。
- 启动耗时怎么看哪一步最慢？→ Spring Boot 3 的 `StartupStep`（`ApplicationStartup` 默认 DefaultApplicationStartup，可换 JavaFlightRecorderStartupStep 用 JFR 分析）或简单计时插件对比 refresh 各阶段。

---

## 三、配置与外部化

### Q14｜配置文件的加载优先级是怎样的？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 总原则：**越靠近运行环境的优先级越高**——命令行参数 > Java 系统属性 > OS 环境变量 > jar 外配置文件 > jar 内配置文件 > 默认值。
- 文件内部顺序（Boot 2.4+）：jar 外 `application-{profile}` > jar 外 `application` > jar 内 `application-{profile}` > jar 内 `application`。
- `SPRING_APPLICATION_JSON`（内嵌 JSON）、ServletConfig/ServletContext 参数、JNDI 也有对应层级，日常以"命令行/环境变量/yml"三者为主。

**详细解析**

高频层级速记（由高到低）：

1. Devtools 专属配置（若有 devtools）
2. `@TestPropertySource` / 测试属性
3. **命令行参数** `--server.port=9090`
4. `SPRING_APPLICATION_JSON` 环境变量
5. Java 系统属性 `-Dserver.port=9090`
6. OS 环境变量 `SERVER_PORT=9090`
7. RandomValuePropertySource（random.*）
8. **jar 外** profile 配置文件 → jar 外 application 配置文件
9. **jar 内** profile 配置文件 → jar 内 application 配置文件
10. `@PropertySource` 注解导入的配置
11. 默认属性（SpringApplication#setDefaultProperties）

相关配置项：`spring.config.location`（完全替换默认位置）、`spring.config.additional-location`（追加）、`spring.config.import=optional:file:./ext.yml`（2.4+ 显式导入，可跨文件引用）。

环境变量命名映射：`server.port` → `SERVER_PORT`（点转下划线、字母大写），由 relaxed binding 完成。

**高频追问**
- 为什么 jar 外配置优先于 jar 内？→ 外部化配置的初衷：同一 jar 在不同环境（开发/生产）无需重打包，用外置文件覆盖即可。
- 2.4 版本优先级规则变化的最大影响？→ 旧版"jar 外非 profile > jar 内 profile"等歧义规则被重写为文档化明确顺序，导致部分依赖旧顺序的应用升级后行为变化，升级时必须回归测试配置覆盖。

---

### Q15｜多环境 profile 怎么用？有哪些进阶玩法？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 基础：`spring.profiles.active=dev` 激活；`application-{profile}.yml` 承载环境差异；同文件内 `---` 分段 + `spring.config.activate.on-profile` 标注（2.4+）。
- 未激活时生效的是**无 profile 的公共配置**；profile 文件覆盖公共文件。
- 进阶：profile group（`spring.profiles.group.prod: [db-prod, mq-prod]` 一次激活一组）、`@Profile` 注解切换 Bean、启动时 `--spring.profiles.active` 或环境变量 `SPRING_PROFILES_ACTIVE` 覆盖。

**详细解析**

分段示例：

```yaml
spring:
  application:
    name: demo          # 公共配置

---
spring:
  config:
    activate:
      on-profile: dev
server:
  port: 8080

---
spring:
  config:
    activate:
      on-profile: prod
server:
  port: 80
```

规则细节：

1. `spring.profiles.active` 写在 profile 分段内会报错（不允许激活逻辑出现在激活条件里）。
2. 激活多个：`spring.profiles.active=dev,feat1`（逗号分隔），后激活的优先级更高（覆盖先激活）。
3. `@Profile("dev")` 用于 Bean 级切换（数据源 Mock、本地实现）；实现类上标注而非配置类上也常见。
4. 老写法 `spring.profiles`（文档内激活）在 2.4+ 被弃用，替换为 `spring.config.activate.on-profile`。

**高频追问**
- 多环境配置生产实践更推荐什么方案？→ 中大型团队用配置中心（Nacos/Apollo），profile 只保留"连接配置中心"的引导配置；本地开发用 profile 文件。
- 如何做到"默认 dev、部署时自动切 prod"？→ 依赖运行环境注入（容器环境变量 SPRING_PROFILES_ACTIVE=prod），避免打包时固化环境。

---

### Q16｜配置里的敏感信息（密码）如何处理？Jasypt 的思路是什么？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 思路：配置文件存密文，读取时解密——Jasypt 用 `ENC(密文)` 包装，通过自定义 `PropertySource`/`EnvironmentPostProcessor` 在属性解析前解密。
- 解密密钥不能与密文放一起：用环境变量/启动参数注入（`jasypt.encryptor.password`），或托管到配置中心/Vault/KMS。
- Spring Cloud 场景可用 Config Server 的加密端点；云原生推荐原生 Secret 管理而非本地对称加密。

**详细解析**

Jasypt-Spring-Boot 工作机制：

1. 引入依赖后自动注册 `EncryptablePropertySourceConverter`，把 Environment 中所有 PropertySource 包装为解密代理。
2. 读取属性时检测 `ENC(...)` 前缀 → 按配置的算法（推荐 `PBEWITHHMACSHA512ANDAES_256`）+ 密钥解密 → 返回明文。
3. 密钥来源：环境变量、`-D` 系统属性、专门密钥文件，或实现 `StringEncryptor` Bean 完全自定义。

安全注意：对称加密意味着拿到密钥即可解密，本质是"密文与密钥分离存放"，防的是**配置文件泄漏**而非全链路威胁；密钥轮换需重新加密全部属性。更强的方案是应用启动时从 Vault/KMS 动态拉取，配置文件中只留引用。

**高频追问**
- 解密失败应用会怎样？→ 启动时该属性解析抛异常，fail-fast 失败——这是期望行为，避免带错密钥上线。
- 配置中心里的密码怎么办？→ 配置中心开启自身鉴权 + 敏感项加密存储，客户端侧同样支持 ENC 包装或运行时 SDK 解密。

---

### Q17｜随机数占位符与属性引用怎么用？　`难度 ★☆☆☆☆`　`频率 低频`

**答案速记**
- 随机值：`${random.int}`、`${random.long}`、`${random.uuid}`、`${random.int[1024,65536]}`（范围）、`${random.value}`，由 `RandomValuePropertySource` 提供。
- 属性引用：`${other.key}` 引用另一属性；`${key:默认值}` 提供兜底；支持嵌套 `${key:${other:default}}`。
- 解析由 `PropertySourcesPlaceholderConfigurer` 完成，@Value 与 @ConfigurationProperties 均可用。

**详细解析**

```yaml
server:
  port: ${random.int[8000,9000]}   # 本地调试避免端口冲突
app:
  name: demo
  desc: "应用：${app.name}"          # 引用自身其他属性
  token: ${MY_TOKEN:default-token}   # 环境变量缺失时用默认值
```

细节：

1. random.* 每次属性解析时生成（同一属性在多注入点各取一次可能不同值），需要确定性时应显式配置。
2. 占位符解析顺序按 PropertySource 优先级：环境变量 > yml > 默认值。
3. `${key:default}` 中默认值含冒号（如 URL）需转义：`${url:http\://localhost:8080}`。

**高频追问**
- @Value("${key}") 找不到属性会发生什么？→ 启动抛异常；务必为可选配置提供 `:default`。
- 多个配置文件定义同名属性最终取哪个？→ 按 Q14 优先级链取最高者。

---

### Q18｜外部化配置在部署实践中的覆盖顺序如何设计？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 分层策略：镜像内放"全环境公共配置"，K8s ConfigMap/环境变量放"环境差异配置"，启动命令放"实例级参数"（端口、日志路径）。
- 优先级保证：环境变量/ConfigMap（映射为环境变量或挂载文件）天然高于 jar 内配置，实现覆盖。
- 显式导入用 `spring.config.import`：`optional:file:/etc/config/`、`optional:configtree:/etc/config/`（目录树自动映射，2.4+）。

**详细解析**

容器化典型布局：

```
镜像内：/app/app.jar（内含 application.yml 公共项）
K8s：   ConfigMap → env（SPRING_DATASOURCE_URL 等）
        或挂载 /etc/config/application-prod.yml
启动：  java -jar app.jar --server.port=8080 --spring.config.additional-location=/etc/config/
```

要点：

1. `configtree` 把目录下每个文件名映射为属性名（文件内容为值），适合 Secret 挂载（密码单独成文件）。
2. 覆盖冲突排查：Actuator `/actuator/env` 端点可查看每个属性"来自哪个 PropertySource、被谁覆盖"——排障利器。
3. 不要把环境差异配置打进镜像（违背一次构建多处部署）；公共配置与环境配置的划分以"镜像可跨环境运行"为界。

**高频追问**
- 如何确认线上某属性实际生效值？→ /actuator/env 查看属性链（注意该端点敏感，需限制暴露），或日志 debug 级别打印 Environment。
- 配置中心与本地 yml 冲突时谁赢？→ 配置中心通常以更高优先级 PropertySource（first of chain）注入，具体看接入实现（Nacos 默认高于本地文件），团队需统一约定。

---

## 四、Web 与内嵌容器

### Q19｜内嵌 Tomcat 是如何启动的？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 关键类：`ServletWebServerApplicationContext`（容器）+ `ServletWebServerFactoryAutoConfiguration`（装配工厂）+ `TomcatServletWebServerFactory`（工厂）+ `TomcatWebServer`（包装启动）。
- 时机：`refresh()` 的 **onRefresh()** 中调用 `createWebServer()`——此时 BeanDefinition 已就绪但业务 Bean 尚未实例化。
- 定制通道：`WebServerFactoryCustomizer`（如从 `server.port` 读配置设置端口），`TomcatServletWebServerFactoryCustomizer` 是 Boot 内置实现。
- 启动收尾：`finishRefresh` 阶段容器 `startWebServer()`，Tomcat 连接器就绪开始接受请求。

**详细解析**

流程串讲：

1. `ServletWebServerFactoryAutoConfiguration` 注册 `TomcatServletWebServerFactory` Bean（classpath 有 Tomcat 依赖时命中，`@ConditionalOnClass(Tomcat.class)`）。
2. 同一自动配置注册若干 `WebServerFactoryCustomizer`：读取 `server.*` 配置（端口、URI 编码、连接器参数）。
3. `onRefresh()` → `createWebServer()`：从容器取 Factory Bean → 依次回调所有 Customizer → `factory.getWebServer()` 构建 `Tomcat` 对象（连接器 `Connector`、Host、Context），把 `DispatcherServlet` 通过 `ServletRegistrationBean` 注册进去（WebMvcAutoConfiguration 提供）。
4. Bean 实例化完成后 `finishRefresh()` → `startWebServer()` → Tomcat `start()`，`TomcatWebServer` 打出 "Tomcat started on port 8080"。

与外部容器部署的差异：war 部署时走 `SpringBootServletInitializer`，容器由外部 Tomcat 提供，refresh 的 onRefresh 检测到已有 WebServer 则跳过内嵌启动。

**高频追问**
- 为什么 Tomcat 在 onRefresh 启动而不是 refresh 完成后？→ onRefresh 是 WebServer 必须先存在的模板步骤，Servlet 上下文要在业务 Bean 初始化（可能触发请求路径上的组件装配）前就绪；真正 accept 请求延后到 finishRefresh，避免半初始化状态接收流量。
- 如何以编程方式定制 Tomcat？→ 注册 `WebServerFactoryCustomizer<TomcatServletWebServerFactory>` Bean，或实现 `TomcatConnectorCustomizer` 更底层调整连接器。

---

### Q20｜Tomcat 与 Undertow 如何选型与切换？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 切换方法：排除 `spring-boot-starter-tomcat`，引入 `spring-boot-starter-undertow`，自动装配按 classpath 命中对应工厂（@ConditionalOnClass 机制）。
- Undertow：XNIO NIO 架构，内存占用与吞吐表现好，长连接/WebSocket 场景优势明显，可调参数偏底层。
- Tomcat：生态成熟、稳定、资料与运维工具丰富，Servlet 规范参考实现，团队熟悉度高。

**详细解析**

| 维度 | Tomcat | Undertow |
| --- | --- | --- |
| IO 模型 | NIO（Acceptor + Poller 线程组） | XNIO（Worker + Selector 回调） |
| 内存占用 | 中 | 较低（小容器/高密度场景友好） |
| 基准表现 | 稳定 | 压测吞吐/延迟通常占优（官方与社区基准） |
| 生态排障 | 极丰富（线程 dump、JMX、Arthas 等） | 相对小众 |
| WebSocket | 支持（tomcat-websocket） | 原生支持，性能好 |

选型结论：**默认 Tomcat 足够**；压测证明容器是瓶颈（连接数高、内存敏感）再切 Undertow——框架层性能通常不是系统瓶颈，先看业务 SQL 与架构。切换后回归测试（部分 Filter/Valve 类 Tomcat 专属特性不适用）。

**高频追问**
- 切换容器后业务代码要改吗？→ 不改：Servlet API 层兼容；仅当使用 Tomcat 特有配置（Valve、server.xml 级别定制）需重构为 Undertow 对应的 Handler/Listener。
- 如何验证切换生效？→ 启动日志出现 "Undertow started on port"，或 Actuator/beans 中工厂类为 `UndertowServletWebServerFactory`。

---

### Q21｜Boot 中注册 Servlet、Filter、Listener 有哪些方式？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 注册 Bean 方式：`ServletRegistrationBean`/`FilterRegistrationBean`/`ServletListenerRegistrationBean`——最灵活，可设置 URL 映射、order、initParameters。
- 注解方式：`@WebServlet`/`@WebFilter`/`@WebListener` + 启动类 `@ServletComponentScan`（Servlet 3.0 原生机制，映射与 order 控制力弱）。
- 直接把 Filter/Servlet 声明为 @Bean：容器自动注册（Filter 默认拦截所有请求、order 取 Ordered 接口值）。
- 第三方框架链（如 Spring Security）通过 `DelegatingFilterProxyRegistrationBean` 把 Servlet 环境的请求桥接到 Spring Bean。

**详细解析**

```java
@Bean
public FilterRegistrationBean<TraceIdFilter> traceIdFilter() {
    FilterRegistrationBean<TraceIdFilter> reg = new FilterRegistrationBean<>(new TraceIdFilter());
    reg.addUrlPatterns("/api/*");
    reg.setOrder(1);
    reg.setInitParameters(Map.of("excluded", "/health"));
    return reg;
}
```

要点：

1. **Spring Security 的接入**：`springSecurityFilterChain` 由 `DelegatingFilterProxy` 包装（FilterRegistrationBean 注册），请求先进安全链再进 DispatcherServlet——这解释了"鉴权异常为何走不到 @ControllerAdvice"。
2. 优先级：Filter order 决定与 Security 链的相对位置；`@Order` 与 `FilterRegistrationBean.setOrder` 等价取其一。
3. 注解方式需要 `@ServletComponentScan` 且类在被扫描包内；Boot 默认**不启用**该扫描。

**高频追问**
- 同一个 Filter 既声明为 Bean 又用 RegistrationBean 注册会怎样？→ 注册两次（Bean 方式与显式 Registration 各一次），产生重复拦截；统一用一种方式。
- Servlet 如何拿到 Spring 容器？→ 通过 `WebApplicationContextUtils.getWebApplicationContext(servletContext)`；但推荐直接用 RegistrationBean 注入依赖构造，避免硬耦合。

---

### Q22｜跨域（CORS）在 Spring Boot 中如何配置？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- MVC 层：`WebMvcConfigurer#addCorsMappings` 全局配置，或 `@CrossOrigin` 精确到类/方法。
- Servlet 层：注册 `CorsFilter`（优先级高于 MVC 映射，纯 Filter 链生效）。
- 有 Spring Security 时：必须在 Security 配置里启用 CORS（`http.cors()` + `CorsConfigurationSource`），否则 MVC 配置会被安全链拦截或前置不生效。
- 经典坑：`allowCredentials=true` 时 `allowedOrigins` 不能为 `*`，需改用 `allowedOriginPatterns`。

**详细解析**

```java
@Configuration
public class CorsConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns("https://*.demo.com")
                .allowedMethods("GET", "POST", "PUT", "DELETE")
                .allowedHeaders("*")
                .allowCredentials(true)
                .maxAge(3600);
    }
}
```

原理要点：

1. CORS 分**预检请求**（OPTIONS，带 `Origin` + 非简单头/方法触发）与**实际请求**；`maxAge` 控制浏览器缓存预检结果时长。
2. 响应头由 `CorsProcessor`（`DefaultCorsProcessor`）写入：`Access-Control-Allow-Origin/Methods/Headers/Credentials`。
3. 失败表现：浏览器报 CORS 错误但服务端日志可能显示 200（预检通过却缺响应头）或 403（策略拒绝），排查顺序：先看服务端是否收到 OPTIONS → 再比对返回头。

**高频追问**
- CORS 失败但 Postman 正常，为什么？→ CORS 是浏览器同源策略的执行结果，服务端响应头缺失时浏览器拦截响应体；Postman 不校验 CORS。
- 网关统一配了 CORS，业务服务还配吗？→ 二选一，重复配置会导致响应头重复（Allow-Origin 出现两次同样报错），通常在网关层统一。

---

### Q23｜静态资源如何处理？如何自定义资源映射？　`难度 ★☆☆☆☆`　`频率 低频`

**答案速记**
- 默认位置：`classpath:/META-INF/resources/`、`/resources/`、`/static/`、`/public/`，映射到 `/**`。
- 配置项：`spring.web.resources.add-mappings`（开关）、`spring.web.resources.cache.period`（缓存秒数）、`spring.mvc.static-path-pattern`（映射路径，默认 /**）。
- 自定义：`WebMvcConfigurer#addResourceHandlers` 注册额外路径（如磁盘目录、Minio 反代）。
- 无匹配时：默认 404；开启 `spring.mvc.throw-exception-if-no-handler-found=true` 且关闭静态资源兜底可让 404 进入异常体系。

**详细解析**

实现组件：`ResourceHttpRequestHandler`（处理静态请求）+ `ResourceUrlProvider`（资源 URL 加版本号）；缓存协商支持 ETag/Last-Modified；`spring.web.resources.chain.strategy` 支持内容摘要（content hash）文件名版本化。

自定义示例：

```java
@Override
public void addResourceHandlers(ResourceHandlerRegistry registry) {
    registry.addResourceHandler("/files/**")
            .addResourceLocations("file:/data/upload/")
            .setCachePeriod(3600);
}
```

**高频追问**
- 静态资源与 Controller 路由冲突怎么办？→ 调整 `static-path-pattern`（如 /static/**）收窄静态映射，或给 Controller 更精确路径；默认 /** 兜底最容易被业务路径"误伤"。
- 前后端分离项目还需要静态资源吗？→ 通常 `add-mappings=false` 关闭，减少无效兜底匹配并让 404 语义明确。

---

## 五、监控与运维

### Q24｜Actuator 的端点体系与暴露配置？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 内置端点：health、info、metrics、env、configprops、beans、loggers、threaddump、heapdump、mappings、startup、shutdown（POST 触发关闭，默认关闭）等。
- 默认只暴露 health（Web）；按需开放：`management.endpoints.web.exposure.include=health,info,metrics,env`，排除用 exclude。
- 敏感端点治理：独立管理端口 `management.server.port`、限制网络可达（内网/网关拦截）、配合 Spring Security 鉴权。
- `management.endpoint.health.show-details=always` 控制健康详情可见性。

**详细解析**

配置示例：

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,env,prometheus
        exclude: heapdump
  endpoint:
    health:
      show-details: always
      probes:
        enabled: true        # /actuator/health/liveness、/readiness
  server:
    port: 9090               # 管理端口与业务端口隔离
```

要点：

1. 端点本质：`@Endpoint(id="health")` 标注的操作类（`@ReadOperation`/`@WriteOperation`），可通过自定义端点暴露运维信息（缓存状态、任务队列深度）。
2. K8s 探针：Boot 2.3+ 内置 liveness/readiness 探针端点，配合 `management.endpoint.health.probes.enabled=true`（K8s 环境自动开启）。
3. 版本差异：2.x 暴露语义与 1.x 不同（1.x 默认全暴露），升级时注意收敛。

**高频追问**
- env 端点能看到密码吗？→ 默认对敏感 key 脱敏（显示 ******，需 `management.endpoint.env.show-values` 控制可见策略），3.x 更严格。
- shutdown 端点为什么不建议开？→ 远程关闭服务的攻击面；优雅停机优先走容器信号（SIGTERM）。

---

### Q25｜如何自定义健康检查（HealthIndicator）？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 实现 `HealthIndicator` 接口（命名 `XxxHealthIndicator`，端点名即 xxx），`health()` 返回 `Health.up().withDetail(key, value).build()`。
- 返回状态影响整体：任一 DOWN 则整体 DOWN（HTTP 状态 503），可用 `StatusAggregator` 自定义聚合规则。
- 多子项聚合用 `CompositeHealthContributor`；健康分组用 `management.endpoint.health.group.xxx` 划分探针粒度。
- 内置覆盖：数据库（DataSourceHealthIndicator）、Redis、ES、MQ 等 starter 自带。

**详细解析**

```java
@Component
public class TaskQueueHealthIndicator implements HealthIndicator {

    private final TaskQueueClient client;

    @Override
    public Health health() {
        try {
            int backlog = client.backlog();
            return Health.status(backlog < 10000 ? Status.UP : Status.OUT_OF_SERVICE)
                    .withDetail("backlog", backlog).build();
        } catch (Exception e) {
            return Health.down(e).build();
        }
    }
}
```

要点：

1. **必须快速返回**：健康检查会被探针高频调用，内部要做超时控制（如查询带 timeout），不能拖垮主服务。
2. `Status` 可扩展（自定义枚举值），配合 `StatusAggregator` 与 HTTP 状态映射 `management.endpoint.health.status.http-mapping`。
3. 健康分组场景：readiness 只含"业务依赖"，liveness 只含"进程自身"——把慢依赖从 liveness 剥离，避免误杀 Pod。

**高频追问**
- 自定义健康检查抛异常会怎样？→ Health.down(e) 语义或整体 UNKNOWN/DOWN，取决于实现；推荐显式 catch 转为明确状态。
- DOWN 会导致 K8s 重启吗？→ liveness 探针失败会重启容器，readiness 失败只摘流量——分组配置错了会造成雪崩式重启。

---

### Q26｜如何接入 Prometheus + Grafana 监控？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 依赖 `micrometer-registry-prometheus` 后，`/actuator/prometheus` 暴露文本格式指标（默认需在 exposure.include 中加入）。
- Prometheus 侧 scrape_configs 抓取该端点；Grafana 导入仪表盘（JVM/应用模板）可视化。
- Micrometer 是指标门面：内置 HTTP 请求耗时（http_server_requests_seconds）、JVM 内存/线程/GC；自定义用 `MeterRegistry` 的 Counter/Timer/Gauge 或 `@Timed`/`@Counted` 注解。
- 标签（Tag）设计要低基数：用户 ID、订单号做 tag 会造成指标爆炸。

**详细解析**

```java
@Component
@RequiredArgsConstructor
public class OrderMetrics {
    private final MeterRegistry registry;

    public void record(Order order) {
        Counter.builder("biz.order.created")
                .tag("channel", order.getChannel())   // 低基数枚举才可作 tag
                .register(registry).increment();
    }
}
```

要点：

1. 命名规范：点分小写（`biz.order.created`），Prometheus 导出时自动转为 `biz_order_created_total`。
2. Timer 用法：`Timer.builder("biz.pay.duration").publishPercentileHistogram().register(registry)` 记录耗时并生成直方图分桶（支持 P99 计算）。
3. `/actuator/prometheus` 内容格式：`# HELP/# TYPE` 注释 + 指标行，抓取频率一般 15s~30s。
4. 告警链路：Grafana Alerting 或 Alertmanager 规则（如 5xx 率 > 1% 持续 5 分钟）。

**高频追问**
- http_server_requests 的 P99 在哪看？→ 直方图桶（histogram/quantile）由 Prometheus 端计算：`histogram_quantile(0.99, sum(rate(http_server_requests_seconds_bucket[5m])) by (le, uri))`。
- 高基数 tag 的后果？→ 每个唯一 tag 组合都是一条时间序列，内存与存储线性膨胀，抓取变慢甚至 OOM。

---

### Q27｜Spring Boot 的日志体系是怎样的？如何配置？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 门面 SLF4J + 默认实现 Logback（spring-boot-starter-logging 默认引入，含 jul-to-slf4j、jul-over-slf4j、log4j-to-slf4j 桥接）。
- 简单配置：`logging.level.com.demo=DEBUG`、`logging.file.name=logs/app.log`（或 file.path）。
- 复杂需求：`logback-spring.xml`（支持 `<springProfile>` 分环境、`<springProperty>` 读配置），滚动用 `SizeAndTimeBasedRollingPolicy`。
- 切换 Log4j2：排除默认 logging starter，引入 `spring-boot-starter-log4j2`。

**详细解析**

```xml
<!-- logback-spring.xml 骨架 -->
<configuration>
    <springProperty scope="context" name="appName" source="spring.application.name"/>
    <appender name="FILE" class="ch.qos.logback.core.rolling.RollingFileAppender">
        <file>logs/${appName}.log</file>
        <rollingPolicy class="ch.qos.logback.core.rolling.SizeAndTimeBasedRollingPolicy">
            <fileNamePattern>logs/${appName}.%d{yyyy-MM-dd}.%i.log.gz</fileNamePattern>
            <maxFileSize>100MB</maxFileSize>
            <maxHistory>30</maxHistory>
            <totalSizeCap>10GB</totalSizeCap>
        </rollingPolicy>
        <encoder><pattern>%d{ISO8601} [%thread] %-5level %logger{36} [%X{traceId}] - %msg%n</pattern></encoder>
    </appender>
    <springProfile name="dev">
        <root level="DEBUG"><appender-ref ref="CONSOLE"/></root>
    </springProfile>
</configuration>
```

要点：

1. `%X{traceId}` 从 MDC 取值：分布式链路（Micrometer Tracing/网关过滤器）把 traceId 放入 MDC，实现日志链路串联。
2. 日志级别动态调整：Actuator `/actuator/loggers/{name}` 支持 POST 修改运行期级别，无需重启。
3. 桥接冲突排查：同时引入多个桥接包会导致日志重复或 SLF4J 警告，统一保留一个实现。

**高频追问**
- 为什么用 logback-spring.xml 而不是 logback.xml？→ 带 -spring 后缀由 Boot 扩展加载，支持 springProfile/springProperty；纯 logback.xml 在配置系统初始化早期加载，读不到 Spring 属性。
- 异步日志怎么开？→ AsyncAppender 包裹业务 appender 或 Log4j2 的 AsyncLogger（LMAX Disruptor），高吞吐场景降低日志对业务的阻塞。

---

### Q28｜Spring Boot 的优雅停机如何配置与工作？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 开启：`server.shutdown=graceful`（2.3+），配合 `spring.lifecycle.timeout-per-shutdown-phase`（默认 30s）。
- 流程：收到 SIGTERM/ContextClosedEvent → WebServer 停止接受新连接 → 等待在途请求完成（至多超时时间）→ 停销毁 Bean → JVM 退出。
- 配套实践：K8s preStop sleep 短暂时间等待负载均衡摘流；`kill -15`（SIGTERM）触发优雅路径，`kill -9` 无优雅可言。

**详细解析**

内部机制：容器 close 时 `WebServerGracefulShutdownLifecycle` 先于其他生命周期执行——连接器先 stop 接受新请求，活跃请求计数归零或超时后继续；`SmartLifecycle#stop(callback)` 与 `lifecycle.timeout-per-shutdown-phase` 支撑该机制（Spring 专题 Q15 的 stop 语义在此落地）。

运维清单：

1. 停机顺序感知：MQ 消费者应在停机前暂停消费（`SmartLifecycle` stop 早于连接销毁）。
2. 请求中断兜底：超时后仍在途的请求被强制断开，业务接口要幂等以便重试。
3. 验证方式：压测中 `kill -15`，观察日志 "Commencing graceful shutdown. Waiting for active requests to complete" 与 "Graceful shutdown complete"。

**高频追问**
- 优雅停机对定时任务生效吗？→ 生效于 Web 请求；定时任务线程需自行处理中断（`@Scheduled` 线程池随容器销毁关闭，但任务内部要响应 interrupt）。
- timeout 内请求没跑完怎么办？→ 强制关闭连接，调用方收到连接重置——所以 timeout 要按最长业务请求时间评估。

---

### Q29｜devtools 热部署的原理与限制？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- 核心：**双类加载器重启**——base loader 加载第三方 jar（不变），restart loader 加载业务类；代码变更时只丢弃并重建 restart loader，类加载量小、重启快（秒级）。
- 触发：IDE 编译输出变化（保存时）自动检测；配合 LiveReload 可自动刷新浏览器。
- 限制与关闭：生产 jar 包中 devtools 自动失效（repackage 时检测并排除）；禁用用系统属性 `spring.devtools.restart.enabled=false`。
- 排除资源：`spring.devtools.restart.exclude`（默认 static/templates 不触发重启）；`spring.devtools.restart.additional-paths` 可追加监听。

**详细解析**

为什么比 JVM 整体重启快：业务类通常只占应用类的小部分，第三方依赖（几百个 jar）不动，RestartClassLoader 只重新加载业务类；且通过 `Restarter` 保留线程上下文状态。

易错点：

1. 热重启≠热替换：是"快速重启"而非 JVM 内热交换，有状态 Bean（缓存内容）会重建，Redis/DB 外部状态不受影响。
2. 缓存失效问题：某些库缓存了旧 ClassLoader 的对象（如 CGLIB 生成类的类加载器引用），偶发 ClassCastException——重启 IDE 或排除该库可绕过。
3. 配置增强：devtools 自动禁用模板缓存（thymeleaf.cache=false）、开启属性打印等开发期便利。

**高频追问**
- 为什么生产环境 devtools 无效？→ `spring-boot-maven-plugin` repackage 会剔除 devtools（除非显式 excludeDevtools=false），防止开发行为泄漏到生产。
- devtools 和 JRebel 的区别？→ devtools 是类加载器级重启（秒级、免费），JRebel 真正热替换方法体（不丢状态、商用收费）。

---

### Q30｜从 Spring Boot 2.x 升级到 3.x 的常见坑有哪些？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 基座：最低 Java 17；javax.* 全量迁移到 jakarta.*（Servlet/JPA/Validation/Annotation），所有依赖需 Jakarta EE 9+ 兼容版本（Tomcat 10+）。
- 自动装配注册：spring.factories 的 EnableAutoConfiguration 条目失效，必须迁移到 `AutoConfiguration.imports`（官方提供迁移工具）。
- Spring Framework 6 语义变化：默认 `PathPatternParser`、**URL 尾斜杠不再默认匹配**（/hello 与 /hello/ 视为不同）、RFC 7807 ProblemDetail。
- 周边生态版本跃迁：Hibernate 6、Spring Data 2022+、Spring Security 6（配置写法 DSL 变化）、Micrometer Tracing 取代 Spring Cloud Sleuth。

**详细解析**

升级路线与清单：

| 类别 | 变化 | 应对 |
| --- | --- | --- |
| 依赖命名 | javax.servlet → jakarta.servlet | 全局替换 import；第三方组件升级到 jakarta 兼容版 |
| 配置属性 | 大量属性改名/合并 | 用 `spring-boot-properties-migrator` 过渡（启动时报告并临时映射） |
| 注解 | @ConstructorBinding 移到类型级、多数场景可省略 | 按 3.x 语义调整 |
| Security | WebSecurityConfigurerAdapter 移除 | 改为 SecurityFilterChain Bean 声明式 |
| 测试 | 部分注解/工具调整（6.2 起 @MockBean → @MockitoBean） | 按 spring-boot-test 版本迁移 |
| Tracing | Sleuth 停止维护 | 迁移 Micrometer Tracing + bridge（OTel/Brave） |
| Web 行为 | 尾斜杠、CORS/缓存默认值微调 | 回归测试路由与安全规则 |

实操建议：先升到 2.7 LTS 系列解决废弃告警 → 用 OpenRewrite/spring-boot-migrator 自动化改写 → 依赖矩阵核对（每个 starter 找 3.x 对应版本）→ 灰度环境全量回归。

**高频追问**
- javax→jakarta 为什么必须迁移？→ Jakarta EE 9 改变了命名空间以支持 EE 10 新特性，Tomcat 10/Jetty 11 只认 jakarta 包，旧依赖会静默失效（类不存在）。
- 升级后接口 404 增多最可能的原因？→ 尾斜杠匹配策略移除 + PathPatternParser 语法差异（如 `/**` 位置限制），检查客户端请求路径与拦截器 patterns。
