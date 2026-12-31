# MyBatis 面试八股

## 目录

- 一、核心原理与执行流程（2 题）
- 二、缓存机制（4 题）
- 三、SQL 映射与动态 SQL（3 题）
- 四、整合与实践（3 题）

## 一、核心原理与执行流程

### Q1｜MyBatis 的整体架构是怎样的？一条查询 SQL 在 MyBatis 内部如何执行？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- MyBatis 分为三层：接口层（`SqlSession`）、核心处理层（配置解析、`Executor`、`StatementHandler`、参数与结果映射）、基础支撑层（日志、反射、类型转换、数据源）。
- 启动时通过 `SqlSessionFactoryBuilder` 解析全局配置和 Mapper XML，构建成 `Configuration` 对象，产出 `SqlSessionFactory`。
- 一条查询的执行链路是：`SqlSession` → `Executor`（执行器）→ `StatementHandler`（语句处理器）→ JDBC `Statement`。
- `ParameterHandler` 负责把参数设置到 `Statement`，`ResultSetHandler` 负责把 `ResultSet` 映射成 Java 对象。
- 一级缓存在 `Executor` 层维护，整个流程围绕 `Configuration` 中的 `MappedStatement`（一条 SQL 的封装）进行。

**详细解析**

MyBatis 初始化阶段：`XMLConfigBuilder` 解析 `mybatis-config.xml`，`XMLMapperBuilder` 解析 Mapper XML，把每个 SQL 节点封装成一个 `MappedStatement`（含 SQL 语句、入参类型、返回类型、`SqlSource` 等），全部注册进全局唯一的 `Configuration`。此后运行期所有操作都以 `Configuration` 为配置中心。

运行期以查询为例的完整链路：

1. 调用 `SqlSession.selectList("namespace.id", param)`；
2. `SqlSession` 委托给 `Executor`，执行器先查一级缓存（`BaseExecutor.localCache`），命中直接返回；
3. 未命中则走数据库：`Executor` 通过 `StatementHandler` 创建 JDBC `Statement`（`PreparedStatementHandler` 会先经过 `ParameterHandler` 用 `TypeHandler` 设置参数）；
4. 执行 SQL 拿到 `ResultSet`，由 `ResultSetHandler` 按映射规则（自动映射或 `resultMap`）转换成对象列表；
5. 结果写入一级缓存，逐层返回给调用方。

`Executor` 有三种实现：`SimpleExecutor`（默认，每次都新建 `Statement`）、`ReuseExecutor`（重用 `Statement`）、`BatchExecutor`（批量）；`CachingExecutor` 是装饰者，包在前面负责二级缓存查询。

```java
// 简化的调用链路
SqlSessionFactory factory = new SqlSessionFactoryBuilder().build(inputStream);
SqlSession session = factory.openSession();
User user = session.selectOne("userMapper.getById", 1L);
// 内部：SimpleExecutor → PreparedStatementHandler → ParameterHandler → JDBC → ResultSetHandler
```

易错点：
1. 别把 `SqlSession` 说成线程安全的——它只是门面，真正干活的在 `Executor` 及以下，线程安全由整合 Spring 后的 `SqlSessionTemplate` 保证。
2. `MappedStatement` 是"一条 SQL 节点"的封装，不是"MyBatis 全局配置"，全局配置是 `Configuration`。
3. 提架构时只说"三层"不提关键组件（`Executor`/`StatementHandler`/`ParameterHandler`/`ResultSetHandler`）会显得空，面试官通常接着追问四大对象。

**高频追问**
- 四大核心对象分别在哪一步起作用？→ `Executor` 负责缓存与调度，`StatementHandler` 创建并执行 `Statement`，`ParameterHandler` 设置入参，`ResultSetHandler` 映射结果。
- `SqlSessionFactory` 和 `SqlSession` 的生命周期分别是什么？→ `SqlSessionFactory` 是应用级单例，`SqlSession` 是请求/方法级，用完即关，不应共享。
- `MappedStatement` 里封装了什么？→ SQL 语句（`SqlSource`）、statement 类型、入参与出参映射、超时/缓存等配置。

### Q2｜Mapper 接口没有实现类，为什么也能执行 SQL？说说 Mapper 动态代理的原理　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- Mapper 接口在启动时被注册为 `MapperProxyFactory`，`getMapper` 返回的是 JDK 动态代理对象 `MapperProxy`。
- 调用接口方法时，`MapperProxy.invoke` 拦截，把方法封装成 `MapperMethod`，再转成对 `SqlSession` 的调用（`insert`/`update`/`selectOne` 等）。
- 接口方法与 SQL 的绑定依据是：全限定接口名 + 方法名 对应 Mapper XML 的 `namespace` + statement id。
- `MapperMethod` 通过 `SqlCommand`（定位 SQL）和 `MethodSignature`（解析参数与返回类型）两部分工作。
- 没有实现类也能跑，本质是"代理对象 + 约定（namespace.id 与方法全名一致）+ 反射"，MyBatis 不需要写实现。

**详细解析**

注册阶段：`@MapperScan` 或 `mapperLocations` 扫描时，MyBatis 用 `MapperRegistry.addMapper` 校验它确实是接口，然后为每个接口创建 `MapperProxyFactory` 并存入 `knownMappers`（一个以接口 Class 为 key 的 `Map`）。XML 解析时，statement 的 `namespace` 必须是对应接口的全限定名，这样 `接口名.方法名` 就能唯一定位到一个 `MappedStatement`。

