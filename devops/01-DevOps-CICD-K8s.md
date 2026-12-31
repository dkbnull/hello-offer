# DevOps / CI-CD / K8s 面试八股

## 目录

- 一、Linux 与 Shell（8 题）
- 二、Docker 与容器化（10 题）
- 三、Kubernetes（12 题）
- 四、CI/CD 与 Jenkins（7 题）
- 五、监控日志与发布策略（7 题）

## 一、Linux 与 Shell

### Q1｜Linux 常用命令盘点：文件、进程、网络、文本处理各有哪些必会命令？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- 文件与目录：`ls -la`、`cd`、`pwd`、`cp -r`、`mv`、`rm -rf`、`mkdir -p`、`find /path -name "*.log" -mtime +7`、`tar -czvf x.tar.gz dir` / `tar -xzvf`。
- 查看内容：`cat`、`less`（大文件分页，支持 `/` 搜索）、`tail -f xxx.log`（实时追踪）、`head -n 100`、`wc -l`（统计行数）。
- 进程与资源：`ps -ef`、`top`、`free -h`、`df -h`（磁盘）、`du -sh dir`（目录大小）、`kill -15 pid`。
- 网络排查：`ping`、`curl -v`、`netstat -tlnp` 或 `ss -tlnp`（端口监听）、`lsof -i:8080`（占用端口的进程）、`telnet ip port`（连通性）。
- 文本处理三剑客：`grep`（过滤）、`sed`（行编辑替换）、`awk`（按列提取统计），配合管道 `|` 组合使用。

**详细解析**
面试官问"平时用什么 Linux 命令"时，考察的是使用场景的熟练度，按"找文件 → 看内容 → 查进程 → 排网络"的排查动线回答更有条理：

| 场景 | 命令 | 关键参数 |
| --- | --- | --- |
| 找大文件 | `find / -type f -size +100M` | `-mtime +7` 按修改时间、`-exec` 执行动作 |
| 查看磁盘 | `df -h`、`du -sh *` | df 看文件系统剩余，du 看目录占用 |
| 实时日志 | `tail -f app.log`、`tail -n 200 app.log` | `-f` 持续输出、配合 grep 过滤 |
| 端口占用 | `lsof -i:8080`、`ss -tlnp \| grep 8080` | netstat 已逐渐被 ss 取代 |
| 进程详情 | `ps -ef \| grep java` | `-e` 所有进程、`-f` 完整格式 |
| 远程传输 | `scp file user@ip:/path`、`rsync -avz` | rsync 支持增量同步 |
| 压缩解压 | `tar -czvf`、`tar -xzvf` | c 创建 / x 解开 / z gzip / v 显示 / f 文件名 |

典型组合排查示例——"8080 端口被谁占了"：
1. `lsof -i:8080` 直接拿到 PID 与进程名。
2. `ps -ef | grep <pid>` 确认是哪个应用。
3. `kill -15 <pid>` 优雅停止后重启。

易错点：
1. `rm -rf` 不加判断路径（变量为空时变成 `rm -rf /`）是重大事故来源，生产环境必须先 `echo` 或 `ls` 确认路径。
2. `tail -f` 在日志按天滚动切割时可能失效（inode 变了），应使用 `tail -F`（按文件名追踪）。

**高频追问**
- 追问1：如何统计一个日志文件中出现最多的 IP？→ `awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -10`，这是 awk+sort+uniq 的经典组合题。
- 追问2：`less` 和 `more` 的区别？→ less 支持前后翻页（PageUp/PageDown）、正则搜索、不加载整个文件，more 只能向后翻页，生产排查一律用 less。
- 追问3：服务器磁盘满了，如何快速定位大文件？→ 先 `df -h` 确认挂载点，再 `du -h --max-depth=1 /` 逐层下钻，最后 `find <目录> -type f -size +500M` 定位具体文件。

### Q2｜ps、top、kill 如何配合做进程管理？常用信号有哪些区别？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- `ps -ef | grep java` 快照式查进程（PID、PPID、启动时间）；`ps aux` 额外显示 CPU/内存占用率。
- `top` 动态实时视图：`P` 按 CPU 排序、`M` 按内存排序、`1` 展开每核、`k` 发信号、`q` 退出；增强版 `htop`。
- `kill <pid>` 默认发送 SIGTERM(15)，进程可捕获并优雅退出；`kill -9` 发送 SIGKILL，内核强制杀死、不可捕获，是最后手段。
- 常用信号：15 SIGTERM（请求终止）、9 SIGKILL（强制终止）、2 SIGINT（Ctrl+C）、1 SIGHUP（重读配置）、19/20 SIGSTOP/SIGCONT（暂停/恢复）。
- 批量操作：`killall <name>`、`pkill -f <pattern>`（按命令行匹配，可误杀需谨慎）。

**详细解析**
进程管理三步曲的底层机制：
1. **ps**：读取 `/proc` 伪文件系统的快照，`ps -ef` 是 SysV 风格，`ps aux` 是 BSD 风格；排查时关注 STAT 列（R 运行、S 睡眠、D 不可中断 IO、Z 僵尸、T 停止）。
2. **top**：实时读取 /proc，关注 `%CPU`、`%MEM`、`LOAD average`（1/5/15 分钟负载，经验值不超过 CPU 核数）、`WA`（IO 等待高说明磁盘瓶颈）。
3. **kill**：本质是向目标进程发送信号，信号处理机制由内核投递、进程通过信号处理函数响应。

SIGTERM 与 SIGKILL 的区别是核心考点：

| 对比项 | SIGTERM(15) | SIGKILL(9) |
| --- | --- | --- |
| 可否被进程捕获 | 可以，进程可执行清理逻辑 | 不可以，内核直接回收 |
| 典型行为 | 停止接收新请求 → 处理完存量请求 → 释放资源 → 退出 | 立即终止，内存态数据全部丢失 |
| 生产影响 | 优雅停机，不丢请求 | 可能丢请求、破坏文件、产生僵尸子进程 |
| 使用建议 | 默认首选 | 进程假死、 hung 死时的兜底 |

Java 应用优雅停机链条：`kill -15` → JVM 收到信号触发 shutdown hook → Spring 的 `@PreDestroy` / SmartLifecycle 关闭线程池、注销注册中心 → 进程退出。这就是 K8s 中 preStop + SIGTERM 机制的原型。

易错点：
1. 僵尸进程（STAT 为 Z）无法被 kill，因为父进程未回收其退出状态，应处理父进程或重启父进程。
2. `kill -9` 杀 Java 应用会导致注册中心上还残留实例列表（来不及注销），消费方拿到失效地址而调用失败，所以发布脚本一律先 15 后 9。

**高频追问**
- 追问1：进程 CPU 100% 如何定位是哪个线程在消耗？→ `top -Hp <pid>` 找到高 CPU 线程 ID → `printf '%x\n' <tid>` 转十六进制 → `jstack <pid> | grep <hex_tid> -A 20` 定位线程栈，这是 Java 排查经典链路。
- 追问2：`kill -0 pid` 是什么意思？→ 不发送任何信号，仅做权限与存在性检查，返回 0 表示进程存在且有权操作，脚本中常用于探活。
- 追问3：load average 很高但 CPU 使用率很低，说明什么？→ 大概率是 IO 等待（D 状态进程堆积）或大量进程在等锁/等调度，用 `iostat -x`、`vmstat` 的 wa/b 列进一步确认。

### Q3｜文本三剑客 grep、sed、awk 的典型用法分别是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- `grep`：按正则过滤行——`grep -rn "ERROR" logs/`，`-r` 递归、`-n` 行号、`-i` 忽略大小写、`-v` 反选、`-c` 计数、`-E` 扩展正则、`-A/-B/-C` 上下文。
- `sed`：流式行编辑——替换 `sed 's/old/new/g'`（加 `-i` 落盘），打印区间 `sed -n '10,20p'`，删除行 `sed '/^#/d'`。
- `awk`：按列（字段）处理与统计——`awk '{print $1, $NF}'`（第 1 列与最后 1 列）、`awk -F: '{print $1}'`（指定分隔符）、内置变量 `NR`（行号）、`NF`（列数）、`$0`（整行）。
- 组合模式：过滤（grep）→ 编辑（sed）→ 列统计（awk）→ 排序去重（sort/uniq），一条管道完成日志分析。
- 典型统计：`awk '{cnt[$7]++} END {for (k in cnt) print cnt[k], k}' access.log | sort -rn | head` 统计 URL 访问次数。

**详细解析**
三者定位不同，面试时用一句话区分：**grep 找行、sed 改行、awk 拆列**。

**grep 详细**：
```bash
grep -n "Exception" app.log            # 带行号定位异常
grep -C 5 "OutOfMemory" app.log        # 显示匹配行前后 5 行上下文
grep -E "(500|502) " access.log        # 扩展正则匹配多种状态码
grep -v "^#" nginx.conf                # 排除注释行（常用于查看有效配置）
grep -r "spring.datasource" .          # 递归搜索目录
```

**sed 详细**：
```bash
sed -n '100,200p' app.log              # 查看 100-200 行（大文件比 less 快）
sed 's/127.0.0.1/0.0.0.0/g' conf.txt   # 全局替换（仅输出，不改文件）
sed -i.bak 's/port=8080/port=9090/' server.conf   # 落盘修改并备份原文件
sed '/^\s*$/d' file.txt                # 删除空行
```

**awk 详细**：
```bash
awk -F'|' '{print $2}' data.txt                    # 指定 | 为分隔符取第 2 列
awk '$9==500 {print $1}' access.log                # 第 9 列为 500 时输出第 1 列（IP）
awk '{sum+=$10} END {print sum/NR}' access.log     # 累加响应时间并求平均
awk 'NR>1 && NR<=5 {print NR": "$0}' file          # 行号过滤，$0 为整行
```

对比表格：

| 工具 | 定位 | 擅长 | 典型场景 |
| --- | --- | --- | --- |
| grep | 行级过滤 | 正则搜索、上下文查看 | 找异常、找配置项 |
| sed | 行级编辑 | 替换、删除、区间打印 | 批量改配置、截取日志片段 |
| awk | 列级分析 | 分列、条件过滤、聚合统计 | 分析访问日志、计算均值/求和 |

易错点：
1. `sed -i` 在 macOS 与 GNU 版本上语法不同（macOS 需要 `sed -i ''`），写跨平台脚本要注意。
2. awk 默认分隔符是"连续空白"，处理 `|`、`,` 等分隔的文件必须显式 `-F`。
3. `uniq -c` 前必须先 `sort`，uniq 只合并相邻重复行。

**高频追问**
- 追问1：如何提取日志中某时间段的数据？→ 若日志带日期前缀可用 `sed -n '/2026-12-28 10:00/,/2026-12-28 11:00/p' app.log` 区间匹配；更可靠的做法是先 grep 日期再处理。
- 追问2：awk 的 $1、$NF、NR、NF 分别是什么？→ `$1` 第一列、`$NF` 最后一列、`NR` 当前总行号、`NF` 当前行的列数，`$0` 是整行。
- 追问3：如何把 awk 的结果写入文件？→ `awk '{print $1}' f > out.txt` 用重定向，或在 awk 内用 `print > "out.txt"`（END 块结束后生效）。

### Q4｜Linux 文件权限机制是什么？chmod 与 chown 如何使用？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 权限模型：`ls -l` 显示 `-rwxr-xr-x`，第一位是文件类型，随后三组 `rwx` 分别对应 **属主 u、属组 g、其他人 o** 的读/写/执行权限。
- 数字表示：r=4、w=2、x=1，`chmod 755 file` 即 rwxr-xr-x（属主全权，组和其他人只读+执行）；`chmod 644` 常用于普通配置文件。
- 符号表示：`chmod u+x file`（属主加执行）、`chmod g-w file`（组去写）、`chmod -R 755 dir` 递归。
- `chown user:group file` 改属主与属组，`-R` 递归；普通用户只能改自己文件，改属主需 root。
- 目录的 x 权限是"进入目录"的权限，没有 x 即使有 r 也无法 cd 进去，这是易错点。

**详细解析**
权限的底层机制：
1. 每个文件在 inode 中记录属主 UID、属组 GID 与权限位；进程访问文件时内核按"属主→属组→其他人"的顺序取第一个匹配的权限集，不会叠加。
2. 特殊权限位：SUID（4）、SGID（2）、Sticky（1），如 `chmod 4755`；`/tmp` 目录带 Sticky 位（1777）保证各用户只能删自己的文件。
3. `umask` 决定新建文件的默认权限：默认 umask 022 时，文件为 666-022=644、目录为 777-022=755。

常用权限组合约定：

| 权限 | 数字 | 典型用途 |
| --- | --- | --- |
| rwxr-xr-x | 755 | 可执行脚本、发布目录 |
| rw-r--r-- | 644 | 普通配置文件 |
| rw------- | 600 | 私钥、密码文件（如 ~/.ssh/id_rsa 必须 600，否则 SSH 拒绝使用） |
| rwsr-xr-x | 4755 | SUID 程序（以属主身份执行） |

易错点：
1. 脚本没有 x 权限时报 `Permission denied`，`chmod +x` 解决；但文件系统挂载参数 `noexec` 会导致加了 x 也不能执行，需检查 `mount` 输出。
2. `chmod 777` 是坏习惯：任何用户都能写，安全隐患大，按需最小授权。
3. Nginx 反向代理无法访问应用目录，多半是运行用户（如 nginx）对目录没有 x（进入）权限，而不仅是 r。

**高频追问**
- 追问1：`chmod 755` 中的每个数字怎么来的？→ 7=4+2+1（rwx）、5=4+1（r-x）、5=4+1（r-x），分别对应属主、属组、其他人。
- 追问2：如何让一个目录下的新建文件自动继承目录属组？→ 对目录设置 SGID：`chmod g+s dir`，新建文件属组自动变为目录属组，团队共享目录常用。
- 追问3：`chown` 和 `chgrp` 的区别？→ chown 可同时改属主和属组（user:group），chgrp 只改属组；chown 改属主通常需要 root 权限。

### Q5｜软链接与硬链接的区别是什么？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 硬链接（`ln src dst`）：与源文件指向**同一个 inode**，是同一份数据的等价名字，删除其中一个不影响另一个。
- 软链接（`ln -s src dst`）：是一个独立的新文件（新 inode），内容存储的是**指向源文件的路径**，类似 Windows 快捷方式。
- 硬链接限制：不能跨文件系统（inode 编号只在分区内有效）、不能对目录创建。
- 软链接特性：可跨文件系统、可指向目录、源文件删除后变成悬空链接（dangling，访问报 No such file）。
- 判断方法：`ls -li` 查看 inode 号，硬链接两者相同；`ls -l` 中软链接显示 `l` 类型且带 `->` 指向。

**详细解析**
从 inode 机制理解本质：
1. Linux 文件由"目录项（文件名）→ inode（元数据+数据块指针）→ 数据块"构成；目录项只是名字到 inode 的映射，因此**同一个 inode 可以有多个名字**——这就是硬链接。
2. inode 中有链接计数（`ls -l` 第二列），每创建一个硬链接计数 +1，`rm` 只是计数 -1，计数为 0 且无进程占用时数据才真正释放。这解释了"进程打开着的大日志文件 rm 后磁盘不释放"，必须 `echo > file` 截断或重启进程。
3. 软链接是独立文件，存的是路径字符串；访问时内核多一次路径解析，性能略低但灵活。

对比表格：

| 对比项 | 硬链接 | 软链接 |
| --- | --- | --- |
| inode | 与源文件相同 | 自己独立的新 inode |
| 跨文件系统 | 不可以 | 可以 |
| 链接目录 | 不可以 | 可以 |
| 源文件删除后 | 不受影响（数据仍在） | 悬空失效 |
| 文件类型 | 普通文件（-） | 链接文件（l） |
| 本质 | 同一文件的别名 | 存储路径的快捷方式 |

典型应用场景：
1. 软链接：版本切换（`/opt/app -> /opt/app-1.2.0`，升级时改链接即可）、`/etc/nginx/sites-enabled` 中的站点配置。
2. 硬链接：备份工具的增量快照（如 rsync --link-dest，未变化文件复用 inode，零额外空间）。

易错点：删除软链接用 `rm link`（不带 -r，目录软链接带 `/` 时 rm 可能试图删源目录内容），对目录软链接操作路径末尾是否带 `/` 会影响最终作用对象。

**高频追问**
- 追问1：`ls -l` 的第二列数字是什么？→ 硬链接计数，表示有多少个目录项指向该 inode。
- 追问2：为什么不能对目录建硬链接？→ 防止出现环导致目录树遍历死循环，且内核需要保证目录树的父子关系唯一，系统只保留 `.` 和 `..` 两个特殊硬链接。
- 追问3：日志切割后 `tail -f` 为何会"跳到旧文件"？→ logrotate 用 mv 改名时，tail 追踪的是 inode，文件被改名后 inode 不变但不再是当前写入文件；`tail -F` 按文件名追踪可解决。

### Q6｜iptables 的四表五链是什么？与 firewalld、云安全组是什么关系？　`难度 ★★★☆☆`　`频率 低频`

**答案速记**
- iptables 是 Linux 内核防火墙 netfilter 的用户态管理工具，规则按 **四表**（优先级高→低：raw、mangle、nat、filter）与 **五链**（PREROUTING、INPUT、FORWARD、OUTPUT、POSTROUTING）组织。
- 最常用的 filter 表管过滤（INPUT 入站 / OUTPUT 出站 / FORWARD 转发），nat 表管地址转换（PREROUTING 做 DNAT、POSTROUTING 做 SNAT）。
- 数据包流程：进网卡 → PREROUTING → 判断目标是否本机（是 → INPUT；否 → FORWARD）→ POSTROUTING 出网卡；本机发出则走 OUTPUT。
- 常用操作：`iptables -L -n --line-numbers` 查看规则、`-A` 追加、`-I` 插入、`-D` 删除、`-j ACCEPT/DROP/REJECT`。
- 关系辨析：firewalld 是 iptables 的上层封装（zone 概念、动态规则、不丢连接）；云安全组是云厂商在虚拟化层外部做的过滤，与主机 iptables 独立生效（两者都要放行）。

**详细解析**
表与链的矩阵关系：

| 表\链 | PREROUTING | INPUT | FORWARD | OUTPUT | POSTROUTING |
| --- | --- | --- | --- | --- | --- |
| raw | ✓ | | | ✓ | |
| mangle | ✓ | ✓ | ✓ | ✓ | ✓ |
| nat | ✓（DNAT） | | | ✓（SNAT 少用） | ✓（SNAT/MASQUERADE） |
| filter | | ✓ | ✓ | ✓ | |

典型场景——放行 8080 端口并保存规则：
```bash
iptables -A INPUT -p tcp --dport 8080 -j ACCEPT
iptables -A INPUT -p tcp --dport 22 -j ACCEPT          # 先放行 SSH 再收紧，防止把自己踢下线
iptables -P INPUT DROP                                  # 设置默认策略（务必最后做）
service iptables save                                   # 持久化（否则重启丢失）
```

要点：
1. 规则自上而下匹配，命中即停止；默认策略（POLICY）是所有规则都不命中时的兜底动作。
2. DROP 静默丢包、REJECT 明确拒绝（回 ICMP），排查连通性时两者现象不同：DROP 表现为超时，REJECT 表现为 connection refused。
3. nat 表的 MASQUERADE 是 Docker 容器访问外网（SNAT）的实现基础，PREROUTING DNAT 是端口映射 `-p 8080:80` 的实现基础。

易错点：云服务器上"本地 iptables 放行了但外网仍不通"，先查云控制台安全组是否放行——安全组在主机防火墙之外，是第一道门。

**高频追问**
- 追问1：K8s/Docker 和 iptables 是什么关系？→ Docker 通过 iptables nat 表实现端口映射与容器出网 SNAT；kube-proxy 默认 iptables 模式实现 Service 的流量转发，大规模集群可用 ipvs 模式。
- 追问2：如何只允许某个 IP 访问 3306？→ `iptables -A INPUT -p tcp -s 10.0.0.5 --dport 3306 -j ACCEPT` 再对其他来源 `iptables -A INPUT -p tcp --dport 3306 -j DROP`，注意顺序（ACCEPT 在前）。
- 追问3：nftables 与 iptables 的关系？→ nftables 是新一代内核防火墙框架（语法更简洁、性能更好），iptables 命令可通过兼容层映射到 nftables，新发行版默认后端已切换。

