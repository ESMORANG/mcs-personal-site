---
title: AI编程防泄漏和CI门禁
slug: ai-coding-secret-ci-gate
category: AI 工作流
tags: 防泄漏, Gitleaks, GitHooks, CI门禁, GitHubActions, 实践教程
date: 2026-12-21
updated: 2026-12-21
summary: 记录我在4个跨平台代码仓库落地Git pre-commit密钥防泄漏、Gitleaks 8.30.1扫描、GitHub Actions CI门禁和分支保护的完整配置，附7张脱敏实拍图和可复用脚本。
status: 已发布
---

## 一、四层防线和公私仓差异

用AI写代码和自动执行终端命令时，文件改动多，提交节奏也快。我平时要在macOS和Windows双端维护4个仓库，包括公开个人网站仓库`mcs-personal-site`、多机调度仓库`esmorang-agent-hub`、个人知识库仓库和1个私有业务仓库。2026年12月8日前后，我先修完了两轮代码自检暴露出的29个工程问题，随后给这4个仓库统一补上了防泄漏和CI门禁。

不少开发者以为打开GitHub自带密钥扫描就够了。2026年12月8日我专门做了公私仓对比实测。往公开仓`mcs-personal-site`临时分支推送GitHub官方合成占位串时，远端当场返回`GH013`拒收。换到同账号下的私有仓，通过`gh api`开启仓库级Secret scanning时接口返回`HTTP 422`。返回信息明确提示个人计划私有库未购买GitHub Advanced Security。把同一串测试占位符推到私有仓临时分支时，远端直接接收并没有阻拦。

单靠云端推送保护盖不住个人私有库。我给这4个仓库搭了一套四层防线，每层只管一个固定环节。整套方案全部基于开源工具和GitHub免费额度，运行成本是0元。

| 防线层级 | 触发阶段 | 核心工具或机制 | 公开仓和私有仓表现 |
| --- | --- | --- | --- |
| 第一层 | 本地`git commit`前 | `.githooks/pre-commit`加敏感文件名闸门和Gitleaks 8.30.1 | 公私仓一致，毫秒级拦截未入库改动 |
| 第二层 | 本地无Gitleaks时 | `scripts/check-staged-secrets.sh`内置Python或Node正则 | 公私仓一致，避免新设备漏装工具后裸奔 |
| 第三层 | 推送或提PR时 | GitHub Actions`CI Gate`（测试、冒烟、Gitleaks扫描） | 公私仓一致，补上本机跳过或漏配缺口 |
| 第四层 | 合并或上线前 | 分支保护规则、`deploy-pages.yml`前置测试和GitHub Push protection | 分支保护公私仓通用，免费Push protection默认覆盖公开仓 |

![mcs-personal-site仓库GitHub Actions中CI Gate三个并行任务全部绿灯的实拍](/kb/assets/ai-coding-secret-ci-gate/01-ci-gate-three-jobs-green.png "mcs-personal-site仓库CI Gate运行实拍，Site Tests、Smoke Check和Secret Scan并行跑完总耗时17秒")

四层防线的边界很清楚。密钥尽量在离开本机前拦下，坏代码尽量在进`main`和上生产前挡住。前面一层万一被绕过或漏装，后面一层还能接着截停。

---

## 二、本地pre-commit钩子和敏感文件拦截

Git自带客户端钩子，但默认目录`.git/hooks/`不会随仓库同步。双机协作时，我把钩子统一放进仓库根目录的`.githooks/`，再执行`git config --local core.hooksPath .githooks`指向该目录。以后每次拉取最新主分支，钩子逻辑就会自动同步。

入口文件`.githooks/pre-commit`只有几行，负责定位仓库根目录并调用`scripts/check-staged-secrets.sh`。扫描脚本按顺序执行三段检查。

1. **敏感文件名闸门**：脚本读取`git diff --cached --name-only`清单，只要暂存区出现`.env`或`.env.*`就会立刻终止提交，同时放行`.env.example`和`.env.template`等样例文件。本机凭据文件（`config.local.json`、`vault.json`、`.wrangler/*`）和私钥证书（`*.pem`、`*.key`、`*.p12`、`*.keystore`）同样会被拦下。这一步不依赖外部工具，没装扫描器也会生效。
2. **Gitleaks暂存区扫描**：脚本会依次排查Homebrew、`/usr/local/bin`、Scoop和WinGet目录，找到后运行`gitleaks git --pre-commit --staged --redact=100 --no-banner -v`并加载根目录`.gitleaks.toml`。加上`--redact=100`以后，终端绝不回显明文凭据，只输出规则名、行号和`REDACTED`。
3. **跨平台正则回退扫描**：新装系统的电脑万一还没装Gitleaks，脚本会先打印安装命令。接着自动切到内置Python 3或Node正则扫描器。扫描器会检查新增行是否命中私钥头、`AKIA`、`ghp_`、`github_pat_`、`sk-proj-`、`AIza`或长`Bearer`令牌。