调用阶段的关键代码逻辑：

```java
// MapperProxy 实现 InvocationHandler
public Object invoke(Object proxy, Method method, Object[] args) {
    if (Object.class.equals(method.getDeclaringClass())) {
        return method.invoke(this, args); // hashCode/toString 直接走本地
    }
    // 缓存 MapperMethod，避免重复解析
    return cachedInvoker(method).invoke(proxy, method, args, sqlSession);
}
```

`MapperMethod` 内部先用 `SqlCommand` 根据 `接口全名.方法名` 从 `Configuration` 找到 `MappedStatement` 并确定 SQL 类型（SELECT/INSERT 等），再用 `MethodSignature` 把方法参数转换为 `ParamMap` 或单个参数，最后按 SQL 类型转调 `SqlSession` 对应方法。所以代理层不做任何 SQL 逻辑，只做"方法 → SQL 命令"的翻译。

另外补充两点：MyBatis 3.5.x 中对 JDK 代理做了优化，同一方法重复调用会复用已解析的 `MapperMethod`；Spring 整合时这个代理对象被注册成单例 Bean，注入到 Service 里的就是它。

易错点：
1. 不要说"接口的默认方法也能映射 SQL"——`default` 方法不走代理拦截到 SQL 的路径（在较新版本中默认方法由特殊 `Invoke` 处理，但仍需自己写实现逻辑）。
2. 方法名与 statement id 不一致时，如果开启了注解扫描会报 `BindingException`；仅靠 XML 时是启动或首次调用时报"Invalid bound statement"。
3. 代理是 JDK 动态代理（基于接口），所以 Mapper 必须是接口，写一个同名抽象类去映射 SQL 是不支持的。

**高频追问**
- 为什么用 JDK 动态代理而不是 CGLIB？→ Mapper 本身就是接口，JDK 代理面向接口即可，无需生成子类，开销更小。
- `@Param` 注解的原理是什么？→ 解析参数时由 `ParamNameResolver` 把注解值作为 key 放进 `ParamMap`，SQL 中用 `#{注解值}` 取参。
- `Invalid bound statement (not found)` 的常见原因？→ namespace 与接口全名不一致、方法名与 id 不一致、XML 未被打包进 classpath。

## 二、缓存机制

### Q3｜MyBatis 一级缓存的原理、作用域和失效场景是什么？整合 Spring 后有什么变化？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 一级缓存是 `PerpetualCache`（内部一个 `HashMap`），存在 `BaseExecutor.localCache` 中，默认开启。
- 作用域默认是 SqlSession 级别，由 `localCacheScope` 控制（`SESSION`/`STATEMENT`，默认 `SESSION`）。
- 失效场景：执行增删改、手动 `clearCache()`、`flushCache=true`、跨 `SqlSession`、同一 session 内不同 `MappedStatement` 的查询互不干扰。
- 整合 Spring 后，`SqlSessionTemplate` 每次操作默认新建一个 `SqlSession`，用完即销毁，所以一级缓存基本失效。
- 只有在 Spring 开启事务时，事务内的操作共享同一个 `SqlSession`，一级缓存才生效。

**详细解析**

一级缓存的结构：`BaseExecutor` 持有 `localCache`（`PerpetualCache`）和 `localOutputParameterCache`。查询流程是：先按 `statement id + rowBounds + 参数值 + SQL` 生成 `CacheKey` 查 `localCache`，命中直接返回；未命中查库，并把结果放入缓存。增删改操作会调用 `clearLocalCache()` 清空缓存，这就是"增删改导致一级缓存失效"的机制根源。

`localCacheScope` 的两个取值：`SESSION` 表示缓存在整个 `SqlSession` 生命周期内有效；`STATEMENT` 表示每次查询后立即清空，等于变相关闭一级缓存。这常用于同一个 session 内两次相同查询可能被其他事务修改、需要强制走库的场景。

关键点在 Spring 环境：原生 MyBatis 中同一个 `SqlSession` 内两次相同的 `selectOne` 会命中缓存（第二次不发 SQL）。但整合 Spring 后，`SqlSessionTemplate` 的每次 mapper 调用都通过 `SqlSessionUtils.getSqlSession()` 获取 session——非事务环境下每次都是新 `SqlSession`，方法结束就关闭，一级缓存随 executor 一起销毁，所以"两次相同查询发两条 SQL"。而在 `@Transactional` 事务中，`SqlSessionUtils` 会把 `SqlSession` 绑定到当前线程事务（`TransactionSynchronizationManager`），事务内共享同一个 session，一级缓存恢复生效。

易错点：
1. 面试高频坑：很多人只背"一级缓存默认开启"，却不知道在 Spring 项目里非事务场景它形同虚设——这是本项目环境下的真实行为。
2. 一级缓存是 SqlSession 级不是 Mapper 级，同一个 session 里调不同 Mapper 的相同 SQL 也能命中。
3. 分布式/多实例环境下一级缓存只在单 session 内，不存在跨节点一致性问题，但如果事务中缓存了旧值而数据库被别处修改，会读到脏数据。

**高频追问**
- 怎么验证 Spring 非事务下一级缓存失效？→ 两次相同查询开启 SQL 日志，会打印两条 SELECT；包在 `@Transactional` 里则只有一条。
- `flushCache` 和 `useCache` 分别控制什么？→ `flushCache=true` 强制刷新（一级/二级都受影响），`useCache=false` 表示该查询不进二级缓存。
- 一级缓存的 `CacheKey` 由什么组成？→ statement id、offset、limit、SQL 语句、参数值，任一不同即为不同 key。