### Q7｜systemd 与 systemctl 如何管理服务？单元文件怎么写？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- systemd 是 Linux（CentOS 7+/Ubuntu 16.04+）的 1 号进程与服务管理器，取代 SysV init；`systemctl` 是其命令行入口。
- 常用命令：`systemctl start/stop/restart/reload <svc>`、`status`（看状态与最近日志）、`enable/disable`（设置开机自启，本质是创建符号链接）、`daemon-reload`（改了单元文件后必须执行）。
- 单元类型：`.service`（服务）、`.timer`（定时任务，替代 crontab）、`.socket`、`.mount`；自定义服务放在 `/etc/systemd/system/`。
- service 文件三段：`[Unit]` 描述与依赖、`[Service]` 启动行为、`[Install]` 装入哪个 target。
- 日志查看：`journalctl -u myapp -f`（跟随）、`journalctl -u myapp --since "10 min ago"`，统一接管 stdout/stderr。

**详细解析**
一个 Java 应用的标准 service 单元（`/etc/systemd/system/myapp.service`）：
```ini
[Unit]
Description=My Application
After=network.target mysql.service        # 启动顺序：网络与 MySQL 之后

[Service]
Type=simple                               # 前台进程用 simple；守护进程（自 fork）用 forking
User=appuser                              # 指定运行用户，避免 root
WorkingDirectory=/opt/myapp
ExecStart=/usr/bin/java -Xms1g -Xmx2g -jar /opt/myapp/app.jar
Restart=always                            # 崩溃自动拉起
RestartSec=5
SuccessExitStatus=143                     # JVM 收到 SIGTERM 的退出码 143 视为正常
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```
操作流程：写好文件 → `systemctl daemon-reload` → `systemctl enable --now myapp`（开机自启并立即启动）。

关键机制：
1. `Type` 的选择依据：`simple`（ExecStart 直接前台运行，最常用）、`forking`（进程自己 fork 后父进程退出，需配 PIDFile）、`oneshot`（执行一次即退出，配合 RemainAfterExit）。
2. `Restart` 策略：always（任何退出都重启）、on-failure（非零退出码才重启）；配合 RestartSec 避免疯狂重启。
3. target 是启动目标组（图形等价物），multi-user.target 即传统运行级别 3；`enable` 就是在 `multi-user.target.wants/` 下建软链接。
4. 与 crontab 对比：systemd timer 依赖 service 单元、日志进 journal、错过的任务（关机期间）开机可补跑（Persistent=true），管理上更统一。

易错点：
1. 改完单元文件不执行 `daemon-reload`，`systemctl` 报 warning 且配置不生效。
2. `systemctl status` 只显示最近几行日志，完整日志去 `journalctl -u` 查。
3. 服务被 systemd 杀死的常见原因：启动超时（`TimeoutStartSec`，默认 90s）内未完成启动，Java 冷启动慢的应用要调大。

**高频追问**
- 追问1：如何查看服务的全部日志？→ `journalctl -u myapp`，配合 `-f` 跟随、`--since`/`--until` 时间过滤、`-p err` 按级别过滤。
- 追问2：如何让服务崩溃后自动重启且限制重启频率？→ `Restart=always` + `StartLimitIntervalSec`/`StartLimitBurst`（单位时间最多重启几次，超出进入失败状态）。
- 追问3：systemd 管理的服务如何优雅停机？→ systemctl stop 默认发送 SIGTERM，等待 `TimeoutStopSec`（默认 90s）后发 SIGKILL；JVM 要处理 SIGTERM 并在时限内完成收尾，退出码 143 属正常（配 SuccessExitStatus=143）。

### Q8｜写一个服务健康检查脚本的思路是什么？请给出示例。　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 核心思路：定时请求健康检查接口 → 校验 HTTP 状态码（或响应体）→ 失败重试若干次 → 仍失败则记录日志并触发告警 → （可选）自动恢复动作。
- 健康检查优先用轻量端点（如 Spring Boot Actuator 的 `/actuator/health`），不要探活重业务接口，避免检查本身压垮服务。
- 判断依据：HTTP 200 且（如需要）响应体 `status: UP`；用 `curl -s -o /dev/null -w "%{http_code}"` 只取状态码。
- 必备要素：连接/响应超时（--connect-timeout，防止 curl 卡死）、重试间隔、日志落盘、告警去重（避免每分钟告警轰炸）。
- 调度方式：crontab `*/1 * * * *` 每分钟执行，或 systemd timer 托管。

**详细解析**
脚本示例（可背诵骨架）：
```bash
#!/bin/bash
# 服务健康检查脚本：失败重试后告警
URL="http://127.0.0.1:8080/actuator/health"
MAX_RETRY=3
RETRY_INTERVAL=5
LOG_FILE="/var/log/healthcheck.log"

for ((i=1; i<=MAX_RETRY; i++)); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --connect-timeout 3 --max-time 5 "$URL")
  if [ "$code" = "200" ]; then
    echo "$(date '+%F %T') OK" >> "$LOG_FILE"
    exit 0
  fi
  sleep "$RETRY_INTERVAL"
done

echo "$(date '+%F %T') FAIL code=$code" >> "$LOG_FILE"
# 接入告警渠道（钉钉/企业微信 webhook 示意）
curl -s -X POST "$WEBHOOK" -H 'Content-Type: application/json' \
  -d "{\"msgtype\":\"text\",\"text\":{\"content\":\"服务异常 http_code=$code\"}}"
```
逐层讲解设计要点：
1. **探什么**：200 只代表进程活着，更严格可校验响应体（Actuator 返回 `{"status":"UP"}`），可叠加一次只读业务探针（如查询一条配置）验证依赖可用。
2. **重试的意义**：单次失败可能由网络抖动、GC 停顿引起，重试 2~3 次能过滤瞬时抖动，减少误告警。
3. **超时必须有**：`--connect-timeout 3`（TCP 建连）、`--max-time 5`（总时长），否则目标服务挂起时 curl 会长时间阻塞。
4. **告警去重**：crontab 每分钟跑一次会持续告警，生产做法是"首次失败告警 + 状态文件记录已告警标记，恢复后发恢复通知"。
5. **升级路径**：脚本方案适合单机；多机环境应交给监控系统（Prometheus blackbox_exporter / Zabbix），脚本只是理解原理的载体。

易错点：脚本里 `$code` 在循环全部失败后引用的是最后一次的值（bash 变量作用域），告警内容要带上状态码与时间便于定位；脚本自身要有执行权限 `chmod +x`。

**高频追问**
- 追问1：为什么用 `/actuator/health` 而不是 `/`？→ 首页可能因静态资源或前端路由一直返回 200，不代表后端健康；health 端点聚合了 DB、Redis 等依赖状态（可配置向下细粒度展示）。
- 追问2：crontab 里环境变量和 PATH 与登录 shell 不同怎么办？→ 脚本内显式定义 PATH 或使用绝对路径（/usr/bin/curl），这是定时任务脚本失效的最常见原因。
- 追问3：K8s 里的健康检查和这个脚本有什么关系？→ 思想同源：livenessProbe（失败重启容器）≈ 自动恢复，readinessProbe（失败摘流量）≈ 先止损；K8s 由 kubelet 周期执行，不需要自己写脚本。

## 二、Docker 与容器化

### Q9｜容器和虚拟机的区别是什么？Namespace 与 Cgroups 是如何工作的？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 容器是"进程级隔离"：共享宿主机内核，只隔离视图（Namespace）与限制资源（Cgroups），秒级启动、镜像 MB 级。
- 虚拟机通过 Hypervisor 虚拟出完整硬件，每个 VM 装独立内核，隔离更彻底但重（GB 级镜像、分钟级启动）。
- Namespace 六大件：PID（进程号隔离）、NET（网络栈）、MNT（挂载点/文件系统视图）、UTS（主机名）、IPC（进程间通信）、USER（用户映射）。
- Cgroups：限制与统计进程组的 CPU、内存、磁盘 IO、网络带宽用量，容器超内存会被 OOMKill（exit 137）。
- 一句话总结：容器 = 一个被 Namespace 隔离了视图、被 Cgroups 限制了额度的特殊进程。

**详细解析**
对比表格（高频必背）：

| 对比项 | 容器 | 虚拟机 |
| --- | --- | --- |
| 隔离级别 | 进程级（共享内核） | 硬件级（独立内核） |
| 启动速度 | 秒级 | 分钟级 |
| 镜像体积 | MB 级 | GB 级 |
| 性能损耗 | 接近原生 | 有虚拟化开销 |
| 隔离安全性 | 弱于 VM（内核漏洞可逃逸） | 强 |
| 资源密度 | 一台宿主机可跑数十上百容器 | 较低 |
| 典型代表 | Docker、containerd | VMware、KVM |

Namespace 隔离"看得见什么"：
1. PID Namespace：容器内自己的 1 号进程，`ps` 看不到宿主机其他进程。
2. NET Namespace：独立网卡、IP、路由表、iptables，这是容器有独立 IP 的原因。
3. MNT Namespace：独立的挂载视图，配合 overlay 文件系统呈现镜像内容。
4. UTS：容器可有自己的主机名（即容器 ID）。

Cgroups 限制"能用多少"：
1. 以进程组为单位，通过 `/sys/fs/cgroup` 下的控制组文件配置限额，如 `cpu.max`（CPU 配额）、`memory.max`（内存上限）。
2. Docker 的 `--cpus=1`、`--memory=512m` 就是对 Cgroups 参数的封装；K8s 的 limits 同理。
3. 内存超限触发内核 OOM Killer 杀掉容器内进程，表现为容器退出码 137；CPU 超限不杀死，而是被节流（throttle），表现为接口变慢。

易错点：
1. 容器不是轻量虚拟机——本质是进程，"进入容器"（docker exec）只是新开一个加入同组 Namespace 的进程。
2. 容器内看到的 `/proc/meminfo`、CPU 核数在旧内核上可能是宿主机的值，这正是 Java 老版本 JVM 内存参数适配问题的根源（见 Q18）。

**高频追问**
- 追问1：docker exec 进入容器的原理？→ 新建进程时请求加入目标容器的 Namespace 集合（setns 系统调用），所以 exec 出来的 shell 与容器主进程同属一个隔离空间。
- 追问2：容器逃逸是什么？→ 容器与宿主机共享内核，内核漏洞或配置不当（如挂载 docker.sock、特权模式 --privileged）可让容器内进程越权访问宿主机资源，生产上要禁用特权模式并控制挂载。
- 追问3：为什么容器启动快？→ 不需要引导内核与硬件初始化，只是 fork 一个已配置好 Namespace/Cgroups 的进程并加载镜像文件系统。

### Q10｜Docker 镜像的分层机制与 UnionFS（overlay2）是如何工作的？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 镜像是**只读分层**结构：Dockerfile 每条产生文件变化的指令生成一层，层可缓存、可复用、可共享。
- 容器运行时在镜像顶层叠加一个**可写层**（容器层），所有写操作发生在这一层——"写时复制 CoW"。
- overlay2 驱动将三层联合挂载：lowerdir（镜像只读层）+ upperdir（容器可写层）+ workdir（工作目录），合并为统一的 merged 视图。
- 分层带来的价值：构建缓存加速、基于同一基础镜像的应用共享磁盘存储、镜像推送/拉取只传输变化层。
- 修改文件 = 从 lower 层复制到 upper 层再改（CoW）；删除文件 = 在 upper 层放"白名单删除标记"（whiteout），原文件并未真正删除。

**详细解析**
分层机制的完整链路：
1. **构建期**：每条 RUN/COPY 指令生成一层并记录元数据，Docker 以"父层 ID + 指令内容"为缓存键，命中缓存直接复用，这就是"把不常变化的指令写前面"能加速构建的原因。
2. **存储期**：`docker images` 里的镜像 ID 实际是最顶层 manifest 的校验值，层内容按 digest（sha256）寻址存储在 `/var/lib/docker/overlay2/`。
3. **运行期**：docker run 时 overlay2 把所有只读层 lowerdir 与容器专属 upperdir 联合挂载成 rootfs；容器删除时 upperdir 一并删除，镜像层不动。

分层复用的实际效果：10 个 Java 服务镜像共用同一个 `openjdk:8-jre` 基础层，磁盘上只存一份，pull 时基础层若已存在则秒下。

易错点与最佳实践关联：
1. 容器层写文件性能略低于 volume，大量 IO（数据库、日志）应挂载 volume 而不是写容器层。
2. 层内文件即使后层删除，仍存在于前层中——`RUN rm big.tar` 不会让镜像变小，必须在同一条 RUN 里完成"下载+解压+删除"。
3. `docker commit` 会把容器可写层固化为新镜像层，产生难以追溯的黑盒镜像，生产应一律用 Dockerfile 构建。

**高频追问**
- 追问1：为什么 Dockerfile 里合并多条 RUN 能减小镜像？→ 每条指令一层，前一层删除的文件在后层视图里不可见但物理仍在；`RUN apt update && apt install -y xxx && rm -rf /var/lib/apt/lists/*` 合并到一层后临时文件不会留在任何层里。
- 追问2：构建缓存什么时候失效？→ 缓存键包含指令内容与上下文文件校验，COPY 的源文件内容变化则该层及之后所有层失效；所以把 COPY 依赖清单（如 pom.xml）与 COPY 源码分开写可提升命中率。
- 追问3：容器写满磁盘会影响镜像层吗？→ 不会，容器层独立；但写满会影响整个宿主机（共享存储），所以要配置日志轮转与磁盘监控。

### Q11｜Dockerfile 常用指令有哪些？如何用多阶段构建产出最小镜像？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 常用指令：FROM（基础镜像）、WORKDIR（工作目录）、COPY（拷贝文件）、RUN（构建期执行命令）、EXPOSE（声明端口）、ENV（环境变量）、ARG（构建参数）、ENTRYPOINT/CMD（启动命令）、HEALTHCHECK（健康检查）。
- 多阶段构建：FROM ... AS builder 编译，第二个 FROM 为运行镜像，`COPY --from=builder` 只拷贝产物，编译工具链不进入最终镜像。
- 最小镜像三板斧：小体积基础镜像（alpine / slim / distroless）、多阶段构建剔除编译依赖、合并 RUN 并清理临时文件。
- 最佳实践：写 .dockerignore、固定基础镜像版本 tag、依赖层与代码层分离利用缓存、不装多余软件、单容器单进程。
- Java 典型收益：maven+jdk 构建镜像 1GB+，多阶段后仅 jre + jar 约 200MB 内。

**详细解析**
Java 应用标准多阶段 Dockerfile（背熟）：
```dockerfile
# 阶段一：构建
FROM maven:3.8-openjdk-8 AS builder
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline          # 先下依赖，独立成层以命中缓存
COPY src ./src
RUN mvn -B clean package -DskipTests

# 阶段二：运行
FROM openjdk:8-jre-alpine
WORKDIR /app
COPY --from=builder /build/target/app.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
```

最佳实践逐条解释：
1. **依赖层与代码层分离**：先 COPY pom.xml 单独执行依赖下载，源码变更时依赖层缓存仍命中，大型项目构建从十几分钟降到分钟级。
2. **固定版本 tag**：`FROM openjdk:8-jre-alpine` 而不是 `latest`，保证构建可重现；更严格用 digest 锁定。
3. **.dockerignore**：排除 .git、target、logs，减小构建上下文（上下文是发给 daemon 的，越大越慢）并避免敏感文件（.env、密钥）进入镜像。
4. **RUN 合并清理**：`RUN apk add --no-cache curl && rm -rf /var/cache/apk/*`。
5. **单容器单进程**：不装 supervisor 管多个进程，日志输出到 stdout/stderr 交给收集器。

各基础镜像取舍：

| 基础镜像 | 体积 | 适用 |
| --- | --- | --- |
| openjdk:8-jre-alpine | ~90MB | 追求最小化（注意 musl 与 glibc 的兼容差异） |
| eclipse-temurin:8-jre（slim） | ~180MB | 兼容性优先（glibc，最稳妥） |
| distroless java | ~200MB | 安全合规（无 shell、无包管理器，攻击面最小，无法 exec 调试） |

**高频追问**
- 追问1：EXPOSE 有什么实际作用？→ 仅是元数据声明（文档意义）与 docker run -P 随机映射的依据，不做实际端口开放；真正暴露端口靠 -p 映射或编排平台。
- 追问2：ARG 和 ENV 的区别？→ ARG 只在构建期有效（docker build --build-arg 传入），ENV 会持久化到镜像、运行期可通过 -e 覆盖。
- 追问3：构建很慢如何排查优化？→ 看 docker build 每层耗时定位失效层；确认 .dockerignore 生效；依赖下载走内网镜像源；BuildKit 的 --mount=type=cache 缓存 maven 目录。

### Q12｜COPY 与 ADD 的区别是什么？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- COPY：仅做"从构建上下文复制文件到镜像"，行为单一、可预期。
- ADD：在 COPY 基础上多两个隐式能力——支持 **URL 下载**、对本地 **tar 包自动解压**。
- 官方最佳实践：一律优先 COPY，只有"需要自动解压 tar 到镜像"时才用 ADD。
- URL 场景不推荐 ADD（不清理则残留文件在层中、无法校验完整性和缓存），应改为 RUN curl + 校验 + 删除的合并命令。
- 二者都支持 `--chown` 指定属主、多文件与目录复制（目录本身内容复制而非保留目录名）。

**详细解析**
能力对比表：

| 能力 | COPY | ADD |
| --- | --- | --- |
| 复制本地文件/目录 | ✓ | ✓ |
| URL 远程下载 | ✗ | ✓（无解压，权限 600，建议不用） |
| 本地 tar 自动解压 | ✗ | ✓（唯一推荐场景） |
| --chown/--chmod | ✓ | ✓ |
| 构建缓存校验 | ✓ | ✓ |

为什么强调用 COPY：
1. ADD 的隐式行为让 Dockerfile 可读性变差——看到 ADD 不知道文件是否会被解压，维护成本高。
2. ADD 下载 URL 的文件不会自动清理，`RUN rm` 也救不回（文件已落在前一层），镜像体积永久增大。

易错点：
1. 复制目录：`COPY target/ /app/` 复制的是目录**内容**到目标路径，不是保留 target 这个目录名。
2. 通配符仅匹配上下文内文件，`.dockerignore` 排除的文件 COPY 会失败或忽略。
3. COPY 的缓存按"源文件内容校验和"判断，文件内容没变则缓存命中——这也是依赖清单与源码分开 COPY 的原因。

**高频追问**
- 追问1：什么场景必须用 ADD？→ 下载的压缩包或本地 tar 需要自动解压进镜像时，如 `ADD rootfs.tar.xz /`，这是官方文档唯一明确推荐 ADD 的场景。
- 追问2：如何把宿主机构建好的 jar 拷进镜像而不进构建上下文？→ 不可以，COPY/ADD 只能访问构建上下文内的文件；要么把 jar 放进上下文（配 .dockerignore），要么用多阶段构建或 CI 中分步构建。
- 追问3：COPY 之后文件属主是 root，如何处理？→ 用 `COPY --chown=appuser:appgroup`，或运行时指定 `USER` 指令；注意 `--chown` 需要 USER 在其后生效才起作用（运行身份）。

### Q13｜CMD 与 ENTRYPOINT 的区别与配合方式是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- ENTRYPOINT 定义容器的**固定主命令**（可执行入口）；CMD 定义**默认参数**，或在不设 ENTRYPOINT 时作为默认命令。
- 两者同时存在时，docker run 后追加的参数会**追加给 ENTRYPOINT**，CMD 作为默认参数被替换。
- docker run 后带参数：覆盖 CMD；`docker run --entrypoint xxx` 或 Dockerfile 后写 ENTRYPOINT：覆盖 ENTRYPOINT。
- 推荐模式：`ENTRYPOINT ["java","-jar","app.jar"]` + `CMD ["--spring.profiles.active=prod"]`，默认生产配置、运行时可换参数。
- 都推荐 **exec 格式**（JSON 数组）：进程直接以 PID 1 运行、能正确接收 SIGTERM；shell 格式（ENTRYPOINT java -jar）会经 /bin/sh -c 包装，SIGTERM 发给 sh 导致优雅停机失效。

**详细解析**
组合行为矩阵（高频考点）：