为了减少双机重复配置，仓库内置了macOS和Windows两套初始化脚本。macOS安装完`brew install gitleaks`后，跑下面这条命令即可一次启用同级目录4个仓库的本地钩子。

```bash
bash scripts/setup-git-hooks.sh --all-repos
```

Windows执行PowerShell脚本时，程序会依次尝试`winget`和`scoop`安装Gitleaks。如果两个包管理器都失败，脚本会从GitHub Releases拉取固定版本`v8.30.1`。解压前先校验官方`checksums.txt`中的SHA256摘要，核对无误后才写入用户`PATH`。

```powershell
pwsh scripts/setup-git-hooks.ps1 -AllRepos
```

![本地沙箱仓库实测pre-commit敏感文件闸门和Gitleaks 8.30.1拦截合成测试Token的终端输出](/kb/assets/ai-coding-secret-ci-gate/02-precommit-secret-block-demo.png "本机沙箱仓库实测输出：.env文件被文件名闸门直接拦截，合成测试Token在14.7ms内被Gitleaks识别并全程REDACTED")

上面这张图来自本地临时沙箱仓库实测。第一次暂存`.env`后，文件名闸门立刻报停并给出`git reset HEAD --`移出命令。第二次在`demo.js`写入无权限合成测试Token，Gitleaks 8.30.1只用`14.7ms`就检出`RuleID: github-pat`。输出同时给出`Entropy: 4.821928`和`Fingerprint: demo.js:github-pat:1`，凭据正文全部显示为`REDACTED`。

---

## 三、误报豁免、白名单和多仓规则

本地拦截收紧之后，写文档样例、单测夹具或哈希常量时难免遇到误报。很多同学习惯顺手敲`git commit --no-verify`跳过钩子。这个操作风险很大，它会一次性关掉所有检查。真实凭据往往就是在这一次顺手放行中溜进提交历史的。

我在4个仓库的`AGENTS.md`中明确禁用`--no-verify`。确认属于安全误报时，按影响面从小到大只用下面四种方式。

1. **行末加`gitleaks:allow`注释**：这是粒度最细的做法，只放行当前这一行。本地Gitleaks、内置回退正则和云端GitHub Actions都会识别该标记。单测用例中的假Token优先采用这种方式。
2. **在`.gitleaks.toml`补充精确白名单**：根目录`.gitleaks.toml`保留`[extend] useDefault = true`，确保内置规则全开。确认某条固定路径或占位串安全后，只在`[allowlist]`追加精确的`paths`或`regexes`。不要整条关闭默认规则集。
3. **在`.gitleaksignore`登记指纹**：历史遗留的只读样例文件适合用这一招。直接复制报错输出中的`Fingerprint`（如`demo.js:github-pat:1`）追加进`.gitleaksignore`即可。
4. **单次应急变量`SKIP_SECRET_SCAN=1`**：仅限核实过误报且急需本地提交的场景。执行`SKIP_SECRET_SCAN=1 git commit -m "..."`只跳过本机这一次扫描。该变量不会绕过其他钩子，推送后云端CI依然会复检。

```toml
title = "Gitleaks Secret Scan Config"

[extend]
useDefault = true

[allowlist]
description = "Confirmed safe paths and non-secret fixtures"
paths = [
  '''^\.gitleaks\.toml$''',
]
```

不同仓库还可以在`.githooks/pre-commit`串联专属检查。我的个人知识库仓库就在密钥扫描前加了两道闸门。第一道拦住超过`20 MiB`的大文件，避免模型权重和视频误进Git历史。第二道扫描新增行中的本机绝对路径，防止macOS和Windows双端同步后链接失效。

![行级gitleaks:allow放行测试样例、全仓gitleaks dir扫描和Node 24测试实跑输出](/kb/assets/ai-coding-secret-ci-gate/03-allowlist-and-local-verify.png "行末加gitleaks:allow后14.4ms通过提交；全仓gitleaks dir扫描4.70 MB耗时451ms，52项Node 24自动化测试429ms全绿")