### Q4｜二级缓存的原理与开启方式是什么？为什么要实体可序列化？装饰器链是怎么回事？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 二级缓存是 namespace（Mapper）级别的，多个 `SqlSession` 共享，默认关闭，需在 Mapper XML 加 `<cache/>` 或接口加 `@CacheNamespace`。
- 开启后 `CachingExecutor` 包装真实 `Executor`，查询先走二级缓存，未命中再走一级缓存和数据库。
- 默认实现是 `PerpetualCache`，但外面包了一层装饰器链：`LoggingCache`、`SynchronizedCache`、`SerializedCache`、`ScheduledCache` 等。
- 实体必须实现 `Serializable`，因为 `SerializedCache` 在写入缓存时会把对象序列化成字节数组，读取时反序列化，防止多个 session 共享同一引用后被一方修改造成脏数据。
- 查询的 flush 时机：select 默认 `flushCache=false`（读取走缓存），insert/update/delete 默认 `flushCache=true`（执行后清空本 namespace 的二级缓存）。

**详细解析**

开启方式与生效条件：XML 中 `<cache eviction="LRU" flushInterval="60000" size="512" readOnly="false"/>`（属性都可省略用默认值）；注意全局配置 `cacheEnabled` 必须为 true（默认就是 true）。另外 selective 标签 `useCache="false"` 可以对单个查询关闭二级缓存。

装饰器链（以默认配置为例，从外到内）：

| 装饰器 | 作用 |
|--------|------|
| `ScheduledCache` | 按 `flushInterval` 定时清空 |
| `LoggingCache` | 统计命中率并输出日志 |
| `SynchronizedCache` | 加锁保证线程安全 |
| `SerializedCache` | 存取时序列化/反序列化 |
| `PerpetualCache` | 真正的存储（`HashMap`） |

`SerializedCache` 的序列化行为带来两个结论：一是实体类必须实现 `java.io.Serializable`，否则写缓存直接抛异常；二是每次从二级缓存拿到的都是反序列化后的新对象，多个 session 拿到的是不同实例，互不影响——这也是 `readOnly="false"`（默认）下的语义；如果声明 `readOnly="true"` 则跳过序列化，直接共享引用，性能高但要求调用方绝不修改对象。

eviction 淘汰策略可选 `LRU`（默认）、`FIFO`、`SOFT`、`WEAK`，分别对应不同的装饰器实现替换 `PerpetualCache` 之上的一层。

易错点：
1. 二级缓存归属 namespace，但 `CachingExecutor` 查询前会检查该 statement 是否允许使用缓存（`useCache`），别把一级二级的开关混为一谈。
2. `readOnly="true"` 不是"只读数据库"，而是"缓存对象共享只读引用"，改了它会影响其他 session。
3. 序列化要求是默认 `SerializedCache` 带来的，如果自定义缓存实现（如 Redis）就不必有这个要求。

**高频追问**
- 二级缓存什么时候会清空？→ 同 namespace 内的 insert/update/delete 提交时清空（且要求 `flushCache` 未被显式关掉），跨 session 的 select 不会触发清空。
- 为什么二级缓存放的是序列化副本而一级不是？→ 二级缓存跨 session 共享，序列化副本避免引用共享导致的修改污染。
- 多个 Mapper 想共享缓存怎么办？→ 用 `<cache-ref namespace="另一个Mapper"/>`，但会加剧脏读风险，慎用。

### Q5｜为什么生产环境一般不建议开启二级缓存？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 核心问题是脏读：二级缓存按 namespace 隔离，多表关联时，A 表的 Mapper 被修改，引用了 A 表的 B Mapper 的缓存不会失效，查出来的是旧数据。
- 粒度太粗：失效单位是整个 namespace，任何一条增删改都会清空该 Mapper 全部缓存，命中率难以保证。
- 集群失效：二级缓存是本地内存缓存，多实例部署时各节点缓存独立，一个节点更新不会通知其他节点，跨节点脏数据。
- 事务边界问题：`CachingExecutor` 在事务未提交时缓存可能未真正写入（`TransactionalCacheManager` 管理），提交/回滚行为容易踩坑。
- 生产更常见做法：关闭 MyBatis 自带二级缓存，用 Redis 等集中式缓存自己做业务缓存，可控性和一致性都更好。

**详细解析**

脏读的具体场景：Mapper A 里写了 `select * from a join b`，结果进了 A 的 namespace 缓存。之后 Mapper B 对 b 表执行了 update，B 的缓存清空了，但 A 的缓存完全无感知——因为缓存失效通知只在同一 namespace 内传播。下次查 A 仍然命中旧缓存，读到已过期的 b 表数据。这是 MyBatis 二级缓存被诟病最多的设计缺陷，官方文档也明确提示了多表场景的风险。

集群问题的场景：应用部署 3 个实例，实例 1 更新数据清掉自己节点上该 namespace 的缓存，实例 2、3 的本地缓存还在，负载均衡把请求分过去就命中脏数据。要解决就得引入分布式失效通知（如通过 MQ 广播），复杂度远超缓存本身带来的收益。

粒度与命中率问题：namespace 级缓存意味着任何一行数据的修改都让整个 Mapper 的缓存全灭，写多读少的 Mapper 命中率极低，缓存反而成了负担。加上 `TransactionalCacheManager` 的"事务提交才真正放入缓存"机制（`TransactionalCache` 包裹），未提交事务期间其他 session 会重复查库，行为不直观。

