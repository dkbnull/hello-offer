# RocketMQ 面试八股

## 目录

- 一、消息队列基础与 RocketMQ 概述
- 二、消息发送
- 三、消息存储
- 四、消息消费
- 五、可靠性与高级特性
- 六、性能与实践

---

## 一、消息队列基础与 RocketMQ 概述

### Q1｜为什么使用消息队列？带来了哪些问题？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 消息队列三大核心用途：`解耦`（上下游通过 MQ 通信，互不依赖）、`异步`（非核心流程异步化，缩短主链路响应时间）、`削峰`（用队列缓冲瞬时流量洪峰，让下游按自己的节奏消费）。
- 典型场景：下单后发积分、发优惠券、通知物流等操作，同步调用改成发一条 MQ 消息异步完成。
- 带来的问题一：`系统可用性降低`——MQ 挂了整条链路就断了，需要考虑 MQ 的高可用。
- 带来的问题二：`复杂度提高`——要处理消息丢失、重复消费、消息顺序等一堆一致性问题。
- 带来的问题三：`一致性难以保证`——上游成功了，下游消费失败怎么办？需要引入事务消息、重试、幂等、对账等补偿手段。

**详细解析**

没有 MQ 时，订单服务下单后要同步调用积分、优惠券、短信等多个下游服务，任何一个失败或超时都会拖慢甚至阻塞主流程，且上游强耦合下游。引入 MQ 后，订单服务只负责发布"订单已创建"这条事件，下游各自订阅消费，谁挂了都不影响下单主流程；这就是解耦。

异步的价值体现在响应时间上：假设同步调用三个服务各耗时 100ms，主链路要 300ms+；改成发一条 MQ 消息（毫秒级）立刻返回，RT 大幅下降。但要注意：只有"用户不关心结果"的非核心操作才适合异步，比如扣库存扣款这种必须同步确认的环节不能异步化。

削峰针对秒杀、大促等场景：瞬时 10 万请求直接打到数据库会打挂，可以先写入 MQ，消费端按数据库能承受的速率消费，把"脉冲流量"变成"平稳流量"。代价是用户看到的可能是"已受理，稍后确认结果"，属于最终一致。

引入 MQ 后必须回答三个可靠性问题：消息会不会丢（可靠性）、会不会重复（幂等）、顺序会不会乱（顺序性）。这三个问题贯穿了 RocketMQ 的绝大多数设计，也是后续所有题目的主线。

**易错点：**
1. 只背"解耦异步削峰"六个字，说不出具体场景和前置/后置的对比，面试官会认为没实际用过。
2. 忘记回答"带来了哪些问题"，这半问恰恰是区分度所在，不提可用性和一致性基本没分。
3. 把所有操作都异步化是错误做法，强一致性的核心操作（如扣款）必须同步。

**高频追问**
- 追问1：什么场景不适合用消息队列？→ 需要同步拿到处理结果的强一致场景（如支付扣款、库存扣减的强校验），以及极低延迟要求的调用链路，硬上 MQ 反而增加复杂度和不确定性。
- 追问2：异步后下游失败了怎么办？→ 依赖 MQ 的重试机制 + 死信队列 + 人工兜底/对账补偿，保证最终一致，而不是同步事务回滚。
- 追问3：削峰削掉的消息如果永远消费不完怎么办？→ 设置消费速率上限与堆积告警，配合限流、降级和扩容消费节点；超过处理能力的请求应该在入口层就拒绝，而不是无限堆进 MQ。

---

### Q2｜RocketMQ、Kafka、RabbitMQ 如何选型？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- Kafka：吞吐量最高（百万级 TPS）、生态最成熟，天然适合日志采集、大数据流处理（Flink/Spark 对接），但消息可靠性功能偏弱（无事务消息回查这类业务语义）、单条消息延迟相对高。
- RocketMQ：Java 编写、功能最全面——事务消息、延迟消息、顺序消息、消息查询回溯一应俱全，十万级 TPS，是电商等业务系统的主流选择。
- RabbitMQ：吞吐万级，延迟微秒级最低、路由模型最灵活（Exchange 四种类型），Erlang 编写二次开发困难，适合中小规模业务和对延迟敏感的场景。
- 一句话选型：大数据/日志场景选 Kafka，业务系统（订单、交易、营销）选 RocketMQ，中小业务、需要灵活路由选 RabbitMQ。

**详细解析**

| 维度 | Kafka | RocketMQ | RabbitMQ |
|------|-------|----------|----------|
| 吞吐量 | 百万级/秒 | 十万级/秒 | 万级/秒 |
| 单条延迟 | ms 级 | ms 级 | 微秒~ms 级 |
| 开发语言 | Scala/Java | Java | Erlang |
| 事务消息 | 弱（流处理事务） | 支持（half 消息+回查） | 不支持 |
| 延迟消息 | 不支持原生 | 支持（4.x 级别/5.x 定时） | 支持（插件/TTL） |
| 消息回溯 | 按时间/offset 支持 | 支持（按时间重置位点） | 不支持 |
| 典型场景 | 日志、大数据管道 | 业务消息、电商交易 | 中小业务、任务分发 |

从面试角度重点讲三点差异：第一，Kafka 为吞吐而生，采用批量发送+分区+零拷贝（`sendfile`），但消息不做逐条投递语义的复杂管理，消费失败没有原生的重试队列和死信队列，需要自己封装。第二，RocketMQ 面向业务，重试、死信、事务、延迟都是开箱即用的，且 Java 技术栈便于排查和二次开发。第三，RabbitMQ 的 Exchange 路由模型（direct/topic/fanout/headers）最灵活，适合复杂的消息分发拓扑，但吞吐是三者的短板。

另外从运维角度：Kafka 和 RocketMQ 都有 NameController/多副本机制保证高可用；RocketMQ 4.x 主从需要手动运维（Dledger 自动化），5.x 原生支持 Controller 自动切换。

**易错点：**
1. 张口就说"Kafka 吞吐最高所以无脑选 Kafka"，忽略业务消息对事务、延迟、重试的需求。
2. 吞吐量数字记混，RocketMQ 是十万级不是百万级，Kafka 是百万级不是十万级。
3. 说 RabbitMQ 不支持延迟消息——原生不支持，但通过 TTL+死信队列或 `rabbitmq-delayed-message-exchange` 插件可以实现。

**高频追问**
- 追问1：为什么 Kafka 吞吐比 RocketMQ 高？→ Kafka 批量传输粒度更大、消息不做单条索引落盘、使用 `sendfile` 零拷贝直接从页缓存到网卡；RocketMQ 单条写 CommitLog 并构建 ConsumeQueue 索引，且用 mmap 而非 sendfile。
- 追问2：你们项目为什么选 RocketMQ？→ 业务上有事务消息（下单扣减库存的最终一致）、延迟消息（订单超时关闭）需求，且 Java 技术栈便于运维排查，十万级 TPS 完全够用。
- 追问3：RocketMQ 5.x 相比 4.x 有什么变化？→ 新增 Proxy 无状态接入层与 gRPC 客户端、原生支持任意时间定时消息、Consumer 支持弹出（Pop）消费模式、架构上支持存算分离演进方向。

---

### Q3｜RocketMQ 的整体架构是怎样的？各角色职责是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 四个角色：`NameServer`（注册中心，无状态，存储路由元数据）、`Broker`（消息存储与转发核心）、`Producer`（生产者）、`Consumer`（消费者）。
- NameServer：无状态、节点之间互不通信，各自维护全量路由；Broker 每 30 秒向所有 NameServer 发心跳注册。
- Broker：负责消息存储、投递、查询，分主从（Master/Slave），主提供读写，从提供读备份。
- Producer 与 Consumer 都先从 NameServer 拉取路由，再直连 Broker 收发消息，客户端与 Broker 之间是长连接。
- 还有一组隐藏角色：Topic 下的 `MessageQueue` 是并行度的基本单元。

**详细解析**

RocketMQ 采用去中心化的轻量注册中心设计。NameServer 彼此完全独立、互不通信，每个节点都能提供全量路由服务，客户端随机挑一个 NameServer 查询。这样设计牺牲了路由的强一致（各节点数据可能有短暂不一致），换来了极简的部署和几乎为零的运维成本——NameServer 挂一个不影响整体，这是面试的关键考点。

Broker 启动后向所有 NameServer 发送注册信息（含 Topic 配置、队列信息），之后每 30 秒发一次心跳；NameServer 如果超过 120 秒（默认 2 分钟）没收到某个 Broker 的心跳，就把它从路由表中剔除。Broker 分 Master 和 Slave：Master 可读可写，Slave 只读（同步了 Master 的数据），主从通过 `brokerRole` 配置同步方式。

交互流程可以概括为三步：
1. Producer/Consumer 启动时从 NameServer 拉取 Topic 的路由信息（Topic 有哪些队列、分布在哪些 Broker 上）。
2. 客户端与 Broker 建立 TCP 长连接，消息收发、消费都直连 Broker，NameServer 不参与数据面。
3. 客户端每 30 秒定时重新拉取路由，感知 Broker 上下线。

Topic 是逻辑概念，物理上被拆成多个 `MessageQueue`（类似 Kafka 的分区），队列分布在不同的 Broker 上，这是 RocketMQ 实现并行发送、消费和水平扩展的基本单元。

**易错点：**
1. 说 NameServer 之间会同步数据——恰恰相反，互不通信是它的核心设计，别和 ZooKeeper 那种 CP 注册中心混淆。
2. 说消息经过 NameServer 转发——NameServer 只在控制面，不碰消息数据。
3. 心跳间隔答成 30s 没问题，但 NameServer 剔除 Broker 的时间答成 30s 就错了，默认是 120 秒。

**高频追问**
- 追问1：为什么 RocketMQ 不用 ZooKeeper 做注册中心？→ 路由元数据不需要强一致（客户端容忍短暂不一致，后续拉取会修正），ZK 的 CP 语义和部署复杂度是多余的，无状态的 NameServer 更简单可靠。
- 追问2：NameServer 数据不一致怎么办？→ 客户端容错：定期（默认 30 秒）重新拉路由，发送失败的 Broker 会被路由表更新剔除，最终收敛一致。
- 追问3：Broker 主从切换是谁感知的？→ 4.x 客户端从路由中拿到的主从地址，Master 挂了客户端通过故障转移（`DefaultMQProducer` 内部的 Broker 容错）尝试 Slave 读；写必须手动切换或用 Dledger/5.x Controller 自动选主。

---

### Q4｜NameServer 的路由发现是强一致的吗？会有什么问题？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 不是强一致，NameServer 各节点独立维护路由，采用最终一致（心跳上报 + 定时剔除 + 客户端定时拉取）。
- 问题一：Broker 宕机后，最长可能有约 2 分钟路由"脏窗口"，客户端还会往挂掉的 Broker 发消息。
- 问题二：各 NameServer 路由可能短暂不一致，不同客户端看到的路由不同。
- RocketMQ 用客户端容错弥补：发送失败自动重试其他队列、开启故障延迟规避（`sendLatencyFaultEnable`）主动隔离坏 Broker。

**详细解析**

路由更新链路是：Broker 状态变化 → 每 30 秒心跳上报到 NameServer → NameServer 更新自己的路由表（或 120 秒超时剔除）→ 客户端每 30 秒拉取路由。每一环都是异步的，所以从 Broker 宕机到所有客户端感知，最坏情况接近 2 分钟 + 30 秒。在这个窗口期内，Producer 仍可能把消息发向已宕机的 Broker，导致发送失败。

这不是设计缺陷而是取舍：业务消息场景下，路由短暂不一致的代价（发送重试即可解决）远小于维护强一致路由（类似 ZK 集群）的复杂度。RocketMQ 把补偿逻辑放在了两端——NameServer 侧靠心跳超时剔除，客户端侧靠发送重试和故障规避。

客户端侧的两个关键机制：一是同步发送失败默认会重试，且重试会换一个 Broker 上的队列；二是开启 `sendLatencyFaultEnable` 后，`MQFaultStrategy` 会根据历史发送耗时把高延迟/故障的 Broker 放进规避表，一段时间内不再选择它（详见第八题）。

**易错点：**
1. 把 NameServer 说成强一致注册中心，和 Kafka 依赖 ZK 的架构混为一谈。
2. 只说"最终一致"说不出脏窗口有多长、会引发什么实际问题，面试官会追问到发送重试机制，要能接住。
3. 忽略客户端拉取路由的间隔也是 30 秒，这决定了感知延迟的上界。