给沙箱样例行尾加上`// gitleaks:allow`后，提交耗时`14.4ms`直接通过。随后我在`mcs-personal-site`运行全工作树扫描，4.70 MB文件只用了`451ms`，结果0泄漏。接着执行Node 24自带的`node --test tests/*.test.mjs`，52项回归用例总耗时`429ms`，写完代码随手跑一遍几乎没有等待感。

---

## 四、云端CI扫描和部署前置门禁

本地钩子只守得住已经配好环境的电脑。遇到换新机、AI在隔离工作树提交或者本机临时跳过扫描，就需要云端CI补上这道防线。几个核心仓库的`.github/workflows/ci.yml`都固定包含三个并行Job，每次推送`main`或提PR都会自动运行。

- **自动化回归测试**：用Node 24自带`node:test`和`node:assert`，不额外装npm测试框架。网站仓库目前有52项测试，覆盖CSP响应头、零内联脚本、知识库索引同步和隐私脱敏边界。每次修完缺陷至少补1条回归测试，防止老问题悄悄复发。
- **线上可用性冒烟（`Smoke Check`）**：脚本用`curl`逐条请求核心生产地址。每个接口设3次重试和15秒超时，全部返回`HTTP 200`才算通过。
- **云端密钥复检（`Secret Scan (Gitleaks)`）**：签出代码时设置`fetch-depth: 0`拉取完整提交史，下载`gitleaks_8.30.1_linux_x64.tar.gz`前先用官方`checksums.txt`执行`sha256sum -c`校验。校验通过后连跑两遍扫描，先用`gitleaks dir`查工作树，再用`gitleaks git --log-opts`查本次推送或PR的新增提交。

```yaml
- name: Install Gitleaks (pinned v8.30.1 with SHA256 check)
  run: |
    set -euo pipefail
    VER="8.30.1"
    TGZ="gitleaks_${VER}_linux_x64.tar.gz"
    SUMS="gitleaks_${VER}_checksums.txt"
    curl -fsSL -o "/tmp/${TGZ}" "https://github.com/gitleaks/gitleaks/releases/download/v${VER}/${TGZ}"
    curl -fsSL -o "/tmp/${SUMS}" "https://github.com/gitleaks/gitleaks/releases/download/v${VER}/${SUMS}"
    (cd /tmp && grep -E "[[:space:]]${TGZ}\$" "${SUMS}" | sha256sum -c -)
    tar -xzf "/tmp/${TGZ}" -C "${RUNNER_TEMP}" gitleaks
    echo "${RUNNER_TEMP}" >> "${GITHUB_PATH}"
```

独立CI之外，部署工作流本身也必须挂上门禁。否则测试报红的同时，坏页面依然会被发上GitHub Pages。我在`.github/workflows/deploy-pages.yml`中把任务拆成三段串联。`test`先跑全量自动化测试，`build`声明`needs: test`，`deploy`声明`needs: [test, build]`。前面测试只要挂掉1条，后面的打包和发布就会自动跳过。

```yaml
jobs:
  test:
    name: Pre-deploy Gate Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "24"
      - run: node --test tests/*.test.mjs
  build:
    needs: test
    # 省略静态站点打包上传步骤
  deploy:
    needs: [test, build]
    # 测试失败时自动跳过，保护线上页面不被覆盖
```

![GitHub Actions中deploy-pages.yml串联Pre-deploy Gate Tests、build和deploy三段全部绿灯的流水线图](/kb/assets/ai-coding-secret-ci-gate/04-deploy-pregate-pipeline.png "deploy-pages.yml正常发布实拍：Pre-deploy Gate Tests耗时12秒通过后，才依次触发build和deploy上线")

实际发版耗时很可控。Run #89的实测记录显示，前置测试占12秒，打包9秒，部署8秒。整条流程不到一分钟就能跑完。

---

## 五、分支保护和PR阻断实测

规则写完以后，必须做一次红灯演练才能确认门禁真的生效。我给`mcs-personal-site`和`esmorang-agent-hub`的`main`分支开启了Classic Branch Protection。配置项要求状态检查通过且分支保持最新（`strict: true`），必过项锁定`Site Tests`和`Smoke Check (esmorang.dev)`。同时关闭强制推送（`allow_force_pushes: false`）和删分支（`allow_deletions: false`）。因为是个人维护仓库，我没开强制人工点Approve，省得自己审批自己。