综合结论：单体简单读场景二级缓存可用，但现代生产环境（集群 + 多表 join + 复杂业务）下，几乎都选择 `cacheEnabled` 保持默认或直接不用二级缓存，统一把缓存职责交给 Redis 层。

易错点：
1. 面试别说"二级缓存有害无益"——它的问题集中在多表关联和分布式，单一表、纯读、单机的场景它反而是合适的。
2. 开启 `<cache-ref>` 共享缓存不能解决脏读，反而让失效范围更大。
3. 别忘记提事务：未提交事务的写操作对二级缓存的影响由 `TransactionalCacheManager` 控制，这是相对深入的加分点。

**高频追问**
- 二级缓存脏读的根因是什么？→ 缓存失效通知只在本 namespace 内传播，跨 namespace 的表变更无法感知。
- 集群下怎么让二级缓存可用？→ 把缓存实现换成集中式（如 Redis，实现 `Cache` 接口），所有节点读写同一份缓存。
- 生产上读多写少的热点数据怎么缓存？→ 在 Service 层用 Redis/Spring Cache 做业务缓存，绕过 MyBatis 二级缓存。

### Q6｜如何让 MyBatis 整合 Redis 等第三方缓存？说说 `Cache` 接口的实现要点　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- MyBatis 定义了 `org.apache.ibatis.cache.Cache` 接口，自定义缓存就是实现它的 `getId`、`putObject`、`getObject`、`removeObject`、`clear`、`getSize` 方法。
- 配置方式：`<cache type="com.xxx.MybatisRedisCache"/>`，MyBatis 会按 String 构造器反射实例化，并包上标准装饰器链。
- 需要一个带 `String` 参数的构造器接收缓存 id（namespace），可在其中初始化 Redis 客户端。
- 依赖注入有坑：`Cache` 实例由 MyBatis 创建而非 Spring 管理，通常用静态工具类或 `ApplicationContextHolder` 拿 RedisTemplate。
- 换 Redis 实现后，`SerializedCache` 的序列化要求转移到了自定义实现的序列化策略上（key/value 自行选择 JSON 或 JDK 序列化）。

**详细解析**

`Cache` 接口的核心方法语义：`getId` 返回缓存唯一标识（即 namespace 全名）；`putObject(key, value)` 写入；`getObject(key)` 读取；`removeObject`、`clear` 对应失效清理；`getSize` 返回条数。MyBatis 默认装饰器链会继续作用在自定义实现之上（除非 `blocking=false` 等特殊配置），所以自定义类只需专注"怎么存"。

```java
public class MybatisRedisCache implements Cache {
    private final String id;
    private RedisTemplate<String, Object> redisTemplate;

    public MybatisRedisCache(String id) {
        this.id = id; // MyBatis 反射调用此构造器
    }

    @Override
    public void putObject(Object key, Object value) {
        getRedis().opsForHash().put(id, key.toString(), value);
    }
    @Override
    public Object getObject(Object key) {
        return getRedis().opsForHash().get(id, key.toString());
    }
    // removeObject / clear / getSize 类似
    @Override
    public String getId() { return id; }
}
```

XML 中的使用：

```xml
<cache type="com.example.cache.MybatisRedisCache"
       flushInterval="600000" size="1024" readOnly="true"/>
```

要点与坑：一是 Spring Bean 注入问题——MyBatis 实例化 `Cache` 不走 Spring 容器，字段上 `@Autowired` 无效，惯用做法是写一个持有 `ApplicationContext` 的静态工具类延迟获取 `RedisTemplate`；二是 key 序列化，`CacheKey` 的 `toString()` 不唯一时有覆盖风险，常见做法是序列化 `CacheKey` 对象本身或拼接 MD5；三是它仍然受 namespace 粒度失效和跨 namespace 脏读问题的约束——换 Redis 只解决"集中存储与集群共享"，不解决失效通知问题，Q5 的脏读风险依旧存在。

易错点：
1. 别把"实现 `Cache` 接口"与"开启二级缓存"混为一谈：type 指定自定义实现时，二级缓存机制本身（namespace、flush 时机）完全不变。
2. `readOnly="true"` 在 Redis 场景下通常安全（每次反序列化出新对象），但要确认自己实现里没有共享可变对象。
3. 生产使用要设 TTL，否则 namespace 长期不增删改时 Redis 里的缓存永不失效。

**高频追问**
- 自定义 `Cache` 还会被装饰器包装吗？→ 会，`LoggingCache`/`SynchronizedCache` 等仍会包在自定义实现外面。
- Redis 方案能解决集群脏读吗？→ 能解决"各节点缓存不一致"，但解决不了跨 namespace 的失效问题。
- `flushInterval` 对 Redis 实现有意义吗？→ 有，由 `ScheduledCache` 定时调用 `clear()`，清空对应 namespace 的数据。

## 三、SQL 映射与动态 SQL

### Q7｜`#{}` 与 `${}` 有什么区别？如何防范 SQL 注入？哪些场景只能用 `${}`？　`难度 ★★★★★`　`频率 高频`

**答案速记**
- `#{}` 是预编译占位符，生成 `?` 并由 `PreparedStatement` 设置参数，值作为字符串字面量传入，天然防 SQL 注入。
- `${}` 是字符串替换，解析期直接把参数值拼接进 SQL 文本，有注入风险。
- `#{}` 走 `ParameterHandler` + `TypeHandler` 设置参数，还会处理 JDBC 类型与 Java 类型转换；`${}` 只是文本替换。
- 只能用 `${}` 的典型场景：`order by` 的列名/方向、动态表名、动态 schema、`group by` 列名——因为它们不是"值"而是 SQL 结构的一部分。
- 必须用 `${}` 时要在代码层做白名单校验或枚举映射，绝不能把前端输入直接拼进去。