**高频追问**
- 追问1：发送时路由里还有宕机 Broker，怎么办？→ 同步发送默认重试 2 次，`retryTimesWhenSendFailed` 次数内换队列重发；开启延迟规避后基本不会再选中坏 Broker。
- 追问2：新增 Broker 后多久客户端能用上它？→ Broker 心跳注册（最迟 30 秒）+ 客户端拉取路由（最迟 30 秒），通常 1 分钟内生效，重启客户端立即生效。
- 追问3：能否手动刷新路由？→ 可以调用 `mQClientFactory.updateTopicRouteInfoFromNameServer` 相关接口主动拉取，一般不建议客户端自己干预，靠默认机制即可。

---

## 二、消息发送

### Q5｜消息发送有哪几种方式？各自的取舍是什么？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 三种方式：`同步发送`（`send()`，阻塞等 Broker 确认，可靠性最高）、`异步发送`（`send(callback)`，不等结果，回调里处理成功/失败）、`单向发送`（`sendOneway()`，发完即忘，不等结果不重试）。
- 同步：可靠性最高、吞吐最低，适合重要业务通知（下单成功短信）。
- 异步：吞吐与可靠兼顾，适合链路耗时敏感但要求可靠（用户注册后异步发消息）。
- 单向：性能最高、可能丢消息，适合允许丢失的场景（日志收集、心跳上报）。

**详细解析**

同步发送：Producer 发出消息后阻塞，直到 Broker 返回 `SendResult`（含 `msgId`、发送状态 `SEND_OK` 等），失败会触发重试。代价是调用线程被占用，批量场景吞吐上不去，但语义最可靠——拿到 `SEND_OK` 就意味着消息已写入 Broker（按刷盘/复制配置可能还要注意持久化语义）。

异步发送：`producer.send(msg, SendCallback)` 立即返回，消息发送成功或失败通过回调 `onSuccess`/`onException` 通知。异步发送内部有独立的发送线程池，不阻塞业务线程；但注意异步重试次数（`retryTimesWhenSendAsyncFailed`）默认只有 2，且重试不保证换队列的行为与同步一致，回调里要做好兜底（记录失败日志、落库补偿）。

单向发送：`producer.sendOneway(msg)` 只负责把请求写出去，不等待 Broker 应答，也没有重试。消息可能因为网络抖动丢失，所以只用于"丢了无所谓"的场景。

```java
// 同步
SendResult result = producer.send(msg);
// 异步
producer.send(msg, new SendCallback() {
    public void onSuccess(SendResult sendResult) { /* 记录成功 */ }
    public void onException(Throwable e) { /* 落库补偿 */ }
});
// 单向
producer.sendOneway(msg);
```

**易错点：**
1. 以为异步发送不可靠就不敢用——异步拿到回调失败后落库重发，可靠性和同步等价，只是编程复杂度高一点。
2. 单向发送也答成"有重试"——`sendOneway` 没有任何重试和确认，这是它快的原因。
3. 忘记说异步发送的回调线程池问题：回调里不要执行耗时逻辑，会拖垮发送线程。

**高频追问**
- 追问1：异步发送的回调是在哪个线程执行的？→ 客户端发送线程池（`NettyClientWorker` 等内部线程），回调中不要再做阻塞 IO，否则影响后续发送。
- 追问2：同步发送超时时间默认多少？→ `sendMsgTimeout` 默认 3000 毫秒，可通过 Producer 配置调整。
- 追问3：发送返回 SEND_OK 就一定不丢了吗？→ 不一定，还取决于 Broker 的刷盘方式和主从复制配置：异步刷盘或异步复制时，Broker 宕机仍可能丢已确认的消息，要丢到最低需同步刷盘 + `SYNC_MASTER`。

---

### Q6｜Producer 启动流程是怎样的？如何从 NameServer 获取路由？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 流程：创建 `DefaultMQProducer` → 设置 `NamesrvAddr`、生产者组 → `start()` 启动内部 `MQClientInstance` → 拉取路由 → 与 Broker 建连。
- `start()` 会初始化 `MQClientInstance`（同 JVM 内多个 Producer 共享一个实例）、启动定时任务（拉路由 30s、清理下线 Broker、持久化统计等）、注册客户端到所有 NameServer。
- 路由发现：根据 Topic 从 NameServer 拉取 `TopicRouteData`（Topic 有哪些队列、分布在哪些 Broker），缓存在本地 `topicRouteTable` 中。
- 若 Topic 不存在：开启 `autoCreateTopicEnable` 的集群会基于默认 `TBW102` 自动创建，否则发送报 Topic 不存在错误。

**详细解析**

`DefaultMQProducer.start()` 的核心是启动 `MQClientInstance`（客户端实例）。同一个 JVM 中相同 clientId 的 Producer/Consumer 共享一个 `MQClientInstance`，它内部持有 Netty 客户端、路由管理器、Broker 管理器等。启动时会注册一批定时任务：每 30 秒从 NameServer 刷新路由、清理失联 Broker、向 Broker 发心跳、持久化消费偏移量等。

第一次发送某个 Topic 的消息时，本地没有该 Topic 的路由，会触发 `tryToFindTopicPublishInfo`：向 NameServer 发起 `GET_ROUTEINFO_BY_TOPIC` 请求，拿回 `TopicRouteData` 并转换成 `TopicPublishInfo`（有序的 `MessageQueue` 列表 + 是否按 Broker 顺序轮询的标记）。路由缓存后，后续发送直接查本地；定时任务负责增量刷新。

这里有一个经典细节：`TopicPublishInfo` 中的队列列表会按 Broker 排序轮转，保证轮询（取模）发送时队列选择是均匀的——这就是发送端负载均衡的基础（详见下一题）。

自动建题机制：Broker 端 `autoCreateTopicEnable=true`（默认在测试环境开）时，发送不存在的 Topic 会以 `TBW102` 的路由为模板创建；生产环境建议关闭，改为提前手动创建 Topic，避免队列数不可控和路由波动。

**易错点：**
1. 认为每次发送都要查 NameServer——路由是本地缓存的，只在定时刷新或缓存 miss 时拉取。
2. 生产环境依赖自动创建 Topic——会造成队列数量与预期不符、流量分散，规范做法是预创建并规划队列数。
3. 说 Producer 直连 NameServer 收发消息——NameServer 只管路由查询，消息只发给 Broker。

**高频追问**
- 追问1：NameServer 地址怎么配置？→ Producer 设置 `NamesrvAddr`，多个地址分号分隔；也可通过环境变量 `NAMESRV_ADDR` 或 JVM 参数指定。
- 追问2：路由刷新发现 Broker 下线了，本地缓存怎么办？→ 客户端会更新 `topicRouteTable` 并清理该 Broker 对应连接，发送侧配合重试换队列。
- 追问3：同一进程多个 Producer 会创建多个连接吗？→ `MQClientInstance` 按 clientId 复用，同组 Producer 共享网络连接和定时任务，不会重复建连。

---

### Q7｜发送消息时如何选择 MessageQueue（负载均衡）？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 默认策略是`轮询取模`：`MQFaultStrategy` 维护计数器，对队列列表取模轮转，让消息均匀分布到所有队列和 Broker 上。
- 开启 `sendLatencyFaultEnable=true` 后启用`故障延迟规避`：优先选延迟低的 Broker，被规避的 Broker 按故障时长表冷却一段时间不参与选择。
- 规避机制包含两层：只选可用的 Broker（`isAvailable`），以及在规避表中按历史延迟分级（30s/180s/600s 等冷却时间）。
- 业务还可以自定义：通过 `MessageQueueSelector` 按 sharding key 把消息发到固定队列（顺序消息的基础）。

**详细解析**

发送端选队列的入口是 `TopicPublishInfo.selectOneMessageQueue()`。默认（`sendLatencyFaultEnable=false`）走轮询：内部有一个自增计数器，`index % 队列数` 选中一个队列。为避免队列列表变化（如 Broker 扩容）后分布倾斜，队列列表先按 Broker 归组并整体位移（`selectOneMessageQueue` 里的 `inc` 位移逻辑），保证不同 Broker 的队列都能被轮询到。

开启故障延迟规避后，选择逻辑变为：
1. 先按轮询找一个队列，检查其 Broker 是否可用（网络层是否正常）且不在延迟规避冷却期；
2. 可用就选它；不可用就继续找下一个可用 Broker；
3. 发送耗时记录到规避表：延迟超过阈值或发送异常的 Broker 会被标记，按故障等级冷却（例如 `latencyMax` 为 50ms/100ms/... 对应 0s/30s/180s/600s 的规避时长），冷却期内不再选中。

这套机制解决 Q4 提到的"路由脏窗口"问题：即使 NameServer 还没剔除宕机 Broker，客户端也能快速避开它。

自定义场景：实现 `MessageQueueSelector.select()` 接口，通常按业务键取模（如订单 ID 对队列数取模），保证同一订单的消息进入同一队列——这是顺序消息在发送端的实现基础（详见 Q23）。

```java
producer.send(msg, (mqs, message, arg) -> {
    Long orderId = (Long) arg;
    int index = (int) (orderId % mqs.size());
    return mqs.get(index);
}, orderId);
```

**易错点：**
1. 只答"轮询"不提故障延迟规避——这是发送端负载均衡的核心加分项，`sendLatencyFaultEnable` 默认是 false，很多人不知道。
2. 把发送端负载均衡和消费端 Rebalance 混为一谈——发送端选队列，消费端分配队列，是两套独立机制。
3. 顺序消息场景还在用默认轮询——轮询会把同一业务键的消息打散到不同队列，顺序就破坏了。

**高频追问**
- 追问1：为什么开启规避后发送更稳？→ 发送失败很大程度是单 Broker 故障，规避表能在秒级把坏 Broker 隔离掉，比等路由表更新（分钟级）快得多。
- 追问2：队列数越多越好吗？→ 不是，队列数决定并行度上限，也占用存储和 Rebalance 成本，一般按消费者实例数规划，比如几十个队列支撑几十个消费者。
- 追问3：发送端能做到消息在 Broker 间完全均匀吗？→ 轮询保证概率均匀，但消息大小、消费速率差异仍会导致 Broker 间流量不均，需要监控队列级堆积。

---

### Q8｜发送失败的重试机制是怎样的？如何规避故障 Broker？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 同步发送：`retryTimesWhenSendFailed` 默认 2，即最多发送 3 次（首次 + 2 次重试），每次重试前会重新选队列，尽量换一个 Broker。
- 异步发送：`retryTimesWhenSendAsyncFailed` 默认 2；单向发送不重试。
- 重试选择队列时会跳过上一次发送失败的 Broker（默认 `notAvailableDuration` 相关逻辑），配合延迟规避表主动隔离故障 Broker。
- 注意：重试可能造成消息重复（Broker 写成功但响应超时），所以消费端幂等是必须的。

**详细解析**

同步发送的重试在 `DefaultMQProducerImpl.sendDefaultImpl` 中实现：总尝试次数为 `retryTimesWhenSendFailed + 1`，循环内每次调用 `sendKernelImpl` 真正发消息。超时时间不是整体一个值，而是按剩余时间分配的（`timesTotal` 循环里 `timeout - costTime`），保证总耗时不超过 `sendMsgTimeout` 约束的同时尽量重试。

选队列的重试细节：第一次发送按轮询选队列；重试时通过 `selectOneMessageQueue(lastBrokerName)` 优先换一个不同 Broker 的队列，如果该 Topic 只在一个 Broker 上，才可能重试同 Broker 的其他队列。这保证单 Broker 故障时重试大概率能成功。

故障延迟规避（`sendLatencyFaultEnable=true`）在重试之上更进一步：`MQFaultStrategy` 维护两个表——`isAvailable` 网络可用性表（连接异常的 Broker 立即不可用）和基于发送耗时的延迟规避表（耗时越高冷却越久）。开启后，重试和正常发送都会主动绕开这两类 Broker，直到冷却期结束再恢复探测。这是生产环境强烈建议开启的参数。

幂等问题的根源：Broker 已经把消息写入 CommitLog，但响应在网络上丢失或超时，Producer 认为失败并发起重试，Broker 侧就出现了重复消息。RocketMQ 的发送语义是至少一次（At Least Once），去重责任交给消费端（业务 ID 去重，详见 Q20）。

**易错点：**
1. 说"默认重试 2 次"却不知道实际是发 3 次，容易被追问卡住。
2. 认为重试没有副作用——重试 + 响应丢失 = 重复消息，不提幂等说明没踩过坑。
3. 只背参数不提换 Broker 逻辑——重试的核心价值是"换 Broker 再试"，同 Broker 重试对单点故障没意义。