| Dockerfile 写法 | docker run 补充参数 | 实际执行 |
| --- | --- | --- |
| 只有 CMD ["a","b"] | 无 | a b |
| 只有 CMD ["a","b"] | 有（x y） | x y（CMD 被整体覆盖） |
| 只有 ENTRYPOINT ["e"] | 有（x y） | e x y（追加） |
| ENTRYPOINT ["e"] + CMD ["a"] | 无 | e a |
| ENTRYPOINT ["e"] + CMD ["a"] | 有（x y） | e x y（CMD 被覆盖，ENTRYPOINT 保留） |
| shell 格式 ENTRYPOINT e | 有（x） | sh -c "e"，追加参数不生效 |

exec 与 shell 格式的深层区别：
1. exec 格式：`ENTRYPOINT ["java","-jar","app.jar"]` → java 是容器 PID 1，`kill -15` 直达 JVM，shutdown hook 执行，优雅停机 OK。
2. shell 格式：`ENTRYPOINT java -jar app.jar` → 实际运行 `sh -c "java -jar app.jar"`，PID 1 是 sh，java 是其子进程；sh 作为 PID 1 默认**不转发信号**，SIGTERM 到不了 JVM，等超时后 SIGKILL 强杀，请求丢失。
3. Java 场景的补救（历史代码）：shell 格式时用 `ENTRYPOINT ["sh","-c","exec java -jar app.jar"]`，exec 使 java 替换 sh 成为 PID 1。

易错点：
1. CMD 有多条只生效最后一条；ENTRYPOINT 同理。
2. CMD 与 ENTRYPOINT 都写 shell 格式时组合行为不可预期，统一用 exec 格式。
3. 需要"镜像即可执行 + 参数可变"选 ENTRYPOINT；需要"同一个镜像跑不同命令"（如工具镜像）只用 CMD。

**高频追问**
- 追问1：为什么 K8s 里 Java 容器优雅停机要关注这个点？→ K8s 删除 Pod 时先发 SIGTERM，ENTRYPOINT 用 exec 格式才能让 JVM 收到信号执行 shutdown hook，注销注册中心、处理完存量请求后再退出。
- 追问2：如何给固定 ENTRYPOINT 的镜像临时换命令调试？→ `docker run --entrypoint /bin/sh image -it`，或镜像多 stage 复用（调试镜像带 shell，生产用 distroless）。
- 追问3：CMD 与 ENV 传参如何配合？→ `ENTRYPOINT ["java","-jar","app.jar"]` + `CMD` 从 `${JAVA_OPTS}` 展开需 shell 格式，或直接用 exec + JVM 的 `JAVA_TOOL_OPTIONS` 环境变量，后者更干净。

### Q14｜镜像仓库与 tag 管理策略有哪些？latest 标签有什么坑？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 镜像命名规范：`registry域名/命名空间/仓库名:tag`，如 `harbor.example.com/project/user-service:1.4.2`；不写 registry 默认 Docker Hub。
- tag 本质是**指向镜像 digest（sha256）的可变指针**，同名 tag 可被重新 push 覆盖，digest 才是唯一不变标识（`repo@sha256:...`）。
- latest 坑点：不写 tag 默认拉 latest，它是"构建者最后 push 的那个"，版本漂移导致"本地能跑、线上版本不对"，生产禁用 latest 部署。
- 生产 tag 策略：语义化版本（1.4.2）+ 构建元数据（build 号、commit 短哈希、日期），如 `1.4.2-20261228-a1b2c3d`；一个镜像可打多 tag（版本+latest 仅用于开发环境）。
- 仓库选型：Docker Hub（公共）、Harbor（自建私有仓库，带权限/扫描/复制/审计）、云厂商 ACR/ECR。

**详细解析**
tag 管理的三层策略：
1. **开发环境**：branch 名或 latest，允许覆盖，追求最新。
2. **测试/预发**：版本号 + build 号，如 `1.4.2-rc.3`，保证测试与生产用同一 digest。
3. **生产**：严格语义化版本 + commit 哈希，不可覆盖（Harbor 可设置 tag immutable 规则）；部署清单里记录 digest，审计可追溯到具体构建。

Harbor 的生产级能力常被追问：
1. 镜像扫描（Trivy 集成，CVE 漏洞报告）。
2. tag 保留策略与 immutable（防覆盖）。
3. 跨机房主从复制（同步到生产机房仓库）。
4. RBAC 项目级权限（开发可 push、运维可 pull）。

易错点：
1. "每次构建都 push 同一个 tag 到生产仓库"导致无法回滚到明确版本——回滚时发现 tag 内容已变。
2. 私有仓库拉取失败需配置认证：Docker 用 `docker login`，K8s 用 imagePullSecrets（见 Q29）。
3. 镜像瘦身与 tag 无关，tag 只是指针；要小镜像需从 Dockerfile 层面做（Q11）。

**高频追问**
- 追问1：如何确认两个 tag 是不是同一镜像？→ 比较 digest：`docker inspect --format='{{index .RepoDigests 0}}' image` 或 registry API 返回的 manifest sha256，相同即同一镜像内容。
- 追问2：K8s 镜像拉取策略有哪三种？→ Always（每次都检查 registry）、IfNotPresent（本地有则不拉）、Never；tag 为 latest 时默认 Always，固定版本 tag 默认 IfNotPresent；生产推荐固定版本 + IfNotPresent。
- 追问3：镜像推送慢如何优化？→ 分层缓存（基础层放内网仓库）、镜像瘦身减小传输、Harbor P2P 分发（Dragonfly）应对大规模集群拉取风暴。

### Q15｜Docker 四种网络模式分别是什么？各自适用什么场景？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- bridge（默认）：容器接入 docker0 网桥，独立 NET Namespace，有独立 IP，通过 NAT/iptables 与外部通信。
- host：容器与宿主机**共享网络栈**，无 NAT 转发、性能最好，但端口直接占用宿主、隔离性差（容器内 netstat 看到宿主机全部连接）。
- none：只有 lo 回环接口，完全无网络，适用于离线任务、安全敏感任务。
- 自定义 bridge（`docker network create`）：支持**容器名 DNS 解析**互访、可隔离多组网络、可动态接入，多容器协作一律用它。
- 另有 container 模式（`--network=container:<id>`，与另一容器共享网络栈），K8s Pod 内多容器共享网络正是基于此思想。

**详细解析**
四种模式对比表：

| 模式 | 网络 IP | 端口映射 | 容器名互访 | 性能 | 适用场景 |
| --- | --- | --- | --- | --- | --- |
| bridge | 独立（172.17.0.0/16） | 需要 -p | 默认网络不支持，自定义网络支持 | 有 NAT 开销 | 单机常规部署 |
| host | 与宿主机相同 | 不需要（直接用宿主端口） | — | 最好、无转发 | 追求极限性能（如高吞吐代理） |
| none | 仅 lo | — | — | — | 离线批处理、安全任务 |
| 自定义 bridge | 独立、网段可规划 | 需要 -p | ✓ 内置 DNS | 有 NAT 开销 | 多服务编排（替代 --link） |

bridge 模式流量路径（出站与入站）：
1. 出站：容器 eth0 → veth pair → docker0 网桥 → iptables nat 表 MASQUERADE（SNAT 为宿主 IP）→ 外网。
2. 入站：宿主 8080 端口 → iptables DNAT → docker0 → 容器 8080；这就是 `docker run -p 8080:8080` 的实现。

自定义 bridge 与默认 bridge 的核心差异（面试高频细节）：
1. 自定义网络内置嵌入式 DNS（127.0.0.11），容器名可直接作主机名解析；默认 bridge 只能用 --link（已废弃）或 IP。
2. 自定义网络之间默认隔离（不同 network 的容器互不可达），可按业务分组。
3. 容器可同时接入多个自定义网络（跨组协作）。

易错点：
1. `-p 8080:8080` 绑定在 0.0.0.0 上公网可达，安全敏感端口应 `-p 127.0.0.1:8080:8080`。
2. host 模式容器里 Java 绑定 0.0.0.0 会直接占用宿主端口，多实例部署时端口冲突必须自行管理。
3. 容器之间 ping 不通先确认是否在同一自定义网络，默认 bridge 无 DNS 常被误判为"网络坏了"。

**高频追问**
- 追问1：K8s Pod 内容器如何通信？→ 同 Pod 容器共享同一个 NET Namespace（container 模式的思想），localhost 直接互访、共享端口空间；跨 Pod 由 CNI 插件（如 Flannel/Calico）实现。
- 追问2：为什么自定义 bridge 的 DNS 能解析容器名？→ Docker daemon 内嵌 DNS 服务器监听 127.0.0.11，按容器名/网络别名查询内置映射表；跨容器解析范围限同一自定义网络。
- 追问3：容器访问不到外网如何排查？→ 检查宿主 ip_forward 是否开启（net.ipv4.ip_forward=1）、iptables MASQUERADE 规则是否存在、DNS 配置（/etc/resolv.conf 是否被正确注入）。

### Q16｜Docker 数据卷有哪几种方式？如何做数据持久化？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 三种方式：**volume**（Docker 管理的命名/匿名卷，存于 /var/lib/docker/volumes）、**bind mount**（宿主目录直接挂载）、**tmpfs**（内存挂载，容器停止即消失）。
- volume 是生产首选：由 Docker 统一管理生命周期、可被 volume driver 扩展到分布式存储、与宿主路径解耦。
- 用法：`-v mysql-data:/var/lib/mysql`（命名 volume）、`-v /opt/conf:/app/conf`（bind mount）、`--mount` 语法更明确。
- 数据卷**独立于容器生命周期**：容器删除卷仍在（匿名卷仅被 docker rm -v 时删除），`docker volume rm` 才真正删除。
- 容器层 vs 持久层：镜像与容器层的数据随容器消失，需持久化的数据（DB、日志、上传文件）必须落卷。

**详细解析**
三种方式对比表：

| 方式 | 位置 | 谁管理 | 可移植性 | 典型场景 |
| --- | --- | --- | --- | --- |
| 命名 volume | /var/lib/docker/volumes/xxx | Docker | 高 | 数据库数据、共享数据 |
| 匿名 volume | 同上（随机名） | Docker | 低 | 镜像 VOLUME 声明的默认落点 |
| bind mount | 宿主任意路径 | 用户 | 低（依赖宿主路径） | 配置文件挂载、开发热更新 |
| tmpfs | 宿主内存 | Docker | — | 临时敏感数据、高性能临时 IO |

关键细节：
1. **挂载覆盖**：容器内已有内容被挂载卷覆盖（空命名卷首次挂载会把容器内已有文件复制进卷，bind mount 不会）。
2. **读写权限**：默认可读写，只读场景加 `:ro`（如配置目录 `-v /opt/conf:/app/conf:ro`）。
3. **备份迁移**：`docker run --rm -v mysql-data:/data -v $PWD:/backup alpine tar czf /backup/mysql.tar.gz -C /data .` 经典备份套路。
4. **与 K8s 的映射**：volume ≈ PersistentVolume 的雏形；bind mount ≈ hostPath；K8s 用 PV/PVC/StorageClass 把存储供给从 Pod 定义中解耦。

易错点：
1. bind mount 挂载宿主路径时若路径不存在，Docker 会自动创建目录（可能造成配置目录为空导致应用启动失败），脚本里应先确保存在。
2. 数据库容器"重启数据没了"的原因常是：用了匿名卷或根本没挂卷（数据写在容器层，docker rm 后消失）。
3. SELinux 环境下 bind mount 需加 `:z`/`:Z` 标签，否则权限拒绝。

**高频追问**
- 追问1：volume 和 bind mount 怎么选？→ 需要明确宿主路径、宿主直接管理（挂 NFS、配置热改）用 bind mount；其余持久化数据用命名 volume，可移植性与管理性更好。
- 追问2：如何查看某个卷被哪些容器使用？→ `docker ps -a --filter volume=mysql-data` 或 `docker volume inspect`（看 Labels 与 Mountpoint），删除卷前务必确认无引用。
- 追问3：两个 MySQL 容器挂同一个卷会怎样？→ 数据竞争与损坏风险，volume 本身不做并发控制；需要共享存储的分布式方案（分布式文件系统/对象存储）或应用层集群机制。

### Q17｜Docker Compose 如何做本地多服务编排？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- Compose 用一个 `docker-compose.yml`（或 compose.yaml）声明式定义多服务（services）、网络（networks）、卷（volumes），`docker compose up -d` 一键拉起整套本地环境。
- 默认行为：自动创建独立网络，服务间**用服务名作主机名互相访问**（内置 DNS），相当于自动建了自定义 bridge 网络。
- 核心字段：image/build、ports、volumes、environment、depends_on、restart、healthcheck、command。
- depends_on 只保证**启动顺序**；需要"等依赖真正就绪"要配置 `depends_on: condition: service_healthy` + 被依赖服务定义 healthcheck。
- 常用命令：`up -d`、`down`、`logs -f <svc>`、`ps`、`exec`、`build`、`restart`、`--scale`。

**详细解析**
典型全栈本地编排（背骨架）：
```yaml
services:
  app:
    build: .                          # 或 image: harbor.example.com/demo/app:1.0.0
    ports:
      - "8080:8080"
    environment:
      SPRING_DATASOURCE_URL: jdbc:mysql://mysql:3306/demo   # 服务名 mysql 即主机名
      SPRING_PROFILES_ACTIVE: dev
    depends_on:
      mysql:
        condition: service_healthy
    restart: unless-stopped
  mysql:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: root123
      MYSQL_DATABASE: demo
    volumes:
      - mysql-data:/var/lib/mysql     # 命名卷持久化
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-uroot", "-proot123"]
      interval: 10s
      timeout: 5s
      retries: 5
volumes:
  mysql-data:
```
工作原理与价值：
1. 所有服务加入 `<项目名>_default` 网络，服务名注册进内置 DNS，应用配置里直接写服务名替代 IP，本地/测试环境配置一致。
2. `up -d` 时按依赖关系排序启动（无 healthy 条件时仅按 depends_on 拓扑序）；`down` 反序停止并删除容器与默认网络（命名卷需 `-v` 才删）。
3. 定位：**本地开发与单机测试环境**的编排工具，不是生产方案——生产多机、自愈、调度由 K8s 承担。

易错点：
1. `restart: always` 与 Compose down 的语义冲突：down 会先停容器再删除，正常；但宿主机重启后 compose 项目会随 Docker 拉起。
2. 端口写 "8080" 只暴露给宿主随机端口，必须 "8080:8080" 显式映射。
3. 修改 yml 后需 `docker compose up -d` 重建对应容器才生效（只重启不重建不更新配置）。

**高频追问**
- 追问1：Compose 和 K8s 的定位区别？→ Compose 面向单机声明式拉起开发/测试环境；K8s 面向集群的生产编排（调度、自愈、扩缩容、滚动发布），企业生产一律 K8s。
- 追问2：如何让 app 容器等 MySQL 真正可连接？→ 两层：compose 的 service_healthy 条件 + 应用侧连接池重试/启动重试（spring.datasource 的连接重试），健康检查只解决"进程活着"，服务就绪要靠应用逻辑。
- 追问3：如何只重建某个服务？→ `docker compose up -d --build app`，只重建并替换 app，不影响其他服务。

### Q18｜Java 应用容器化时，JVM 内存参数为什么要适配容器？怎么做？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 老版本 JVM（8u131 之前）读取的是**宿主机总内存/CPU**而非容器配额，默认堆大小（物理内存 1/4）可能超过容器 limit，被内核 OOMKill（exit 137）。
- 正确做法一：容器感知——JDK 8u191+ / JDK 10+ 默认开启 `-XX:+UseContainerSupport`，自动读取 Cgroups 配额；JDK 8u131~8u190 需手动开启。
- 正确做法二：显式控制——`-XX:MaxRAMPercentage=75.0`（按容器内存百分比设堆上限）替代固定 `-Xmx`，留 25% 给元空间、线程栈、堆外、JIT 与 DirectBuffer。
- CPU 同理：容器 cpu limit 会被 JVM 感知为可用核数（影响 GC 并行线程数、ForkJoinPool），异常时可用 `-XX:ActiveProcessorCount` 显式指定。
- 建议堆上限 ≤ 容器内存的 75%，并预留；生产必须设置 `-XX:+ExitOnOutOfMemoryError` 让 OOM 快速失败由编排层重启。

**详细解析**
问题根源的完整链路：
1. Cgroups 只在 `cpu.max`/`memory.max` 等文件里记账，内核并不伪装 `/proc/meminfo`；老 JVM 的 Ergonomics 按 `/proc/meminfo`（宿主内存）计算默认 `-Xmx`。
2. 现象：宿主 64G、容器 limit 2G、JVM 默认堆 16G → 堆还没满，容器总内存（堆+元空间+线程栈+堆外）先触顶 → 内核 OOM Killer 杀进程 → 容器重启，日志里却"没有 OutOfMemoryError"，极难排查。
3. 判断是否被 OOMKill：`docker inspect <cid> --format '{{.State.OOMKilled}}'` 返回 true，退出码 137。

参数演进表：

| JDK 版本 | 行为 | 建议参数 |
| --- | --- | --- |
| < 8u131 | 完全不感知容器 | 手动 -Xmx（< 容器 limit 的 70%）+ -XX:ParallelGCThreads 手动指定 |
| 8u131~8u190 | 需手动开启感知 | -XX:+UnlockExperimentalVMOptions -XX:+UseCGroupMemoryLimitForHeap（已废弃的过渡方案） |
| ≥ 8u191 / 9 / 10+ | UseContainerSupport 默认开启 | -XX:MaxRAMPercentage=75.0 |

CPU 侧影响：
1. JVM 按"可见核数"初始化并行 GC 线程、JIT 编译线程、ForkJoinPool commonPool；宿主 64 核、容器 limit 4 核时，老 JVM 建 40+ 个 GC 线程，线程开销与上下文切换浪费严重。
2. JDK 10+ 的 `Runtime.availableProcessors()` 已按 Cgroups CPU 配额折算（quota/period 向上取整），必要时用 `-XX:ActiveProcessorCount=N` 锁定。

典型生产启动参数（容器环境）：
```
java -XX:MaxRAMPercentage=75.0 \
     -XX:InitialRAMPercentage=50.0 \
     -XX:+ExitOnOutOfMemoryError \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -jar app.jar
```

易错点：
1. 设了 `-Xmx` 等于 limit：堆外（DirectBuffer、glibc arena）、元空间、线程栈同样占容器内存，总占用超 limit 照样 OOMKill——"堆没满却挂了"。
2. 只改 JVM 不管容器：内存 limit 探针（Q27）与 JVM 百分比要联动设计，limit 提高时 JVM 自动跟随（这正是 RAMPercentage 的优势）。

**高频追问**
- 追问1：容器内存 limit 2G，堆应设多大？→ MaxRAMPercentage=75 即约 1.5G 堆，剩余 500M 给元空间+线程栈+堆外+JIT，G1 场景可略降堆占比。
- 追问2：退出码 137 和 143 分别代表什么？→ 137 = 128+9 被 SIGKILL（Cgroups OOMKill 或超优雅期强杀）；143 = 128+15 被 SIGTERM 正常终止，两者是排错时的第一线索。
- 追问3：glibc 的内存问题是什么？→ glibc 的 malloc arena 按核数创建（64 核 8 arena），高并发下堆外内存虚高；可用 MALLOC_ARENA_MAX=2 或换 musl（alpine）缓解，配合 NMT（NativeMemoryTracking）排查。

## 三、Kubernetes

### Q19｜K8s 集群架构与各组件职责是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 控制平面（Master）：**apiserver**（唯一入口，认证/鉴权/准入，各组件交互中枢）、**etcd**（集群唯一状态存储，Raft 强一致）、**scheduler**（为 Pod 选节点）、**controller-manager**（各类控制器维持期望状态）。
- 节点组件（Node）：**kubelet**（节点代理，管理 Pod 生命周期、调用容器运行时）、**kube-proxy**（实现 Service 流量规则，iptables/ipvs 模式）、容器运行时（containerd）。
- 交互模式：一切操作走 apiserver REST API；控制器执行"声明式 API + 控制循环"——比对期望状态与实际状态、不断向期望收敛。
- 插件生态接口：CRI（容器运行时）、CNI（网络插件，Flannel/Calico）、CSI（存储插件）。
- 高可用：控制平面多副本（apiserver 无状态多实例 + etcd 3/5 节点奇数 quorum），节点故障由控制器自愈。

