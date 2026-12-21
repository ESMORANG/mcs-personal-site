---
title: GitHub学生包0元搭个人网站
slug: github-student-site
category: 开源工具
tags: GitHub学生包, 个人网站, Cloudflare, 前端安全, 实践教程
date: 2026-12-20
updated: 2026-12-20
summary: 用GitHub学生包0元领取Name.com的.dev域名，结合GitHub Pages和Cloudflare Pages完成HTTPS上线、国内访问优化、前端安全加固和CI防泄漏门禁的完整实操记录，附7张脱敏实拍图和可复用配置片段。
status: 已发布
---

## 一、整套方案的花费和适用范围

`esmorang.dev`在2026年12月8日正式上线。域名走GitHub学生包在Name.com免费领的1年期`.dev`，站点托管在Cloudflare Pages和GitHub Pages，没买云服务器。头一年域名、HTTPS证书、静态托管加测试全是0元，具体明细和边界看下表。

| 环节 | 采用方案 | 当前费用 | 限制条件 |
| --- | --- | --- | --- |
| 独立域名 | GitHub学生包（Name.com） | 首年0元 | 第二年恢复注册商原价续费，需提前关闭自动续费 |
| 静态托管和热备 | Cloudflare Pages加GitHub Pages | 0元 | 只适合静态页面和轻量边缘函数，不适合常驻后端服务 |
| DNS和HTTPS证书 | Cloudflare Free加Let's Encrypt | 0元 | Cloudflare免费版无中国大陆境内节点 |
| 前端资源加载 | 字体和Three.js全量本地化 | 0元 | 仓库体积增加约几百KB，需自行跟进开源库版本 |
| 安全和发版检查 | CSP、`_headers`、Gitleaks和Actions | 0元 | 公开仓库免费用Push protection，私有库部分功能收费 |

个人主页、作品集、课程笔记和技术文档都可以直接照这个结构搭。要是有后端数据库、WebSocket长连接或者大文件上传需求，静态托管跑不起来，买一台学生价云服务器会省事很多。

---

## 二、学生包当前权益和.dev域名领取