**详细解析**

底层机制：XML 解析时，`#{}` 由 `SqlSourceBuilder` 转换成 `ParameterMapping`，SQL 文本变成 `?` 占位；`${}` 由 `TextSqlNode` 的 `GenericTokenParser` 在运行期直接做字符串拼接。举例：

```sql
-- #{}
select * from user where name = ?  (参数: '张三' 由 PreparedStatement 设置)
-- ${}
select * from user where name = 张三  (直接拼接，语法甚至可能报错)
```

注入示例：前端传 `name = "' or '1'='1"`，用 `${}` 时拼成 `where name = '' or '1'='1'`，全表泄露；用 `#{}` 时只是查找一个名为该字符串的记录，无注入。

只能用 `${}` 的场景及安全做法：

```xml
<!-- 动态排序：列名用白名单映射，方向限定 asc/desc -->
<select id="list" resultType="User">
    select * from user
    order by ${sortColumn} ${sortDir}
</select>
```

```java
// Java 层白名单，杜绝任意拼接
private static final Set<String> ALLOWED = Set.of("id", "create_time");
String column = ALLOWED.contains(sortColumn) ? sortColumn : "id";
String dir = "desc".equalsIgnoreCase(sortDir) ? "DESC" : "ASC";
```

另一个细节：`#{}` 在 like 查询里要写 `concat('%', #{keyword}, '%')` 或数据库的 `'%${keyword}%'`（后者有注入），前者是标准做法。

易错点：
1. 面试最常见错误答案："`#{}` 有单引号 `${}` 没有"——准确说法是 `#{}` 作为预编译参数处理，`${}` 是文本替换，引号只是表象。
2. `order by` 用 `#{}` 会被当作值加上引号（`order by 'id'`），排序失效，这是实际工程常见 bug。
3. 动态表名如果来自用户输入，白名单校验做在 Java 层而不是 XML 层，XML 里写 `if` 判断拼接安全性差。

**高频追问**
- `#{}` 的预编译是 MyBatis 做的还是数据库做的？→ 占位符由 MyBatis 转 `?`，真正的预编译由 JDBC 驱动和数据库完成，参数不参与 SQL 解析。
- `${}` 有没有完全安全的使用方式？→ 只要有：值来自代码内枚举/白名单映射，不直接接收外部输入。
- like 模糊查询怎么写才安全？→ `like concat('%', #{keyword}, '%')`，让 `%` 出现在 SQL 文本、关键词走占位符。

### Q8｜动态 SQL 的实现原理是什么？OGNL 在其中扮演什么角色？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 动态 SQL 的本质是"SQL 节点树"：XML 解析时每个 `<if>`、`<where>`、`<foreach>` 等标签被解析成对应的 `SqlNode` 实现。
- `<if>` 对应 `IfSqlNode`，`<where>` 对应 `WhereSqlNode`，`<foreach>` 对应 `ForEachSqlNode`，混合文本对应 `StaticTextSqlNode`/`TextSqlNode`。
- OGNL 表达式引擎负责计算 `<if test="...">`、`<foreach collection="...">` 里的表达式，从参数对象中取值判断。
- 运行时 `MixedSqlNode.apply(DynamicContext)` 遍历节点树，依次判断并拼接 SQL 片段，最终产出带占位符的 SQL 与 `ParameterMapping` 列表。
- 解析结果被封装为 `DynamicSqlSource`（含 `${}` 或动态标签）或 `RawSqlSource`（纯静态 SQL），前者每次执行都要重新拼装，后者启动期已定型。

**详细解析**

解析阶段：`XMLScriptBuilder` 解析 `<select>` 等节点的内容，遇到动态标签就 new 对应 `SqlNode`，全部装进一个 `MixedSqlNode`；这个树挂在 `MappedStatement` 的 `SqlSource` 上。判断是否"动态"的依据是内容里是否含动态标签或 `${}`，纯静态就优化为 `RawSqlSource`（启动时生成最终的 `StaticSqlSource`，性能更好）。

执行阶段伪代码：

```java
// DynamicSqlSource.getBoundSql
DynamicContext context = new DynamicContext(configuration, parameterObject);
rootSqlNode.apply(context);            // 遍历节点树，逐个 apply 拼接
SqlSourceBuilder sqlSourceParser = new SqlSourceBuilder(configuration);
// 把 #{xxx} 替换成 ? 并收集 ParameterMapping
SqlSource sqlSource = sqlSourceParser.parse(context.getSql(), ...);
BoundSql boundSql = sqlSource.getBoundSql(parameterObject);
```

OGNL 的作用：`IfSqlNode.apply` 调用 `ExpressionEvaluator.evaluateBoolean(test, context.getBindings())`，底层是 OGNL 的 `OgnlCache.getValue(expression, context)`。OGNL 会从参数对象里按表达式取值——参数是实体时按属性名取，多参数时是 `ParamMap`（key 为 `param1`、`@Param` 指定名），所以 `<if test="name != null">` 实际是对参数对象做 OGNL 求值。`<foreach>` 的 `collection` 属性同样经 OGNL 解析得到集合对象。