**详细解析**
组件协作的完整工作流（以 `kubectl create deployment` 为例，背熟链条）：
1. kubectl 向 **apiserver** 发起请求，经认证（证书/Token）→ 鉴权（RBAC）→ 准入控制（Admission Webhook）三层检查。
2. apiserver 校验后将期望状态写入 **etcd**（唯一持久化组件，其余组件不落盘）。
3. Deployment 控制器（controller-manager）watch 到新 Deployment，创建 ReplicaSet；ReplicaSet 控制器再创建 Pod 对象（此时无节点）。
4. **scheduler** watch 到未调度的 Pod，经过滤（资源、亲和性、污点）与打分选出节点，把节点名写入 Pod spec。
5. 目标节点的 **kubelet** watch 到"分给自己的 Pod"，调用 CRI（containerd）拉镜像、创建容器，上报状态。
6. **kube-proxy** watch 到 Service/Pod 变化，在节点上生成 iptables/ipvs 规则，实现虚拟 IP 转发。

核心设计思想（面试加分点）：
1. **声明式 API**：用户描述"要什么"（期望状态），系统持续执行"怎么达成"（控制循环 reconcile），而非命令式指令。
2. **level-triggered**：组件间通过 watch 机制感知状态变化，基于状态而非事件驱动，事件丢失也能通过全量比对收敛。
3. **apiserver 是唯一中枢**：scheduler、kubelet 之间不直接通信，全部通过 apiserver（写 etcd）交换状态，保证单一致据源。

易错点：
1. etcd 是"唯一持久存储"，集群里几乎所有对象（Pod、Secret、ConfigMap）都在 etcd，所以 etcd 磁盘性能与备份（etcdctl snapshot save）极其重要。
2. kube-proxy 不是"代理服务进程转发流量"——iptables 模式下它只写规则，流量转发由内核 netfilter 完成；ipvs 模式基于内核 LVS。
3. scheduler 只负责"选节点"，不负责启动容器；启动是 kubelet 的职责。

**高频追问**
- 追问1：etcd 为什么建议奇数节点？→ Raft 协议按多数派（quorum）提交，3 节点容忍 1 故障、5 节点容忍 2 故障，偶数节点不增加容错能力反而增加写确认成本。
- 追问2：apiserver 挂了集群会怎样？→ 无法创建/更新/查询新对象（kubectl 失败），但已运行 Pod 不受影响（kubelet 按最后已知状态继续管理容器），控制面故障≠业务全停。
- 追问3：controller-manager 里有哪些典型控制器？→ Deployment、ReplicaSet、Node（节点健康）、Job、EndpointSlice 等数十个控制器，各自独立控制循环。

### Q20｜Pod 是什么？Pod 的生命周期是怎样的？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- Pod 是 K8s **最小调度与部署单元**：一个或多个容器的组合，容器间共享网络（同一 NET Namespace、localhost 互访）、存储（volume）与 IP。
- 生命周期主状态：Pending（已创建未跑，调度中/拉镜像中）→ Running（至少一个容器运行中）→ Succeeded / Failed（所有容器终止，成功/失败）。
- 启动流程：调度到节点 → kubelet 创建 Pod 沙箱 → **Init 容器**顺序执行 → 主容器启动（postStart 钩子）→ 探针周期检查 → 运行。
- 删除流程：标记 Terminating → 并行执行"Endpoint 摘除流量"与"preStop 钩子"→ 发 **SIGTERM** → 等待 terminationGracePeriodSeconds（默认 30s）→ 超时发 SIGKILL。
- 重启策略 restartPolicy：Always（默认，Deployment 必须）、OnFailure、Never，作用于 Pod 内容器而非 Pod 本身。

**详细解析**
Pod 的生命周期阶段展开：
1. **调度阶段**：Pending 表示 apiserver 已创建 Pod 对象但尚未在节点运行，原因无非"调不了度"（资源不足/不满足亲和性）或"拉不了镜像"。
2. **Init 容器**：主容器启动前按定义顺序**串行**执行，全部成功才继续；用于等待依赖（如 DB 就绪）、初始化配置、改权限等"阻塞式前置任务"，失败则按 restartPolicy 重试。
3. **运行与钩子**：postStart 在容器启动后异步执行（不保证在入口命令前完成，别用它做依赖前置）；生命周期中 probe 持续运行，决定重启与摘流。
4. **优雅终止（高频细节）**：
   - 删除请求到达 apiserver，Pod 进入 Terminating，同时从 Service 的 Endpoints 摘除（客户端不再收到新流量）；
   - kubelet 执行 preStop 钩子（如 `sleep 5` 给负载均衡留收敛时间）；
   - 向容器主进程发 SIGTERM；JVM 执行 shutdown hook（注销注册中心、处理存量请求）；
   - 超过 terminationGracePeriodSeconds 强制 SIGKILL。
   - 为什么要 preStop + sleep：Endpoints 摘除有传播延迟（kube-proxy 规则、客户端缓存），立即 SIGTERM 会导致"摘流未生效流量已停"，产生少量 502。
5. **重启语义**：容器退出/探针失败触发"容器重建"，Pod 对象本身不重建（UID 不变、IP 可能变化）；Pod 被删除重建则 UID 变化，这就是为什么服务发现不依赖 Pod IP。

状态速查表：

| 状态 | 含义 | 常见原因 |
| --- | --- | --- |
| Pending | 未运行 | 资源不足、镜像拉取中、调度约束不满足 |
| Running | 至少一个容器运行中 | 正常；需看内部容器是否 Ready |
| Terminating | 终止中 | 正在执行优雅删除流程 |
| CrashLoopBackOff | 反复崩溃退避重启 | 应用启动失败（详见 Q29） |

**高频追问**
- 追问1：Pod 为什么不直接调度容器？→ 让"一组强耦合容器"成为原子调度单位：共享网络/存储、同生共死、整体调度到同一节点，多容器协作（sidecar）才有承载结构。
- 追问2：terminationGracePeriodSeconds 怎么定？→ 不小于"JVM 完成收尾所需最长时间"（注册中心注销+存量请求处理），Java 服务经验 30~60s；配合 preStop sleep 3~5s 让摘流先生效。
- 追问3：静态 Pod 是什么？→ 不经过 apiserver 调度、由 kubelet 直接根据本地清单（/etc/kubernetes/manifests）管理的 Pod，控制平面组件（apiserver 自托管部署时）常以静态 Pod 运行，删除清单即删除。

### Q21｜Pod 与容器的关系是什么？sidecar 模式的应用场景有哪些？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 一个 Pod = 一个"逻辑主机"：内部容器共享 NET/IPC/UTS Namespace 与 volume，但 **PID 不共享**（各容器有独立进程空间，K8s 1.29+ 起可选共享）。
- 同 Pod 容器：localhost 直接互访、**共享端口空间**（不能同时绑同一端口）、可通过共享 volume 交换文件。
- sidecar 模式：在业务容器旁挂辅助容器，同生命周期、零成本共享网络与存储，扩展业务容器的职责而不侵入主容器。
- 典型场景：日志收集（业务写 stdout，sidecar 读共享卷收集）、代理网格（Istio 注入 envoy sidecar 拦截所有进出流量）、配置热加载、指标导出（如云产品 exporter）。
- K8s 1.29+ 引入原生 sidecar 容器（initContainer 的 restartPolicy: Always），解决 sidecar 生命周期与主容器严格同步的老问题。

**详细解析**
Pod 内容器关系细节：
1. 网络：共享一个 NET Namespace，Pod 有一个 IP，所有容器共用；容器内 `netstat` 能看到彼此的连接。
2. 存储：各容器独立 rootfs，但可挂同一 volume 实现文件共享（如 emptyDir 在容器间传数据）。
3. 进程：默认不共享 PID Namespace，容器 A 看不到容器 B 的进程；这保证隔离但也带来"sidecar 无法直接重启主容器"的限制。

sidecar 场景展开：
1. **日志收集**：业务容器把日志写共享 emptyDir 卷（或 stdout 由节点级 DaemonSet 收集）；sidecar（如 Filebeat）watch 该卷转发到 ES。优势：收集逻辑与业务镜像解耦，业务无需装任何采集组件。
2. **Service Mesh**：Istio 向 Pod 注入 envoy sidecar，通过 iptables 把入站/出站流量劫持到 envoy，实现 mTLS 加密、流量切分、熔断限流——业务代码零改造获得治理能力。
3. **认证代理**：如云厂商凭证代理 sidecar，业务容器走 localhost 拿临时凭证，避免敏感信息进业务镜像。

生命周期问题（老版本经典坑）：K8s 1.28 及之前 sidecar 只是普通容器，Deployment 滚动更新或 Job 结束时"先删主容器、sidecar 还在（或反之）"导致卡住或日志丢失；1.29 原生 sidecar（InitContainer + restartPolicy: Always）保证：sidecar 先于主容器启动、主容器结束后 sidecar 才终止，且 sidecar 崩溃独立重启。

**高频追问**
- 追问1：同一 Pod 内两个容器能绑定同一个端口吗？→ 不能，共享 NET Namespace 即共享端口空间，先绑定者成功、后者报 Address already in use。
- 追问2：sidecar 与 DaemonSet 日志收集怎么选？→ stdout/stderr 统一由节点级 DaemonSet 收集（资源省、一套配置）；无法输出 stdout 的文件日志或需要按应用定制时用 sidecar。
- 追问3：Init 容器与 sidecar 的区别？→ Init 容器串行跑完就退出（一次性前置）；sidecar 与主容器并行、同生命周期持续运行；原生 sidecar 本质是"常驻型 Init 容器"。

### Q22｜Deployment 与 ReplicaSet 的关系是什么？滚动更新是如何进行的？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 层级链：**Deployment → ReplicaSet → Pod**；Deployment 声明期望副本与更新策略，ReplicaSet 负责维持"同模板 Pod 的副本数"，Pod 是运行实体。
- 滚动更新原理：模板变化时 Deployment 创建**新 ReplicaSet**，按策略逐步扩新 RS、缩旧 RS，直到新 RS 达到期望副本、旧 RS 缩为 0；旧的 RS 保留（副本 0）供回滚。
- 关键参数：`maxSurge`（更新中允许超出期望副本数的新增 Pod 数，默认 25%）、`maxUnavailable`（允许不可用 Pod 上限，默认 25%），两者控制更新速度与可用性平衡。
- 回滚：`kubectl rollout undo deployment/xxx` 回到上一版本（上一个 RS 扩回来）；`--to-revision=N` 指定历史版本；`history` 查看版本列表。
- 副本数调整：扩缩容改 Deployment 的 replicas（新 RS 上生效）；`kubectl scale` 是临时手段，正规做法改 manifest 走 GitOps。

**详细解析**
滚动更新的时间线（设 replicas=4，maxSurge=25%、maxUnavailable=25%，即 surge≈1、unavail≈1）：
1. 修改 Pod 模板（如镜像 tag）→ Deployment 创建 RS-v2（新版本）。
2. RS-v2 扩到 1 个 Pod（总量 5，未超 surge）；新 Pod Ready 后旧 RS 缩 1 个（总量回到 4）。
3. 循环"扩新 1 → 新 Ready → 缩旧 1"，期间可用 Pod 始终 ≥ 3（满足 maxUnavailable）。
4. 全部完成后 RS-v2 保持 4 副本，RS-v1 保留 0 副本作为回滚快照。

与"Ready"判定强相关的是 readinessProbe（Q27）：新 Pod 只有 readiness 通过才计入"可用"，才允许缩旧 Pod——探针配置直接影响发布节奏与线上可用性，这就是"发布卡住多半是探针问题"的原因。

策略对比：

| 策略 | 行为 | 适用 |
| --- | --- | --- |
| RollingUpdate（默认） | 分批替换，服务不中断 | 绝大多数无状态服务 |
| Recreate | 先杀全部旧 Pod 再建新 | 不允许新旧版本共存的数据类应用（会有停机窗口） |

maxSurge/maxUnavailable 的取值语义：可为**绝对数（1）或百分比（25%）**；百分比基于 replicas 计算后四舍五入（surge 向上、unavailable 向下）。想要"更快的发布"调大两者，想要"更稳"调小（如 maxUnavailable=0，保证任何时刻可用数不降）。

易错点：
1. 修改 Deployment 但 Pod 没更新：多半是模板内容没变化（如改了 replicas 不触发新 RS），或 rollout 卡住未观察。
2. 回滚只回滚 Pod 模板：ConfigMap/Secret 的变更不会自动回滚，需一并处理（这也是推荐 ConfigMap 内容版本化或哈希命名的原因）。
3. 历史版本数受 `revisionHistoryLimit`（默认 10）限制，更早的 RS 会被清理，无法无限回滚。

**高频追问**
- 追问1：StatefulSet 与 Deployment 的区别？→ StatefulSet 提供稳定网络标识（pod-0/1/2 有序编号与固定 DNS）、按序部署与扩缩（可 parallel）、持久存储跟随（每副本独立 PVC），适用于数据库/消息队列等有状态服务；Deployment 面向无状态。
- 追问2：maxUnavailable=0 时发布会不会卡住？→ 不会卡住但变慢：每次必须等新 Pod Ready 才能缩旧的，发布时间 = Pod 启动时间 × 副本数；同时必须配 maxSurge>0，否则无法启动任何新 Pod。
- 追问3：Deployment 的 replicas 与 HPA 什么关系？→ HPA（水平自动扩缩容）按指标自动改 replicas 字段；手动 kubectl scale 与 HPA 同时操作同一 Deployment 会互相覆盖，启用 HPA 后不要再手动改副本数。

### Q23｜Service 有哪四种类型？各自的流量路径是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- **ClusterIP**（默认）：分配集群内虚拟 IP，通过 DNS 名 `svc.namespace.svc.cluster.local` 访问，仅集群内部可达。
- **NodePort**：在每个节点上开端口（默认范围 30000-32767），`节点IP:NodePort` 可从集群外访问，底层仍依赖 ClusterIP。
- **LoadBalancer**：在 NodePort 基础上向云厂商申请外部负载均衡器（公网 VIP），流量经 LB → 节点 → Pod，是云上对外服务标准方式。
- **ExternalName**：无代理与转发，仅在集群 DNS 中插入 CNAME 记录，把服务名映射到外部域名（如外部 MySQL 域名），便于配置统一。
- 流量实现：kube-proxy watch Service/EndpointSlice，在每个节点生成 iptables/ipvs 规则；ClusterIP 是 iptables 里的规则集，不是"一台机器"。

**详细解析**
四种类型对比表：

| 类型 | 外部可达 | 有无虚拟 IP | 依赖 | 典型用途 |
| --- | --- | --- | --- | --- |
| ClusterIP | 否 | 有 | — | 服务间内部调用 |
| NodePort | 是（节点 IP:端口） | 有 | ClusterIP | 简单外部暴露、自建环境 |
| LoadBalancer | 是（云 LB VIP） | 有 | NodePort + 云厂商 | 云上生产对外入口 |
| ExternalName | （解析到外部） | 无 | CoreDNS | 引用外部服务统一命名 |

ClusterIP 的完整流量路径（背熟）：
1. 客户端 Pod 访问 `user-service` → CoreDNS 解析出 ClusterIP（虚拟，不绑定任何网卡）。
2. 目标 IP 进入内核路由，命中 kube-proxy 预先写好的规则。
3. iptables 模式：规则按 EndpointSlice 列表做**随机 DNAT** 到某个真实 Pod IP（客户端直连 Pod，无中间转发层）。
4. ipvs 模式：ClusterIP 挂为 ipvs 虚拟服务，按调度算法（rr/lc/sh 等）转发，大规模规则下性能与一致性更好。

关键机制：
1. **EndpointSlice**：Service 后面真正承接流量的是就绪的 Pod IP 列表（readiness 决定是否进入列表），Pod 漂移时 EndpointSlice 自动更新，ClusterIP 恒定——这就是"用 Service 名不用 Pod IP"的根本原因。
2. **负载均衡层级**：iptables 模式只有随机选择；ipvs 支持真实 LB 算法；应用层还有客户端负载均衡（如 Spring Cloud Ribbon）可选。
3. **sessionAffinity**：默认 None（随机），可设 ClientIP 按来源 IP 粘滞；基于 Cookie 的会话保持需应用层/Ingress 实现。

易错点：
1. NodePort 范围外端口会直接被拒绝；NodePort 暴露所有节点 IP，生产环境节点应不对公网开放，外部入口交给 LoadBalancer/Ingress。
2. Service 的 selector 匹配不到任何 Pod 时 EndpointSlice 为空，访问报 connection refused（iptables 规则存在但无目标）。

**高频追问**
- 追问1：ClusterIP 能 ping 通吗？→ 不一定：iptables 模式 ClusterIP 无真实网卡，ICMP 不在 DNAT 规则内，通常 ping 不通；ipvs 模式某些内核参数下可以；验证连通性用 `curl svc:port` 或 `kubectl exec` + `getent hosts`。
- 追问2：无 selector 的 Service 有什么用？→ 手动管理 EndpointSlice 指向集群外真实 IP（如外部 Redis/IDC 服务），让集群内用统一的 Service 名访问外部服务。
- 追问3：headless Service（clusterIP: None）是什么？→ 不分配虚拟 IP，DNS 解析直接返回**所有 Pod IP 列表**（或逐 Pod DNS 记录），客户端自选节点；StatefulSet 稳定域名与某些客户端负载均衡场景使用。

### Q24｜Service 和 Ingress 的区别是什么？Ingress 如何工作？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- Service 工作在 **L4（TCP/UDP）**：解决"一组 Pod 的稳定访问地址"；Ingress 工作在 **L7（HTTP/HTTPS）**：按**域名与路径**把外部 HTTP 流量路由到集群内 Service。
- Ingress 是规则对象（声明"哪个 host 的哪个 path 转发到哪个 Service"），**自身不处理流量**，必须由 **Ingress Controller**（nginx-ingress、Traefik、云 LB 型）实际执行。
- 一个对外服务不再需要每服务一个 LoadBalancer：入口用一个 Ingress Controller（LoadBalancer/NodePort 承载），后面用 Ingress 规则聚合多域名多路径，节省公网 IP 与云 LB 费用。
- Ingress 能力：TLS 终止（挂 Secret 证书）、路径/域名路由、灰度注解（nginx 按权重/_Header 切流）、限流重写等（依赖 Controller 支持的 annotation）。
- 关系总结：Ingress Controller 接外部流量 → 按 Ingress 规则匹配 host/path → 转发到 Service → 经 kube-proxy 规则到 Pod。

**详细解析**
分层流量路径（外部用户访问 `https://shop.example.com/api/order`）：
1. 云 LB（或 NodePort）把流量送到 Ingress Controller 的 Pod。
2. Controller 依据 Ingress 规则匹配 host=shop.example.com、path=/api → 转发到 order-service:8080。
3. Service（ClusterIP）经 kube-proxy 规则 DNAT 到某个 order Pod。
4. 返回路径相反；TLS 在 Controller 处终止，集群内可为 HTTP（或继续 mTLS）。

对比表格：

| 对比项 | Service | Ingress |
| --- | --- | --- |
| 层级 | L4 传输层 | L7 应用层 |
| 解决问题 | Pod 组的稳定 VIP + 负载均衡 | HTTP 路由聚合：域名/路径分流、TLS |
| 实施者 | kube-proxy（iptables/ipvs） | Ingress Controller（nginx/traefik 等） |
| 外部暴露 | NodePort/LB 端口级 | 统一入口 80/443，规则级 |
| 成本 | 每服务一个 LB 很贵 | 一个入口承载全部 HTTP 服务 |

典型 Ingress 示例：
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop-ingress
  annotations:
    nginx.ingress.kubernetes.io/canary: "true"        # 金丝雀规则
    nginx.ingress.kubernetes.io/canary-weight: "10"   # 10% 流量到新版本 Service
spec:
  ingressClassName: nginx
  tls:
    - hosts: [shop.example.com]
      secretName: shop-tls                            # TLS 证书存 Secret
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api/order
            pathType: Prefix
            backend:
              service:
                name: order-service
                port:
                  number: 8080
