---
title: 校园网自动重连
slug: campus-autologin
category: 开源工具
tags: 校园网, 自动重连, ClashVerge, macOS, Windows, 开源工具
date: 2026-12-16
updated: 2026-12-16
summary: 分享我自用并开源的 macOS 与 Windows 双平台校园网静默自动重连工具（默认预配江苏移动 CMCC-JSLAN）：掉线 30 秒内后台重连、全程不关 Clash Verge Rev TUN、系统加密存账密防钓鱼防锁号，附六步原理流程图、其他高校抓包改参指南与双机 20 次真实重连数据。
status: 已发布
---

## 一、宿舍校园网掉线到底有多烦

住宿舍用校园网最头疼的事，就是它随时会把你踢下线。写代码写到一半、电脑休眠合盖再打开，或者凌晨跑着远程脚本，网关会话一过期整台机器就直接断网。对我来说，最磨人的是两台电脑常年开着 Clash Verge Rev 的 TUN 模式。

开着 TUN 时，校园网一旦掉线，系统自带的联网弹窗根本出不来，浏览器输门户地址也经常一直转圈。以前每次断网都得按固定顺序折腾一遍：先切到代理软件把 TUN 关掉，等系统路由恢复，再打开浏览器触发跳转、填账号密码点登录，确认放行后再把代理重新打开。人坐在电脑前顶多烦一点，要是出门在外想远程连回宿舍机器跑任务，掉一次线就彻底失联了。

为了把这件重复事彻底交给后台，我给手头的 MacBook 和 Windows 台式机分别写了一套守护脚本，跑稳以后整理脱敏开源了出来，MIT 协议，双平台目录分开，学校参数也全部抽进了配置文件。