多仓落地时还遇到过一个真实限制。其中1个私有仓有自动工作流，需要用`github-actions[bot]`直接向`main`提交生成物，开启Classic必填检查后机器人提交会被挡住。尝试通过GitHub Rulesets API给`Integration 15368`加豁免时，接口返回`HTTP 422`，个人仓库不支持为该应用单独配白名单。最终方案是用Repository Ruleset锁死禁强推和禁删分支，再用`deploy-pages.yml`前置测试门禁拦截坏部署，两头都不冲突。

2026年12月8日，我在临时分支`ci-gate-verify`上做了第一轮演练。故意改坏`site/app.js`语法后，手动触发`deploy-pages.yml`（Run #11）。`Pre-deploy Gate Tests`在第8秒报错退出（exit code 1）。后面的`build`和`deploy`全部显示跳过，线上页面没有受影响。

![deploy-pages.yml前置测试失败后自动跳过build和deploy保护线上站点的实拍](/kb/assets/ai-coding-secret-ci-gate/05-deploy-pregate-blocked.png "ci-gate-verify演练实拍：Pre-deploy Gate Tests 8秒报错退出，后续build和deploy自动跳过，坏代码未上线")

第二轮演练开了临时分支`tmp-pr-blocked-demo`并提交PR #2，专门测试PR合入门禁。在`CI Gate`（Run #81）中，`Smoke Check (esmorang.dev)`4秒通过，`Secret Scan (Gitleaks)`6秒通过。必过项`Site Tests`在第5秒标红失败，PR合并随即被锁住。验收结束后，我关闭了临时PR并删除测试分支，主仓历史保持干净。

![临时PR触发CI Gate时Site Tests标红失败并阻断合并的GitHub Actions实拍](/kb/assets/ai-coding-secret-ci-gate/06-pr-ci-gate-failed.png "PR #2阻断演练实拍：Smoke Check和Secret Scan绿灯，必过项Site Tests 5秒失败，PR无法合入main")

---

## 六、云端推送保护和接入验收清单

最后一层检查在GitHub账号安全设置页。点右上角头像进入`Settings -> Code security`，可以在`User`区域看到`Push protection for yourself`。根据GitHub官方文档说明，这项免费功能默认对用户推送的所有公开仓库生效。只要提交内容包含受支持的凭据模式，远端就会在推送阶段返回`GH013`拒收。

![GitHub官方文档中个人账号Code security页面管理Push protection for yourself的操作说明](/kb/assets/ai-coding-secret-ci-gate/07-github-user-push-protection.png "GitHub官方文档实拍：在Settings -> Code security管理Push protection for yourself，免费版默认保护所有公开仓库推送")

日常开发如果以私有仓库为主，要记住前面实测过的公私仓差异。个人Free或Pro计划的私有仓不带免费仓库级Secret scanning，服务端不会替你拦下误推凭据。把本地`.githooks/pre-commit`和云端`Secret Scan (Gitleaks)`配齐，私有仓的防泄漏短板才算补上。

新仓库或新设备配完这套防线后，照下面6项验收一遍就能投入日常AI协作。

1. **核对钩子路径和工具版本**：执行`git config --local --get core.hooksPath`确认输出`.githooks`。再跑`gitleaks version`核对版本就绪（当前为`8.30.1`）。
2. **在临时沙箱测一次真实拦截**：建临时目录复制钩子，先后暂存假`.env`和合成测试Token。确认两次均被拦住且日志显示`REDACTED`，再加`gitleaks:allow`测通放行。
3. **扫一遍现有工作树**：在仓库根目录运行`gitleaks dir --redact=100 --no-banner -v .`。确认存量文件0泄漏后再推送远端。
4. **确认零依赖本地测试耗时**：运行`node --test tests/*.test.mjs`或对应语言的最小单测。确保核心安全边界和业务回归全部通过，且几秒内跑完。
5. **检查发布工作流依赖**：打开`.github/workflows/deploy-pages.yml`或对应发布配置。核对`build`和`deploy`均声明了`needs: test`。
6. **核对分支保护和推送保护**：确认`main`已禁止强推和删分支，且必过CI检查项已勾选。同时核对GitHub账号`Code security`中的`Push protection for yourself`处于开启状态。

本文用到的钩子脚本、`.gitleaks.toml`、双平台安装脚本和两份GitHub Actions工作流，均已公开在[ESMORANG/mcs-personal-site](https://github.com/ESMORANG/mcs-personal-site)。复制进自己的仓库后，按需替换测试命令和冒烟域名即可使用。