常用 `SqlNode` 与标签对照：`IfSqlNode`/`<if>`、`ChooseSqlNode`/`<choose>`、`WhereSqlNode`/`<where>`（去掉开头多余的 and/or）、`SetSqlNode`/`<set>`（去掉末尾逗号）、`TrimSqlNode`/`<trim>`（前三者基于它实现）、`ForEachSqlNode`/`<foreach>`、`BindSqlNode`/`<bind>`。

易错点：
1. OGNL 只负责表达式求值，不负责拼 SQL——拼 SQL 的是各 `SqlNode` 的 `apply`，别把两者职责说反。
2. `<if test="type == 'Y'">` 中单字符与字符比较的坑：OGNL 里 `'Y'` 是 char，与 String 比较可能不等，惯用写法 `<if test='type == "Y"'>` 或 `toString()`。
3. 动态 SQL 每次执行都会重新拼装与解析 `#{}`，高频执行的 SQL 可考虑数据库层面优化，但这属于 MyBatis 3 设计使然，不是 bug。

**高频追问**
- `<where>` 标签是怎么去掉多余 and 的？→ `WhereSqlNode`/`TrimSqlNode` 拼完后删掉开头的 and/or 前缀，前提是内容以它们开头。
- `<foreach>` 里 `index` 和 `item` 分别是什么？→ `index` 是集合下标（Map 时为 key），`item` 是当前元素，循环体可重复引用。
- `${}` 和动态标签为什么都归到 `DynamicSqlSource`？→ 因为两者都需要在运行期结合参数求值，无法在启动期生成固定 SQL。

### Q9｜`resultType` 与 `resultMap` 有什么区别？N+1 查询问题怎么解决？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- `resultType` 依赖列名与属性名的自动映射（可配 `mapUnderscoreToCamelCase` 开启驼峰转换），适合简单单表查询。
- `resultMap` 显式定义列与属性的映射关系，支持 `id`/`result`/`association`/`collection`，用于列名不匹配、主键标识、一对一与一对多关联。
- `association` 映射一对一（如订单-用户），`collection` 映射一对多（如用户-订单列表）。
- N+1 问题：查主表 1 次后，每行再发 1 次 SQL 去查关联对象，N 行就是 N+1 次，性能差。
- 两种解决思路：一条 join SQL 直接联查 + resultMap 映射；或延迟加载（`lazyLoadingEnabled=true`），关联对象用到时才查。

**详细解析**

关联映射的两种写法——嵌套结果（join 一次查出）：

```xml
<resultMap id="orderMap" type="Order">
    <id column="id" property="id"/>
    <result column="user_name" property="userName"/>
    <collection property="items" ofType="OrderItem">
        <id column="item_id" property="id"/>
        <result column="item_name" property="itemName"/>
    </collection>
</resultMap>
<select id="getOrder" resultMap="orderMap">
    select o.*, i.id item_id, i.name item_name
    from `order` o left join order_item i on o.id = i.order_id
    where o.id = #{id}
</select>
```

嵌套查询（分步 + 延迟加载）：

```xml
<resultMap id="orderMap" type="Order">
    <id column="id" property="id"/>
    <association property="user" column="user_id"
                 select="com.x.UserMapper.getById" fetchType="lazy"/>
</resultMap>
```

两种方式的取舍：join 一次查询减少网络往返，但列表场景会产生大量重复列、分页会因一对多展开行数而错乱；嵌套查询 SQL 简单可复用、分页正确，但触发 N+1。折中方案是列表页用 join 查"够用的字段"，详情页再用嵌套查询 + `fetchType="lazy"` 按需加载。

延迟加载原理简述：`ResultSetHandler` 映射时给关联属性塞入代理（默认 Javassist，可换 cglib），调用 getter 时才触发 `select` 执行；受 `lazyLoadingEnabled`（总开关）与 `aggressiveLazyLoading`（3.4.1+ 默认 false，即调用任意方法都会触发加载的旧行为）控制。

易错点：
1. 一对多 join 查询必须保证主表行在结果集中重复出现时，`collection` 才能正确聚合，缺 `id` 标签会导致对象合并错误。
2. 延迟加载对象在 session 关闭后访问会报 `LazyLoadingException`，Spring 非事务环境下尤其常见。
3. `resultType` 写关联映射是做不到的，别在自动映射上浪费时间，有 `association`/`collection` 需求直接上 `resultMap`。

**高频追问**
- `association` 和 `collection` 里 `column` 属性的作用？→ 把主查询的某列值作为参数传给嵌套查询的 select 语句。
- `fetchType` 与全局 `lazyLoadingEnabled` 谁优先？→ 局部 `fetchType` 覆盖全局配置。
- 怎么从代码层面发现 N+1？→ 开启 SQL 日志看执行条数，或用 p6spy/datadog 等 agent 统计同型 SQL 重复次数。

## 四、整合与实践

### Q10｜MyBatis 分页怎么做？`RowBounds` 内存分页有什么坑？PageHelper 拦截器原理是什么？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- `RowBounds` 是 MyBatis 内置分页，但它不改写 SQL，而是在 `ResultSetHandler` 里把结果集逐行 skip 再取出，是内存分页。
- 内存分页的坑：SQL 没有 limit，数据量大时把整表结果拉回 JVM 再丢弃，性能灾难。
- PageHelper 基于 MyBatis `Interceptor` 插件机制，拦截 `Executor.query`，在执行前把原始 SQL 改写成带 `limit`（及 count 语句）的 SQL。
- 分页参数通过 `PageHelper.startPage(page, size)` 放入 `ThreadLocal`，拦截器从中读取。
- `startPage` 必须与紧随其后的第一条查询配对，用完的 `Page` 在 finally 中清理，否则 ThreadLocal 残留会导致下一次不相干查询被误分页。