要先完成GitHub学生认证，才能领取这个学生包（[GitHub Student Developer Pack](https://education.github.com/pack)）。学生包里的第三方优惠隔阵子就会变，动手前先打开权益页看一眼当期清单。2026年12月看下来，建站用得上的是这五项。

- **Name.com**：提供1年期精选免费域名，可选后缀有25种以上，`.dev`、`.app`、`.live`、`.studio`和`.software`都在名单里。Name.com账号要填本人独立地址，共填同一地址会被判定成重复申领。
- **Namecheap**：送1年`.me`域名注册，另送1年SSL证书。
- **.TECH**：提供1年期标准`.tech`域名注册。
- **GitHub Pro**：在校认证有效期内免费使用，开放私有仓库的GitHub Pages、分支保护规则和更高的Actions构建时长。
- **GitHub Copilot Student和Microsoft Azure**：学生身份核验通过就能用Copilot学生版。如果已经满18岁，Azure还给100美元学生试用额度，开户不需要绑信用卡。

![GitHub学生包官方页面Name.com和Namecheap域名权益卡片](/kb/assets/github-student-site/01-student-pack-offers.png "GitHub Student Developer Pack官方权益页实拍，Name.com包含.dev等超过25种免费首年域名")

Cloudflare免费版不依赖学生包，任何个人注册账号都能直接用。申请GitHub学生包要先开账号两步验证（2FA），按页面提示提交在校证明材料，审核快的话几小时，慢的话两三天。

### 在Name.com领取免费域名的完整步骤

学生认证审核通过后，按下面五步去Name.com领一个首年0元的域名。

1. **从学生包权益页进入合作入口**：登录[GitHub Student Developer Pack](https://education.github.com/pack)页面，在权益列表里找到Name.com卡片，通过卡片里的合作入口跳往Name.com学生专属页。不要直接打开Name.com普通首页搜索，否则结算时不会带出学生包减免。
2. **授权GitHub并登录或注册Name.com账号**：按页面提示完成GitHub授权，核验学生包资格后再登录已有Name.com账号或注册新账号。账号资料里要填本人独立地址，共用同一地址会被系统判定成重复申领而无法使用优惠。
3. **搜索域名并核对免费后缀**：在活动页的搜索框输入目标域名，确认所选后缀在当期学生包免费名单内。当前可选后缀超过25种，常用的有`.dev`、`.app`、`.live`、`.studio`和`.software`。挑选未被注册且标注首年免费的常规域名，避开标价更高的溢价域名。
4. **加入购物车并核对附加项**：选定域名加入购物车后进入结算页，先看一眼商品明细。如果购物车里默认带出不需要的附加服务，逐项取消勾选，只保留域名本体和免费包含的基础项。
5. **在结算页确认首年0元后再下单**：提交订单前，先核对结算总价是否已通过学生包优惠抵扣为0元（0美元）。如果价格没有归零，通常是因为没有从权益页进入、选了非活动后缀或溢价域名，或者购物车里还留着收费附加项，退回核对无误后再完成下单。

### Name.com领取域名后的两项必查设置

下单完成后，进Name.com域名管理后台核对域名已正常出现在账号下，再把下面两处检查完。

1. **打开WHOIS隐私保护和域名锁（Domain Lock）**：WHOIS隐私能把注册信息藏起来，域名锁打开后别人没法随便发起域名转出。
2. **关掉自动续费（Auto-Renew）**：免费只包第一年，第二年按Name.com原价续费。先关掉自动续费，临近到期自己再看要不要续。

---

## 三、绑定GitHub Pages并启用HTTPS

`.dev`后缀由Google Registry运营，整条顶级域已经写进主流浏览器的HSTS Preload预加载列表。浏览器访问任何`.dev`地址时都会强制走HTTPS，明文HTTP会被直接拒绝，因此没有配好有效SSL/TLS证书之前网站是打不开的。

把静态网页代码推到GitHub仓库后，打开仓库的`Settings -> Pages`，把Source改成`GitHub Actions`。我把部署工作流拆成了测试和发布两段，先跑完测试再打包`site/`目录，万一脚本写错就不会把坏页面推上线。

### 配置DNS解析和自定义域名

如果先用GitHub Pages直接对外提供访问，在DNS解析面板给根域名（`@`）添加4条GitHub Pages官方IPv4的`A`记录，给`www`添加1条指向`<用户名>.github.io`的`CNAME`记录。有IPv6双栈需求时，可以按官方文档一并补上4条`AAAA`记录。

```text
类型    主机记录    指向值                      TTL
A       @          185.199.108.153             300
A       @          185.199.109.153             300
A       @          185.199.110.153             300
A       @          185.199.111.153             300
CNAME   www        <你的用户名>.github.io      300
```

![GitHub官方文档中GitHub Pages根域名A记录和AAAA记录配置列表](/kb/assets/github-student-site/02-github-pages-dns-records.png "GitHub Pages官方文档列出的4条IPv4 A记录和4条IPv6 AAAA记录")

解析记录填完以后，去仓库的`Settings -> Pages -> Custom domain`输入自己的`.dev`域名点保存。等几分钟解析生效，GitHub会自动去Let's Encrypt签一张免费证书，下面那项`Enforce HTTPS`亮起来以后勾上就行。最后在本地终端跑两条命令看一眼结果。

```bash
curl -sI https://esmorang.dev/ | head -n 10
curl -sI https://www.esmorang.dev/ | head -n 5
```

主域返回`HTTP/2 200`且`www`自动返回`301`跳往根域名，就说明域名解析和HTTPS证书已经全部跑通。这一步完成后，个人网站其实已经可以对外访问了。

---

## 四、迁入Cloudflare Pages和国内访问优化

国内不开代理直接连GitHub Pages，网速不太稳，晚高峰还可能打不开。2026年12月我把`esmorang.dev`的NS记录挪到了Cloudflare Free，主站改由Cloudflare Pages托管。旧的GitHub Pages工作流没有关，每次推代码到`main`两边都自动发一版，出问题能随时切回去。

### Cloudflare Pages免费配额和国内表现

Cloudflare免费版每月提供500次构建额度，单个项目最多绑100个自定义域名。每次部署最多放20000个文件，单个文件上限25MiB。静态页面的流量和请求次数目前都不限额，个人小站正常更新用不完。

关于国内速度也得说实话，Cloudflare免费版没有中国大陆境内节点（大陆节点要买企业版并且做ICP备案），延迟肯定比不上国内备案服务器加国内CDN。但换成Cloudflare之后，多了HTTP/3、Anycast选路和自定义的`_headers`边缘缓存，国内宽带和手机流量直连打开的成功率比GitHub Pages稳很多。

### 绑定Cloudflare Pages的四个步骤

1. **添加域名并切NS**：登录Cloudflare点添加站点，输入`.dev`域名选Free计划。等系统把原有DNS记录扫出来以后，复制页面给的2条NS地址，回Name.com域名后台把Name Servers改过去。
2. **关联GitHub仓库创建Pages项目**：打开Cloudflare控制台的`Workers & Pages -> Create -> Pages -> Connect to Git`，选择网站仓库和`main`分支。纯静态站点把Build command留空，Build output directory填写`site`。
3. **绑自定义域名和www跳转**：项目跑完第一次部署后，点进`Custom domains -> Set up a custom domain`填上根域名。因为DNS已经在Cloudflare手里，系统会自己写好CNAME并签发边缘SSL证书。`www`域名再去Redirect Rules里配一条301跳到根域名。
4. **留好GitHub Pages回滚退路**：以后推代码到`main`，Cloudflare Pages和GitHub Actions会各跑各的。哪天想切回GitHub Pages，把Pages里的自定义域名删掉，DNS改回前面4条`A`记录，等几分钟就能切回来。

![Cloudflare Pages官方文档自定义域名绑定步骤和界面示意图](/kb/assets/github-student-site/03-cloudflare-custom-domains.png "Cloudflare Pages官方Custom domains配置步骤，DNS同账号托管时会自动完成记录和证书签发")

### 静态资源本地化消除首屏阻塞

迁到Cloudflare以后，网页里要是还挂着海外公共CDN，国内访问照样会卡在白屏。`esmorang.dev`上我拆掉了三块最慢的外部依赖。

- **删掉Google Fonts外链**：最早一版页面连了海外Google Fonts字体接口，国内没开代理时经常卡好几秒。后面直接换回系统字体，需要特殊字形的页面改成按需子集化的本地WOFF2字体，再在`tests/site.test.mjs`加了测试，只要页面或脚本里冒出Google字体域名就会报错。
- **本地化Three.js r170**：3D粒子圣诞树页面以前靠`cdn.jsdelivr.net`拉Three.js，国内不少宽带加载要等半天。2026年12月8日我干脆把Three.js r170（MIT协议，675KB）存进了仓库里的`site/vendor/three.module.min.js`，同目录放了`THREE-LICENSE.txt`。打开这个页面时，首屏不再请求外部JS CDN。
- **重型可选模块加超时和降级**：3D页面里的摄像头手势识别属于用户主动开启的可选功能，我给外部模型加载加了12秒超时、防重复点击锁和WebGL不可用提示，就算外网模型拉取失败也不影响主体页面渲染。

![esmorang.dev个人网站首页在HTTPS和Cloudflare边缘托管下的实拍效果](/kb/assets/github-student-site/05-live-esmorang-home.png "esmorang.dev主站线上实拍，右侧3D贺卡在独立沙箱iframe中运行，首屏无外部字体CDN阻塞")

![esmorang.dev本地化Three.js r170驱动的3D星海照片圣诞树线上实拍](/kb/assets/github-student-site/06-live-localized-threejs.png "本地化Three.js r170后，3D粒子圣诞树页面首屏不依赖外部JS CDN，国内访问更稳")

### 用`_headers`实现五档分层缓存

在静态输出目录根部放入纯文本`_headers`文件，Cloudflare Pages就会按路径匹配输出对应响应头。规则按自上而下顺序合并，子路径要改写`Cache-Control`前，必须先写一行`! Cache-Control`清掉父级默认值。下面是`site/_headers`缓存规则的精简片段。

```text
/*
  Cache-Control: public, max-age=0, must-revalidate

https://:project.pages.dev/*
  X-Robots-Tag: noindex

/styles.css
  ! Cache-Control
  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000

/vendor/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/kb/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=2592000, stale-while-revalidate=604800

/kb/manifest.json
  ! Cache-Control
  Cache-Control: public, max-age=300, stale-while-revalidate=86400
```

HTML页面配了`max-age=0, must-revalidate`，发完新版刷新浏览器就会马上更新。`vendor/*`运行库和WOFF2字体平时不动，设成1年`immutable`最省事。

带`?v=`版本号的CSS和JS给7天缓存，教程截图给30天，文章索引`manifest.json`给5分钟。预览域名`*.pages.dev`单独回一个`X-Robots-Tag: noindex`，免得搜索引擎把预览地址和正式域一起收进去。

---

## 五、前端安全加固：响应头、CSP和输入校验

静态站没有数据库，确实不用管SQL注入。不过网页在访客浏览器里跑，XSS脚本注入、被别人用iframe套壳或者外域资源被改写一样会出事。2026年12月8日起，我给`esmorang.dev`补齐了响应头、CSP和前端输入校验。

### 边缘HTTP安全响应头

在`site/_headers`的`/*`和主域名配置段里写上下面几行，全站页面和静态资源发版后会自动生效。

```text
/*
  Cache-Control: public, max-age=0, must-revalidate
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: frame-ancestors 'self'
  Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()

https://esmorang.dev/*
  Strict-Transport-Security: max-age=31536000
```

`Permissions-Policy`默认关闭麦克风、地理定位、支付和USB接口，只对同源开放3D手势页用到的`camera=(self)`。生产域的`Strict-Transport-Security`设为1年（31536000秒），但未附加`includeSubDomains`，方便以后测试或迁移独立子域名。

![Cloudflare Pages官方文档中_headers文件配置安全响应头和noindex的示例](/kb/assets/github-student-site/04-cloudflare-headers-config.png "Cloudflare Pages官方文档示例，演示在_headers中为不同路径配置安全头和预览域noindex")

### 页面级严格CSP策略

全站每个HTML页面的`<head>`均写入了`Referrer-Policy`和`Content-Security-Policy`元标签。常规静态页和教程页使用的策略如下。

```html
<meta name="referrer" content="strict-origin-when-cross-origin" />
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self';"
/>
```

`script-src 'self'`不放行`'unsafe-inline'`，也不加载未列出的外域脚本。页面HTML里不写内联的`onload`和`onerror`，交互代码都放进同源JS文件。开浏览器控制台实测时，连托管平台插进页面的第三方统计脚本都会直接被挡下来。

### iframe沙箱、外链属性和爬虫规则

- **iframe加沙箱**：首页嵌套3D贺卡预览的`<iframe>`全部加了`sandbox="allow-scripts"`，只放行里面的动画脚本，不给它读父页面DOM和本地存储的权限。
- **外链属性和输入校验**：带`target="_blank"`的外链统一加上`rel="noopener noreferrer"`，防止新开的标签页反向操作原页面。支持本地选图的页面会先查MIME类型，单张超过15MB直接拦截。Markdown构建脚本遇到`javascript:`、控制字符或者`//`协议相对链接也会当场过滤掉。
- **站点门面和爬虫规则**：根目录放好风格统一的404.html、sitemap.xml和robots.txt。下面是一份通用的脱敏robots.txt模板，对外公开主站内容，同时屏蔽不希望被索引的私有目录。

```text
User-agent: *
Allow: /
Disallow: /private-drafts/

Sitemap: https://your-domain.dev/sitemap.xml
```

---

## 六、CI门禁、自动化测试和密钥防泄漏

上线之后真正容易出问题的是平时改文案、改样式或者补脚本。手滑写错一行JS、漏了CSP属性，或者误传测试密钥进公开仓库，事后都挺麻烦。2026年12月8日我给仓库接上了测试、发版阻断和密钥扫描。

### 零依赖自动化测试

测试直接用Node 24自带的`node:test`和`node:assert`来跑，不需要装其他npm测试包，当前50项用例跑一遍只要0.4秒左右。下面这段脱敏脚本用来巡检全站HTML的CSP、内联事件和外链属性。

```javascript
test("全站前端安全加固：零 script-src unsafe-inline 和外链属性校验", () => {
  const htmlPages = ["site/index.html", "site/kb/index.html", "site/404.html"];
  for (const rel of htmlPages) {
    const html = readUtf8(rel);
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'), `${rel} 缺少 CSP`);
    const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
    assert.ok(csp.includes("form-action 'self'"), `${rel} 缺少 form-action 限制`);
    const scriptSrc = (csp.match(/script-src[^;]+/) || [""])[0];
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false, `${rel} 不应含 unsafe-inline`);
    assert.equal(/\sonload\s*=/.test(html), false, `${rel} 不应含内联 onload`);
    for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) {
      assert.ok(/rel="[^"]*noopener[^"]*noreferrer[^"]*"/.test(m[0]), `${rel} 外链缺 noopener`);
    }
  }
});
```

### 部署前置门禁和线上冒烟

`.github/workflows/deploy-pages.yml`把发布拆成了`test`、`build`和`deploy`三步。后面两步写了`needs: test`，前面测试不过就直接跳过打包和上线。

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
    # 省略常规 Pages 打包步骤
  deploy:
    needs: [test, build]
    # 测试红灯时自动跳过，不会覆盖线上站点
```

2026年12月8日我专门开了个临时分支，故意把`site/app.js`写错语法推上去测了一轮。推完`Site Tests`马上报红，PR合并锁成`BLOCKED`，后面的`build`和`deploy`也全部跳过了，线上页面没有受任何影响。

`.github/workflows/ci.yml`同时会逐条请求核心页面确认返回HTTP 200，`main`分支也开了分支保护，禁止强推和删分支。

### 本地加云端双层防泄漏

公开仓库谁都能拉取提交记录，一旦把Token、API Key或者`.env`推上去，哪怕马上删掉提交历史里还是留着。仓库里配了云端和本地两道扫描。

- **GitHub Secret scanning和Push protection**：公开仓库可以直接免费开启这两项安全功能。2026年12月8日我把GitHub官方提供的测试占位串推去临时分支实测过，服务端当场报`GH013`拒收，提交历史里没留下任何假凭据。私有仓库可以去GitHub账号安全设置里免费开启账号级的Push protection。
- **本地pre-commit钩子和Gitleaks**：仓库里配了`.githooks/pre-commit`、`.gitleaks.toml`和安装脚本。执行`git commit`前，钩子先拦截`.env`和`*.pem`这类敏感文件名，再用Gitleaks 8.30.1扫描暂存区。云端CI也加了`Secret Scan (Gitleaks)`任务，换设备忘装本地钩子时云端还能补一道检查。

![GitHub官方文档中关于Push protection在推送阶段拦截密钥泄漏的机制说明](/kb/assets/github-student-site/07-github-push-protection.png "GitHub Push protection官方文档，在代码进入远端仓库前直接拦截疑似硬编码密钥")

---

## 七、上线后验收清单

全部配完以后，照着下面6条过一遍就行。

1. **HTTPS和跳转验收**：用`curl -sI`检查主域返回`HTTP/2 200`，检查`www`返回`301`跳往主域，确认响应头里已经出现`strict-transport-security`、`x-content-type-options: nosniff`和`content-security-policy`。
2. **国内无代理首屏实测**：切回手机蜂窝网络或未开代理的浏览器无痕窗口，打开开发者工具Network面板，核对没有任何被墙的外链字体或海外CDN脚本处于长时间Pending状态。
3. **浏览器控制台检查CSP**：逐页点击按钮、图片灯箱和3D嵌入页，核对自有JS脚本全部正常加载，没有被CSP策略误拦。
4. **预览域防收录检查**：打开`*.pages.dev`预览地址，确认响应头带有`x-robots-tag: noindex`，主域`robots.txt`和`sitemap.xml`返回200。
5. **自动化测试和密钥扫描绿灯**：本地跑一遍`node --test tests/*.test.mjs`，推上`main`后确认GitHub Actions的测试、Gitleaks扫描和冒烟检查全部绿灯。
6. **域名续费日历提醒**：在手机日历里给11个月后加一条提醒。学生包免费期结束前，根据网站是否还在维护决定续费还是提前迁移，避免域名过期掉线或意外扣费。

本文涉及的`_headers`、CSP规则、部署工作流和自动化测试脚本均已开源在[ESMORANG/mcs-personal-site](https://github.com/ESMORANG/mcs-personal-site)，按自己站点的目录名和域名替换后即可直接使用。