```

关键机制：
1. **Ingress Controller 的部署**：常以 DaemonSet+hostNetwork 或 Deployment+LoadBalancer 暴露；Controller watch 全集群 Ingress 对象并实时 reload（nginx-ingress 生成 nginx.conf）。
2. **灰度发布的注解实现**：nginx-ingress 的 canary Ingress（同一 host 下建一个带 canary 注解的 Ingress 指向新版 Service），按 weight/header/cookie 切流，是 K8s 里做金丝雀的轻量方案。
3. **HTTP 层之外的七层需求**：网关类功能（认证、限流、API 聚合）可上 API Gateway（如 APISIX/Kong），Ingress 专注路由与 TLS。

易错点：
1. Ingress 对象建好但没装 Ingress Controller → 无 ADDRESS、外部不通，这是新手最常见故障。
2. TCP/UDP 服务（如 MySQL、gRPC 原始流）不能走 Ingress 的 http 路由，要么 Service LB 直接暴露，要么用 Controller 的 TCP 配置（nginx-ingress 的 tcp-services ConfigMap）。

**高频追问**
- 追问1：没有 Ingress Controller 时怎么办？→ 每个服务独立 LoadBalancer/NodePort，或自建入口（如 HAProxy 指向 NodePort），本质都是"外部入口 + 内部 Service"的组合，Ingress 只是把这套模式标准化。
- 追问2：Ingress 与 API 网关的关系？→ 职责重叠但有分工：Ingress 偏基础设施路由（域名/路径/TLS），API 网关偏业务流量治理（鉴权、限流、熔断、聚合、版本管理）；中小系统 Ingress+注解够用，复杂 API 治理上网关。
- 追问3：多个 Ingress 规则冲突（同一 host/path）怎么办？→ 按 annotation 精确度与优先级合并，nginx-ingress 有明确的规则合并顺序；灰度 canary Ingress 与主 Ingress 同 host 并存是特例，由 canary 注解分流。

### Q25｜kubectl 常用命令与排错套路有哪些？　`难度 ★★☆☆☆`　`频率 中频`

**答案速记**
- 资源操作：`kubectl get pods -o wide`（IP/节点）、`describe pod xxx`（事件排错第一入口）、`apply -f`（声明式提交）、`delete`、`edit`。
- 进入与日志：`logs -f pod [-c 容器]`（多容器必须指定 -c）、`exec -it pod -- sh`（进入容器）、`cp`（与容器拷贝文件）、`port-forward 8080:80`（本地调试端口）。
- 发布相关：`rollout status/undo/history/restart`（重启=重建模板）、`set image`、`scale`。
- 排查三板斧顺序：`get` 看状态 → `describe` 看事件（Events 字段直接给出失败原因）→ `logs` 看应用输出；节点级问题加 `-o yaml` 看全量 spec。
- 输出与批量：`-o yaml/json`、`-l app=xxx` 标签筛选、`--all-namespaces`、`top pod/node`（需 metrics-server）、`explain pod.spec`（查字段文档）。

**详细解析**
按排查场景组织命令（面试按场景答更出彩）：

| 场景 | 命令链 |
| --- | --- |
| Pod 起不来 | `get pod`（看状态）→ `describe pod`（看 Events：调度失败/拉镜像失败/探针失败）→ `logs --previous`（看上一次崩溃输出） |
| 服务不通 | `get endpoints <svc>`（后端列表是否为空）→ `exec` 进 pod `curl svc:port` → `get svc` 看端口/selector |
| 发布状态 | `rollout status deploy` → `rollout history deploy` → `rollout undo deploy` |
| 资源用量 | `top pod` / `top node` → 对照 requests/limits 判断是否触顶 |
| 快速调试 | `run tmp --rm -it --image=busybox -- sh`（临时容器进集群内测试网络/DNS） |
| 配置确认 | `get cm/secret -o yaml` → `describe pod` 看挂载与环境变量是否生效 |

describe 的 Events 是"自带答案"的部分，典型事件样例：
1. `FailedScheduling: Insufficient cpu` → 资源不足（Q29）。
2. `Failed to pull image ...: not found / unauthorized` → 镜像名/凭据问题（Q29）。
3. `Readiness probe failed: HTTP 500` → 探针路径/应用依赖问题。
4. `Back-off restarting failed container` → CrashLoopBackOff 的表现事件。

易错点：
1. Pod 内多容器时 `logs`/`exec` 不加 `-c` 会报错（容器不唯一），先 `get pod -o jsonpath='{.spec.containers[*].name}'` 查容器名。
2. `kubectl apply` 与 `edit` 混用：手工 edit 的修改会被下次 apply 覆盖，声明式原则是"改文件、再 apply"。
3. `get pods` 默认只看当前 namespace，跨环境排查记得 `-A` 或 `-n`；403 多为 RBAC 权限问题。

**高频追问**
- 追问1：如何查看 Pod 里上一次崩溃的日志？→ `kubectl logs pod --previous`，容器重启前的最后输出，CrashLoopBackOff 定位的关键命令。
- 追问2：`apply` 与 `create` 的区别？→ create 是命令式创建（已存在则报错），apply 是声明式（存在则合并补丁），CI/CD 与 GitOps 场景一律 apply。
- 追问3：如何不经 Service 从本地调试集群服务？→ `kubectl port-forward svc/order-svc 8080:8080` 建本地隧道；跨集群/内网调试可用 `kubectl proxy` 访问 apiserver 或临时 NodePort。

### Q26｜ConfigMap 与 Secret 的用途和使用方式有什么区别？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- ConfigMap 存**非敏感配置**（application.yml、环境变量、命令行参数）；Secret 存**敏感数据**（密码、Token、证书），值以 **base64 编码**存储（是编码不是加密，安全性依赖 etcd 加密与 RBAC）。
- 三种消费方式：**环境变量注入**（env/envFrom）、**文件挂载**（volume 挂载到容器路径）、**kubectl 命令行参数**（少用）。
- 更新生效差异：volume 挂载的 ConfigMap 会**自动同步**（kubelet 周期刷新，约 1 分钟，子路径 subPath 除外）；**环境变量方式注入后不会更新**，需重启 Pod。
- Secret 常用类型：Opaque（通用键值）、kubernetes.io/dockerconfigjson（镜像仓库凭据，配 imagePullSecrets）、kubernetes.io/tls（Ingress/Ingress Controller 证书）。
- 生产安全：开启 etcd 加密（EncryptionConfiguration）+ RBAC 限制读取 + 外部密钥管理（Vault/云 KMS）做注入。

**详细解析**
创建与使用示例：
```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  application.yml: |
    server:
      port: 8080
  LOG_LEVEL: "info"
---
apiVersion: v1
kind: Secret
metadata:
  name: app-secret
type: Opaque
stringData:            # 明文写入，apiserver 自动 base64（data 字段需自行 base64）
  DB_PASSWORD: "s3cret"
```
消费方式对比：

| 方式 | 写法 | 更新生效 | 适用 |
| --- | --- | --- | --- |
| 环境变量（单个） | `env: [{name: LOG_LEVEL, valueFrom: configMapKeyRef}]` | 不自动更新 | 少量开关参数 |
| 环境变量（整批） | `envFrom: [configMapRef/secretRef]` | 不自动更新 | 一组同源变量 |
| 文件挂载 | volume: configMap/secret 挂到路径 | 自动同步（~1min） | 完整配置文件、证书 |

关键机制与易错点：
1. **base64 ≠ 加密**：`echo c2VjcmV0 | base64 -d` 即可还原；Secret 的安全边界来自 RBAC（谁能 get secret）、etcd 落盘加密、审计日志。
2. **subPath 陷阱**：`subPath` 挂载单个文件不会自动更新，且默认文件权限与属主问题多，能用整目录挂载就不用 subPath。
3. **Spring 的热更新局限**：volume 内配置虽会同步，但 Spring Boot 默认启动时读取一次，运行期感知需配合 @RefreshScope/重载机制，多数团队仍选择"改配置 → 滚动重启 Pod"。
4. 大小限制：单对象约 1MB（etcd 默认上限），配置文件过大应拆分或走外部配置中心（Nacos/Apollo）。

**高频追问**
- 追问1：Secret 比明文 ConfigMap 安全在哪？→ 传输与展示层面脱敏（kubectl get secrets 不直接显示明文、日志不易泄漏）、便于对接加密与权限策略；但根上仍需 etcd 加密与 RBAC，否则只是"伪安全"。
- 追问2：如何挂载镜像仓库凭据？→ `kubectl create secret docker-registry regcred --docker-server=... --docker-username=...`，Pod spec 里 `imagePullSecrets: [{name: regcred}]`，拉私有仓库镜像时 kubelet 用其认证。
- 追问3：ConfigMap 更新后 Pod 如何最快感知？→ 方式一：改 ConfigMap 后 `kubectl rollout restart deploy` 触发滚动重建；方式二：应用内 watch 文件/定时刷新；方式三：Reloader 工具监听 ConfigMap 变更自动重启。

### Q27｜三种探针（liveness/readiness/startup）的作用与配置陷阱是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- **livenessProbe**（存活）：失败则**重启容器**，用于清除死锁/假死状态；只应检查"进程还活着的最基本条件"，严禁依赖外部服务。
- **readinessProbe**（就绪）：失败则**从 Service Endpoints 摘除**（不重启），流量不进入；用于"依赖没就绪/加载中不接流量"，是滚动更新与发布节奏的关键。
- **startupProbe**（启动）：应用启动期专用，成功之前 liveness/readiness 都**不生效**；专治"启动慢被 liveness 误杀"，成功后其余探针接管。
- 探针方式：httpGet（状态码 2xx/3xx）、tcpSocket（端口可连）、exec（命令退出码 0）、grpc。
- 关键参数：initialDelaySeconds、periodSeconds（间隔）、timeoutSeconds、failureThreshold、successThreshold。
- 陷阱清单：探针路径过重（查 DB）导致雪崩重启、readiness 依赖外部服务造成级联摘流、liveness 太敏感启动期误杀、超时太短 GC 停顿触发重启。

**详细解析**
三者职责矩阵：

| 探针 | 失败动作 | 检查对象 | 典型用途 |
| --- | --- | --- | --- |
| liveness | 重启容器 | 容器进程本身 | 死锁、线程池耗尽、假死自愈 |
| readiness | 摘除流量（Endpoints 移除） | 能否正常服务 | 依赖初始化、限流降级时主动摘流 |
| startup | （存活期内屏蔽其他探针） | 启动是否完成 | 慢启动应用（大堆 JVM、缓存预热） |

配置示例（Java 服务标准模板）：
```yaml
livenessProbe:
  httpGet:
    path: /actuator/health/liveness
    port: 8080
  periodSeconds: 10
  timeoutSeconds: 2
  failureThreshold: 3
readinessProbe:
  httpGet:
    path: /actuator/health/readiness
    port: 8080
  periodSeconds: 5
  timeoutSeconds: 2
  failureThreshold: 3
startupProbe:
  httpGet:
    path: /actuator/health/liveness
    port: 8080
  periodSeconds: 5
  failureThreshold: 30        # 最多容忍 150s 启动时间