**高频追问**
- 追问1：异步发送失败在回调里能拿到消息吗？→ 能，`onException` 回调携带 `Throwable`，但消息体需要业务自己保留（通常把消息与回调一起封装）以便补偿重发。
- 追问2：重试 3 次都失败了怎么办？→ 抛异常给业务层，业务决定落库补偿、告警或丢弃；重要消息必须兜底，不能只依赖 MQ 的重试。
- 追问3：`sendLatencyFaultEnable` 默认为什么是 false？→ 规避表基于本机历史延迟，网络抖动可能误判正常 Broker，官方保守默认关闭；实际生产建议开启并观察。

---

### Q9｜单条消息大小有限制吗？为什么？超限了怎么办？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 有限制：RocketMQ 4.x 默认单条消息最大 4MB（Producer 端 `maxMessageSize` 默认 4194304 字节，Broker 端也有 `maxMessageSize` 校验）。
- 限制原因：单条消息写入 CommitLog 的内存映射 buffer 大小固定，消息过大导致内存占用高、网络传输和刷盘压力骤增，也容易拖垮长轮询和消费。
- 超限表现：Producer 端发送抛异常（`RemotingTooMuchRequestException` 或校验失败异常），消息不会发出。
- 解决方案：业务侧拆分消息或压缩；大文件走"消息里只放引用/URL，数据放对象存储"的经典方案。

**详细解析**

Producer 端 `DefaultMQProducer.maxMessageSize` 默认 4MB，`send` 前会校验消息体长度，超限直接抛异常；Broker 端也有自己的 `maxMessageSize`（默认同为 4MB，可调整），双重校验。4MB 的量级是综合了存储写入效率、PageCache 命中率、网络传输和消费拉取体验给出的工程平衡值——单条消息过大会让 CommitLog 的 mmap buffer 频繁分配大块内存，也容易造成消费端单条处理时间过长引发 Rebalance。

大消息的标准解法是"引用消息"模式：
1. 业务数据（如几 MB 的报表、图片）上传到对象存储（OSS/S3）；
2. MQ 消息里只放一个下载 URL 或文件 ID + 元数据；
3. 消费端按 URL 拉取实际数据。

这样消息本身始终很小，还顺带解决了消息回溯时大对象重复拉取的问题。如果数据确实是文本类且压缩率高，也可以对 `body` 先 gzip 压缩再发送（4MB 限制针对的是压缩后的最终大小）。

**易错点：**
1. 以为限制是 2MB 或 256KB——那是 Kafka（1MB，可调）或 RabbitMQ 的印象，RocketMQ 默认 4MB。
2. 忘记 Broker 端还有独立校验——只调大 Producer 参数不改 Broker 配置，发送仍会被 Broker 拒绝。
3. 大文件直接 base64 塞进消息——体积膨胀 1/3 倍还会拖垮整个链路，应该走对象存储 + 引用。

**高频追问**
- 追问1：能调大限制吗？→ 可以，Producer 和 Broker 的 `maxMessageSize` 都支持配置，但不建议超过几十 MB，存储与网络压力会显著上升。
- 追问2：批量发送有额外限制吗？→ 批量消息总量同样受 4MB 约束，`DefaultMQProducer.send(List)` 前会校验总大小，超大批量需要分片。
- 追问3：消息太大对消费有什么影响？→ 单条处理耗时变长容易超过消费超时触发重试，且拉取批次里一条大消息会拖慢整批，建议消息尽量小、职责单一。

---

## 三、消息存储

### Q10｜CommitLog 混合存储是什么？为什么这样设计？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- RocketMQ 所有 Topic 的消息都追加写入同一个 `CommitLog` 文件集合（每个文件默认 1GB），这是"混合存储"。
- 核心好处：磁盘只做`顺序写`，写吞吐接近磁盘顺序 IO 的极限，Topic 再多也不影响写入性能。
- 对比 Kafka 的分区式存储：每个分区独立文件，分区数少时也是顺序写，但分区/Topic 数量大时退化成随机写，性能急剧下降。
- 混合存储的代价：消费读取要经过 ConsumeQueue 二次索引定位，且单个 CommitLog 文件成为热点，消费旧消息会引发 PageCache 污染。

**详细解析**

CommitLog 目录下的文件按固定大小（默认 `mappedFileSizeCommitLog=1GB`）切分，文件名是该文件第一条消息的全局偏移量（20 位数字补零，如 `00000000000000000000`）。所有 Producer 发来的消息，无论 Topic 是什么，都在同一把锁（4.x 串行写入）下追加到当前活跃文件尾部。消息体里记录了 Topic、队列 ID、消息体等完整字段，写入完成后才对消费可见。

为什么混合：磁盘的顺序写性能比随机写高一到两个数量级。Kafka 的每个 partition 是独立日志文件，Topic 少（如日志管道几十个 Topic）时每个分区都在顺序写，性能极高；但业务系统动辄几百上千个 Topic 时，活跃写入点分散在磁盘各处，变成随机写，机械盘直接退化。RocketMQ 把所有写入收敛到一个全局顺序追加流，Topic 数量对写性能几乎无影响——这是它面向"业务消息多 Topic"场景的关键设计。

消费读取依赖 ConsumeQueue：消费者先查队列索引拿到 commitlog offset，再去 CommitLog 读完整消息，这是一次额外的随机读。好在最近的消息大概率在 PageCache 里，命中率高；只有消费严重堆积、回溯很久以前的旧消息时，才会真正打到磁盘随机读，同时把 PageCache 里的热数据挤掉（"缓存污染"），影响写入。RocketMQ 的 `transientStorePoolEnable` 等配置可以在读写分离上进一步优化。

4.x 的串行写入由一个 `putMessageLock` 保护，写入路径是单线程竞争点，这也是 RocketMQ 吞吐十万级而 Kafka 能到百万级的原因之一；5.x 在写入并行化上做了优化。

**易错点：**
1. 说"每个 Topic 一个 CommitLog"——恰恰相反，全 Broker 共用一个 CommitLog，这是混合存储的定义。
2. 不知道文件名含义——CommitLog 文件名是起始偏移量，这个细节常被追问。
3. 把"顺序写"泛泛而谈，说不出混合存储 vs 分区存储在多 Topic 场景下的差异，这是本题主旨。

**高频追问**
- 追问1：为什么单个文件固定 1GB？→ 方便用 mmap 映射和文件切换，1GB 在 32 位虚拟地址空间内安全（4.x 依赖 mmap 有 32 位兼容考虑），也避免单文件过大导致预分配过重。
- 追问2：消息写进 CommitLog 后什么时候可见？→ 写入并按刷盘策略处理（异步刷盘即入 PageCache 后），同时构建 ConsumeQueue 索引，消费者通过长轮询感知新消息。
- 追问3：CommitLog 锁竞争怎么办？→ 4.x 单锁是吞吐瓶颈之一；可通过 5.x、或多 Broker 分摊写入、调大单机磁盘性能缓解。

---

### Q11｜ConsumeQueue 和 IndexFile 的作用是什么？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- `ConsumeQueue`：消费索引，每个 MessageQueue 一个独立文件，条目固定 20 字节：8B commitlog offset + 8B 消息大小 + 8B tag 的 hashcode；消费者按队列从它定位消息。
- `IndexFile`：按 Message Key 的哈希索引，支持按业务 Key（如订单号）快速查消息，供运维查询与业务排障使用。
- 两者都是 CommitLog 的"目录/索引"，消息本体永远只在 CommitLog 一份。
- 作用本质：用极小的顺序索引文件，把"混合存储"带来的随机读问题控制在可控范围。

**详细解析**

ConsumeQueue 是消费的主通道。消费者按 `topic@queue` 维度维护消费进度，读消息时先读对应 ConsumeQueue 文件（每个条目 20 字节定长，单位条目的物理地址可以精确计算），拿到 commitlog offset 和消息大小，再去 CommitLog 按范围读取完整消息。定长条目设计使得 ConsumeQueue 的读几乎也是顺序的、可预取的，非常高效。ConsumeQueue 文件默认每文件 30 万条（`mappedFileSizeConsumeQueue`），文件名同样是起始条目序号偏移。

注意 ConsumeQueue 只存 8 字节的 tag hashcode 而非完整 tag 字符串：消费者做 tag 过滤时先在 ConsumeQueue 层按 hashcode 粗筛（hashcode 相同 ≠ tag 相同，可能误匹配），命中后再从 CommitLog 读出完整消息、比对真实 tag 字符串精确过滤——这是"两级过滤"的经典考点。

IndexFile 是辅助查询索引。写入消息时若消息带 Key（`message.putUserProperty("KEYS", ...)` 或 `Message` 构造参数），会计算 hash 并写入 IndexFile：结构是哈希槽表（默认 500 万槽）+ 链表式索引条目，单个文件默认约 2000 万条索引，满了滚动新文件。查询时 `QueryMessage` 按 Key 的 hash 定位槽，遍历链表拿到 commitlog offset，再读出消息。时间属性也在条目里，支持"按 Key + 时间段"查询，是运维平台消息查 traceback 的基础。

构建索引是异步的：消息写入 CommitLog 后由 `ReputMessageService` 线程异步分发构建 ConsumeQueue 和 IndexFile，这保证了写入路径不被索引构建拖慢。

**易错点：**
1. ConsumeQueue 条目记成 20 字节没问题，但把组成说错——是 offset + size + tag hashcode 三个字段各 8 字节，不是存消息摘要。
2. 说 ConsumeQueue 存了消息内容——它只有 20 字节定长索引，消息本体只在 CommitLog。
3. 忽略 tag 过滤的 hashcode 误匹配问题——hashcode 碰撞时 ConsumeQueue 层会多放行，最终以 Broker/客户端读出真实 tag 比对为准。

**高频追问**
- 追问1：为什么 Tag 过滤分两级？→ hashcode 碰撞无法避免，ConsumeQueue 只存 hashcode，先粗筛减少 CommitLog 随机读，再读完整消息精确比对 tag 字符串。
- 追问2：IndexFile 查不到消息怎么办？→ Key 没设置或索引未构建完成，可用 MessageId 或按时间+队列范围用 console 查询兜底。
- 追问3：ReputMessageService 挂了会怎样？→ ConsumeQueue 不再更新，消费停滞，Broker 日志会有分发异常，属于严重故障，需要修复后重建索引（可借助工具重放 CommitLog）。

---

### Q12｜刷盘机制和主从复制是怎么配合的？如何配置最可靠？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 刷盘两种：`SYNC_FLUSH` 同步刷盘（写入 PageCache 后立即 fsync 落盘，成功才返回，最可靠）、`ASYNC_FLUSH` 异步刷盘（默认，写 PageCache 即返回，后台线程定期刷盘）。
- 主从复制两种：`SYNC_MASTER`（同步复制，Master 等 Slave 写完才返回）、`ASYNC_MASTER`（异步复制，默认，Master 写完立即返回）。
- 最可靠组合：`SYNC_FLUSH` + `SYNC_MASTER`，消息落盘且副本落库才确认，代价是吞吐和延迟明显下降。
- 最常见生产组合：`ASYNC_FLUSH` + `SYNC_MASTER`——主挂了消息不丢（ Slave 有数据），只在整组机器同时断电时才可能丢。

**详细解析**

Broker 通过 `flushDiskType` 配置刷盘：`ASYNC_FLUSH`（默认）下消息写入内存映射的 PageCache 即算成功，由后台 `FlushRealTimeService` 线程定期批量刷盘，吞吐高但机器断电时 PageCache 里未刷盘的消息丢失；`SYNC_FLUSH` 下每组写入都会触发组提交刷盘，`GroupCommitService` 确保 fsync 完成后才响应 Producer，可靠但延迟和吞吐代价大（机械盘上尤其明显）。

主从复制由 `brokerRole` 配置：`ASYNC_MASTER`（默认）Master 写入即返回， Slave 异步拉取；`SYNC_MASTER` 下 Master 等待 Slave 确认写入后才返回 `SEND_OK`，如果 Slave 同步失败会返回 `SLAVE_NOT_AVAILABLE` 状态，Producer 能感知。另有 `SLAVE` 角色表示自身是从节点。

四种组合的可靠性矩阵：

| 组合 | 单机断电 | 主节点磁盘损坏 | 吞吐 |
|------|----------|----------------|------|
| 异步刷盘+异步复制 | 可能丢 | 丢 | 最高 |
| 异步刷盘+同步复制 | 可能丢（整组断电才丢） | 不丢 | 高 |
| 同步刷盘+异步复制 | 不丢 | 丢 | 中 |
| 同步刷盘+同步复制 | 不丢 | 不丢 | 最低 |

