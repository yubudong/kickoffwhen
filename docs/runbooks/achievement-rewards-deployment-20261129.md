# 2026-11-29 成长奖励申请上线

功能于2026-11-29 14:43:25 UTC（Asia/Singapore / 北京时间22:43:25）上线；最终会话入口修正于14:54:55 UTC（本地22:54:55）完成，地址 https://kickoffwhen.com/。

## 版本与范围

- 镜像`family-learning:20261129-achievement-rewards-r2`，ID`sha256:a82e847ef1677141e5018c79b03b5aca733ef00348fb073aead1e34d8b001a52`。
- 功能提交`512dad8`，[PR #10](https://github.com/yubudong/kickoffwhen/pull/10)合并main（`3570f17dcd48fcd8a3007071f34254f5d302db41`），PR与main CI通过。最终入口修正提交`c0c1b73`，追加失效会话跳转/有效会话单元测试，CI通过。
- 源码包SHA-256 `6ed7dedec461aae70d7e82df48a9bfaa68d141448cdc560f3efc5b1f13631562`。
- 最终发布目录`/root/family-learning/releases/20261129-achievement-rewards-r2`；上一镜像`family-learning:20261128-task-templates`保留。
- Compose/env仍在`/root/family-learning/releases/20260922-recording1/ops`，仅更新APP_IMAGE。Caddy/DNS、SMTP/Azure、生产数据库/媒体卷及其他项目未改。

## 使用流程

孩子从首页或伙伴页进入[申请成长奖励](https://kickoffwhen.com/child/achievement-rewards)：

1. 新建草稿，选择奖状/考试进步/比赛/其他成长，写标题、发生日期、说明及最多20张证明。考试填写科目、本次分数/满分，上次分数与对应满分可选。
2. 可以先保存草稿，提交需确认；待审核内容固定，若要改动先撤回。家长退回补充则在原申请继续，旧提交和意见保持。
3. 家长在[家长中心](https://kickoffwhen.com/parent)看到待审核数量，进入[审核页](https://kickoffwhen.com/parent/achievement-rewards)查看说明、分数、图片、相关申请与重复提示。
4. 家长填写奖励星币和鼓励语，确认通过后直接到账。也可写明要求退回补充，或写原因不予奖励。孩子不填写金额，不按分差自动发奖。
5. 获批显示金额和鼓励语，伙伴/成长记录账本显示成长奖励、申请标题、金额、说明及申请链接。只增加星币，成长/投喂/冻结值不变，不需要再兑现。

家长金额快捷5/10/20/50星币，可输入1至10000整数。重复提示不自动拒绝；同类型、30天内标题规范化相同，或7天内同科目考试供家长核对。申请页最近100份，待审核/待补充优先，计数全量；首页待补充不限任务日期。

## 数据与权限

`0032_busy_nitro.sql`新增申请、提交快照、命令/审核审计和证明上传四表，生产迁移32→33、业务表59→63。原表/字段/记录不改写。

修改按child→wallet→request锁顺序。审核通过、申请终态、唯一来源`achievement:<requestId>`账本行及星币增加同一事务提交。创建/保存/提交/撤回/审核命令带指纹和commandId；revision/round阻止旧页面和双亲并发覆盖。已奖励和未通过为终态，补充留在原申请，多轮不可变提交快照。

孩子仅自己申请/历史/图片；家长仅会话家庭范围。未提交草稿与补充期间尚未重新提交的编辑对家长隐藏，家长投影从最新已提交快照读取。家长只可读取已被某次提交引用的证明文件；私有文件存储沿用现有媒体目录和no-store鉴权接口。

图片真实解码、像素/大小限制、旋转与压缩成JPEG；引用最多20张，单图网络中断重试不重复保存。客户端未保存退出提醒，敏感草稿不放localStorage，页面按钮等待客户端初始化后可用。

## 验证

- 334单元、236集成、44项Chrome/WebKit全站浏览器、5项Python备份安全测试及typecheck/lint/生产构建通过。
- 新服务测试覆盖草稿隐藏/冻结/撤回/补充/终态、分数日期/角色/证明校验、未提交图片隐藏、原提交意见保持、重复提示、父母并发/撤回抢先、唯一账本源及仅星币。
- 浏览器实际走多图上传丢响应重试、草稿刷新、撤回重提、补充、批准丢响应重试/重复提交、账本、重复提示和拒绝、390px手机布局。
- 完整词库下修正旧键盘E2E的“搜索结果最后一项”歧义：改用唯一测试短语/精确选择和cardId断言，避免误选pencil box。不改生产词库或键盘规则。
- 847个上线前生产文件与da1bee5逐项核对。锁定备份，恢复到internal隔离DB/媒体卷验证完整性，再迁移候选镜像；原59表旧列/记录指纹保持。
- 候选镜像真实HTTP验证成长申请草稿/证明隐私、补充重提、拒绝、原子发奖仅一次、星币+20而成长/冻结/投喂不变、账本源、重复提示和兄弟隔离，并复验原模板/作业批改/纸笔与键盘听写/习惯/伙伴/兑换/PWA全链路。
- 合成家庭和测试奖励仅在恢复库，没有向生产写入测试模板/申请/钱包数据，没有发送真实邮件或调用真实TTS/AI。

### 会话入口收尾

初次公网访问发现未选择孩子时页面虽被layout拦截，page并行执行会额外记录CHILD_SESSION_INVALID。已显式将预期失效会话重定向到孩子选择页，真实服务错误仍抛出；有效会话正常展示。该修正不改金融服务、表或迁移。最终镜像再次恢复当前63表备份并逐表核对，完整API演练及匿名页面307、无会话错误日志通过。保留首次镜像和备份，不覆盖后续申请/钱包记录。

## 备份、数据保持与运行

- `/root/backups/kickoffwhen/20261129-achievement-rewards-rehearsal`
- `/root/backups/kickoffwhen/20261129-achievement-rewards-cutover`
- `/root/backups/kickoffwhen/20261129-achievement-rewards-r2-rehearsal`
- `/root/backups/kickoffwhen/20261129-achievement-rewards-r2-cutover`

共享锁`/run/lock/family-learning-backup.lock`，目录0700、文件0600，包含custom DB dump、媒体、配置、原表/列指纹和文件SHA-256。正式切换重做最新时点备份。

上线时保持25,503卡片、506媒体文件、73历史任务奖励/82历史积分合计、2伙伴/2记忆，原任务/模板/批注/复习/钱包记录保持。数值是快照时点，不限制后续正常增长。新增奖励采用独立growth_entries来源，不重写历史todo_rewards。

863生产文件与源码SHA-256一致。Web healthy、Worker running；重启0、错误日志指标0。公网首页/ready正常，新增家长/孩子API匿名GET/POST 401，页面匿名307；70伙伴素材和6个PWA文件哈希一致，ecomsellerkit.com 200，Caddy哈希不变。

隔离容器/匿名DB卷/命名媒体卷/网络已精确清理，生产与两份备份保留。原自动age备份定时器和Mac小时同步保留，新增四表与证明动态纳入后续备份；不读取/上传Mac私钥。恢复规范见[备份手册](../../ops/backups/README.md)。

## 接续

以GitHub main和`.worktrees/habits-pets`为准，不用旧主目录main覆盖线上。不要重复切换或用旧库覆盖后续新学习/奖励数据。成长申请发奖保持唯一源与事务边界，不把审核状态和钱包增加拆成两个请求，也不要额外增加成长值。