- **GitHub 开源仓库（MIT 协议）**：[https://github.com/ESMORANG/campus-autologin](https://github.com/ESMORANG/campus-autologin)

下面这张对照图把改造前后的差别拆得很直观（点击图片可放大）：

![宿舍校园网掉线手动重连痛点与自动静默重连对照图](/kb/assets/campus-autologin/01-dorm-pain-vs-autologin.svg)

---

## 二、不关代理怎么重连：核心六步原理

刚写第一版时我踩过一个坑：直接定时发一个写死参数的 POST 登录请求。结果校园网认证页的隐藏参数 `paramStr` 每次跳转都会变，硬编码很快失效。要是哪天连了外面的公共 Wi-Fi，瞎发请求还可能把账号密码送给钓鱼热点。

后来我把整套重连流程拆成了固定的六步状态机，每 30 秒后台巡检一轮，只有每一道校验都过关才会提交认证。

![校园网自动重连六步核心原理流程图](/kb/assets/campus-autologin/02-six-step-flow.svg)

按巡检顺序，这六步各管一件事。

1. **校园网环境识别**：先判断当前是不是连在宿舍校园网上。离校回家或者切到手机热点时，脚本直接静默退出，绝不乱发探测包。macOS 端通过 `ipconfig getpacket en0` 核对 DHCP 下发的校园网 DNS（绕开新版 macOS 读取 Wi-Fi 名称需要定位权限的问题）。Windows 端连无线时严格比对 Wi-Fi 的 SSID，防止在同运营商手机热点上误触发，插网线时再回退核对物理网卡 IPv4 DNS，并自动跳过 Mihomo、Wintun、Clash 和 vEthernet 这类虚拟网卡。
2. **联网探测**：用系统自带 `curl` 带上 `--noproxy *` 访问轻量 HTTP 探测点，比如微软的 `www.msftconnecttest.com/connecttest.txt` 或苹果的 `captive.apple.com/hotspot-detect.html`。如果返回了预期的 `Microsoft Connect Test` 或 `<TITLE>Success</TITLE>`，说明网络正常，顺手把历史失败计数清零后直接结束。如果收到了 HTTP 3xx 的 `Location` 跳转头，或者正文里出现门户 HTML 劫持链接，就判定校园网已经下线。
3. **URL 清洗与防钓鱼校验**：实测江苏移动网关吐出来的跳转地址末尾经常夹带 `%0D` 或换行符，直接请求会报格式错，脚本会先把它清洗干净。紧接着校验协议必须是 `http` 或 `https`，并且跳转主机名必须精确等于配置里的 `portal_host`（默认 `wlan.jsyd139.com`）。只要遇到类似 `evil-wlan.jsyd139.com.attacker.test` 这种伪造域名，立刻中止提交并弹出安全提醒。
4. **动态拉取与表单解析**：用临时 Cookie 文件先 GET 跳转入口页，遇到带 `frameset` 套壳的门户（江苏移动正是这种结构），先提取 `mainFrame` 的子页地址再做一次域名白名单校验，然后拉取真正的登录表单页。接着按顺序解析表单里全部 `<input type="hidden">` 隐藏字段，把每次动态生成的 `paramStr` 会话令牌原样带上。macOS 端还留了一道保险：要是掉线时本机 DNS 暂时解析不出门户域名，`curl` 会通过 `--resolve` 自动回退到配置的门户 IP。
5. **静默提交与二次复验**：从系统原生加密库把账号密码读到内存里，和动态隐藏字段拼成表单正文，通过 `stdin` 管道（`curl --data-binary @-`）提交给认证接口（默认 `/authServlet`）。走标准输入而不写进命令行参数，是为了避免密码暴露在系统进程列表里。提交完不等接口返回页面瞎猜成功，而是固定等 1.5 秒再重跑一遍第 2 步联网探测，真拿到了在线响应才记为成功并弹出系统通知。
6. **防锁号冷却**：密码改过、账号欠费或者学校网关维护时，后台如果每 30 秒死磕提交，很快会被校园网锁号。脚本把失败时间戳记在本地 `state.json` 里：10 分钟滑动窗口内第 1 次失败允许下一轮重试，连续失败满 2 次就立刻暂停自动提交，弹出桌面提醒并自动用默认浏览器打开已校验的门户页，交给人手处理。等手动登录恢复在线，或者在终端跑一次 `--reset`，冷却状态就会自动解除。

---

## 三、Mac 和 Windows 双平台安装

仓库把 `macos/` 和 `windows/` 两个目录完全分开，两边共享根目录的 `config.json`，都只用系统自带组件，不需要额外装第三方依赖。唯一差别在于各自怎么在开着 Clash Verge Rev TUN 的情况下穿透代理，以及怎么实现 30 秒定时巡检。

![macOS 与 Windows 双平台校园网自动重连实现与安装对照图](/kb/assets/campus-autologin/03-dual-platform-architecture.svg)

| 对比项 | macOS 版（`macos/`） | Windows 版（`windows/`） |
| --- | --- | --- |
| **脚本与运行时** | Python 3 + 系统 `curl` | PowerShell 5.1 + 系统 `curl.exe` |
| **绕过 Clash TUN** | `curl --interface en0` 强制绑定物理 Wi-Fi 网卡 | Clash 订阅规则加 `DIRECT` 直连 + `curl.exe -4 --noproxy *` |
| **账密加密方式** | macOS 系统钥匙串（`/usr/bin/security`） | Windows 原生 DPAPI（`credential.xml` + 当前用户独占 ACL） |
| **30 秒巡检机制** | `launchd` LaunchAgent（`StartInterval: 30`） | 计划任务每 1 分钟拉起 `run-hidden.vbs`，每次跑 2 轮 × 30 秒 |
| **交互体验** | 后台静默运行，osascript 通知 | 零黑框闪烁，WinRT Toast 与托盘气泡双兜底 |

### 1. macOS 安装步骤

拉下仓库并加上执行权限。如果你正好也是江苏移动 CMCC-JSLAN，直接跑安装向导就行。其他学校先复制一份 `config.json` 改好参数再跑向导。

```bash
git clone https://github.com/ESMORANG/campus-autologin.git
cd campus-autologin
chmod +x macos/cmcc-autologin.py macos/cmcc-setup.command macos/cmcc-uninstall.command
./macos/cmcc-setup.command
```

向导会交互读取账号密码并存入 macOS 钥匙串，自动用当前仓库路径渲染出专属的 LaunchAgent 配置文件（`~/Library/LaunchAgents/com.local.cmcc-autologin.plist`），启动后台守护并跑一次 `--dry-run` 自检。日常排错主要用这几条命令：

```bash
python3 macos/cmcc-autologin.py --dry-run   # 仅测环境和钥匙串，不提交登录
python3 macos/cmcc-autologin.py --reset     # 清除连续失败冷却状态
tail -f ~/Library/Logs/campus-autologin.log # 查看运行日志
./macos/cmcc-uninstall.command              # 停用守护并清理钥匙串凭据
```

### 2. Windows 安装步骤

Windows 端因为计划任务原生最小重复间隔是 1 分钟，而且直接调 `powershell.exe` 每分钟会闪一下黑色窗口，特别影响看屏幕。所以我用了一个 10 行的 `run-hidden.vbs` 做静默外壳，让计划任务每 1 分钟无窗口拉起它，脚本内部连续跑 2 轮检查、中间隔 30 秒，并用命名 Mutex 防止两轮重叠执行，等效做到了无黑框 30 秒巡检。

安装前如果开着 Clash Verge Rev 的 TUN 模式，先参考仓库里的 `clash-verge/campus-direct-rules.yaml`，把门户域名、微软和苹果的联网探测域名以及校园网 DNS 加进 `DIRECT` 直连规则，并在 Clash 界面刷新一次当前订阅使规则生效：

```yaml
rules:
  - DOMAIN,wlan.jsyd139.com,DIRECT
  - DOMAIN,www.msftconnecttest.com,DIRECT
  - DOMAIN,captive.apple.com,DIRECT
  - IP-CIDR,211.138.195.124/32,DIRECT,no-resolve
  - IP-CIDR,221.131.143.69/32,DIRECT,no-resolve
  - IP-CIDR,112.4.0.55/32,DIRECT,no-resolve
```

规则加好后，把仓库放到一个固定目录（别放临时文件夹，计划任务会记住绝对路径），双击 `windows\setup-autologin.bat` 即可，全程不需要管理员权限。向导会把账密用 Windows DPAPI 加密存进 `windows\credential.xml` 并把文件权限锁成仅当前用户可读，注册计划任务后自动跑一遍自检。

平时如果想自检、测试门户 HTML 解析，或者临时手动进登录页又懒得关 TUN，都可以直接跑：

```powershell
powershell -ExecutionPolicy Bypass -File .\windows\campus-autologin.ps1 --dry-run
powershell -ExecutionPolicy Bypass -File .\windows\campus-autologin.ps1 --test-parse
powershell -ExecutionPolicy Bypass -File .\windows\campus-autologin.ps1 --reset
Get-Content .\windows\campus-autologin.log -Tail 30 -Wait
```

仓库的 `windows\` 目录里还附带了 `open-campus-portal.bat`（免关 TUN 一键打开认证页）和 `uninstall-autologin.bat`（一键删计划任务和加密凭据）。

---

## 四、换到其他学校怎么改参数适配

如果你们学校的校园网属于常见的网页表单认证（连上 Wi-Fi 后 302 跳转认证页，输账号密码 POST 提交即可放行，没有图形验证码），不需要改代码，复制根目录的 `config.example.json` 成 `config.json`，用浏览器抓一次包填进去就行。

![其他高校抓包字段到 config.json 配置项映射示意图](/kb/assets/campus-autologin/04-config-adaptation-map.svg)

抓包步骤很短：

1. **查网卡 DNS 和 Wi-Fi 名称**：连上校园网后，macOS 在终端跑 `ipconfig getpacket en0 | grep domain_name_server`，Windows 跑 `ipconfig /all`，把校园网下发的 IPv4 DNS 记下来，填到 `campus_dns` 和 `target_ssid`。
2. **抓一次登录 POST 请求**：在未登录状态打开浏览器，按 `F12` 切到 Network 面板并勾选 Preserve log，访问 `http://www.msftconnecttest.com/connecttest.txt` 触发门户跳转，手动填一次账密点登录。
3. **对照填 4 组字段**：在 Network 面板找到提交登录的那条 POST 记录，把 Request URL 的域名和路径填进 `portal_host`、`portal_scheme`、`portal_auth_path`。再点开 Payload 看 Form Data，把账号密码对应的字段名填进 `username_field`、`password_field`，有运营商选择项（比如 `@cmcc`、`@unicom`）就写进 `extra_form_fields`。注意 `config.json` 里只填字段名，千万别把真实账号密码写进去。

| 配置项 | 默认值（CMCC-JSLAN） | 适配其他学校怎么改 |
| --- | --- | --- |
| `target_ssid` | `CMCC-JSLAN` | 改成你校校园网 Wi-Fi 名；留空则不限 SSID |
| `campus_dns` | `["221.131.143.69", "112.4.0.55"]` | 改成 `ipconfig` 查到的本校 DHCP DNS 列表 |
| `portal_host` | `wlan.jsyd139.com` | 改成你校门户精确域名（同时作为防钓鱼白名单） |
| `portal_auth_path` | `/authServlet` | 改成 F12 抓到的 POST 登录路径 |
| `portal_fallback_ip` | `211.138.195.124` | macOS DNS 异常时的门户直连 IP，不需要可填 `""` |
| `main_frame_name` | `mainFrame` | 门户没有 `frameset` 套壳就直接填 `""` |
| `form_id` / `required_hidden_field` | `form1` / `paramStr` | 没有特定表单 ID 或动态隐藏令牌时均可填 `""` |
| `username_field` / `password_field` | `UserName` / `PassWord` | 按 F12 Form Data 里的实际参数名修改 |
| `extra_form_fields` | `{}` | 需要额外固定字段（如运营商后缀）时以键值对填写 |

改完以后先跑一次 `--dry-run`，确认环境识别、门户域名校验和凭据读取都通过，再测试断网重连。有一类情况只改配置搞不定：部分学校上了深澜 Srun 或新版锐捷前端挑战加密（提交前用 JS 对密码做 RSA/MD5 混淆），或者强制填图形验证码、短信验证码。遇到这种门户，就得对照抓包结果，自己在 `do_login` 或 `Invoke-CampusPortalLogin` 里补加密请求。

---

## 五、宿舍双机真实运行数据与日志

开源之前，我在宿舍两台机器（MacBook + Windows 台式机）上全程开着 Clash Verge Rev TUN 连续挂了近两周，一共触发了 20 次后台自动重连。下面这张图汇总了两边的真实统计和脱敏日志节选：

![双平台真实运行统计与脱敏日志对照图](/kb/assets/campus-autologin/05-real-run-stats-and-logs.svg)

| 平台 | 统计时间跨度 | 触发重连次数 | 成功 / 失败 | 单次耗时（含 1.5 秒复验） | 备注 |
| --- | --- | ---: | --- | --- | --- |
| **macOS** | 2026-12-03 至 2026-12-07 | 10 次 | **8 成功 / 2 失败** | 成功 2–3 秒为主（最长 7 秒） | 2 次均为单次复验未在线，未触发 2 连败锁号 |
| **Windows** | 2026-12-07 至 2026-12-16 | 10 次 | **10 成功 / 0 失败** | 最短 2 秒、最长 9 秒、平均 4.6 秒 | 双探测点互为兜底（微软 7 次、苹果 3 次） |

### 真实日志脱敏节选

macOS 端日志原样保留了 10 次触发记录（全程无账号、学号或密码输出）。从记录里可以看到，两次失败都发生在深夜网关波动时段，第一次复验没通后记了一次失败，没有撞到 10 分钟 2 连败红线，后面掉线重连都正常拉了回来：

```text
[2026-12-03 04:46:21] 检测到校园网掉线，开始静默重连（en0 -> wlan.jsyd139.com）...
[2026-12-03 04:46:24] ✅ 校园网静默重连成功（Clash Verge TUN 全程未中断）。
[2026-12-04 01:17:52] 检测到校园网掉线，开始静默重连（en0 -> wlan.jsyd139.com）...
[2026-12-04 01:18:06] ❌ 静默重连失败（第 1 次）：复验仍未在线
[2026-12-04 03:23:53] 检测到校园网掉线，开始静默重连（en0 -> wlan.jsyd139.com）...
[2026-12-04 03:24:00] ✅ 校园网静默重连成功（Clash Verge TUN 全程未中断）。
[2026-12-07 21:15:49] 检测到校园网掉线，开始静默重连（en0 -> wlan.jsyd139.com）...
[2026-12-07 21:15:52] ✅ 校园网静默重连成功（Clash Verge TUN 全程未中断）。
```

翻 Mac 日志的时候我也顺手抓出了原版的一个小瑕疵：早期脚本的 `log()` 函数既调用 `print()` 打到标准输出，又自己打开日志文件追加写入，偏偏 LaunchAgent 的 `plist` 里又把 `StandardOutPath` 指向了同一个日志文件，结果每条日志都被写了整整两遍。这次开源版已经修掉了：后台 LaunchAgent 统一带 `--quiet` 启动，只由脚本单次写文件并把 `StandardOutPath` 指向 `/dev/null`，异常堆栈单独落到 `.err.log`，仓库里的单元测试也加了日志单写回归校验。

Windows 端在 12 月 7 日到 12 月 16 日这 9 天多里一共捕获了 10 次 302 跳转，全部一次性认证并通过复验，单次耗时分别是 4s、2s、4s、3s、9s、3s、2s、9s、7s、3s，平均 4.6 秒。其中 7 次由微软探测点抓到跳转，另外 3 次微软探测超时时自动切到了苹果探测点兜底，脱敏节选如下：

```text
[2026-12-07 07:41:08] [INFO] Campus portal redirect detected (HTTP 302 redirect via msftconnecttest). Attempting silent auto-login...
[2026-12-07 07:41:12] [INFO] Failure cooldown state cleared (auto-login succeeded).
[2026-12-07 07:41:12] [INFO] Auto-login succeeded: Authenticated and verified (Online via msftconnecttest)
[2026-12-10 10:44:38] [INFO] Campus portal redirect detected (HTTP 302 redirect via captive-apple). Attempting silent auto-login...
[2026-12-10 10:44:47] [INFO] Failure cooldown state cleared (auto-login succeeded).
[2026-12-10 10:44:47] [INFO] Auto-login succeeded: Authenticated and verified (Online via msftconnecttest)
[2026-12-16 18:51:17] [INFO] Campus portal redirect detected (HTTP 302 redirect via msftconnecttest). Attempting silent auto-login...
[2026-12-16 18:51:20] [INFO] Failure cooldown state cleared (auto-login succeeded).
[2026-12-16 18:51:20] [INFO] Auto-login succeeded: Authenticated and verified (Online via msftconnecttest)
```

把这两套脚本稳定跑起来以后，在宿舍基本已经忘了校园网还会半夜踢人这件事。代码和配置模板都在 [ESMORANG/campus-autologin](https://github.com/ESMORANG/campus-autologin)，如果你也在用江苏移动或者同类表单认证的校园网，直接拿去改配置就行。跑通了其他高校的配置参数，也欢迎提 PR 补到示例里。