发送状态也有区分：`FLUSH_DISK_TIMEOUT`（同步刷盘超时）、`FLUSH_SLAVE_TIMEOUT`/`SLAVE_NOT_AVAILABLE`（同步复制超时/失败）、`SEND_OK`。收到非 OK 状态时消息"可能已写入"，是否重试要业务权衡（重试会带来重复）。

RocketMQ 4.x 主从不做自动选主，Master 挂了写不可用；要高可用自动切换需 Dledger（Raft）或 5.x Controller（详见 Q22）。

**易错点：**
1. 说"SEND_OK 就绝对不丢"——SEND_OK 的语义取决于当时刷盘/复制配置，异步刷盘下断电仍会丢。
2. 默认配置记反——4.x 默认是异步刷盘 + 异步复制，不是同步。
3. 混淆 `brokerRole=SLAVE` 与复制方式——`SLAVE` 是本机角色，`SYNC_MASTER/ASYNC_MASTER` 是 Master 等待副本的行为，两个维度。

**高频追问**
- 追问1：同步刷盘为什么还用"组提交"？→ `GroupCommitService` 把短时间内的多个刷盘请求合并成一次批量 fsync，在可靠性不变的前提下大幅减少磁盘 IO 次数。
- 追问2：收到 FLUSH_DISK_TIMEOUT 该怎么办？→ 消息可能已落盘也可能没落，重要业务应记录日志并人工/补偿机制介入，盲目重试会造成重复。
- 追问3：生产环境为什么常用异步刷盘+同步复制？→ 平衡点：磁盘故障不丢（异步刷盘丢的是断电瞬间的数据，靠多副本和 Raid 缓解），同步复制保证主挂了消息在 Slave 上，吞吐损失可控。

---

### Q13｜mmap 和 PageCache 是什么？RocketMQ 怎么用它们？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- `mmap`（内存映射文件）：把磁盘文件映射到进程虚拟地址空间，对映射区域的读写等价于读写文件，省去用户态与内核态之间的数据拷贝（`MappedByteBuffer`）。
- `PageCache` 是内核页缓存：写入先进 PageCache，读取优先命中 PageCache；顺序写 + PageCache 使 RocketMQ 写入接近内存速度。
- RocketMQ 的 `MappedFile` 类封装了 mmap：CommitLog、ConsumeQueue、IndexFile 全部基于 `MappedFile`/`MappedFileQueue` 管理。
- 关键机制：预映射（提前建文件）、预热（`warmMappedFile` 写入假数据让缺页提前发生）、mlock 防止内存被换出。

**详细解析**

RocketMQ 读写文件的基础设施是 `MappedFile`：通过 `FileChannel.map(MapMode.READ_WRITE, ...)` 建立 mmap 映射。消息写入时，直接向映射的 `ByteBuffer` 写入——数据先落在内核 PageCache，之后由刷盘线程 fsync 到磁盘。写入"返回成功"的瞬间，数据其实在 PageCache 里，这就是异步刷盘快但有断电丢失风险的根本原因。

PageCache 的收益来自两点：一是写合并与异步落盘，应用写内存几乎无开销；二是读缓存，消费者读最近消息时大概率命中 PageCache（RocketMQ 的消费模式是"按队列顺序读+ CommitLog 近期热数据"，命中率天然很高）。这也是 Q10 提到"消费堆积导致缓存污染"的原理：一旦消费大量旧消息，随机读把 PageCache 冲刷掉，写入和正常消费都变慢。

mmap 的隐患是缺页中断：第一次访问映射区域或内存紧张时，缺页会导致长尾延迟。RocketMQ 的针对性优化：
1. `MappedFile` 创建时调用 `warmMappedFile`，按页写入 0 并调用 `mlock`/`madvise`，让物理内存提前分配、避免被 swap 换出；
2. 预创建下一个文件（`allocateMappedFileService` 异步预分配），写入切文件时无缝衔接。

`transientStorePoolEnable=true` 时写入走堆外内存池再刷入 PageCache（读写分离），进一步降低 PageCache 写压力对读的影响，这是高吞吐场景的可选优化。

**易错点：**
1. 混淆 mmap 和普通 read/write——mmap 零拷贝省的是内核态与用户态之间的拷贝，不是磁盘与 PageCache 之间的拷贝。
2. 说"写入 mmap 就是写入磁盘"——写入的是 PageCache，落盘要等刷盘动作，这是理解刷盘机制的前提。
3. 不知道 RocketMQ 用的是 mmap 而不是 sendfile——面试常拿它与 Kafka 对比，答反直接丢分。

**高频追问**
- 追问1：mmap 有什么缺点？→ 映射大小受虚拟地址空间限制（32 位进程明显）、缺页中断带来长尾、随机写映射文件效率不高；RocketMQ 用预分配和预热来缓解。
- 追问2：为什么 RocketMQ 用 mmap 不用 sendfile？→ RocketMQ 需要在服务端读写消息（如按 offset 查询、构建索引），sendfile 只能单向把文件发到 socket，不满足读写需求。
- 追问3：PageCache 什么时候会"帮倒忙"？→ 消费大量冷数据或消息堆积回溯时，随机读挤掉写入热数据，造成整体性能波动，需要控制堆积量。

---

### Q14｜零拷贝是什么？RocketMQ 和 Kafka 的零拷贝有何不同？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- 零拷贝指数据在内核态与用户态之间不再来回复制，主流实现两种：`mmap + write`（RocketMQ 采用）和 `sendfile`（Kafka 采用）。
- 传统读文件发网络要 4 次拷贝 + 4 次上下文切换；mmap 省去"文件到用户缓冲区"的拷贝，sendfile 全程在内核态完成，省得更多。
- Kafka 选 sendfile：消费场景是"把文件原样发给网卡"，批量、单向，最合适。
- RocketMQ 选 mmap：服务端需要读写文件内容（构建索引、按 offset 查询），mmap 支持任意读写，灵活但比 sendfile 多一次 CPU 拷贝。

**详细解析**

传统路径：`read()` 把磁盘数据经 DMA 拷到内核缓冲区，再拷贝到用户缓冲区；`write()` 把用户缓冲区数据拷到内核 socket 缓冲区，再经 DMA 发到网卡——共 4 次拷贝、2 次系统调用、4 次上下文切换。

`mmap + write`：`mmap` 把文件映射进用户空间，用户态"读"直接访问内核页缓存（省掉第一次拷贝），再 `write` 发送（仍有内核 socket 缓冲区拷贝），变成 3 次拷贝。优点是映射区可以像内存数组一样读写，适合"既要读内容又要发出去"的场景。

`sendfile`：一次系统调用完成"文件 → socket 缓冲区 → 网卡"，配合网卡 DMA gather 技术甚至只有 2 次 DMA 拷贝、零 CPU 拷贝。但应用程序完全看不到数据内容，只适合透传。

| 维度 | RocketMQ（mmap） | Kafka（sendfile） |
|------|------------------|-------------------|
| CPU 拷贝次数 | 1 次 | 0 次 |
| 服务端能否读写内容 | 能（索引、查询、校验） | 不能 |
| 适用场景 | 业务消息，功能复杂 | 日志流，极致吞吐 |

这也是两者吞吐差异（十万级 vs 百万级）的一个底层原因，但 mmap 换来了 RocketMQ 服务端的灵活功能（IndexFile 查询、按时间回溯等）。

**易错点：**
1. 说 RocketMQ 用 sendfile——这是最常见的错误，RocketMQ 4.x 的消息读写都基于 mmap（`MappedFile`）。
2. 把零拷贝理解为"完全没有拷贝"——磁盘与网卡之间的 DMA 拷贝省不掉，"零"指的是 CPU 参与的内核/用户态拷贝被消除或减少。
3. 忽略 `transientStorePoolEnable` 这个延伸点——它让写入先走堆外内存池，是读写分离的进阶优化，能体现深度。

**高频追问**
- 追问1：sendfile 在什么条件下零 CPU 拷贝？→ 需要 DMA gather（scatter-gather）支持：内核只把文件描述符和长度信息追加到 socket 缓冲区，网卡 DMA 直接从页缓存取数据。
- 追问2：mmap 映射的文件被后台刷盘线程改了怎么办？→ mmap 共享的是同一份 PageCache，不存在不一致问题；刷盘只是把 PageCache 写回磁盘。
- 追问3：为什么 Kafka 不需要读写消息内容？→ Kafka 服务端不解析消息体、不建二级索引，只是日志透传 + 按偏移量定位，sendfile 足够。

---

## 四、消息消费

### Q15｜推模式和拉模式的本质区别是什么？RocketMQ 的 Push 是真推吗？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 拉模式：消费者主动轮询 Broker 拉取，消费节奏自己控制，缺点是轮询间隔难定（太频繁浪费请求、太稀疏延迟高）。
- 推模式：Broker 主动投递，实时性好，缺点是 Broker 不了解消费端处理能力，可能推爆下游。
- RocketMQ 的 Push（`DefaultMQPushConsumer`）本质是`长轮询拉取`：客户端主动发起 Pull 请求，Broker 没消息时挂起请求（最长约 15 秒），有新消息立即返回——"伪推真拉"，兼具实时性与流控能力。
- Pull（`DefaultMQPullConsumer`/5.x 的 Lite Pull）才需要业务自己管理位点与轮询。

**详细解析**

纯粹的推模式（Broker 主动 TCP 推给客户端）的问题在于：Broker 不知道消费者此刻忙不忙，消息洪峰时会压垮消费端处理线程，流量控制只能靠客户端事后反馈，滞后且粗糙。纯粹的拉模式的问题在于轮询时机：拉太勤浪费 RPC，拉太懒消息延迟高，且客户端要自己记录 offset、处理空轮询。

RocketMQ 的解决方案是长轮询：Push 消费者内部由 `PullMessageService` 线程持续向 Broker 发 `PULL_MESSAGE` 请求；Broker 收到请求后如果没有新消息，不立即返回空，而是把请求挂起（suspend），默认最长挂 15 秒（可通过 `suspendTimeMillis` 调整），期间一旦该队列有新消息写入，立即唤醒并返回；挂起到期仍无消息则返回空结果，客户端稍后再次发起。这样空闲时客户端只有少量挂起请求（开销极低），消息到达后毫秒级被感知——等效于推送的实时性，又保留了拉取的主动权。

拉模式（`DefaultMQPullConsumer`）则把拉取时机、批次大小、位点提交全部交给业务代码，适合消费节奏需要精确控制的场景（如按批处理、消费限速）。5.x 引入的 Pop 消费进一步简化：客户端不用维护队列分配，直接从 Broker"弹出"消息，服务端负责负载和位点。

面试要点：说清"Push 的实时性来自长轮询挂起 + 新消息唤醒"，而不是"Broker 主动建立连接推数据"。

**易错点：**
1. 说 Push 是 Broker 主动推——本质是客户端长轮询，Broker 只是挂起请求延迟响应。
2. 把长轮询和普通轮询混为一谈——普通轮询固定间隔空转，长轮询是"挂起等待有消息才返回"。
3. 说 Pull 消费者不用管 offset——拉模式位点管理（先消费后提交 or 先提交后消费）要业务自己负责，容易丢消息或重复。

**高频追问**
- 追问1：长轮询挂起期间 Broker 挂了怎么办？→ 客户端请求超时后重新发起，配合 Broker 故障转移选其他节点，消息不丢只是延迟。
- 追问2：Push 模式下如何限流？→ 消费端本地流控：消费线程池排队上限、`consumeTimeout`、拉取阈值（本地缓存消息量超过阈值暂停拉取），以及调低消费并行度。
- 追问3：什么时候用 Pull 模式？→ 需要精确控制消费速率/批次、消费逻辑复杂可中断、或海量队列不想维护 Rebalance 的场景，如大数据抽取、批量补偿任务。

---

### Q16｜集群消费和广播消费有什么区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 集群消费（`CLUSTERING`，默认）：同一 ConsumerGroup 内的实例分摊队列，每条消息只被组内`一个`实例消费；位点存在 Broker 端。
- 广播消费（`BROADCASTING`）：消息会投递给该 Group 的`所有`实例，每个实例都消费一遍；位点存在消费者本地文件。
- 失败处理差异：集群消费失败会重试并发往重试队列；广播消费失败不重试，直接跳过。
- 选型：集群消费用于业务处理（一个实例处理即可）；广播用于本地缓存刷新、配置分发等"每个节点都要执行"的场景。

