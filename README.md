<h1 align="center">
  Hello Offer 面试题库
</h1>

<p align="center">
  <a href="https://github.com/dkbnull/hello-offer" target="_blank">
     <img src="https://img.shields.io/badge/GitHub-仓库-blue?logo=github">
  </a>
  <a href="https://gitee.com/dkbnull/hello-offer" target="_blank">
     <img src="https://img.shields.io/badge/Gitee-仓库-red?logo=gitee">
  </a>
  <img src="https://img.shields.io/badge/License-MIT-yellow">
</p>

## 题库导航

### 后端主线（backend/）

| 专题 | 文档 | 题数 | 核心覆盖 |
|------|------|-----:|----------|
| Java 核心 | [01-Java核心](backend/01-Java核心.md) | 50 | 集合源码、String、异常、泛型反射、Java 8+ |
| JVM | [02-JVM](backend/02-JVM.md) | 44 | 内存区域、GC 与收集器、类加载、调优与线上排查 |
| 并发编程 | [03-并发编程](backend/03-并发编程.md) | 47 | JMM、synchronized 锁升级、AQS、线程池、虚拟线程 |
| Spring | [04-Spring](backend/04-Spring.md) | 40 | IoC/AOP、Bean 生命周期、循环依赖、事务传播 |
| Spring Boot | [05-SpringBoot](backend/05-SpringBoot.md) | 30 | 自动装配、启动流程、starter、Actuator 监控 |
| MyBatis | [06-MyBatis](backend/06-MyBatis.md) | 12 | 执行流程与 Mapper 代理、一二级缓存、动态 SQL、分页批量 |
| MySQL | [07-MySQL](backend/07-MySQL.md) | 54 | 索引与 B+ 树、事务 MVCC、锁、日志、分库分表、表设计与场景实战 |
| Redis | [08-Redis](backend/08-Redis.md) | 39 | 底层数据结构、持久化、缓存三兄弟、分布式锁实现 |
| RocketMQ | [09-RocketMQ](backend/09-RocketMQ.md) | 29 | 架构组件、发送与存储、消费与 Rebalance、事务/顺序/延迟消息 |
| 分布式 | [10-分布式](backend/10-分布式.md) | 44 | CAP/BASE、Raft、分布式事务、幂等设计、消息队列、分布式锁/ID/限流熔断 |
| Spring Cloud 与微服务 | [11-SpringCloud与微服务](backend/11-SpringCloud与微服务.md) | 46 | Nacos、OpenFeign、Gateway、Sentinel、Seata |
| 网络与 HTTP | [12-网络与HTTP](backend/12-网络与HTTP.md) | 36 | TCP 握手挥手、HTTPS、HTTP 演进、Nginx 与健康检查、JWT |
| 设计模式 | [13-设计模式](backend/13-设计模式.md) | 30 | 七大原则、创建型/结构型/行为型模式、框架源码中的模式 |

### 前端扩展（frontend/）

| 专题 | 文档 | 题数 | 核心覆盖 |
|------|------|-----:|----------|
| JavaScript 与 ES6 | [01-JavaScript与ES6](frontend/01-JavaScript与ES6.md) | 40 | 原型链、闭包、事件循环、Promise、ES6+ |
| CSS | [02-CSS](frontend/02-CSS.md) | 30 | 盒模型、BFC、Flex/Grid、居中方案、响应式 |
| 浏览器原理 | [03-浏览器原理](frontend/03-浏览器原理.md) | 30 | 渲染流水线、缓存、跨域、XSS/CSRF |
| Vue | [04-Vue](frontend/04-Vue.md) | 40 | 响应式原理、diff、组件通信、Pinia、路由 |
| React | [05-React](frontend/05-React.md) | 30 | Hooks、Fiber、状态管理、性能优化 |
| 前端工程化 | [06-前端工程化](frontend/06-前端工程化.md) | 25 | Vite/Webpack、模块化、Tree Shaking、质量门禁 |

### DevOps（devops/）

| 专题 | 文档 | 题数 | 核心覆盖 |
|------|------|-----:|----------|
| DevOps / CI-CD / K8s | [01-DevOps-CICD-K8s](devops/01-DevOps-CICD-K8s.md) | 44 | Linux、Docker、K8s 核心对象、Jenkins 流水线、发布策略 |
| 云原生 | [02-云原生](devops/02-云原生.md) | 28 | 云原生方法论、K8s 进阶、微服务治理、Service Mesh、GitOps、可观测性 |

### 大数据（bigdata/）

| 专题 | 文档 | 题数 | 核心覆盖 |
|------|------|-----:|----------|
| 大数据基础 | [01-大数据基础](bigdata/01-大数据基础.md) | 30 | HDFS、MapReduce/YARN、Hive、Spark、Flink、Kafka、HBase |
| 湖仓一体 | [02-湖仓一体](bigdata/02-湖仓一体.md) | 24 | 数仓分层与维度建模、数据湖、Iceberg/Hudi/Delta Lake、湖仓一体架构、数据治理 |

## 使用说明

### 目录约定

- `backend/` `frontend/` `devops/` `bigdata/`：按方向划分的专题题库，编号即建议复习顺序。
- 每题标注 `难度 ★~★★★★★` 与 `频率 高频/中频/低频`，优先掌握全部高频题。