**详细解析**

`RowBounds` 的实际行为：`DefaultResultSetHandler.handleRowValues` 会跳过 offset 行、最多取 limit 行——注意数据仍然全部由数据库返回给驱动，只是应用层不处理。所以它只适合小结果集，生产上禁用。

插件机制回顾：MyBatis 允许拦截 `Executor`、`StatementHandler`、`ParameterHandler`、`ResultSetHandler` 四大对象的方法，插件以责任链方式层层代理（`InterceptorChain.pluginAll`）。配置 `@Intercepts` 声明拦截签名。

PageHelper 工作流程：

1. `PageHelper.startPage(2, 10)` 创建 `Page` 对象并 `setLocalPage` 存入 ThreadLocal；
2. 查询进入 `PageInterceptor`（拦截 `Executor.query`），从 ThreadLocal 取 `Page`，有则进入分页流程；
3. 先根据原始 SQL 生成并执行 count 语句得到总数；
4. 按数据库方言（`Dialect`，如 MySQL）把原 SQL 追加 `limit ?, ?`，执行改写后的 SQL；
5. 结果组装成 `PageInfo`（含 total、pages、list）返回；
6. 在 finally 中 `clearPage()` 清除 ThreadLocal。

```java
PageHelper.startPage(1, 10);   // 紧跟第一条查询
try (Page<User> page = (Page<User>) userMapper.selectByExample(example)) {
    PageInfo<User> info = new PageInfo<>(page);
}
```

ThreadLocal 清理的重要性：如果调用方 `startPage` 后没有立刻查询（中间抛异常或走了分支），ThreadLocal 里的 `Page` 会残留，污染线程池中下一个复用该线程的请求——这是 PageHelper 使用中最经典的线上事故，因此框架在 finally 清理，使用方也要保证 startPage 与查询紧邻。

易错点：
1. `startPage` 之后又执行了另一条 SQL，分页参数会作用在"第一条"上而不是你想分页的那条——顺序错误是高频 bug。
2. 分页 + join 一对多时 `limit` 会截断从表行导致数据缺失，需要"先分页主表 id 再查详情"的两段式写法。
3. 别把 `RowBounds` 描述成"逻辑分页所以完全没用"——小数据量下它避免改写 SQL，仍是一种可选项，只是生产大数据集不可用。

**高频追问**
- PageHelper 的 count 查询是必须的吗？→ 需要 total 时必须；`PageHelper.startPage(page, size, false)` 第三参数可跳过 count 省一次查询。
- 插件能拦截哪些对象的方法？→ `Executor`、`StatementHandler`、`ParameterHandler`、`ResultSetHandler` 四类，按 `@Signature` 声明。
- 除了 PageHelper 还有哪些分页思路？→ 手写 limit 参数（`#{offset}`/`#{size}`）、MyBatis-Plus 内置分页插件（同样是拦截器方案）。

### Q11｜批量插入用 `foreach` 还是 `ExecutorType.BATCH`？各自原理与取舍是什么？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- `foreach` 拼 `insert into ... values (...), (...), ...` 多值语句，一条 SQL 插入多行，适合中小批量。
- `ExecutorType.BATCH` 使用 `BatchExecutor`，多条 SQL 复用同一个 `Statement` 并 `addBatch`，最后 `flushStatements` 一次提交，适合大数据量。
- `foreach` 的风险：SQL 文本长度受 `max_allowed_packet` 限制，参数占位符过多可能超过驱动限制，超大批量直接 OOM 或报错。
- `BATCH` 的优势：SQL 模板固定、网络往返少，配合事务可整体提交；注意需要手动分批 flush 防止内存堆积。
- 两者都要包在事务里，且 `BATCH` 模式下 `insert` 后 `update` 也走批量，混用增删改时要注意 flush 时机。

**详细解析**

`foreach` 方式：

```xml
<insert id="batchInsert">
    insert into user(name, age) values
    <foreach collection="list" item="u" separator=",">
        (#{u.name}, #{u.age})
    </foreach>
</insert>
```

优点是单条 SQL 一次网络交互，行数几千以内性能好；缺点是 SQL 与占位符数量随数据量线性增长，MySQL 的 `max_allowed_packet` 和 JDBC 预编译缓存都受限，实践中一般按 500~1000 条一批手动切分。

`BATCH` 方式：

```java
try (SqlSession session = factory.openSession(ExecutorType.BATCH)) {
    UserMapper mapper = session.getMapper(UserMapper.class);
    for (int i = 0; i < 100000; i++) {
        mapper.insert(new User("n" + i, i));
        if (i % 1000 == 999) {
            session.flushStatements(); // 每 1000 条刷一次，防止 Statement 内存堆积
        }
    }
    session.commit();
}
```

`BatchExecutor.doUpdate` 的逻辑是：SQL 相同时复用已有 `Statement`，只做参数替换并 `addBatch()`；`flushStatements` 时逐个 `executeBatch()`。JDBC 驱动层面配合 `rewriteBatchedStatements=true`（MySQL）能把 addBatch 真正合并为多值语句，性能进一步提升。

取舍总结：几千行以内、字段少——`foreach` 简单直接；十万级以上、字段多——`BATCH` + 定期 flush 更稳。另外 `BATCH` 模式下执行了 insert 却想拿到自增主键，必须在 flush 之后从返回值取，直接取是拿不到的。