**详细解析**

集群消费模式下，一个 ConsumerGroup 的多个实例共同消费一个 Topic：Rebalance 机制把 Topic 的队列分配到各实例，队列是分配的原子单位（一个队列同一时刻只被组内一个实例消费），消息在组内是"负载均衡"语义。消费位点由消费者定期提交到 Broker（`ConsumerOffsetManager`），实例宕机后其他实例接管队列并从 Broker 位点继续消费——可靠性由 Broker 侧位点保证。

广播模式下，每个实例都被视为独立的消费者，Topic 的全部队列每个实例都要拉取消费，消息语义是"全员通知"。位点保存在实例本地（`{user.home}/.rocketmq_offsets` 下的本地文件），Broker 不参与位点管理，因为每个实例的进度本来就独立。关键差异还有两条：广播消费失败不进入重试队列（没有"组内重试"的语义基础，重试会破坏"人人都要消费"的语义），堆积也只在本地，实例宕机期间的消息不会再补投（新实例从当前位点开始）。

```java
consumer.setMessageModel(MessageModel.BROADCASTING);
```

工程注意点：广播消费会放大流量（N 个实例就拉 N 遍），不适合大数据量 Topic；广播实例本地位点如果落后过多，堆积在本地会造成磁盘压力；建议广播场景的消息尽量轻量。

**易错点：**
1. 位点存储位置答反——集群在 Broker，广播在本地文件，这是最常被追问的细节。
2. 以为广播消费失败也走重试队列——广播失败不重试，需要业务自己兜底。
3. 广播模式下扩容实例会"重复消费"不是 bug——每个新实例都会从当前位点消费一遍，这正是广播语义，选型前要想清楚。

**高频追问**
- 追问1：广播消费如何保证不丢消息？→ 本质上难以完全保证（宕机期间消息不补投），重要业务应该用集群消费 + 每个实例独立 Group 的方式模拟广播，这样有重试和位点托管。
- 追问2：集群消费下，两个不同 Group 订阅同一 Topic 会怎样？→ 各自独立消费一遍，组间互不影响；但同一 Group 内实例的订阅关系必须一致，否则订阅信息覆盖导致丢消息。
- 追问3：为什么广播位点不存 Broker？→ 每个实例进度独立且生命周期不同（实例会随时增减），存本地才能保持各自进度，Broker 无从代管。

---

### Q17｜Rebalance 重平衡的流程是怎样的？有什么危害？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 触发时机：消费者实例增减、Topic 队列数变化、订阅关系变化、消费超时被踢出，默认每 20 秒定时触发一次检查。
- 流程：每个消费者实例对组内所有实例排序、对全部队列排序，然后用`分配算法`（默认 `AllocateMessageQueueAveragely` 平均分配，或轮询/一致性哈希等策略）算出自己该拿哪些队列，再执行队列的"释放/接管"。
- 分配是每个实例独立计算的（非 Broker 指派），Broker 端通过队列锁保证同一队列不被两个实例同时消费。
- 危害：`消费暂停`（Rebalance 期间队列处理中断）、`重复消费`（旧实例未提交位点就释放，新实例从旧位点重新消费）、`消费停滞`（分配算法或锁异常导致某些队列无人消费）。

**详细解析**

Rebalance 由客户端的 `RebalanceService`（默认每 20 秒唤醒一次）驱动，每次执行 `doRebalance`：遍历订阅的 Topic，分别做两件事——从 NameServer 拿该 Topic 的全部队列列表、从 Broker 拿该 ConsumerGroup 的全部消费者实例 ID（Broker 端 `ConsumerManager` 维护心跳），然后本地执行 `AllocationStrategy` 计算。默认 `AllocateMessageQueueAveragely` 尽量均分，另有 `AveragelyByCircle`（轮询分配）、`ConsistentHash`（一致性哈希，减少变动）等。

计算结果与本地当前持有的队列 `ProcessQueue` 对比，多退少补：不该再持有的队列，停止拉取并等本地已拉取消息消费完（`ProcessQueue` 中无消息）后上报 Broker 释放队列；新拿到的队列，先向 Broker 申请该队列的分布式锁（顺序消费场景必须，普通消费也依赖 Broker 端校验），然后从该队列的位点开始拉取。

三大危害的成因：
1. 消费暂停：释放队列要等 `ProcessQueue` 清空，接管队列要重建拉取流程，Rebalance 期间这些队列的消费是暂停的。
2. 重复消费：释放侧未及提交最新位点（或位点提交是异步批量的），接管侧从较早的位点开始，已消费未提交的部分被重复消费。
3. 消费倾斜：实例处理速度差异大时均分队列不等于均分流量；订阅关系不一致时更会出现"某实例拿到所有队列/零队列"的异常分配。

缓解手段：减少不必要的实例抖动；选择一致性哈希等变动小的分配策略（消费暂停窗口更短）；提高位点提交频率或释放前同步提交；消费逻辑保持幂等兜底（Q20）。

**易错点：**
1. 说 Rebalance 由 Broker 指派队列——分配计算在客户端本地完成，Broker 只提供成员信息和队列锁，这是与 Kafka（Broker/协调者主导分配）的重要差异。
2. 只答"会重复消费"一个危害——暂停和停滞同样是高频追问点，尤其"消息明明有却没消费"的线上问题多源于订阅不一致导致的停滞。
3. 忽略 20 秒这个默认周期，解释线上"实例下线后消费恢复要等一会"现象时用得上。

**高频追问**
- 追问1：为什么同一队列不能被组内两个实例同时消费？→ 位点是队列粒度的，两个实例各记各的位点会互相覆盖导致丢失/无限重复，所以队列是分配的原子单位。
- 追问2：订阅关系不一致会发生什么？→ 组内实例订阅的 Topic/Tag 不一致时，各实例独立 Rebalance 互相覆盖分配结果，出现消息丢失或大量堆积，这是 RocketMQ 最经典的线上事故之一。
- 追问3：如何减少 Rebalance 频率？→ 固定实例数（K8s 滚动发布时逐个重启）、使用一致性哈希策略、避免消费超时被误判下线（心跳正常、网络稳定）。

---

### Q18｜消费位点 offset 是如何提交和管理的？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- 位点按 `consumerGroup + topic + queueId` 维度记录，表示该组在该队列上消费到的逻辑位置（`ConsumeQueue` 条目偏移）。
- 集群消费：位点由消费者定期（默认约 5 秒）批量提交到 Broker，存在 Broker 的 `ConsumerOffsetManager`（落地到 `consumerOffset.json`）。
- 广播消费：位点存消费者本地文件。
- 提交语义陷阱：Push 模式是"消费完成后由线程池定期提交"，位点提交的是"已处理到的位置"；先提交后处理会丢消息，处理后未提交就宕机会重复消费——RocketMQ 选择后者（至少一次）。
- 典型考点：手动回溯用 `resetOffsetByTime`；位点越界（消息过期被清理）时按策略回退到最旧或最新位置。

**详细解析**

消费位点本质是"这个组在这个队列上读到第几条"的游标。Push 消费者消费完成一批消息后（`ConsumeRequest` 处理完 `ProcessQueue` 里的消息），更新内存中的 offset 表；由 `MQClientInstance` 的定时任务（默认 5 秒一次）把内存位点批量提交给 Broker。这意味着"提交"和"消费"之间存在时间窗口：处理成功但尚未提交的位点，在宕机后会被组内其他实例从"上次提交的位置"重新消费——这就是 RocketMQ 至少一次语义的来源，也是"消费必须幂等"的根本原因。

位点存储在 Broker 端是按 Group 隔离的，不同 Group 互不影响；Broker 会为每个 Group 每个队列维护 offset，并持久化到磁盘文件（默认 10 秒刷一次 `consumerOffset.json`），Broker 重启后从文件恢复。消费位点还有延迟级别的"自动校准"：队列里的消息因超过保留时间（默认 72 小时）被物理删除后，提交的位点指向已不存在的消息时，Broker 会按 `offset` 与最小/最大可消费位点的比较结果校正（回退到最小位点或按配置跳到最新），避免消费者卡在无效位点。

运维能力：`resetOffsetByTime` 可以把指定 Group 的位点重置到某个时间点（消息回溯的基础，Q28 详述）；console 能查看每个队列的消费位点、堆积量。

拉模式（Pull）下位点完全由业务管理：先提交后消费可能丢消息，先消费后提交可能重复，业务要按自己的可靠性要求选择。

**易错点：**
1. 以为每条消息消费完就立刻提交位点——是批量定期提交（默认约 5 秒），实时提交会显著增加 Broker 压力。
2. 混淆位点与消息 ID——位点是 ConsumeQueue 的条目序号，不是 commitlog offset 也不是 msgId。
3. 不知道位点越界自动校正机制，解释"消息过期后消费从哪开始"时答不上来。

**高频追问**
- 追问1：位点提交太频繁/太稀疏各有什么问题？→ 太频繁增加 Broker RPC 与锁压力；太稀疏宕机后重复消费量大，默认 5 秒是平衡值，重要业务可结合幂等自行权衡。
- 追问2：换了一个新的 ConsumerGroup 消费历史 Topic，从哪开始？→ 新 Group 无历史位点，按 `CONSUME_FROM_LAST_OFFSET/CONSUME_FROM_FIRST_OFFSET/CONSUME_FROM_TIMESTAMP` 策略决定起点。
- 追问3：广播消费的位点文件损坏了怎么办？→ 从本地备份恢复或接受位点回退带来的重复消费；广播场景本身要求业务幂等，这也是广播不建议用于关键业务的原因。

---

### Q19｜消费重试机制是怎样的？死信队列是什么？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 集群消费失败（返回 `RECONSUME_LATER` 或抛异常）后，消息会发往重试 Topic：`%RETRY%` + consumerGroup，由 Broker 以延迟消息的方式重新投递。
- 重试有次数上限（默认最多 16 次），重试间隔按延迟级别递增（从 10 秒开始逐级拉长：10s/30s/1m/2m/...），给下游恢复留时间。
- 超过最大重试次数仍失败，消息进入死信 Topic：`%DLQ%` + consumerGroup，需要人工或补偿任务处理。
- 广播消费失败不重试、无死信队列；死信队列里的消息默认保留 3 天（超过存储周期被清理）。

**详细解析**

消费返回 `ConsumeConcurrentlyStatus.RECONSUME_LATER`（或消费方法抛异常）即表示"本次消费失败"。Broker 端收到失败反馈后，把消息重新构造（设置 `RETRY_TOPIC` 属性、原 Topic 等元数据保留）写入 `%RETRY%{group}` 这个系统 Topic，且带上延迟级别（首次重试为延迟级别 3，即 10 秒）。到了延迟时间，Broker 的定时投递逻辑把消息从重试 Topic 换回原 Topic 名字，重新推给该 Group 的消费者——对消费者来说重试消息看起来还是原 Topic 的消息（可通过 `msg.getRetryTopicName()` 拿到重试 Topic）。

重试间隔设计成"递增退避"：第一次 10s，之后 30s、1m、2m、3m、4m、5m、6m、7m、8m、9m、10m、20m、30m、1h、2h，共 16 次重试机会（重试次数通过 `msg.getReconsumeTimes()` 可查，可用 `maxReconsumeTimes` 自定义）。递增退避的好处是给下游故障（DB 抖动、依赖超时）足够的恢复窗口，避免固定间隔的无效重试风暴。

16 次全部失败后，Broker 把消息写入 `%DLQ%{group}` 死信 Topic。死信消息的典型处理方式：console 监控死信堆积 → 排查失败原因（通常是代码 bug 或依赖故障）→ 修复后通过 console/工具把死信消息重新发送到原 Topic（重发是人工触发的，不会自动重投）。注意死信 Topic 的消息同样受消息保留时间（默认 48 小时，死信 3 天，具体以版本配置为准）约束，超期会被清理，所以死信告警要及时。

```java
consumer.registerMessageListener((MessageListenerConcurrently) (msgs, context) -> {
    try {
        doBusiness(msgs);
        return ConsumeConcurrentlyStatus.CONSUME_SUCCESS;
    } catch (Exception e) {
        return ConsumeConcurrentlyStatus.RECONSUME_LATER;
    }
});
```

**易错点：**
1. 说重试是无间隔立即重发——重试走延迟级别递增退避，首次就有 10 秒间隔。
2. 死信 Topic 名字写错——是 `%DLQ%` 拼上消费组名，与重试 Topic `%RETRY%` 区分；死信按 Group 隔离，不是按 Topic。
3. 认为死信会自动重投原 Topic——不会，必须人工/工具触发重发，这是运维流程的一部分。