```

配置陷阱逐条展开：
1. **liveness 探针依赖 DB/Redis**：下游抖动 → 全体实例探针失败 → 被集体重启 → 重启风暴 + 服务雪崩。原则：liveness 只查本地进程状态；下游健康交给 readiness（失败摘流，还能自动恢复）。
2. **readiness 太严格**：把"缓存预热完成"等重条件放进 readiness，扩容时新 Pod 长时间不 Ready，滚动更新卡住、maxUnavailable 拖满。
3. **liveness 太敏感**：periodSeconds=1 + failureThreshold=1，一次 GC 停顿（Full GC 数秒）即判死重启，JVM 大堆服务尤其危险；应对：放宽阈值 + startupProbe 屏蔽启动期。
4. **initialDelaySeconds 与 startupProbe 的关系**：老写法靠 initialDelay 猜启动时间（猜短了误杀、猜长了发布慢）；新写法用 startupProbe 探测式等待，二者都配时 startupProbe 成功前 initialDelay 无效。
5. **Actuator 端点区分**：Spring Boot 2.3+ 的 `/actuator/health/liveness` 与 `/readiness` 就是为此设计的分组端点，比统一 `/health` 更精细（liveness 组不包含外部依赖检查）。

**高频追问**
- 追问1：应用想主动摘流（如优雅下线、超载）怎么办？→ 应用实现 readiness 逻辑（如 Actuator 端点返回 DOWN 或自定义开关），K8s 只负责采集；这是"应用配合编排"的经典设计。
- 追问2：readiness 探针失败会导致容器重启吗？→ 不会，只摘流量；重启只由 liveness/startupProbe（及 OOMKill、进程退出）触发，两者动作完全不同。
- 追问3：tcpSocket 探针的局限？→ 只证明端口监听存在，不代表应用能正确处理请求（如 Tomcat 起了但 Spring 上下文加载失败），HTTP 探针语义更强，优先 httpGet。

### Q28｜资源 requests/limits 与 QoS 等级是什么关系？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- **requests**：调度依据——scheduler 保证节点上所有 Pod 的 requests 总和不超节点容量；同时是运行时资源"保底值"。
- **limits**：运行时上限——CPU 超限被节流（变慢），内存超限被 OOMKill（容器重启，exit 137）。
- QoS 三级：**Guaranteed**（所有容器每项资源 requests==limits）、**Burstable**（设置了至少一项但不是全部相等）、**BestEffort**（什么都没设）。
- 节点资源紧张驱逐顺序：BestEffort 最先被驱逐 → Burstable（实际用量超 requests 的）→ Guaranteed 最后；内存压力大时 OOM Killer 也按类似优先级。
- 生产建议：核心服务设 Guaranteed 或"内存 Guaranteed + CPU 只设 requests"，CPU 用弹性、内存必须硬约束（内存超限是致命的）。

**详细解析**
两个值的语义差异：
1. requests 影响三件事：调度放置（装箱依据）、CPU 的**权重份额**（CFS 带权分配，CPU 争抢时按 requests 比例分）、QoS 判定。
2. limits 影响两件事：CPU 的 CFS 配额节流（period 内用满配额就暂停）、内存的硬顶（cgroup memory.max，触发 OOM Killer）。
3. CPU 超限的后果是**慢**，内存超限的后果是**死**——这是"内存必须给足/设准，CPU 可以弹性"的工程依据。

QoS 判定表：

| 等级 | 判定条件 | 驱逐优先级 | 典型对象 |
| --- | --- | --- | --- |
| Guaranteed | 每容器 CPU 与内存都设且 requests==limits | 最低（最保护） | 核心在线服务 |
| Burstable | 设了部分资源，或 requests<limits | 中（超 requests 的先死） | 一般业务、有弹性需求 |
| BestEffort | 未设任何 requests/limits | 最高（最先驱逐） | 临时任务（不推荐生产） |

OOMKilled 优先级细节：内核 OOM Killer 打分时，Burstable/BestEffort 容器的 oom_score_adj 基于其"用量与 requests 的差值"动态调整——**超用越多越先被杀**；Guaranteed 容器 adj 为负值（-997），基本不会被选中。
与监控联动：requests/limits 是容量规划与告警基线——实际用量持续贴近 limit 说明规格不足，应调整（CPU 贴顶=节流变慢，内存贴顶=随时 OOMKill）。

易错点：
1. 不设 limits（只有 requests）：内存不受限可能拖垮节点（内存泄漏场景）；很多团队给核心服务配 Guaranteed 就是为了避免这点。
2. requests 设得过低：调度器超卖节点，运行期内存压力大触发驱逐，Pod 反复漂移（看似调度问题实为容量规划问题）。
3. 修改资源规格即修改 Pod 模板 → 触发滚动更新（资源参数不能原地改在运行的 Pod 上，部分特性除外）。

**高频追问**
- 追问1：Java 服务如何定 requests/limits？→ 依据 Q18：limit 定容器总内存，JVM 用 MaxRAMPercentage=75；requests 内存设为"日常峰值 × 冗余系数"（如 1.2），CPU requests 按压测 P99 所需核数、limits 给 1.5~2 倍弹性。
- 追问2：Pod 频繁被驱逐（Evicted）怎么排查？→ `kubectl describe pod` 看 Evicted 原因（The node was low on resource: memory），结合 `kubectl top node` 与节点事件确认节点资源水位，结论通常是 requests 偏低或节点超卖。
- 追问3：LimitRange 与 ResourceQuota 的作用？→ LimitRange 约束 namespace 内单 Pod/容器的默认与上下限（忘写 limits 自动补默认值）；ResourceQuota 约束整个 namespace 的资源总量与对象数，多团队共享集群的治理工具。

### Q29｜常见 Pod 异常状态如何排查？（CrashLoopBackOff / ImagePullBackOff / Pending / OOMKilled / Evicted）　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 排查总入口：`kubectl get pod` 看状态 → `kubectl describe pod xxx` 看 **Events**（直接给出失败原因）→ `kubectl logs [--previous]` 看应用日志。
- **CrashLoopBackOff**：容器反复崩溃退出进入退避重启循环；原因在应用层（启动报错、依赖连不上、OOMKill、配置错），看 `logs --previous` 与退出码。
- **ImagePullBackOff**：镜像拉取失败退避；镜像名/ tag 不存在、私有仓库无凭据（imagePullSecrets）、网络不通（拉取超时/配额）。
- **Pending**：未被调度或拉镜像前卡住；资源不足（Insufficient cpu/memory）、节点亲和性/污点不满足、PVC 未绑定、无可用节点。
- **OOMKilled**：容器内存超 limit 被内核杀（137），排除 JVM 堆外泄漏与 limit 偏小。
- **Evicted**：节点资源压力（内存/磁盘）触发的驱逐，属节点容量问题而非单 Pod 问题。

**详细解析**
逐状态排查手册（面试按"现象 → 定位 → 修复"作答）：

| 状态 | describe Events 关键线索 | 常见根因与修复 |
| --- | --- | --- |
| CrashLoopBackOff | `Back-off restarting failed container`；退出码 1/137 | 启动日志报错（配置错、连不上 DB）→ 修配置/依赖；137=OOMKill → 调大 limit 或排查泄漏 |
| ImagePullBackOff | `Failed to pull image ... not found / unauthorized / timeout` | 改对镜像名 tag；建 docker-registry Secret 并配 imagePullSecrets；检查仓库网络与限流 |
| Pending | `Insufficient cpu/memory`、`node(s) had untolerated taint`、`waiting for PVC` | 降低 requests 或扩容；补 tolerations/nodeSelector；检查 PV/PVC/StorageClass |
| OOMKilled | `Last State: OOMKilled, exit code 137` | JVM 用 MaxRAMPercentage 而非固定 -Xmx 等于 limit；排查堆外（NMT）；调大 limit |
| Evicted | `The node was low on resource: memory/disk` | 节点扩容、清理镜像/日志、合理化 requests、DaemonSet 磁盘清理 |

深入细节：
1. **CrashLoopBackOff 的退避机制**：崩溃后按 10s、20s、40s...最长 5min 的指数退避重启，且重启计数跨 Pod 生命周期累积——这就是"改完配置要重建 Pod 而不是等它自己恢复"的原因（等退避不如直接 rollout restart）。
2. **退出码速判**：1（应用通用错误）、137（128+9 SIGKILL，OOMKill 或超优雅期强杀）、143（128+15 SIGTERM 正常终止）、139（段错误）、255（程序主动异常退出）。
3. **ImagePullBackOff vs ErrImagePull**：ErrImagePull 是首次失败，持续失败进入 BackOff 状态；本质同一问题。
4. **Pending 的调度视角**：`describe` 若显示调度失败原因即可对症；也可 `kubectl get pod -o yaml | grep -A5 status.conditions` 看调度阶段；集群级用 `kubectl get events --sort-by=.lastTimestamp` 看全量事件。
5. **运行中但业务异常**：状态 Running ≠ Ready；`READY 0/1` 说明 readiness 未过，走 `describe` 看探针失败详情（Q27）。

**高频追问**
- 追问1：Pod 一直 Terminating 下不去怎么办？→ 强删 `kubectl delete pod --force --grace-period=0`（先查原因：节点失联、finalizer 未释放、volume 未卸载；强删是绕过优雅终止的最后手段）。
- 追问2：如何判断是 OOMKill 还是应用自己崩溃？→ `kubectl describe pod` 的 Last State 字段（Reason: OOMKilled / Error）与退出码；再对照 JVM 日志有无 OOM 记录，OOMKill 时 JVM 不会有机会打日志。
- 追问3：镜像明明存在却拉取失败（ErrImagePull: manifest unknown）？→ 常见三种：tag 拼错或多架构镜像缺当前架构 manifest、私有仓库认证过期、节点到仓库网络/DNS 不通，在节点上 `crictl pull` 复现最直接。

### Q30｜Helm 的作用是什么？Chart 的结构是怎样的？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- Helm 是 K8s 的**包管理器**：把一组 YAML 资源模板化打包为 Chart，实现"一键安装/升级/回滚 + 参数化配置 + 版本管理"。
- Chart 目录结构：`Chart.yaml`（元数据）、`values.yaml`（默认参数）、`templates/`（Go template 渲染的资源模板：deployment.yaml、service.yaml、_helpers.tpl）、`charts/`（子依赖）、`.helmignore`。
- **Release** 概念：Chart + values 的一次渲染实例；同一 Chart 可安装多个 Release（如 order-prod / order-test），独立升级回滚。
- 核心命令：`helm install <release> <chart> [-f values-prod.yaml] [--set key=val]`、`helm upgrade`、`helm rollback <release> <rev>`、`helm list`、`helm template`（本地渲染预览）、`helm package`。
- 模板语法：`{{ .Values.image.tag }}` 取参数、`{{ .Release.Name }}` 取 Release 信息、`{{ include "xxx.fullname" . }}` 调 helpers；values 覆盖优先级：--set > -f 指定文件 > Chart 默认 values.yaml。
- Helm 3 架构：无 Tiller，直接与 apiserver 交互（客户端持有 Release 元数据存于集群 Secret），权限即当前 kubeconfig 的权限。

**详细解析**
Helm 解决的三个工程问题：
1. **复用与参数化**：同一套部署模板支撑多环境（dev/test/prod），差异收敛到一个 values 文件——`helm install app ./chart -f values-prod.yaml`。
2. **原子化升级**：Chart 是资源集合，upgrade 按序渲染提交并记录版本号，rollback 按历史版本一键恢复，避免"手工 apply 十个 YAML 状态漂移"。
3. **共享分发**：Chart 仓库（ChartMuseum/对象存储/Git）像 maven 仓库一样分发部署单元，`helm repo add` + `helm search`。

Chart 典型结构：
```
mychart/
├── Chart.yaml            # apiVersion、name、version（Chart 版本）、appVersion（应用版本）
├── values.yaml           # 默认参数：image、replicaCount、resources、service.type...
├── templates/
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   ├── configmap.yaml
│   ├── _helpers.tpl      # 公共片段：fullname、labels 命名约定
│   └── NOTES.txt         # 安装后提示
└── charts/               # 依赖子 Chart（如数据库）
```

values.yaml 覆盖与升级策略：
1. **环境分层**：values.yaml 放公共默认值，values-dev.yaml/values-prod.yaml 放差异（副本数、资源规格、镜像 tag、域名）。
2. **CI/CD 集成**：流水线中 `helm upgrade --install app ./chart --set image.tag=$GIT_SHA -f values-prod.yaml`，发布与回滚（`helm rollback app`）各一条命令。
3. **升级失败处理**：`--atomic` 参数在升级失败时自动回滚到上一版本，生产流水线推荐加上。
4. **模板调试**：`helm template` 本地渲染不落集群；`--dry-run` 模拟安装；`helm lint` 校验 Chart 规范。

易错点：
1. Chart.yaml 的 version 是 Chart 自身版本、appVersion 是所含应用版本，两者独立演进，升级镜像只改 values 或 appVersion。
2. `helm upgrade` 后资源不生效：多半是 values 层级写错（--set 路径不对）或模板条件渲染分支没走到，用 `helm get manifest <release>` 看实际渲染结果。
3. Helm 只负责"声明提交"，不负责"持续巡检"；配置漂移检测需配合 Argo CD 等 GitOps 工具。

**高频追问**
- 追问1：Helm 与 kustomize 的区别？→ Helm 模板引擎渲染参数（适合通用分发与多环境大量差异），kustomize 无模板、基于"基础 YAML + overlay 补丁"（适合固定仓库的差异化覆盖），两者解决同一问题的不同路线。
- 追问2：Helm 回滚和 Deployment rollout undo 有什么区别？→ rollout undo 只回滚 Pod 模板一个对象；helm rollback 把 Chart 内**所有资源**（含 ConfigMap、Ingress 等）恢复到该版本快照，是应用级的完整回滚。
- 追问3：Release 元数据存在哪里？→ 集群内 Secret（type: helm.sh/release.v1，含渲染后的 manifest 与 Chart），`helm get manifest/list` 即读取这些对象，因此 Helm 3 无服务端组件。

## 四、CI/CD 与 Jenkins

### Q31｜CI/CD 的概念与价值是什么？持续集成、持续交付、持续部署如何区分？　`难度 ★★☆☆☆`　`频率 高频`

**答案速记**
- **CI（持续集成）**：开发者频繁合并主干，每次合并自动触发"构建 + 单元测试 + 代码质量检查"，尽早暴露集成问题。
- **持续交付（CD，Delivery）**：CI 之后自动把通过验证的产物部署到测试/预发环境，**随时可发布**，最后一步上线（生产部署）需人工审批。
- **持续部署（Deployment）**：在持续交付基础上，通过全部验证后**自动部署到生产**，无人工介入。
- 共同价值：缩短交付周期（天/周 → 小时）、问题早暴露（每次提交都验证）、减少人为失误（环境一致、流程标准化）、小步快跑降低单次发布风险。
- 关键实践：主干开发/短生命周期分支、自动化测试分层、构建产物不可变（一次构建多环境部署）、流水线即代码（Pipeline as Code）。

**详细解析**
三个阶段的关系与边界（面试常要求清晰画出边界）：

| 阶段 | 自动化范围 | 人工介入点 | 产出 |
| --- | --- | --- | --- |
| CI | 提交 → 构建 → 单测 → 质量门禁 | 无 | 可验证的构建产物（jar/镜像） |
| 持续交付 | CI → 部署测试环境 → 集成/接口测试 → 部署预发 | 生产发布需审批 | 随时可上线的发布候选 |
| 持续部署 | 交付 → 自动灰度 → 自动全量上线 | 无（信任自动化验证） | 已上线的新版本 |

CI/CD 体系的核心环节（按流水线顺序）：
1. **代码提交**：Git 分支模型（主干/短分支 + PR/MR 合并）。
2. **触发**：Webhook 推送事件触发流水线（Q34）。
3. **构建与验证**：编译 → 单元测试 → 静态扫描（SonarQube 质量门禁）→ 制品归档。
4. **制品管理**：jar 入 Nexus、镜像入 Harbor，版本唯一可追溯。
5. **部署与验证**：部署 dev/test → 接口自动化回归 → 部署预发 → 发布生产（灰度）。
6. **反馈**：每一步结果通知团队（IM/邮件），失败即停止后续阶段。

工程价值的具体体现（回答时结合痛点）：
1. 没有自动测试的 CI 只是自动编译——问题仍靠人工发现；有了门禁，缺陷在提交后分钟级暴露。
2. 产物一次构建多环境流转（同一镜像 dev → prod），消除"测试环境构建、生产重新打包"带来的环境不一致。
3. 部署脚本化、幂等化后，回滚（重新部署旧版本镜像）变成确定性操作。

**高频追问**
- 追问1：持续交付和持续部署为什么通常先落地前者？→ 生产自动上线要求自动化测试覆盖度与发布监控能力都极高，团队一般先做到"一键可发布"，再逐步把灰度、验证、回滚自动化演进为持续部署。
- 追问2：为什么强调"构建一次、处处运行"？→ 同一产物在各环境流转保证测试覆盖的就是上线内容；若各环境重新构建，代码相同但依赖/配置可能不同，测试结论不可信。
- 追问3：质量门禁一般卡什么？→ 单测通过率（通常 100%）、单测覆盖率阈值（如增量 60%+）、SonarQube 无阻断级问题/漏洞、安全扫描（依赖 CVE）无高危，任一不满足流水线终止。

### Q32｜Jenkins 的核心概念有哪些？（Jenkinsfile / Pipeline / stage / agent / post）　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- **Pipeline**：Jenkins 的流水线定义，以 Groovy DSL 编写；两种语法——**声明式**（Declarative，结构固定、推荐）与**脚本式**（Scripted，灵活但难维护）。
- **Jenkinsfile**：以文本文件形式与代码一起放在仓库根目录的 Pipeline 定义（Pipeline as Code），可版本化、可评审、可追溯历史。
- **stage（阶段）**：流水线的逻辑分段（Checkout → Build → Test → Deploy），界面按 stage 展示耗时与成败。
- **agent**：声明执行环境——`agent any`（任意节点）、`agent { label 'maven' }`（按标签选节点）、`agent { docker 'maven:3.8' }`（容器内执行，环境可复制）。
- **post**：阶段/流水线结束后的动作，`post { success / failure / always }` 发通知、归档报告、清理工作区。
- 其他关键概念：step（最小执行单元，如 sh、git、junit）、environment（环境变量）、parameters（构建参数）、parallel（并行 stage）、input（人工审批）、credentials（凭据引用）。

**详细解析**
概念关系层级：Pipeline（总流程）→ stage（阶段）→ steps（具体动作）→ agent（在哪里跑）→ post（结果处理）。

各概念要点：
1. **Jenkinsfile 的价值**：流水线配置不再散落在 Jenkins UI 的 job 配置里，而是随代码演进——代码改了流水线同步改、出问题可 git blame，这是 Pipeline as Code 的核心思想。
2. **agent 的三种粒度**：流水线级（全局执行环境）与 stage 级（不同阶段不同环境，如编译用 maven 容器、发布用 kubectl 容器）都可以声明。
3. **声明式 vs 脚本式**：声明式有固定骨架（pipeline 块）、可读性好、校验严格，90% 场景够用；脚本式（node 块 + Groovy 代码）适合复杂流程控制，但把业务逻辑写进流水线是反模式——复杂逻辑应封装进共享库（Shared Library）。
4. **常用内置步骤**：`sh`（执行 shell）、`checkout scm`（拉代码）、`junit`（收集测试报告）、`archiveArtifacts`（归档产物）、`withCredentials`（安全取凭据）、`input`（审批卡点）、`timeout`（超时控制）、`retry`（重试）。
5. **通知与反馈**：post 中对接钉钉/企业微信 webhook、邮件（mail step），保证失败第一时间可见。

**高频追问**
- 追问1：Jenkins Shared Library 是什么？→ 把公共流水线逻辑（如"Java 项目标准构建"）抽成独立 Git 仓库，Jenkinsfile 里 @Library 引用并像函数一样调用，实现多团队流水线复用与统一治理。
- 追问2：Jenkins Master 与 Agent 的架构？→ Master 负责调度、UI、存储配置（不跑重构建），Agent 按标签承接执行（静态节点/云弹性节点 Docker+K8s），构建资源隔离靠多 Agent 而不是堆大 Master。
- 追问3：如何让流水线跳过某些阶段？→ `when { branch 'main' }` / `when { environment name: 'DEPLOY', value: 'true' }` / `when { expression { ... } }` 条件控制，常用于"仅主干发布、仅打 tag 发版"。

### Q33｜声明式 Jenkinsfile 的结构是什么？请写出一个典型的 Java 项目流水线。　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 固定骨架：`pipeline { agent → environment → options → parameters → stages{ stage{ steps, post } } → post }`，其中 stages 必有、agent 必有。
- 声明式与脚本式的差异记忆：声明式"一切在 pipeline 块内的固定小节里"，脚本式"node 块里自由写 Groovy"。
- 典型阶段划分：Checkout → Build（mvn package）→ Test（mvn test + junit 收集）→ Quality（Sonar 门禁）→ Docker Build/Push → Deploy（kubectl/helm）→ 通知。
- 关键细节：镜像 tag 用构建号/commit 哈希保证唯一；Test 阶段用 post.always 收集报告（失败也要看报告）；Deploy 阶段加审批与超时。
- 错误处理：stage 级 post 处理阶段反馈，pipeline 级 post 统一通知；`--atomic` 类参数让部署失败自动回滚。

**详细解析**
典型声明式 Jenkinsfile（背熟骨架与注释）：
```groovy
pipeline {
  agent any
  environment {
    IMAGE = "harbor.example.com/demo/app"           // 镜像仓库地址
    TAG   = "${env.BUILD_NUMBER}-${env.GIT_COMMIT.take(7)}"   // 构建号+commit 短哈希
  }
  options {
    timestamps()                                    // 日志加时间戳
    timeout(time: 30, unit: 'MINUTES')              // 全局超时
    disableConcurrentBuilds()                       // 同一任务禁止并行构建
  }
  stages {
    stage('Checkout') {
      steps { checkout scm }
    }
    stage('Build') {
      steps { sh 'mvn -B clean package -DskipTests' }
    }
    stage('Test') {
      steps { sh 'mvn -B test' }
      post {
        always { junit '**/target/surefire-reports/*.xml' }   // 失败也收集报告
      }
    }
    stage('Sonar') {
      steps {
        withSonarQubeEnv('sonar') { sh 'mvn sonar:sonar' }
      }
    }
    stage('Docker') {
      steps {
        sh "docker build -t $IMAGE:$TAG ."
        sh "docker push $IMAGE:$TAG"
      }
    }
    stage('Deploy') {
      input {                                       // 生产发布人工审批卡点
        message "发布到生产？"
        ok "确认发布"
      }
      steps {
        sh "helm upgrade --install app ./chart --set image.tag=$TAG -f values-prod.yaml --atomic"
      }
    }
  }
  post {
    success { echo "构建成功 ${env.IMAGE}:${env.TAG}" }
    failure { echo "流水线失败，请检查 ${env.BUILD_URL}" }   // 实际可对接 IM webhook
    always  { cleanWs() }                            // 清理工作区
  }
}
```
结构逐段解释：
1. **environment**：定义流水线级变量，镜像 tag 用 BUILD_NUMBER+commit 短哈希，保证"每次构建唯一、可追溯到代码版本"。
2. **options**：`disableConcurrentBuilds` 防止同一分支并发构建互相踩踏；`timeout` 防止挂死的流水线占资源。
3. **Test 阶段 post.always**：无论成败收集 junit 报告——失败后"没报告可看"是新手常见坑。
4. **Deploy 的 input**：持续交付模式的审批卡点；持续部署则删除 input 依赖自动化验证。
5. **--atomic**：helm 升级失败自动回滚，与流水线的失败通知形成闭环。

易错点：
1. sh 步骤默认工作目录是工作区根，cd 到子目录后下一条 sh 不保留目录状态（每个 sh 是独立 shell），需在每条命令内 cd 或用 `dir(){}` 步骤包裹。
2. 声明式语法里 stage 内只能有 steps/when/post 等固定小节，Groovy 流程控制（if/try）在 steps 里要用 script{} 块包裹——能用声明式就不要嵌 script。
3. 密码类参数必须走 withCredentials（Q36），写在 environment 明文区会进日志与配置存储。

**高频追问**
- 追问1：如何并行执行互不依赖的阶段？→ 声明式的 `parallel { stage(...) stage(...) }`（或 matrix），典型用于"单测 + 静态扫描"并行以缩短总时长。
- 追问2：流水线卡在 input 无人审批会怎样？→ 一直等待直到 options.timeout 或人工取消；生产实践是给审批节点配超时与超时后自动跳过/拒绝的策略，并通知审批人。
- 追问3：如何查看某阶段失败原因？→ Blue Ocean/阶段视图点开 stage 看日志；流水线控制台输出按 [Pipeline] 与 stage 分段；结合 post 的失败通知链接直达构建页。

### Q34｜Jenkins 如何与 GitLab 集成？Webhook 触发构建的机制是什么？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 两种触发方式：**Webhook 推送**（GitLab 事件实时回调 Jenkins URL，主流方式）与 **Poll SCM 轮询**（Jenkins 定时查询仓库变更，如 `H/5 * * * *`，作为备用/兜底）。
- Webhook 流程：GitLab push/MR 事件 → HTTP POST 到 Jenkins 任务的 Webhook 端点（带 token 校验）→ Jenkins 触发对应 job → checkout scm 构建。
- GitLab 侧配置：项目 Settings → Webhooks → 填 Jenkins 回调 URL 与 Secret Token → 勾选事件（Push events、Merge request events）→ 可 Test 验证连通。
- Jenkins 侧：安装 GitLab Plugin / Git Plugin，job 勾选 "Build when a change is pushed to GitLab"，配置 token；多分支项目用 Multibranch Pipeline 按分支/MR 自动建流水线。
- 触发策略细化：push 触发构建、MR 事件触发"门禁流水线"（构建+测试，结果回写 GitLab MR 状态），合并到主干触发"发布流水线"，这是 Git Flow 式协作的标准接法。

**详细解析**
Webhook 的完整链路与要点：
1. **身份校验**：Webhook URL 通常带 secret token（路径或头），Jenkins 校验后才触发，防止伪造请求触发构建。
2. **事件类型**：push（提交推送）、merge_request（创建/更新/合并）、tag_push（打 tag，常用于触发发版流水线）、pipeline event（GitLab CI 联动）。
3. **可靠性设计**：Webhook 依赖 GitLab → Jenkins 的网络连通（内网互通/公网暴露），失败有 GitLab 的重试与最近事件记录可手动 resend；重要任务建议 Poll SCM 兜底（容忍分钟级延迟）。
4. **MR 与 push 的流水线分流**：MR 场景要构建"合并后的结果代码"（merge into target branch 的快照）而不是源分支代码，Jenkins 的 git checkout 需按 Webhook payload 的合并 ref 拉取（Multibranch + GitLab 插件已内置处理）。

与 GitLab 协作流程的典型配合：
1. 开发者推 feature 分支 / 提 MR → 触发 CI 流水线 → 构建与测试结果通过插件回写 MR（pipeline status 徽标）。
2. 评审通过合并到 main → Webhook 触发发布流水线 → 产镜像 + 部署 test 环境。
3. 打 tag（如 v1.4.2）→ 触发正式发版流水线（生产审批 + 灰度）。

易错点：
1. Webhook 配置后"不触发"排查顺序：GitLab webhook 日志（Admin → Recent Deliveries）看响应码；Jenkins 网络可达性（防火墙）；token 是否匹配；job 是否勾对了触发器。
2. Poll SCM 的 `* * * * *`（每分钟全量轮询）在大规模 job 下给 GitLab 与 Jenkins 都造成压力，标准写法 `H/5 * * * *`（每 5 分钟错峰）。
3. 镜像 tag 不要用分支名（同分支多次构建 tag 覆盖），要用构建号/commit。

**高频追问**
- 追问1：Webhook 与 Poll SCM 如何选择？→ 内网可达优先 Webhook（实时、无轮询压力），跨网络/不可回调时用 Poll SCM；严谨的体系两者并存（Webhook 为主、Poll 兜底）。
- 追问2：如何做到"只有指定分支变更才构建"？→ Job 级过滤（GitLab 触发器配置 allowed branches）+ Jenkinsfile 的 `when { branch 'main' }` 双保险。
- 追问3：GitLab CI 的 Webhook 触发和 Jenkins 触发有什么区别？→ GitLab CI 由 GitLab 内置 runner 直接执行（.gitlab-ci.yml 生效于同仓库）；Jenkins 是外部服务靠 Webhook 回调接入——集成面不同，但事件驱动思想一致。

### Q35｜CI 流水线中如何完成镜像构建与推送？产物如何流转到部署？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 标准流程：代码拉取 → mvn 构建 jar → `docker build`（多阶段或 CI 阶段拷贝 jar）→ 打 tag（仓库地址+版本）→ `docker login`（凭据注入）→ `docker push` → 制品记录（tag 与 commit 关联）→ 部署阶段引用该镜像。
- 镜像 tag 规范：`harbor地址/项目/服务名:构建号-commit短哈希`（或语义化版本），**禁止复用可变 tag（latest）到生产**。
- 构建 Agent 环境选择：Agent 上有 Docker daemon（挂 /var/run/docker.sock 或远程 daemon）；或使用 Kaniko/Buildah 等无 daemon 构建工具（K8s 内更安全）。
- 部署衔接：部署阶段用同一 tag 执行 `helm upgrade --set image.tag=$TAG` 或 `kubectl set image`，保证"构建的镜像 = 部署的镜像"。
- 前置条件：CI Agent 配置 Harbor 认证（docker login 到 ~/.docker/config.json 或 Jenkins credentials），Harbor 项目开通机器人账号权限。

**详细解析**
完整流水线代码片段（构建与推送）：
```groovy
stage('Docker Build & Push') {
  steps {
    sh "docker build -t $IMAGE:$TAG --build-arg JAR_FILE=app.jar ."
    withCredentials([usernamePassword(credentialsId: 'harbor-token',
        usernameVariable: 'U', passwordVariable: 'P')]) {
      sh "echo \$P | docker login harbor.example.com -u \$U --password-stdin"
      sh "docker push $IMAGE:$TAG"
    }
    sh "docker logout harbor.example.com"
  }
  post { always { sh "docker rmi $IMAGE:$TAG || true" } }   // 清理本地镜像
}
```
部署阶段的两种典型方式：
1. **helm 方式**（推荐）：`helm upgrade --install app ./chart --set image.tag=$TAG`，values 中 image.tag 被 CI 注入，Chart 即部署描述。
2. **kubectl 方式**：`kubectl set image deployment/app app=$IMAGE:$TAG`，简单直接但多资源编排不如 helm。
3. **GitOps 方式**（进阶）：CI 只构建推送镜像，然后修改配置仓库（写新 tag 提交），Argo CD 监听仓库自动同步集群——发布记录即 Git 提交历史。

关键工程细节：
1. **凭据安全**：docker login 用 withCredentials + `--password-stdin`（避免密码进进程列表与日志），构建后 logout 与清理。
2. **构建缓存优化**：依赖层与代码层分离（Q11）；Agent 上启用 buildkit；Harbor 内网拉取基础镜像。
3. **产物追溯闭环**：镜像 tag 与 Jenkins 构建号/Git commit 一一对应；镜像元数据中注入 git 信息（LABEL）；线上问题可由 tag 反查构建日志。
4. **K8s 拉取凭据**：集群侧需 imagePullSecrets（Harbor 机器人账号），否则部署阶段拉镜像 401（Q26/Q29）。

易错点：
1. 在 CI 里 `docker build` 后忘了 push 或 push 了旧 tag：务必 echo 镜像完整 tag 并在部署阶段引用同一变量，避免"构建 A 部署 B"。
2. Agent 磁盘被镜像撑满：post.always 清理 + Docker 日志轮转 + 定期 prune 策略（docker system prune -f 加白名单限制）。
3. 多 stage 构建时 CI 里也执行 mvn 又在 Dockerfile 里重复构建：应让 Dockerfile 承担构建（多阶段），或 CI 构建后仅 COPY jar，二选一避免双份依赖下载。

**高频追问**
- 追问1：为什么部署用镜像 tag 而不是重新打包？→ 保证测试验证的内容与上线内容完全一致（一次构建多处运行），重新打包引入不确定性，这是 CI/CD 的基本原则。
- 追问2：CI 中如何实现多架构镜像构建？→ docker buildx（--platform linux/amd64,linux/arm64）或分架构构建 + manifest 合并，常用于国产化多 CPU 架构环境。
- 追问3：构建产物只有镜像吗？→ 还有测试报告、Sonar 报告、jar 归档（archiveArtifacts）、SBOM/依赖清单（安全合规），均应归档可查。

### Q36｜Jenkins 凭据管理如何做？有哪些安全实践？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 凭据统一存 Jenkins Credentials 存储（Manage Jenkins → Credentials），类型：Username with password、Secret text、SSH key、Secret file、Certificate、Docker registry 凭据。
- 流水线中用 **withCredentials** 注入环境变量使用，凭据不会出现在日志与 Groovy 变量明文中；禁止把密码写进 Jenkinsfile、构建参数或 shell 命令行。
- 凭据作用域分层：全局（System）与文件夹级（Folder），按项目隔离最小授权。
- 安全基线：Jenkins 不暴露公网（内网 + 反代认证）、开启鉴权与 RBAC（Role-based Authorization）、关闭匿名读、HTTPS、定期升级与插件漏洞修复。
- 进阶：对接外部密钥系统（Vault Plugin / 云 KMS），凭据只存引用、使用时动态拉取，实现轮换与审计集中化。

**详细解析**
withCredentials 的标准用法：
```groovy
withCredentials([usernamePassword(credentialsId: 'harbor-token',
    usernameVariable: 'HARBOR_USER', passwordVariable: 'HARBOR_PASS')]) {
  sh 'echo $HARBOR_PASS | docker login harbor.example.com -u $HARBOR_USER --password-stdin'
}
// SSH 私钥
withCredentials([sshUserPrivateKey(credentialsId: 'deploy-key', keyFileVariable: 'KEY')]) {
  sh "scp -i $KEY app.jar user@host:/opt/"
}
```
凭据类型选择表：

| 类型 | 内容 | 典型用途 |
| --- | --- | --- |
| Username with password | 用户名+密码 | Harbor、数据库、GitLab 账号 |
| Secret text | 单个字符串 | API Token、Webhook 密钥 |
| SSH Username with private key | SSH 私钥 | 免密部署到主机、Git SSH |
| Secret file | 整个文件 | kubeconfig、云平台凭证文件 |
| Docker Host Certificate | 客户端证书 | 远程 Docker daemon TLS |

安全实践清单（按优先级）：
1. **不落地原则**：凭据只经环境变量/临时文件传递；`sh` 中用变量引用而不是插值展开成明文命令（插值会被 Jenkins 拦截告警）。
2. **日志泄漏防护**：Jenkins 默认对 withCredentials 注入的变量做脱敏（显示为 ****），但自己 echo 变量值仍会泄漏；评审流水线时检查所有输出点。
3. **权限模型**：基于 Role 的矩阵（管理员/构建者/只读者），Folder 级凭据让团队 A 不可见团队 B 的凭据。
4. **轮换与审计**：定期改密码/Token（自动化轮换）、凭据使用记录审计；离开人员及时回收。
5. **运行环境安全**：Agent 隔离（容器化执行，用完即弃）、限制 Agent 能访问的网络段（防 SSRF/横向移动）、构建产物扫描。

易错点：
1. 把凭据写在环境变量的 environment 块里：会随构建配置持久化并可能进日志，务必改用 credentialsId 引用。
2. docker login 后凭据留在 Agent 的 ~/.docker/config.json：构建后 logout，或用一次性容器 Agent 天然隔离。
3. kubeconfig（Secret file）部署完不清理：工作区 cleanWs 或临时目录挂载。

**高频追问**
- 追问1：为什么推荐 --password-stdin 而不是 -p 参数？→ 命令行参数会出现在进程列表（ps -ef）与 shell 历史中，stdin 方式密码经管道输入不留痕。
- 追问2：Jenkins 凭据本身存哪里、如何保护？→ Master 的 $JENKINS_HOME/credentials.xml，密钥用 Jenkins 自有密钥加密；Master 磁盘与备份的访问控制同样是安全边界。
- 追问3：与 Vault 集成的优势？→ 凭据集中管理、动态短期租约（如数据库动态账号）、自动轮换与完整审计；Jenkins 只存 Vault 的访问 Token，泄露面大幅缩小。

### Q37｜GitLab CI 与 Jenkins 的对比与选型思路是什么？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- GitLab CI：与 GitLab **原生一体**，配置文件 `.gitlab-ci.yml` 放仓库内，Runner 执行作业；轻量、零额外部署（若已用 GitLab）、MR/权限/审计天然打通。
- Jenkins：独立 CI 服务，**插件生态最丰富**（数千插件）、Pipeline 能力与定制性最强；重部署、重维护，UI/配置体验较老。
- 配置形态：GitLab CI 用 YAML 描述 stages 与 jobs（声明式、简单直接）；Jenkins 用 Jenkinsfile（Groovy，可编程、逻辑可复杂）。
- 执行模型：GitLab CI 的 Runner 可共享（shared）/专用，支持 docker executor（每个 job 起容器）；Jenkins Master-Agent 分布式，Agent 常驻或按需创建。
- 选型经验：已在用 GitLab 且流程标准 → GitLab CI 起步快；复杂企业级流水线、老系统异构源码平台（SVN/多 Git）→ Jenkins；两者共存的企业也常见（核心平台 Jenkins，新项目 GitLab CI）。

**详细解析**
系统对比表：

| 维度 | Jenkins | GitLab CI |
| --- | --- | --- |
| 定位 | 独立 CI/CD 平台 | GitLab 内置 CI/CD |
| 配置 | Jenkinsfile（Groovy，图灵完备） | .gitlab-ci.yml（YAML，声明式） |
| 部署维护 | 需独立部署 Master/Agent、插件升级维护成本高 | 随 GitLab 走，维护 GitLab 即可 |
| 插件生态 | 极其丰富（历史包袱也多） | 内置能力 + 少量模板，生态较小 |
| 与代码平台集成 | 靠插件（GitLab Plugin 等） | 原生（MR 状态、权限、保护分支零配置） |
| 学习曲线 | 概念多（节点/凭据/插件），复杂 | YAML 上手快 |
| 复杂流程 | 强（共享库、Groovy 逻辑、多源平台） | 较弱（复杂逻辑需拆脚本或用 trigger/child pipeline） |
| 执行环境 | Agent 常驻为主，可容器化 | Runner 原生按 job 起容器，环境更干净 |

GitLab CI 的核心概念（对比时要点到位）：
1. **pipeline/stages/jobs**：stages 定义阶段顺序，jobs 归属 stage 且默认同 stage 并行；`needs:` 声明作业级依赖形成 DAG，缩短流水线时长。
2. **Runner executor**：shell/docker/kubernetes 等模式，K8s 场景用 kubernetes executor 每个 job 动态 Pod，环境干净。
3. **缓存与产物**：cache（依赖缓存跨 job）、artifacts（作业产物向下游传递），语义与 Jenkins 的 workspace/archive 类似但更明确。
4. **protected branches/variables**：CI/CD Variables 支持 masked/protected，凭据管理思路与 Jenkins 一致（变量注入、不落日志）。

选型判断的几个真实约束：
1. 团队代码托管平台：全量 GitLab → GitLab CI 成本最低；GitHub/多平台混合 → Jenkins 更通用。
2. 组织规模与治理需求：多团队、多语言、异构平台、统一发布平台诉求 → Jenkins + 共享库沉淀标准；小团队标准流程 → GitLab CI。
3. 运维能力：Jenkins 需要专职维护（升级、插件兼容性、安全漏洞），GitLab CI 把维护归并到 GitLab 本身。

**高频追问**
- 追问1：从 Jenkins 迁移到 GitLab CI 的主要工作量？→ Jenkinsfile 翻译为 .gitlab-ci.yml（脚本逻辑拆到独立脚本/镜像）、凭据迁移为 CI Variables、Agent 环境固化为 Runner executor 镜像、通知与审批流程重接。
- 追问2：Jenkins 的"重"具体重在哪？→ 插件间兼容性（升级连锁故障）、Master 单点状态（配置全在 JENKINS_HOME）、常驻 Agent 的资源与安全治理；Pipeline as Code 后配置部分已收敛。
- 追问3：两者能否混用？→ 常见：GitLab 只做代码托管与 MR，构建发布走 Jenkins（Webhook 触发）；或反之用 Jenkins 编排、GitLab CI 做部分子任务，用 trigger 集成。

## 五、监控日志与发布策略

### Q38｜Prometheus 的架构与工作原理是什么？Grafana 在其中扮演什么角色？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- 核心模型：**拉取（pull）**——Prometheus Server 周期性抓取各目标暴露的 `/metrics` HTTP 端点（默认 15s），指标以"指标名+标签集"的多维时间序列存储（内置 TSDB）。
- 组件构成：Prometheus Server（抓取+存储+查询 PromQL）、**Exporter**（暴露指标的探针：node_exporter、mysqld_exporter、jmx_exporter）、**Pushgateway**（短生命周期任务主动推送）、**Alertmanager**（告警去重/分组/路由/静默）、Grafana（可视化看板）。
- 服务发现：静态配置或动态发现（K8s SD/Consul），配合注解 `prometheus.io/scrape: "true"` 自动发现 Pod。
- 告警链路：告警规则（PromQL 表达式 + 持续时长）在 Server 评估 → 触发后发给 Alertmanager → 分组/抑制/静默 → 路由到邮件/钉钉/电话。
- 拉模型的意义：Server 单点主动，目标只需暴露端点（被动），健康状态即抓取结果；不适合超短任务（用 Pushgateway）。

**详细解析**
架构与数据流：
1. 采集：Server 按 service discovery 生成抓取目标列表 → HTTP GET /metrics → 文本格式指标（`http_requests_total{app="order",code="500"} 1023`）→ 存入 TSDB。
2. 查询：PromQL 按标签过滤与聚合——`sum(rate(http_requests_total[5m])) by (app)` 计算 QPS，`histogram_quantile(0.99, ...)` 计算 P99 延迟。
3. 告警：规则文件定义 `expr`（如内存使用率 > 90% for 5m），评估为 firing 后推给 Alertmanager。
4. 可视化：Grafana 连 Prometheus 为数据源，构建仪表盘（曲线/热力图/TopN），社区有大量现成 Dashboard 可导入（如 JVM、MySQL 官方看板）。

Java 生态接入（结合后端技能）：
1. Spring Boot Actuator + Micrometer：`/actuator/prometheus` 暴露 JVM（内存/GC/线程池）、HTTP 指标（延迟分布、状态码计数），开箱即用。
2. 常用指标：`jvm_memory_used_bytes`（内存）、`jvm_gc_pause_seconds`（GC）、`http_server_requests_seconds`（接口延迟）、`hikaricp_connections_pending`（连接池等待——连接池不足的早期信号）。
3. 自定义业务指标：Counter（订单量）、Timer（核心操作耗时）、Gauge（当前在线人数），指标命名带业务维度标签。

Alertmanager 的三大能力（面试常问细节）：
1. **分组（group_by）**：同一告警的多实例合并成一条通知（300 个 Pod 挂了发一条而不是三百条）。
2. **抑制（inhibit）**：高级别告警抑制低级别（机房断电时不再逐机报内存告警）。
3. **静默（silence）**：变更窗口临时屏蔽告警，避免误报轰炸。

易错点：
1. 指标基数（cardinality）爆炸：给指标打高基数标签（user_id、order_id）导致时间序列数百万条，内存与查询崩溃——标签取值必须是有限集合。
2. Pull 模型下"目标挂了"表现为抓取失败（up==0），要配 up 指标告警；不是所有问题都能等抓取间隔发现。
3. Prometheus 单机存储（本地 TSDB），长期存储用 Thanos/VictoriaMetrics/Mimir；Prometheus 本身不是分布式集群。

**高频追问**
- 追问1：Pull 与 Push 的区别及 Prometheus 选 Pull 的原因？→ Pull 由 Server 统一节奏（时间对齐、便于水平对比），目标故障表现为抓取失败（可检测"静默死亡"）；Push 适合瞬态任务（cron job 存在几秒），所以补 Pushgateway。
- 追问2：Prometheus 如何发现 K8s 里的采集目标？→ 与 apiserver 集成的 K8s 服务发现（pod/service/endpoints 角色），通过 Pod 注解与 Service label 过滤，自动跟随 Pod 扩缩与漂移。
- 追问3：P99 与平均延迟为什么要同时看？→ 平均值掩盖长尾，P99 反映最差 1% 用户体验（大促时的真实瓶颈）；直方图（histogram）指标支持任意分位数计算。

### Q39｜ELK / EFK 日志体系的架构是什么？日志如何采集与流转？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- ELK 三件套：**Elasticsearch**（分布式搜索/存储引擎，倒排索引，负责日志存储与检索）、**Logstash**（采集与解析管道：filter/grok 解析、字段加工）、**Kibana**（可视化查询与仪表盘）。
- EFK：采集端用 **Fluentd / Fluent Bit** 替代 Logstash（资源占用小、K8s 亲和），Fluent Bit 常作为轻量采集器、Fluentd 做聚合层。
- 典型生产架构：Filebeat/Fluent Bit（节点采集）→ **Kafka**（削峰缓冲，可选）→ Logstash（解析/富化）→ ES（存储索引）→ Kibana（查询）。
- K8s 采集模式：应用输出 **stdout/stderr** → 容器运行时写到节点 `/var/log/containers/` → **DaemonSet 方式**在每个节点跑采集器（Fluent Bit）统一收集。
- 关键实践：日志结构化（JSON 格式，统一字段规范）、traceId 贯穿全链路（日志与链路追踪打通）、索引按天滚动 + ILM 生命周期（热→温→冷→删除）、采集不丢不重（重试与幂等 ID）。

**详细解析**
架构组件职责与数据流：
1. **采集层**（Filebeat/Fluent Bit）：节点级采集，轻量、低内存，按行读取日志文件 → 加元数据（pod/namespace/容器名）→ 转发。
2. **缓冲层**（Kafka，中大规模必备）：日志洪峰（大促/故障时日志暴涨）时削峰，解耦采集与解析速率，故障时 Logstash 重启不丢日志。
3. **解析层**（Logstash）：grok 正则解析非结构化日志为字段、时间标准化、类型转换、路由到不同 ES 索引（按业务/级别）。
4. **存储层**（ES）：索引按天（app-2026.12.28），分片副本规划，ILM 自动滚动删除（如保留 30 天）控制存储成本。
5. **展示层**（Kibana）：检索（字段过滤/全文搜索）、Discover 排查、仪表盘（错误率趋势）、告警联动。

与 Java 应用的衔接：
1. 输出规范：应用日志写 stdout（K8s）或文件（VM），格式建议 JSON（logback 配 logstash-encoder），字段统一：timestamp、level、service、traceId、spanId、message、k8s 元数据。
2. traceId 落地：微服务内由链路框架（SkyWalking/OTel/Sleuth）生成并透传，日志与追踪互相跳转——"看到慢日志 → 一键跳到调用链"是排错效率的关键。
3. MDC 上下文：Java 侧把请求上下文（用户 ID、订单号）放进 MDC 随每行日志输出，便于按业务维度检索。

易错点：
1. 多行日志（Java 堆栈）被按行切割：采集器需配多行合并规则（按时间戳或缩进聚合），否则一条异常变几百条日志。
2. 采集器 DaemonSet 采集 stdout 是读节点文件，容器日志的默认轮转（docker json-file 10MB）会截断历史——调整运行时日志轮转参数或采集器监听 inode。
3. ES 写入瓶颈： bulk 批量大小、refresh_interval 调优、副本与分片数评估；写入拒绝（429）多见于洪峰期无 Kafka 缓冲。

**高频追问**
- 追问1：sidecar 采集与 DaemonSet 采集如何选择？→ DaemonSet 一节点一实例、共享节点日志，资源省、统一管理（首选）；sidecar 按应用隔离（多租户/特殊格式/独立消费），成本高但灵活。
- 追问2：日志文件写本地还是 stdout？→ K8s 标准：stdout 由运行时落盘并由 DaemonSet 收集，应用无需知道日志去哪；文件方式适合传统 VM 或需要复杂切分策略的场景（logrotate）。
- 追问3：ES 慢查询如何优化？→ 限定时间范围与索引、用 term/keyword 精确过滤代替全文通配、避免深分页（search_after）、字段分词策略合理（message 全文、traceId keyword）。

### Q40｜可观测性三大支柱（Metrics / Logging / Tracing）分别解决什么问题？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- **Metrics（指标）**：聚合数值的时间序列，回答"**系统整体健康吗**"（QPS、延迟分位、错误率、资源水位），成本低、可告警——Prometheus。
- **Logging（日志）**：离散事件的详细文本记录，回答"**具体发生了什么**"（异常堆栈、业务上下文），信息量大、按需检索——ELK/EFK。
- **Tracing（链路追踪）**：一次请求跨服务调用的路径与耗时分布，回答"**慢在哪一环**"（调用拓扑、各 span 耗时），定位跨服务瓶颈——SkyWalking/Jaeger/Zipkin。
- 三者关系：告警从 Metrics 发现异常 → 日志查异常现场细节 → Tracing 还原请求路径，互相以 traceId/时间窗关联。
- 统一趋势：**OpenTelemetry**（OTel）统一三支柱的 SDK/协议/采集（Collector），厂商无关，逐步替代各框架自研探针。

**详细解析**
三大支柱对比表：

| 支柱 | 数据形态 | 回答问题 | 存储/查询 | 成本特点 |
| --- | --- | --- | --- | --- |
| Metrics | 预聚合数值序列 | 是否异常、趋势如何 | 时序库（Prometheus），压缩率高 | 低，适合全局监控与告警 |
| Logging | 逐条事件文本 | 事件细节与上下文 | ES 全文索引 | 高，采样与分级保留 |
| Tracing | 带层级关系的 span 树 | 路径、耗时分布、依赖拓扑 | 链路库（ES/Cassandra/ClickHouse） | 中，按采样率控制 |

Tracing 的核心概念（Java 后端面试重点）：
1. **Trace**：一次请求的完整调用链，全局唯一 traceId。
2. **Span**：链路中的一个操作（HTTP 调用、SQL、缓存访问），记录开始/结束时间与父子关系，spanId/parentSpanId 构成树。
3. **上下文透传**：跨进程经 HTTP 头（W3C traceparent）/ RPC 附件传递；同进程经线程上下文传递——**线程池/异步场景丢上下文**是 Java 链路追踪的经典坑（需要装饰线程池）。
4. **采样策略**：全量采样成本高，生产常用头部采样（入口决定）+ 尾部采样（按错误/慢请求保留），保证"出问题的链路一定被采到"。
5. 主流选型：SkyWalking（国内主流，Java agent 零侵入）、Jaeger/Zipkin（云原生生态）、OTel 作为标准 instrumentation。

三者关联的实战价值（面试加分叙述）：
1. 一个接口 500：Metrics 发现错误率飙升（告警）→ 按时间窗与 traceId 过滤日志找到异常堆栈 → Tracing 看这条请求链上哪一环耗时/报错 → 定位到下游超时引发的重试风暴。
2. traceId 是三支柱的连接键：日志带 traceId、Metrics 可带聚合维度，Tracing 提供路径与上下文。

**高频追问**
- 追问1：SLI/SLO 与三大支柱的关系？→ SLI 是从 Metrics 计算的服务质量指标（成功率、P99 延迟），SLO 是其目标值；基于 SLO 的告警（错误预算）比阈值告警更科学。
- 追问2：为什么 Java 异步代码容易丢 traceId？→ traceId 存在 ThreadLocal，线程池复用新线程取不到父上下文；需用支持上下文传递的线程池包装（OTel/TransmittableThreadLocal），这是排查"日志断链"的第一步。
- 追问3：OpenTelemetry 解决了什么？→ 三支柱的 API/SDK/导出协议统一，应用只接入一次，后端（存储与展示）可替换；避免被某一 APM 厂商锁定。

### Q41｜蓝绿发布、滚动发布、灰度（金丝雀）发布的区别与实施方式是什么？　`难度 ★★★☆☆`　`频率 高频`

**答案速记**
- **蓝绿发布**：新旧两套完整环境并存，验证蓝（新）环境后**一次性切流**到蓝，绿保留作回滚；切换秒级、回滚即切回，但资源占用翻倍、数据库兼容需提前处理。
- **滚动发布**：按批次逐个替换实例（K8s Deployment 默认），资源省、全程有服务能力，但新旧版本长时间共存、回滚速度中等（再滚动一轮）。
- **灰度/金丝雀**：新版先接**小比例流量**（1%~10%）或特定人群（内部/白名单），观察核心指标（错误率、延迟）正常后逐步放大到全量；风险最小、周期最长。
- 实施支撑：K8s 滚动=Deployment 原生；金丝雀=双 Deployment + Service 选择器/Ingress 权重注解；精确按权重/header 切流=Service Mesh（Istio）或 API 网关。
- 选型原则：常规业务滚动即可；高风险变更（大促前核心链路、重构）用金丝雀；需要极快回滚与环境隔离用蓝绿；任何方式都要有自动指标校验与一键回滚。

**详细解析**
三种策略对比表（核心考点）：

| 维度 | 蓝绿 | 滚动 | 灰度/金丝雀 |
| --- | --- | --- | --- |
| 资源成本 | 高（两套环境） | 低（渐进替换） | 低～中（少量新实例） |
| 切换速度 | 秒级（切网关/负载） | 渐进（按批次） | 渐进（按流量比例） |
| 回滚速度 | 秒级（切回） | 中（反向滚动） | 快（权重归零） |
| 版本共存时间 | 切换瞬间短 | 全程共存 | 可控（灰度期长） |
| 流量控制粒度 | 全量二选一 | 按实例批次 | 按比例/按用户精细 |
| 主要风险 | 切换瞬间全局生效、DB 兼容 | 共存期兼容问题 | 灰度指标观察依赖完善 |
| 适用场景 | 环境级发布、重大变更 | 常规无状态服务 | 高风险变更、A/B 实验 |

各策略的 K8s/工程实施：
1. **滚动发布**：Deployment 的 maxSurge/maxUnavailable 控制批次；配合 readinessProbe 保证"新实例 Ready 才继续"；发布速度与可用性的平衡由这两个参数调节。
2. **金丝雀实施一（原生轻量）**：新旧两个 Deployment（stable/canary）共享一个 Service 的 selector，按**副本比例**近似分配流量（1 个灰度 Pod 对 9 个稳定 Pod ≈ 10%）；发布验证后替换镜像并扩满。
3. **金丝雀实施二（Ingress 权重）**：nginx-ingress 的 canary 注解按 weight 精确控流，支持按 header/cookie 指定人群（内部员工先体验）。
4. **金丝雀实施三（Service Mesh）**：Istio VirtualService 按 weight/header 路由，粒度与观测能力最强，代价是引入 mesh 的复杂度。
5. **蓝绿实施**：两套 Deployment + 两个 Service，网关/LB 指向活跃 Service，切换时改指向；数据库 schema 必须向下兼容（两版应用同时在线），通常靠"加字段不删字段"的 expand-contract 节奏。

灰度期间的自动验证（金丝雀的灵魂）：
1. 观察指标：新版实例的错误率、P99 延迟与旧版对比（Prometheus 按 version 标签拆分）。
2. 自动化：Argo Rollouts/Flagger 等工具内置"灰度 → 指标分析（对比基线）→ 通过则加量 / 不达标自动回滚"的闭环，把人工看大盘升级为自动决策。
3. 放量节奏示例：1% → 5% → 25% → 50% → 100%，每档观察 10~30 分钟核心指标。

易错点：
1. 灰度按副本比例是"近似均匀"而非精确权重（长连接/会话粘滞会破坏比例），需要精确控流上 Ingress/Mesh。
2. 蓝绿的"资源翻倍"不仅指应用：数据库变更不可蓝绿，必须兼容两代应用（新代码读旧库结构要能跑），这是蓝绿落地的真正难点。
3. 缓存与配置：新版本上线若依赖缓存预热，灰度小实例未预热会指标虚差，预热逻辑要在灰度前评估。

**高频追问**
- 追问1：灰度期间发现问题怎么回滚？→ 流量权重立即归零（Ingress/Mesh 一条规则变更，秒级），灰度实例可保留现场排查；滚动发布则 rollout undo。
- 追问2：如何做到"只让内部员工访问新版本"？→ 按 header/cookie 路由（nginx canary 的 header 触发规则、Istio 按 header 匹配），配合登录态注入标识。
- 追问3：三种方式与"发布速度"的矛盾如何权衡？→ 频次越高越倾向滚动+金丝雀自动化（Argo Rollouts），人工审批环节越少；关键在自动化验证与回滚的可靠性，而不是策略名称。

### Q42｜回滚策略与版本管理如何设计？数据库变更如何安全回滚？　`难度 ★★★☆☆`　`频率 中频`

**答案速记**
- 回滚的对象分层：**应用回滚**（部署旧版本镜像）、**配置回滚**（配置中心/ConfigMap 恢复）、**数据回滚**（只补不删，谨慎 DML 反向操作）、**基础设施回滚**（变更单撤销）。
- 前提是版本可追溯：镜像 tag 唯一且不可覆盖（构建号/commit），部署记录（何时、谁、哪个版本）入平台，回滚即"重新部署指定旧版本"，一条命令完成。
- K8s 回滚：`kubectl rollout undo deployment/xxx`（上一版）或 `--to-revision`；Helm：`helm rollback <release> <rev>`（整 Chart 级）；GitOps：配置仓库 revert 提交，Argo CD 自动同步。
- **数据库变更安全模式（expand-contract）**：扩展期（加表/加列，旧代码不感知）→ 切换期（新代码上线用新结构）→ 收缩期（确认稳定后删旧列/旧表）；让"发布"与"删结构"分离，应用回滚不需要回滚数据结构。
- 回滚演练与自动化：回滚脚本进流水线（一键/自动触发），定期演练；"回滚比修复快"是故障处理的第一原则。

**详细解析**
版本管理的工程链条：
1. **不可变制品**：镜像一次构建处处运行，tag 含构建号与 commit（`1.4.2-20261228-a1b2c3d`），生产仓库开 immutable，杜绝"同 tag 不同内容"。
2. **部署即记录**：发布平台记录每次部署的镜像 digest、触发人、流水线链接；回滚时按记录取"上一个稳定版本"而不是凭记忆猜 tag。
3. **配置与代码同版本原则**：配置变更也走流水线与版本化（配置中心带灰度/回滚；ConfigMap 哈希命名随 Pod 模板回滚），避免"代码回滚了配置还是新的"。

数据库变更的完整安全策略（高频深挖点）：
1. **只增不删原则**：上线期间只做兼容性 DDL（加列带默认值、新表、加索引 online），删改（删列、改类型、收窄约束）延后到稳定期单独变更。
2. **expand-contract 节奏**：
   - Expand：发布 v1.4 前，DBA 先执行"加列"（对旧版本透明）；
   - Deploy：新版本使用新列上线；
   - Contract：观察期后（如一周），执行"删旧列"变更，此后旧版本已不可用。
   - 好处：应用回滚到 v1.3 时旧列还在，无需数据回滚。
3. **大表变更纪律**：加索引/改列用 online DDL（MySQL 8.0 instant/gh-ost/pt-osc），避开业务高峰，预估锁表与主从延迟风险。
4. **数据订正三原则**：先备份（变更前快照/记录 affected 行）、可执行反向 SQL、灰度小批量执行观察。

回滚决策流程（与 Q43 故障处理衔接）：
1. 故障确认 → 先止血（回滚/降级/扩容）后查根因。
2. 判断"新版本引入"还是"存量问题"：发布时间窗与故障时间关联、灰度实例指标对比。
3. 应用可回滚但数据已写入新结构：expand 模式下回滚安全；若做了破坏性变更（contract 已执行），回滚会失败——这就是为什么收缩必须延后。

易错点：
1. "回滚"与"重新部署"混淆：K8s rollout undo 回滚 Pod 模板，但 ConfigMap/Secret/Ingress 变更不在其内——整包回滚用 Helm rollback 或 GitOps revert。
2. 缓存未随回滚：新版本写入的缓存结构（序列化格式）旧版本读不了，回滚后需评估缓存清理或版本化 key。
3. 回滚太依赖人工：生产要求回滚命令预置在发布平台（一键），故障时 1 分钟内可执行，而不是现写脚本。

**高频追问**
- 追问1：为什么"删字段"是最危险的操作？→ 删除后应用回滚即报错（SQL 列不存在），且数据不可恢复；所以收缩期变更必须独立评估、独立窗口、可随时取消。
- 追问2：发布后发现新版本有 bug 但订单已写入新表，如何处理？→ 应用回滚同时保证新表数据可达：旧版本逻辑通常不感知新表，可临时做数据同步/补偿任务把新表数据回填旧结构，或热修复而非回滚。
- 追问3：Helm rollback 与 rollout undo 该用哪个？→ 应用内变更（镜像）用 rollout undo 更快；Chart 级多资源变更（新增了 Ingress/ConfigMap）用 helm rollback 完整恢复，避免资源残留。

### Q43｜线上故障排查的通用思路是什么？从告警到定位如何分层推进？　`难度 ★★★★☆`　`频率 高频`

**答案速记**
- 第一原则：**先止血，后定位**——影响面大时立即回滚/降级/扩容/切流量恢复服务，恢复后复盘定位，不要"边修边查"拖长故障时间。
- 确认影响面：什么接口/多少用户/什么时间段，关联最近变更（发布、配置、DB 变更），"有没有刚做过变更"是第一问。
- 分层排查路径（自上而下）：DNS/网络 → 入口层（LB/网关）→ 应用层（JVM/线程池/GC/连接池）→ 中间件层（Redis/MQ/注册中心）→ 存储层（慢 SQL/锁/磁盘 IO）。
- 三支柱工具配合：Metrics 定异常环节（哪项指标先抖）→ Logging 看异常明细（traceId 串起整条请求）→ Tracing 看调用链耗时分布（哪一环慢/报错）。
- 定位手段到主机/进程：top/vmstat 看 CPU 与负载 → jstat/jstack/GC 日志看 JVM → MySQL 慢查询/锁等待 → 网络抓包；每层都有"先看监控再动手"的纪律。
- 事后闭环：故障复盘（时间线、根因、改进项）+ 监控告警补盲 + 预案沉淀，把同类故障从"人肉排查"变成"自动化预案"。

**详细解析**
标准排查流程（背熟五步）：
1. **确认告警与影响面**：告警内容（哪项指标、哪些实例）、业务侧现象（错误率？延迟？数据错误？）、波及范围（单服务还是全链路），同时拉起故障群与值班经理。
2. **检查最近变更**：发布记录（是否刚发版/灰度中）、配置变更（配置中心推送记录）、DB/缓存变更、网络设备变更——变更关联是最快的线索，多数故障源于变更。
3. **快速止血**：变更相关→回滚（最确定性）；流量过大→限流/扩容；下游故障→降级/切换备用；数据异常→暂停写入+冻结任务。止血动作要有预案，不临时发明。
4. **分层定位**（止血后继续）：
   - 入口层：网关错误码分布（502/504=下游，499=客户端放弃，429=限流）、LB 健康检查是否摘除实例。
   - 应用层：实例维度对比（个别实例异常→漂移/宿主机问题；全体异常→版本/配置/依赖）；JVM：GC 频率与停顿、线程池 active/max、堆外内存。
   - 中间件层：Redis 慢命令与命中率、MQ 堆积与消费延迟、注册中心实例列表漂移。
   - 存储层：慢 SQL（执行计划）、锁等待（show engine innodb status）、连接数打满、磁盘 IO/容量。
5. **根因确认与复盘**：形成"现象→证据链→根因→修复"的闭环叙述，输出改进项（监控盲区、预案缺失、变更流程漏洞），限期落地。

分层排查的工具矩阵（Java 视角）：

| 层次 | 现象 | 关键命令/面板 |
| --- | --- | --- |
| 网络/DNS | 连接超时、解析失败 | ping/telnet、抓包 tcpdump、CoreDNS 监控 |
| 入口层 | 全局 5xx | 网关/Nginx 状态码分布、Ingress 指标 |
| 应用 JVM | 接口卡顿、请求堆积 | top、jstat -gcutil、jstack（锁/GC 线程）、Arthas |
| 连接池 | 获取连接超时 | Hikari 面板（pending 线程）、maxLifetime 配置 |
| 缓存 | 大量回源、热 key | Redis 慢日志、命中率、bigkey 扫描 |
| 数据库 | 慢查询、锁等待 | 慢查询日志、explain、information_schema 锁视图 |
| 消息 | 消费延迟、堆积 | MQ 控制台 lag、消费线程栈 |

典型故障案例的排查叙述（面试可直接讲）：
1. "接口超时告警 → 发布 10 分钟后发生 → rollout undo 回滚恢复 → 日志显示大量连接池获取超时 → Tracing 显示 DB 查询从 5ms 升到 2s → 慢查询日志发现新版本 SQL 缺索引 → 结论：新 SQL 未评审索引，改进：发布门禁增加 SQL 审核与压测"。
2. 全链路雪崩的叙述：下游慢 → 线程池满 → 上游请求堆积 → 连接池耗尽 → 级联超时；根因常是"无超时/无降级/重试放大"，预案是熔断降级与合理的超时预算。

易错点：
1. 只盯单台机器：个别实例异常优先怀疑宿主机（内存碎片、磁盘、网络），不要盲目调应用参数。
2. 忽略"静默依赖"：定时任务、异步消费、二级缓存的异常不直接表现为接口错误率，要有独立监控。
3. 排查期间重复制造故障：大范围重启、随手 kill、现场未保留就清日志——先保留现场（日志快照、线程 dump、heap dump）再操作。

**高频追问**
- 追问1：CPU 100% 但应用响应正常，要不要处理？→ 区分 busy（有吞吐）与 spinning（空转）：看线程在做什么（jstack），GC 线程高→大对象/内存问题；业务线程满但吞吐正常可能只是容量水位高，按扩容预案处理。
- 追问2：如何快速判断故障是应用层还是网络层？→ 同机 `curl localhost:port`（绕过网络）与跨机 curl 对比；再 ping/traceroute/telnet 分离连通性与应用响应；K8s 内从同 Pod/跨 Pod 双向测。
- 追问3：告警太多导致"狼来了"怎么办？→ 收敛：按 SLO 定义告警（少而准）、分级（电话/PIM/IM）、分组抑制与静默；对重复告警做根因合并，把"通知"升级为"可执行的预案链接"。

### Q44｜DevOps 文化建设与自动化测试在流水线中的位置是什么？　`难度 ★★☆☆☆`　`频率 低频`

**答案速记**
- DevOps 本质是**文化 + 流程 + 工具**：打破 Dev 与 Ops 的墙，共同对"从提交到上线运行"全程负责（You build it, you run it），用自动化把重复工作交机器、把人留给高价值决策。
- 文化支柱：共享责任（不做"甩锅式"交接）、持续改进（复盘文化、度量驱动）、快速反馈（告警/流水线结果即时可见）、变更最小化（小步提交、小批量发布）。
- 自动化测试金字塔：**单元测试（大量、快）→ 集成/接口测试（中量）→ E2E/UI 测试（少量、慢）**，比例参考 70/20/10，越往下越稳定越快。
- 流水线中的位置：单测在**构建阶段**（提交后分钟级，门禁阻断）、接口自动化在**部署测试环境后**（回归主链路）、E2E 在**预发/发版前**（覆盖关键用户旅程）、安全扫描贯穿（SAST 构建期 + 依赖扫描）。
- 度量指标：构建成功率、流水线时长（<10 分钟为宜）、部署频次、变更前置时间（commit→prod）、MTTR、变更失败率——DORA 四指标是行业基准。

**详细解析**
测试在流水线各阶段的具体落位：

| 阶段 | 测试类型 | 触发时机 | 失败动作 |
| --- | --- | --- | --- |
| 提交（构建） | 编译 + 单元测试 + lint | 每次 push/MR | 阻断合并（门禁） |
| 构建后 | SAST 静态扫描、依赖 CVE 扫描 | 每次构建 | 高危阻断 |
| 部署测试环境 | 接口自动化回归（核心链路）、契约测试 | 环境部署完成后 | 阻断晋升预发 |
| 预发 | E2E 关键路径、性能基准（可定时） | 发版前 | 人工决策 |
| 生产 | 冒烟测试（健康检查+核心接口）、灰度指标观察 | 发布后自动 | 不达标自动回滚 |

单元测试的门禁化（Java 技术栈）：
1. JUnit + Mockito 单测与代码同仓库，`mvn test` 挂在流水线 Test 阶段，junit 插件收集报告（Q33）。
2. 覆盖率用 JaCoCo 统计，质量门禁卡**增量覆盖率**（新代码必须被覆盖）而不是全量（历史包袱不阻塞当下）。
3. 测试纪律：测试随代码走（同一 MR）、失败优先修测试、禁止"跳过测试的发布"常态化为流程。

DevOps 文化落地的实践抓手（回答时避免空谈文化）：
1. **流水线即标准**：所有项目走统一模板（共享库），环境配置代码化（IaC），"能自动的不手做"。
2. **变更流程线上化**：发布单、审批、灰度比例、回滚预案都在平台完成，操作有记录可审计。
3. **无责复盘**：故障复盘聚焦系统改进（监控、预案、自动化）而非追责个人，复盘结论必须转化为任务。
4. **度量牵引**：DORA 四指标（部署频率、变更前置时间、变更失败率、MTTR）定期回顾，找瓶颈环节立项改进。
5. **质量左移**：需求阶段评审可测性、接口先行（契约测试）、测试用例与代码同 MR 提交。

**高频追问**
- 追问1：测试金字塔为什么 UI/E2E 要少？→ 慢、脆（易受 UI 变动影响）、维护成本高；E2E 只守关键用户旅程，业务规则回归下沉到接口与单测。
- 追问2：单测覆盖率 100% 是否等于质量好？→ 不等：覆盖率只证明"代码被执行"，不证明"断言正确/场景齐全"；覆盖率高而断言弱是常见假象，还要看变异测试与评审。
- 追问3：DevOps 与 SRE 的关系？→ SRE 是 DevOps 理念在 Google 的工程化实践：以软件方法运营系统（错误预算、SLO 驱动、自动化优先），可视为 DevOps 的一种具体实现路径。