易错点：
1. `foreach` 传空集合会拼出非法 SQL `values` 后面为空直接报错，调用前必须判空。
2. Spring 环境 `openSession(ExecutorType.BATCH)` 不方便时可用 `SqlSessionFactory.openSession` 手动管理，或 `@Transactional` + `SqlSessionTemplate` 指定 executorType 的构造器。
3. `BATCH` 模式忘了 `commit`/`flushStatements` 就关闭 session，数据一条都不会插入。

**高频追问**
- `rewriteBatchedStatements` 的作用？→ MySQL 驱动把 addBatch 的语句在发送时改写成多值 insert 或多语句，大幅减少网络往返。
- `BATCH` 模式下还能拿到自增主键吗？→ 能，但要在 `flushStatements`/`executeBatch` 之后，从每条语句的返回结果中取。
- `foreach` 批量插入有上限吗？→ 没有硬性框架上限，受限于 `max_allowed_packet`、参数个数与超时，工程上按批切分。

### Q12｜MyBatis 与 Spring 整合的原理是什么？`SqlSessionTemplate` 为什么是线程安全的？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 核心组件：`SqlSessionFactoryBean`（FactoryBean，负责构建 `SqlSessionFactory`）、`@MapperScan`（把 Mapper 接口注册为代理 Bean）、`SqlSessionTemplate`（线程安全的 `SqlSession` 实现）。
- `SqlSessionFactoryBean` 实现 `FactoryBean<SqlSessionFactory>` 与 `InitializingBean`，在 `afterPropertiesSet` 中解析配置产出全局单例的 `SqlSessionFactory`。
- `@MapperScan` 通过 `MapperScannerConfigurer`/`ClassPathMapperScanner` 扫描接口，把每个接口的 `MapperFactoryBean` 注册进容器，注入时拿到的是 `getMapper` 返回的 JDK 代理。
- `SqlSessionTemplate` 内部持有 `SqlSessionFactory` 与 `SqlSessionProxy`（一个 `InvocationHandler`），每次方法调用都通过 `SqlSessionUtils.getSqlSession()` 获取当前会话。
- 线程安全的根源：它自己不保存 `SqlSession` 状态，非事务时每次操作 new 一个 session 用完即关；事务中则绑定并复用 `TransactionSynchronizationManager` 里的同一 session。

**详细解析**

`SqlSessionTemplate` 的关键设计——它实现 `SqlSession` 接口但不实现数据操作，而是把所有方法委托给一个代理：

```java
// SqlSessionTemplate 构造器中的代理逻辑
this.sqlSessionProxy = (SqlSession) newProxyInstance(
    SqlSessionFactory.class.getClassLoader(),
    new Class[]{SqlSession.class},
    new SqlSessionInterceptor());

// SqlSessionInterceptor.invoke 的核心流程
SqlSession session = getSqlSession(sqlSessionFactory, executorType, exceptionTranslator);
try {
    Object result = method.invoke(session, args);  // 真实操作转发到 session
    if (!isSqlSessionTransactional(session, sqlSessionFactory)) {
        session.commit();   // 非事务环境：立即提交并关闭
    }
    return result;
} finally {
    closeSqlSession(session, sqlSessionFactory); // 归还或关闭
}
```

`SqlSessionUtils.getSqlSession` 的会话管理：先查 `TransactionSynchronizationManager` 是否有绑定的 `SqlSessionHolder`——有（事务中）就复用并增加引用计数；没有就 `openSession` 新建。因此同一事务内多次 mapper 调用共享一个 session（一级缓存生效、可回滚），非事务环境每次独立（一级缓存失效，见 Q3）。

`@MapperScan` 的注册流程：扫描器把每个 Mapper 接口注册为 `MapperFactoryBean`（BeanDefinition 的 beanClass 被替换），其 `getObject()` 调用 `SqlSession.getMapper` 返回代理对象；由于 Mapper 无状态，这些代理都是单例，多个 Service 注入同一 Mapper 没有并发问题。

整体装配关系一句话总结：`SqlSessionFactoryBean` 产出工厂（单例）→ `MapperFactoryBean` 产出 Mapper 代理（单例）→ Service 注入 Mapper，调用时经 `SqlSessionTemplate` 动态获取/释放 `SqlSession`。

易错点：
1. "`SqlSessionTemplate` 线程安全"不代表"它复用同一个 session"——恰恰相反，它靠每次获取独立 session 实现安全，事务中才共享。
2. Mapper 代理是单例无状态，所以多线程并发调用没有问题；线程状态全在 `SqlSession` 一层，由 template 管理。
3. `@MapperScan` 扫描的是接口不是实现类，把包路径扫错（扫到 Service 包）会启动报错或 Mapper 注入失败。

**高频追问**
- 为什么 MyBatis-Spring 不直接注入 `SqlSession`？→ `SqlSession` 非线程安全且有生命周期，注入会被多线程共享出错，template 就是为解决这个问题而生。
- 事务提交由谁控制？→ Spring 事务管理器（`DataSourceTransactionManager`）控制连接提交；`SqlSessionInterceptor` 检测到事务时跳过自己的 commit，交给 Spring。
- MyBatis-Plus 与原生整合有什么不同？→ 复用同一套整合机制，只是增改了 `BaseMapper`、内置 SQL 注入器与分页插件，`SqlSessionTemplate` 一层不变。