**高频追问**
- 追问1：如何自定义最大重试次数？→ Consumer 设置 `maxReconsumeTimes`，超过后直接进死信；设置为负数/特殊值时按默认 16 次。
- 追问2：为什么重试消息的延迟从级别 3（10 秒）开始而不是 1 秒？→ 给下游最小恢复窗口，避免瞬时抖动立刻重试放大故障；可自定义但一般不建议改小。
- 追问3：部分成功部分失败怎么办？→ 并发消费的回调是批量消息（`msgs`），返回 RECONSUME_LATER 会让整批重试，可能把已成功的也重做一遍——这又是幂等必要性；也可拆分消息逐条处理降低影响面。

---

### Q20｜如何保证消息消费的幂等性？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 重复不可避免：发送端重试（响应丢失）、Rebalance 重复消费、位点未提交宕机、消费失败重试都会造成重复，RocketMQ 只保证至少一次。
- 幂等核心思路：用`业务唯一键`（订单 ID、流水号）做去重，而不是用 msgId（重试后 msgId 会变）。
- 通用方案：`唯一约束`（业务表对业务键加唯一索引，插入冲突即重复）或`去重表`（消费前记录业务键，已存在则跳过）。
- 更新类场景天然幂等：`set` 状态（把订单状态更新为"已支付"重复执行无副作用）；金额类操作用"`业务键 + 状态机条件更新`"防重复扣减。

**详细解析**

先回答"为什么会重复"：其一，Producer 重试时 Broker 可能实际已写入（响应超时），产生两条相同消息；其二，Rebalance 时旧实例未提交位点、新实例从旧位点重消费；其三，消费失败走重试队列时，同批消息中已成功的部分也会被重做；其四，业务侧补偿逻辑主动重发。所以幂等是消费端必须内建的能力，不是可选项。

反例先排掉：不要用 `msgId` 去重——重试消息是 Broker 重新生成的，`msgId` 不同但业务内容相同；也不要只用 `UNIQ_KEY` 单点去重——消费端内存去重（如本地 Set）在实例重启或 Rebalance 后失效。正确做法是"业务键 + 持久化去重"。

标准实现——去重表方案：
```sql
CREATE TABLE mq_consume_record (
  biz_key VARCHAR(64) NOT NULL COMMENT '业务唯一键，如订单号',
  consumer_group VARCHAR(64) NOT NULL,
  consume_time DATETIME,
  PRIMARY KEY (biz_key, consumer_group)
);
```
消费逻辑包在一个事务里：先 `INSERT` 去重记录（主键冲突说明重复消费，直接返回成功），冲突则跳过，不冲突则执行业务。利用数据库唯一约束保证原子性，天然防并发重复。注意去重记录要有清理策略（按时间归档），否则表无限膨胀。

状态机方案：更新类操作用条件更新，如 `UPDATE orders SET status='PAID' WHERE order_id=? AND status='CREATED'`，重复执行第二次影响行数为 0，天然幂等，还能防非法状态流转，优先于去重表。

**易错点：**
1. 拿 `msgId` 或内存 Set 去重——持久化失效和 msgId 变化两个坑都会踩。
2. 只答"数据库唯一索引"不给落地方案——面试要能说清"去重表 + 事务包裹"或"条件更新"的具体写法。
3. 忽略"整批重试"带来的部分成功问题——并发消费回调按批返回状态，批量处理时已成功的子项也会重跑，去重必须覆盖这种情况。

**高频追问**
- 追问1：去重表和业务操作不在同一个库怎么办？→ 无法用本地事务保证原子性，退化为"先执行业务，成功后插去重记录，查询先行做预判"，接受极小概率重复；或用分布式事务/幂等组件（如 Seata、任务表状态机）。
- 追问2： RocketMQ 有没有服务端去重？→ 没有，服务端不做消息内容级去重（4.x），去重责任在设计上就交给消费端，因为只有业务知道唯一键。
- 追问3：顺序消息还需要幂等吗？→ 需要，顺序消息解决"不乱序"，不解决"不重复"，Rebalance 与重试同样会造成重复。

---

## 五、可靠性与高级特性

### Q21｜如何保证消息全链路不丢失？　`难度 ★★★★★`　`频率 高频`

**答案速记**
- 按三段回答：`生产端`、`Broker 存储端`、`消费端`，每段都有明确的配置和机制。
- 生产端：用同步发送（或异步+可靠回调），检查 `SendResult` 状态为 `SEND_OK`，失败重试并落库补偿；关闭单向发送。
- Broker 端：`SYNC_FLUSH` 同步刷盘（或至少 `ASYNC_FLUSH` + `SYNC_MASTER`），主从部署避免单点；关闭 `autoCreateTopicEnable` 避免路由异常。
- 消费端：先消费后提交位点（Push 默认行为），业务异常返回 `RECONSUME_LATER` 走重试，最终靠死信队列人工兜底；全链路配合消息对账。

**详细解析**

生产端不丢的三个动作：一，选同步发送（`send()`）或异步发送并在 `onException` 中落补偿表，绝不使用 `sendOneway`；二，检查返回状态——只有 `SEND_OK` 才算成功，`FLUSH_DISK_TIMEOUT` 等状态意味着"可能写入"，要记录并人工/补偿确认；三，设置合理的 `retryTimesWhenSendFailed`（默认 2，共 3 次）并开启 `sendLatencyFaultEnable`，保证单 Broker 故障时重试能成功。终极兜底是"消息发送表"：业务事务内先落"待发送"记录，发送成功后标记，定时任务扫描未发送记录补偿重发。

Broker 端不丢取决于刷盘与复制的组合：`SYNC_FLUSH` + `SYNC_MASTER` 是不丢的最强配置——消息同步刷到磁盘且同步到 Slave 才返回成功；代价是吞吐显著下降。生产常见折中是 `ASYNC_FLUSH` + `SYNC_MASTER`：Broker 单机断电可能丢毫秒级数据，但主节点磁盘损坏不丢（数据在 Slave）。多主多从部署避免单点，磁盘用 Raid 或依赖多副本。另外要保证磁盘健康监控与消息保留时间覆盖消费周期。

消费端不丢的关键是"业务处理成功才算消费成功"：消费回调里先执行业务（且业务自身幂等，见 Q20），成功返回 `CONSUME_SUCCESS`；失败或异常返回 `RECONSUME_LATER` 进入重试链路，最终由死信队列兜底人工处理。禁止"先提交位点后处理"或"捕获异常后仍返回成功"——这两者都会静默丢消息。

```text
生产端: send() + 检查 SEND_OK + 失败落库补偿
存储端: SYNC_FLUSH + SYNC_MASTER (或折中 ASYNC_FLUSH + SYNC_MASTER)
消费端: 先处理后提交 + 失败 RECONSUME_LATER + 死信人工兜底
整体:   业务键对账 + 消息发送表, 最终一致兜底
```

**易错点：**
1. 只答"同步刷盘"一段——面试要求的是全链路视角，三段缺一不可，这是 5 星题的区分点。
2. 把"SEND_OK"当成绝对安全——SEND_OK 的含义依赖刷盘/复制配置，要能展开说。
3. 消费端答"自动 ACK 就不丢"——错误处理逻辑（异常吞掉返回成功）才是丢消息高发点，要强调"业务成功才算成功"。

**高频追问**
- 追问1：全链路最强配置的代价是什么？→ 同步刷盘每次写入等 fsync，同步复制等 Slave 确认，吞吐可能下降到每秒几千到几万，延迟上升，需要按业务分级选配置。
- 追问2：折中方案（异步刷盘+同步复制）到底什么情况丢？→ 整个主从组同时断电/磁盘阵列故障时，Master 上未刷盘的数据丢失；单机故障不丢。
- 追问3：如何验证"不丢"？→ 建立生产端发送表与消费端处理记录的对账任务，定时比对差异并补偿；这是唯一能兜住所有极端场景的手段。

---

### Q22｜RocketMQ 主从架构是怎样的？Dledger 如何实现自动主从切换？　`难度 ★★★★☆`　`频率 中频`

**答案速记**
- 4.x 传统主从：Master 提供读写，Slave 同步数据并提供读；Master 挂了`不会自动切换`，写服务不可用需人工处理，这是 4.x 最大的可用性短板。
- Dledger 方案：基于 Raft 协议的自动选主副本组，`DLedgerController`/`DLedgerCommitLog` 让多个 Broker 节点自动选举 Leader、日志多数派复制，Leader 挂了秒级自动切换。
- 5.x 引入 `Controller` 组件：支持 `BrokerContainer` 与主从自动切换（复用传统存储，通过 Controller 协调选主），兼顾存量主从架构的平滑升级。
- 关键词：Raft `多数派写入`、`任一 Leader 可写`、`选举超时自动切换`。

**详细解析**

4.x 主从是"一主多从、数据异步/同步复制"的冷备架构：Slave 持续从 Master 拉取数据（HA 连接），可承担读流量；但路由表中 Topic 的写队列都挂在 Master 上，Master 故障后写入不可用，需要人工把 Slave 提为 Master（改配置重启）或等待故障机器恢复，期间写入持续失败（或靠客户端重试撑住）。这个"手工切换"痛点是 Dledger 出现的直接原因。

Dledger 把 CommitLog 替换为基于 Raft 的 `DLedgerCommitLog`：副本组内通过 Raft 选举产生 Leader（唯一可写），写入必须在多数派节点上成功才返回（对应 Q12 的"多数派复制"）；Leader 宕机后，Follower 在选举超时内发起投票，秒级选出新 Leader 继续服务。对应地，消费者位点、路由由 Controller/DLedger 机制协同恢复，写入恢复不需要人工介入。代价：一是多数派写入比单主复制多一倍的写入放大（3 副本需 2 节点确认）；二是运维复杂度和资源成本上升（至少 3 节点）。

5.x 的演进是引入独立的 `Controller` 组件管理主从切换：传统存储（CommitLog）不变，Controller 通过心跳与仲裁在 Master 故障时把某个 Slave 提升为 Master，并更新路由。这使存量"异步/同步复制"架构也能获得自动切换，且资源成本低于 Dledger（无需多数派三写）。同时 5.x 支持 Proxy 与 gRPC、Pop 消费等新特性，架构上向云原生存算分离演进。

选型建议：强一致+自动切换且资源充足选 Dledger；存量主从升级、希望平滑获得自动切换选 5.x Controller；对可用性要求一般、可接受人工切换的场景，传统主从依然够用。

**易错点：**
1. 说 4.x 主从会自动切换——不会，4.x Master 挂掉写入不可用，这恰是 Dledger 的存在意义。
2. 混淆"复制"与"切换"——`SYNC_MASTER` 只保证数据不丢，不保证服务可用，两个独立维度。
3. 不知道 Dledger 的代价——多数派写入的吞吐损失和 3 节点起步的资源要求，是选型必答点。

**高频追问**
- 追问1：Dledger 的写入确认和传统同步复制有什么区别？→ 传统 `SYNC_MASTER` 只等 Slave 拉取确认（可能是 1 个特定 Slave），Dledger 要求多数派（如 3 节点中 2 个）确认，可用性不依赖某个特定节点。
- 追问2：Raft 选举为什么要求日志新的节点优先当选？→ 防止日志旧的节点当选导致已提交数据被覆盖，投票时比较最后日志条目的任期和偏移，旧日志候选会被拒绝。
- 追问3：5.x Controller 切换时消息会丢吗？→ 切换前提是数据已同步（同步复制）或接受少量丢失（异步复制），Controller 提供的是可用性，丢不丢仍取决于复制模式。

---

### Q23｜顺序消息的实现原理是什么？有什么代价？　`难度 ★★★★★`　`频率 高频`

**答案速记**
- 三个环节保证顺序：`发送端`用 `MessageQueueSelector` 把同一业务键（如同一订单）的消息发到同一个队列；`存储端`队列内天然 FIFO；`消费端`用顺序消费监听器（`MessageListenerOrderly`）单线程逐队列消费。
- 消费端顺序的关键是`三把锁`：Broker 端队列分布式锁（Rebalance 时锁定）、Broker 端定时锁校验（默认 20s 刷新）、消费者本地队列锁（ProcessQueue 锁），确保同一队列同一时刻只有一个消费者实例消费且不并发。
- 代价一：吞吐下降——队列内串行消费，并行度 = 队列数，且队列间不均时出现热点。
- 代价二：可用性下降——顺序队列锁定的 Broker 故障时，该队列不可写/不可消费，且不能像普通消息那样随意 Rebalance 迁移，可能产生消费暂停。

**详细解析**

发送端：顺序消息必须走 `producer.send(msg, selector, arg)`，`MessageQueueSelector.select()` 按 arg（业务键）返回固定的 MessageQueue。常用实现是"业务键 hash 取模队列数"，使同一订单的消息始终进入同一队列。队列一旦确定，由于 CommitLog 队列内追加写入、ConsumeQueue 按写入顺序排列，存储层天然保证该队列内消息有序。

消费端：使用 `MessageListenerOrderly`，RocketMQ 保证同一队列的消息串行投递给同一个消费线程。实现依赖锁体系：
1. Broker 端为每个 `topic@queue` 维护分布式锁，消费者实例 Rebalance 拿到队列后先申请该锁（默认 30 秒有效期，消费者定期续期），防止两个实例同时消费一个队列；
2. 消费者实例端，`ConsumeMessageOrderlyService` 对本地 `ProcessQueue` 加锁，把该队列消息提交给单线程消费（默认该队列同一时刻一个线程）；
3. 顺序消费失败的处理不同于并发消费：不立刻进重试 Topic，而是本地挂起重试（默认 `suspendCurrentQueueTimeMillis` 或按 `RECONSUME_LATER` 延迟），阻塞本队列后续消息——保证"卡住也不乱序"，代价是队头阻塞。

顺序消息的 Rebalance 也被改造成"先锁后迁移"：新实例接管队列前必须先拿到 Broker 端锁，旧实例释放锁后新实例才能消费，避免切换瞬间的乱序窗口。

代价总结：并行度受限于队列数（想提高吞吐要提前规划队列数）；热点业务键会造成单队列堆积；Broker 故障时顺序队列的切换比普通消息慢（要等锁与位点对齐）；消费失败会阻塞后续消息（需要设置合理的最大重试与超时跳过策略）。因此顺序消息只对真正需要顺序的子流程使用（如同一订单的状态流转），不要全量 Topic 都用顺序。

**易错点：**
1. 只答发送端 hash 到同一队列——消费端三把锁是顺序保证的另一半，答不出锁机制说明没理解透。
2. 说"顺序消息失败会进重试队列打乱顺序"——恰恰相反，顺序消费失败先本地挂起重试，避免乱序，超过次数才进死信。
3. 忽略队列数规划——顺序消息的吞吐上限就是队列数，扩容消费实例超过队列数没有意义。

**高频追问**
- 追问1：Broker 扩容队列后顺序会乱吗？→ 会，hash 取模的队列数变了，同一业务键会路由到新队列，切换期间新旧队列并行消费可能乱序；需要灰度迁移或固定队列数。
- 追问2：消费失败一直失败会怎样？→ 本队列持续阻塞重试，达到最大重试次数（顺序消费默认可配）后进入死信，期间后续消息积压——所以顺序消费必须配好失败处理与告警。
- 追问3：全局顺序和分区顺序的区别？→ 全局顺序：Topic 只设 1 个队列，全Topic 严格有序，吞吐极低；分区（队列）顺序：多队列各自有序，业务键内有序，这是生产标准用法。

---

### Q24｜事务消息的原理是什么？half 消息和回查机制怎么工作？　`难度 ★★★★★`　`频率 高频`

**答案速记**
- 解决的问题：`本地事务` 与 `发消息` 的原子性——本地事务提交了消息没发出去、或消息发了事务却回滚，都造成不一致。
- 流程：Producer 发送 `half 消息`（对消费者不可见）→ 执行本地事务 → 提交 `commit`（消息转正投递）或回滚 `rollback`（消息删除）。
- 回查：如果 Broker 长时间（默认 60 秒间隔）没收到二次确认，定时调用 Producer 的 `checkLocalTransaction` 回查本地事务状态，据此提交或回滚，回查默认最多 15 次，超过丢弃。
- half 消息存在系统主题 `RMQ_SYS_TRANS_HALF_TOPIC` 中，commit 后才转移到真实 Topic；消息对消费者不可见的原理是"换了主题"，而不是物理删除。

**详细解析**

事务消息三步：
1. Producer 调用 `sendMessageInTransaction`，Broker 收到后把消息写入系统主题 `RMQ_SYS_TRANS_HALF_TOPIC`（half 阶段），由于消费者订阅的是业务 Topic，half 消息对他们不可见；
2. Broker 返回后，Producer 回调 `executeLocalTransaction` 执行本地事务（如扣款落库），根据事务结果返回 `COMMIT_MESSAGE`、`ROLLBACK_MESSAGE` 或 `UNKNOW`；
3. COMMIT 时 Broker 把消息从 half 主题恢复出原始 Topic 并正常投递；ROLLBACK 时删除 half 记录；UNKNOW 或超时未收到二次确认时进入回查。

回查机制：Broker 端 `TransactionalMessageCheckService` 定时扫描未决消息（half 状态停留超时的），回调生产者的 `checkLocalTransaction`——业务在回调里查询本地事务的真实状态（例如查订单表该笔扣款是否落库），返回 COMMIT 或 ROLLBACK。回查间隔默认 60 秒，最大回查次数默认 15 次，超过次数仍未决的消息被丢弃（同时打日志告警）。回查的设计本质是"用可重试的查询代替不可靠的通知"，要求本地事务状态可查询、可重入。

```java
TransactionMQProducer producer = new TransactionMQProducer("tx_group");
producer.setTransactionListener(new TransactionListener() {
    public LocalTransactionState executeLocalTransaction(Message msg, Object arg) {
        // 执行本地事务, 如扣减库存落库
        boolean ok = doLocalTx(msg);
        return ok ? LocalTransactionState.COMMIT_MESSAGE : LocalTransactionState.ROLLBACK_MESSAGE;
    }
    public LocalTransactionState checkLocalTransaction(Message msg) {
        // 回查: 查本地事务是否真正成功
        boolean ok = queryLocalTxResult(msg);
        return ok ? LocalTransactionState.COMMIT_MESSAGE : LocalTransactionState.UNKNOW;
    }
});
producer.sendMessageInTransaction(msg, null);
```

边界认知：事务消息只保证"本地事务 + 消息到达 Broker"的原子性，不保证下游消费成功（消费失败走重试/死信，属于消费端可靠性范畴）；它也不同于分布式事务框架的 TCC/SAGA，只是"最终一致"的投递保障。

**易错点：**
1. half 消息原理答成"物理上隔离/加锁"——实际是写入独立系统主题，commit 时转回原 Topic，"不可见"靠主题隔离实现。
2. 回查次数和间隔张口就编——默认 60 秒间隔、最多 15 次，超过丢弃并告警。
3. 以为事务消息能保证下游消费成功——它只保证"消息可靠到达"，消费端失败要靠重试与死信，两者别混淆。

**高频追问**
- 追问1：本地事务超时/进程重启没来得及返回二次确认怎么办？→ 走回查流程，业务 `checkLocalTransaction` 必须实现"幂等可重入查询"，这是使用事务消息的硬要求。
- 追问2：checkLocalTransaction 里查不到结果返回什么？→ 返回 `UNKNOW` 等待下次回查，不要贸然 ROLLBACK（可能是事务仍在进行）。
- 追问3：事务消息和本地消息表方案怎么选？→ 本地消息表更通用（不依赖 MQ 特性、可对接任意 MQ），事务消息省去业务建表但强绑定 RocketMQ 且要求实现回查；已有 RocketMQ 基础设施时事务消息更轻量。

---

### Q25｜延迟消息是怎么实现的？SCHEDULE_TOPIC_XXXX 是什么？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 4.x 延迟消息固定 18 个级别：`1s 5s 10s 30s 1m 2m 3m 4m 5m 6m 7m 8m 9m 10m 20m 30m 1h 2h`，通过 `message.setDelayTimeLevel(n)` 指定（n 从 1 开始）。
- 实现原理：延迟消息写入时被改投到系统主题 `SCHEDULE_TOPIC_XXXX`，`queueId = 延迟级别 - 1`；Broker 内 `ScheduleMessageService` 定时任务扫描各队列，到期的消息还原原 Topic 后正常投递。
- 消息在到期前对消费者不可见（因为存在系统主题），到期投递时才换回原 Topic。
- 5.x 升级为`定时消息`：支持任意时间精度（`setDeliverTimeMs` 指定投递时间戳），底层用时间轮 + 系统主题 `rmq_sys_wheel_timer` 实现。

**详细解析**

4.x 的实现非常精巧：Producer 设置 `delayTimeLevel` 后，Broker 的存储层拦截这条消息，把真实 Topic/队列信息存进消息属性（`REAL_TOPIC`、`REAL_QID`），消息本体写入 `SCHEDULE_TOPIC_XXXX` 的第 `level-1` 个队列（每个级别一个队列，天然按级别分组，队列内按到期时间近似有序）。`ScheduleMessageService` 为每个级别维护一个定时任务（4.x 后期版本改为一个统一调度），周期性检查该级别队列的队头消息：到期（当前时间 ≥ 写入时间 + 级别延迟）则取出消息，还原 `REAL_TOPIC` 重新写入 CommitLog，对消费者正常可见；未到期则下次扫描再检查。消费位点（延迟消息的内部消费进度）记录在 `delay_offset.json`。

18 个级别的设计取舍：固定级别让"定时扫描 + 队列内近似有序"变得简单高效，代价是业务只能选预设时间点，不能任意指定（比如 45 分钟）。这是 4.x 最常被吐槽的点，标准绕法是多次接力（消费后重设更低级别再发送）或直接上 5.x。

5.x 定时消息： Producer 调用 `message.setDeliverTimeMs(时间戳)` 可指定任意投递时间。实现上消息先进入定时器系统主题，由 TimerWheel（时间轮，按槽位组织）+ TimerLog（快照日志）管理，到期消息被投回真实 Topic。定时精度秒级，支持长延迟（最长可配），并支持取消（`setDelayTimeLevel` 无法取消，5.x 定时消息可以按 Key 取消）。

典型场景：订单 30 分钟未支付自动关闭（级别 14 = 30m，5.x 直接指定 30 分钟后的时间点）、定时提醒、失败退避重试（重试机制本身就复用了延迟级别）。

**易错点：**
1. 说 4.x 支持任意时间延迟——固定 18 个级别是 4.x 的硬约束，任意定时是 5.x 能力，版本别答混。
2. `SCHEDULE_TOPIC_XXXX` 名字写错或不知道这个系统主题——它是 4.x 延迟消息的存储载体，日志排查延迟消息时经常见到它。
3. 以为延迟消息到点前存在原 Topic 只是不投递——实际物理存储就在延迟系统主题，原 Topic 里根本没有这条消息。

**高频追问**
- 追问1：延迟级别的时间能自定义吗？→ 4.x 可以通过修改 Broker 配置 `messageDelayLevel` 字符串自定义各级时间，但要重启 Broker 且仍为固定级别集合。
- 追问2：订单超时关闭为什么推荐延迟消息而不是定时任务扫表？→ 扫表在大表上有慢查询与实时性差的问题；延迟消息到点精准触发、无需轮询；但要注意消息消费失败的重试与死信兜底。
- 追问3：延迟消息堆积怎么办？→ 到期投递是 Broker 串行扫描，级别队列内堆积过大时投递有延迟；应监控 `SCHEDULE_TOPIC_XXXX` 堆积并控制延迟消息发送量。

---

## 六、性能与实践

### Q26｜消息堆积了怎么办？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 先定位原因：消费逻辑变慢（下游 DB/依赖变慢）、消费实例挂掉、Rebalance 异常、发送流量暴涨——对症下药，不要盲目扩容。
- 最快手段：`扩容消费者实例`，但并行度上限是队列数——实例数超过队列数没有意义，不够就先扩队列（新 Topic + 迁移）。
- 紧急止血：修复消费逻辑或跳过堆积——`resetOffsetByTime` 把位点直接重置到最新（丢弃积压消息）或跳到某时间点，配合线下补偿。
- 长期方案：堆积告警（console/Exporter 监控堆积量）、消费逻辑幂等化、发送端限流、容量规划（队列数预留扩容空间）。

**详细解析**

排查思路按链路走：第一步看 console 的消费组维度堆积（`diff` = 最大位点 - 消费位点），确认是哪个 Group 哪些队列堆积；第二步看消费 TPS 与客户端日志——消费 TPS 掉到接近 0 通常是消费线程死锁/下游依赖故障，TPS 正常但堆积增长是发送量暴涨；第三步确认实例数与队列数的配比（实例数大于队列数时部分实例空转）。

快速恢复手段按优先级：
1. 消费逻辑故障导致的：先修复逻辑（如下游 DB 恢复、修复 NPE），堆积会自然消化；
2. 实例不足：扩容消费者实例（受队列数上限约束）；如果队列数是瓶颈，创建新 Topic（更多队列），把堆积消息通过工具搬运/让新 Group 双读，属于较重的操作；
3. 消息可丢弃：`resetOffsetByTime` 重置位点跳过积压，代价是丢掉这段消息，必须先确认业务可容忍并做线下补偿；
4. 紧急扩容的经典"队列迁移"方案：临时写一个搬运程序把堆积 Topic 的消息快速转发到几十倍队列数的新 Topic，用大量临时消费者并行消化，消化完恢复原链路。

有一个反直觉的点：堆积本身不会压垮 Broker（消息都在 CommitLog 顺序存储，Broker 侧压力可控），真正的风险是——堆积太久消息到达保留时间（默认 48/72 小时）被删除导致真丢；消费旧消息打穿 PageCache 影响写入性能（Q13）；以及堆积导致的告警风暴。所以监控堆积量、堆积时长两个指标，并设定告警阈值是生产标配。

**易错点：**
1. 上来就说"加机器"——实例数超过队列数后无效，且没定位原因前扩容只是掩盖问题。
2. 忽略"堆积太久消息会被过期删除"——这是堆积最隐蔽的丢失风险，必须提示保留时间。
3. 不知道 resetOffset 是有损操作——跳过位点等于主动丢消息，要配合业务补偿，面试要体现风险意识。

**高频追问**
- 追问1：消费 TPS 正常但堆积持续增长说明什么？→ 生产速率超过消费能力，需要扩容消费实例/队列，或评估发送端是否异常暴涨（如上游重试风暴）。
- 追问2：为什么消费者实例数上限是队列数？→ Rebalance 以队列为分配单位，一个队列同一时刻只给组内一个实例，实例多于队列时多出的实例分不到队列。
- 追问3：如何提前避免堆积？→ 容量规划（峰值流量压测消费能力）、队列数预留冗余（如 8 实例规划 48 队列）、下游依赖降级预案、堆积量与堆积时长双指标告警。

---

### Q27｜如何提升消费速度？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 第一优先级：`提高消费并行度`——增大消费线程池（`consumeThreadMin`/`consumeThreadMax`），前提是消费逻辑线程安全且下游能扛住。
- 第二：`扩容实例与队列`——实例数受队列数上限，提前规划足够队列数，必要时增加队列。
- 第三：`批量消费`——用 `MessageListenerConcurrently` 批处理逻辑（一次处理一批），或 5.x 的批量拉取参数（`pullBatchSize`、`consumeMessageBatchMaxSize`）。
- 第四：`优化消费逻辑本身`——异步化非关键步骤、下游批量写库、减少单条消息处理耗时；必要时降级非核心校验。

**详细解析**

消费速度的瓶颈通常在两处：消费逻辑本身（下游 DB/HTTP 慢）和并行度不足。优化顺序建议从"测"开始——先看消费 TPS 与单条耗时，定位瓶颈在哪：

1. 并行度调整：`DefaultMQPushConsumer` 的 `consumeThreadMin`（默认 20）/`consumeThreadMax` 调大，让单实例并发消费更多消息；注意并发消费回调必须线程安全（顺序消费天然单线程，无此项优化）。
2. 队列与实例扩容：消费并行度上限 = 实例数 × 每实例线程数，但受制于队列数（每实例分到的队列数）。规划原则：队列数 ≥ 预期最大实例数，一般 8~16 个队列对应几个实例绰绰有余，高吞吐场景（如日志）可规划数百队列。
3. 批量消费：`consumeMessageBatchMaxSize` 控制回调一次给多少条消息，配合下游批量接口（如 `INSERT ... VALUES(...)` 多值、Redis pipeline）能把 IO 次数降一个量级。
4. 消费逻辑优化：远程调用合并/并行化、缓存热点数据、把非关键逻辑（如发通知）二次异步化；数据库操作用连接池并控制超时，避免单条慢消息拖住整批（整批超时会整体重试，见 Q19）。
5. 特殊手段：确认可跳过的消息用"快速失败+死信"或延迟重试，避免队头阻塞；消费端本地流控参数（`pullThresholdForQueue` 等）在堆积场景下放宽，让拉取更激进。

注意边界：盲目调大线程数会打挂下游（DB 连接池耗尽），并行度要和下游容量匹配；`consumeThreadMax` 在某些版本行为有差异，以 `consumeThreadMin` 为准配置更稳。

**易错点：**
1. 只答"加机器加线程"——不提队列数上限和下游承受力，容易被追问"加到多少才有效"卡住。
2. 忽略消费逻辑本身是最大瓶颈——TPS 卡在下游慢查询时，怎么加线程都没用，先测单条耗时。
3. 并发消费线程安全问题——调大线程池后共享状态没加防护，引出新 bug，要提醒消费回调无状态化。

**高频追问**
- 追问1：consumeThreadMin 默认多少？最大建议多少？→ 默认 20，上限一般建议几十以内，关键是下游容量匹配而非数值大小。
- 追问2：消费限流和提速怎么平衡？→ 用下游容量反推目标 TPS，通过线程数、批量大小、拉取阈值组合把消费速率控制在下游承受范围内，堆积靠扩容消解而不是无限提速。
- 追问3：批量消费失败怎么处理？→ 整批重试会重复处理已成功子项，配合幂等；或批量内部逐条兜底（成功的记录状态，只重试失败项）。

---

### Q28｜如何进行消息查询与回溯？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 消息查询三种方式：按 `MessageId` 查（含 Broker 地址与 offset 的编码，最直接）、按 `Message Key` 查（走 IndexFile 索引）、按 Topic + 时间段查（运维工具扫描）。
- 消息回溯：`resetOffsetByTime` 把消费位点重置到指定时间点，让消费组重新消费这段时间的消息——前提是消息还在保留期内（默认存储 72 小时内）。
- 工具：RocketMQ Console/Dashboard、`mqadmin queryMsgById/queryMsgByKey/resetOffsetByTime` 命令、开源运维平台。
- 生产建议：重要消息设置业务 Key（发送时指定），否则事后无法按业务维度检索。

**详细解析**

按 MessageId 查询：RocketMQ 的 `msgId`（OffsetMsgId）由 Broker 生成，编码了 Broker 地址偏移 + CommitLog 物理偏移，`queryMsgById` 可直接定位消息物理位置，最快最准。注意重试消息会生成新的 msgId，用它查历史要拿原始消息的 OffsetMsgId。

按 Key 查询：发送时 `message.setKeys("orderId:12345")`，Broker 写入时同步构建 IndexFile（Q11），`queryMsgByKey` 按 hash 定位再按时间过滤。这是业务排障最常用的方式——"这个订单的消息到底发没发、发了几条、内容是什么"。没有设置 Key 的消息只能按 Topic+时间段扫描，效率低。

消息回溯（重新消费）：运维场景常见需求——消费逻辑有 bug 导致一批消息处理错了，修复代码后希望"从昨天 15:00 重新消费"。用 `resetOffsetByTime`（console 或 mqadmin）把 Group 的位点重置到指定时间戳对应的位点，组内消费者会 Rebalance 后从新位点重新拉取。约束：消息必须在存储保留期内；重放期间下游必须幂等（已处理过的消息会再来一遍）；回溯会导致堆积瞬时上升，要评估消费能力。

```bash
# mqadmin 示例
sh mqadmin queryMsgById -n namesrv:9876 -i <msgId>
sh mqadmin resetOffsetByTime -n namesrv:9876 -g <group> -t <topic> -s <时间戳> -f true
```

**易错点：**
1. 混淆 `UNIQ_KEY` 与 OffsetMsgId——`UNIQ_KEY` 是 Producer 生成的唯一键（消息属性），OffsetMsgId 才是 Broker 生成的物理定位 ID。
2. 忘了回溯的前提条件——消息已过期被清理就无法回溯，重要业务要评估并调大保留时间。
3. 回溯不评估幂等——直接重置位点导致下游重复扣款类事故，必须先确认消费幂等。

**高频追问**
- 追问1：为什么重要消息必须设置 Keys？→ 无 Key 时只能按 Topic+时间全量扫描，海量消息下几乎不可用；Key 是事后排障的唯一高效入口。
- 追问2：回溯到的时间点没有对应消息怎么办？→ Broker 会定位到该时间点所在位点的最近位置（或最小位点），从那里开始消费，可能多消费少量更早的消息。
- 追问3：死信队列的消息怎么重新消费？→ console/工具把 `%DLQ%` 主题的消息重发到原 Topic（或单独修复主题），不是直接重置死信位点——死信消息需要人工审核后再投。

---

### Q29｜生产环境常见线上问题有哪些？排查思路是什么？　`难度 ★★★☆☆`　`频率 低频`

**答案速记**
- 问题一`消息堆积`：按 Q26 思路定位消费瓶颈/实例配比/流量暴涨。
- 问题二`消费停滞（有消息但不消费）`：典型原因是`订阅关系不一致`——同一 Group 内实例订阅了不同的 Topic/Tag，Rebalance 互相覆盖，检查所有实例的订阅配置一致性。
- 问题三`发送偶发超时/失败`：看 Broker 负载（磁盘 IO、PageCache）、网络抖动、是否未开延迟规避；开启 `sendLatencyFaultEnable` 并检查 `sendMsgTimeout`。
- 问题四`重复消费风暴`：Rebalance 频繁（实例频繁重启）或消费超时被踢，结合幂等兜底与实例稳定性治理。
- 排查通用三板斧：看 console 指标（堆积/TPS/RT）→ 看 Broker 日志与客户端日志（`rocketmq_client.log`）→ 必要时抓消息（按 Key 查询）定位单条链路。

**详细解析**

订阅关系不一致是 RocketMQ 最经典的线上事故：同一 ConsumerGroup 的实例 A 订阅了 `TopicA`，实例 B 订阅了 `TopicB`（或同一个 Topic 但 Tag 不同），Broker 端组内订阅信息被后注册者覆盖，Rebalance 各算各的，最终表现为"某些队列的消息永远没人消费"或"大量消息被过滤"。预防：同一 Group 只允许一种订阅配置，代码里订阅逻辑集中管理；出现后修复方式是统一所有实例的订阅并重启。

发送链路排查：`SendResult` 状态区分处理——`SEND_OK` 但业务说没收到，查消费端；超时/异常，看发送耗时分布（开启延迟规避后有清晰日志）、Broker 端 `BrokerStats`（TPS/RT）、磁盘 IO 利用率（同步刷盘机器磁盘打满是常见根因）。偶发超时还可能是 PageCache 忙（写入高峰）或 GC 停顿。

消费链路排查：先看 `ProcessQueue` 与位点（是否卡住）；再看消费线程 dump（死锁/阻塞在下游）；然后看重试与死信堆积（`%RETRY%`/`%DLQ%` 主题堆积说明业务持续失败）。消费超时（`consumeTimeout` 默认 15 分钟）触发重试时，要区分业务慢与业务挂。

运维 Checklist：
```text
1. 堆积量 & 堆积时长告警 (双指标)
2. 死信队列告警
3. Broker 磁盘水位 & 刷盘耗时监控
4. 订阅关系一致性巡检
5. 消息保留时间覆盖最大堆积时长
6. 生产者发送成功率 & 状态分布监控
```

**易错点：**
1. 遇到"消息没消费"先怀疑 Broker——大多数是订阅关系不一致或消费代码异常，先查客户端配置。
2. 只会重启大法——重启能缓解 Rebalance 类问题但掩盖根因，面试要体现"指标→日志→抓包/抓消息"的定位方法论。
3. 忽略磁盘这个隐藏瓶颈——同步刷盘 + 高写入时磁盘 IO 打满会让整个 Broker 性能雪崩，监控磁盘是运维标配。

**高频追问**
- 追问1：怎么快速确认订阅关系是否一致？→ console 的 Consumer 页面会展示组内各实例的订阅信息差异；或用 `mqadmin consumerProgress` 与客户端日志比对。
- 追问2：Broker 磁盘 IO 高怎么缓解？→ 改异步刷盘（评估可靠性要求）、增加磁盘/使用 SSD、限制发送速率、清理过期文件调度（`deleteWhen` 凌晨 4 点默认清理）。
- 追问3：线上消息丢了怎么查？→ 按 Key/msgId 查消息是否在 Broker（在则查消费端位点与死信）；不在则查发送端发送记录与 Broker 日志，结合对账定位丢失环节。
