# Cultural Atlas · 社区投稿与私密审核

线上版本使用[独立的投稿与审核服务](production/README.md)。正式数据保存在该服务专用的 D1 和 R2 中。以下说明适用于本机预览和独立部署的 Node 版本。

这里是独立的投稿服务。原站的 GitHub Pages、Community Patterns 服务、D1 数据库及已有发布脚本均可保留。这个项目使用一个常驻 Node 进程、一个独立的 SQLite 文件和 Sharp。照片在内存中校验、旋转、重编码，再将私有展示图和缩略图存入同一个数据库。上传的原始字节不落盘。没有前端密钥、公开注册、预设管理员或自动上图。

## 本机启动

以下命令都在项目根目录运行。需要 Node.js 24.14 或更新的 Node 24 版本，以及 pnpm 11。已有依赖的本机可以跳过第一行。

```sh
pnpm --dir server/perspectives install --frozen-lockfile --prod --ignore-scripts
node server/perspectives/configure.mjs
node server/perspectives/index.mjs
```

在自己的终端输入用户名，再输入两次 15–256 个字符的独立长密码。密码不会回显。请保存在自己的密码管理器中。用户名无需使用邮箱。首次配置前，新投稿与登录均关闭。再次运行配置命令并确认即可更换登录信息，同时注销旧会话，不会清空投稿。请勿把密码放入命令行参数、代码、环境变量或聊天。

- 打开 [公开入口](http://127.0.0.1:4381/cultural-atlas/social-impact/) 或从 About 第一节的 Social Impact 链接进入。浏览器访问原站时使用 [本机 Atlas](http://127.0.0.1:4381/cultural-atlas/)。
- 单独收藏 [审核入口](http://127.0.0.1:4381/review)。前台没有管理链接。默认仅监听 127.0.0.1。使用该地址，不要改为另一个主机名。
- 启动进程须保持运行。按 Control + C 停止，之后只需重新运行最后一行。旧的静态服务器和原 Community Patterns 本地预览服务不会代理新接口。
- 本机原站仍使用原配置的 Community Patterns 公开服务。社区视角投稿由当前独立服务处理。请勿通过原站的分享图案按钮试投。

## 日常审核

1. 登录后先看 Pending。列表按提交时间倒序，前台投稿写入后即可刷新查看。打开中的列表每 10 秒检查一次。点击四个数字或下方标签筛选。新城市数量按合并同名后的提案城市计算。
2. 点击 Review，切换缩略图，点照片放大。查看原文、语言、与城市的关系、署名和地点。核对版权、照片中的人脸、标牌、住址与故事中的身份线索。匿名投稿也需要人工检查。邮箱只在后台使用。
3. 在 Original Submission 核对原名和原文。每条新投稿会检测中文、英文或中英混合。English Translation 中的英文原稿沿用投稿内容，中文和混合稿在本机生成英文草稿。机器翻译可能误读名称、时态或方言。请核对中英文展示名和正文，按需补充与城市的关系、署名和城市名译文。Save edits 只保存待审草稿。确认 Approve & Publish 后，读者才能看到英文版和原文。已发布记录上的保存会更新公开展示。
4. Approve & Publish 需要确认。它只发布至 Community Perspectives。Request Revision 保存意见并将投稿移入待修改列表，点击邮件草稿后自行发送。邀请作者重新提交完整稿件，原稿保持私密。没有自动发信、作者账户或凭邮箱查看私稿的接口。Reject 保持私密。需要重新审核时可退回待审核。
5. 在 Suggested Map Location 核对投稿人授权的区县和可选片区。高亮轮廓与信封表示建议区县，点 Confirm Location 确认。匹配不明确时不显示标记，只有根据投稿信息能核实区县时才用 Adjust Location 选择正确区县并确认。无法核实时可仅发布至展览。位置确认和投稿审核相互独立。已发布并已确认位置的五城故事可点 Feature on Map 单独上图。调整已上图的区县会先撤下标记。Remove from map 保留展览故事，Unpublish 收回故事、图片和标记。
6. New city proposals 中点击城市筛选相关故事。核对重复记录时，统一城市归组、物件统计名称或统计邮箱即可合并计数。修改回不同名称或邮箱即可拆分。别名、译名和异地同名需要人工确认，必要时加上地区。作者原始名称和联系邮箱保留。物件按同城规范名称去重，人数按去掉首尾空白并转为小写的邮箱去重。邮箱未经验证，不能证明真实人数。仅计已发布故事，同时达到 20 件物件、10 位投稿者才显示 Ready for City Pilot。撤下内容后会重算。新城市始终不能通过这个页面生成地图。
7. 只有在确认应删除时才选择 Delete submission 并再次确认。它会从工作库移除投稿、联系方式和图片。已下载副本和独立备份仍需分别处理。操作后 Sign out。会话最长 8 小时，重新配置登录信息会撤销全部会话。

## 位置和演示投稿

- 「分享身边的物件」沿用城市选择，默认保密。主动选择分享后，按城市筛选区县，再按区县筛选可选的街道、乡镇及片区。中英文名都可用于搜索。仅选择「其他 / 未列出」时可以手填大致地名，留空也可投稿。切换语言保留表单选择，更换城市或改回保密会清空下级内容。提议新城市沿用原有流程，没有地图。
- 前端仅在用户同意时提交区县或片区。服务端独立检查授权和上下级归属。未授权时丢弃这些字段，保留城市，不提供位置建议，也不能上图。旧版的投稿人位置不会被用作物件位置。没有 GPS 请求，也不调用外部地理编码。
- `dist/social-impact/place-names.js` 是离线地点表。五张城市地图覆盖广州、北京、上海、德宏和太原的 58 个县级行政区。按六位父级代码筛选 890 条街道、乡镇，排除标记为撤销的记录。中文名和层级取自[国家地名信息库](https://dmfw.mca.gov.cn/)的[区划数据离线整理版](https://github.com/Chen-Yuanmeng/China-Administrative-Divisions/tree/766d4f807d14d964a20bb0e56e08ed4e638e6e16/dist)（2026 年 3 月 14 日的 `areas.csv` 和 `streets.csv`）。英文沿用原站区县名，街道、乡镇采用拼音或通用译名并标明行政类型。更新时核对城市和区县代码、已撤销记录、同名地名及多音字，保留历史标识，并运行 `node --test tests/location-selection.mjs`。
- [天河区](https://www.thnet.gov.cn/zjth/thgk/jbgk/index.html)的[珠江新城](https://www.thnet.gov.cn/zjth/tzth/zlpt/content/post_8795050.html)和[东城区的南锣鼓巷](https://english.beijing.gov.cn/specials/beijinglifeonthesubway/landmarksalongthesubwaylines/line6/202206/t20220624_2750389.html)作为原有常用片区另列，不作为行政街道计数。
- 审核地图使用 `districts.json` 内已经核对的区县代表点。`source` 对应 `dist/assets/map/` 内的城市 SVG 轮廓，x、y 是相对 `city.geography` 的画布比例。所有同区县的故事共用代表点。更换地图后需重新核对轮廓和代表点。区县不明或匹配冲突时不生成标记，需人工核实。已确认的区县与所选片区相符时，故事发布后可以展示该片区的双语名称。未识别的手填片区只供审核。片区不提高地图精度。
- 只有上图的故事才显示在对应城市地图上。邻近标记按投稿 ID 错开，密集时可用小卡里的 Next 切换。View Perspective 在原地图上阅读，See More Perspectives 进入同城展览。探索世界介绍页不显示社区入口或信封。
- `is_demo` 为 1 的记录只在私密审核的 Demos 或 All 中显示。旧记录即使曾发布也无法从公开列表、详情、图片、翻译或地图接口访问。演示不参与统计、去重和城市试点。公开表单不能设置演示标志。审核页仍可单独清理演示记录。

## 私密英文稿

本机审核服务从 `work/perspectives/translator` 加载离线翻译器。也可以把 `ATLAS_REVIEW_TRANSLATOR` 设为下列目录的绝对路径，须放在公开目录之外。当前预览已安装。迁移到其他环境时需按对应系统和架构单独安装。

- `python` 是 Python 3.12 解释器或其软链接。
- `packages/` 由 `python3.12 -m pip install --target packages ctranslate2==4.9.5 sentencepiece==0.2.3 numpy==2.5.5 PyYAML==6.0.5` 生成。
- `translate-zh_en-1_9/` 包含 `model/`、`sentencepiece.model`、原始说明和元数据。采用 [Argos 软件包索引](https://github.com/argosopentech/argospm-index) 的 [中文至英文 1.9](https://argos-net.com/v1/translate-zh_en-1_9.argosmodel)。核对压缩包 SHA-256 为 `62e7af5a3a48b530e47b7b3e5c78c2de79073ecd815750d2bf3ab35b4a67da2d` 后按 ZIP 解压。原模型源自 Jörg Tiedemann 与 Santhosh Thottingal 的 OPUS-MT（2020），原模型许可为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。程序使用原权重，在分句前处理常用文化词。
- 审核队列与缓存保存在私有 SQLite。只通过本机进程的标准输入传递待译的物件名或故事，不向外部服务发送待审内容、联系方式、位置字段或审核备注。成功的译稿保留在对应投稿记录上。删除投稿也会删除对应译稿。首次升级会为现有待审稿补齐审核字段，并沿用已有编辑译文。已发布故事与演示数据保持原样。
- 如果显示缺少本机翻译器，请核对上述路径和依赖。运行失败或译文缺失时可选择 Retry translation，或直接手动填写。原文始终可读，自动处理不会发布故事。两分钟后仍未完成的任务可由服务重新接手。
- 旧有的 MyMemory 按需翻译仅面向已公开且已授权的故事正文。审核队列、提交与发布操作都不会调用该服务。旧记录中未授权者仍只能使用人工译文。

## 上线前配置

GitHub Pages 只托管 dist。另选一台支持长期进程和持久本地磁盘的服务器，使用独立域名和 HTTPS。网站、服务与数据由同一位管理者负责。下面仅为配置示例，域名和路径应按自己的环境替换。

1. 将 dist 和 server/perspectives 保持相对目录结构放在应用目录。只让 Pages 发布 dist。不要把 server、数据库、备份、终端配置或整个压缩包放入网站根目录。安装生产依赖。服务使用无特权系统用户，确保只有该用户能读写数据目录。使用一份专属空数据库，不能指向旧图案库。
2. 在服务器上首次配置和每次启动都使用相同的 PERSPECTIVES_DB。启用磁盘加密，数据文件置于发布目录之外。为 Node 分配充足内存供两路图片处理和一次密码校验，建议从 1 GB 开始测试。配置进程管理和重启策略。不要在会丢失文件的临时实例或多个副本上运行这份 SQLite 服务。

```sh
export NODE_ENV=production
export REVIEW_ORIGIN=https://review.example.org
export ATLAS_ORIGIN=https://christizhu.github.io
export PERSPECTIVES_DB=/var/lib/cultural-atlas/review.sqlite
export TRUST_LOCAL_PROXY=1
export PORT=4381
node server/perspectives/configure.mjs
node server/perspectives/index.mjs
```

3. 反向代理终止 TLS，仅代理到本机端口，保留原 Host，覆盖 X-Real-IP，禁止绕过代理。仅在代理确实覆盖该头时启用 TRUST_LOCAL_PROXY。域名必须是精确来源，不能带路径或末尾斜线。以下为已有 Nginx HTTPS 虚拟主机中的片段。确认域名证书、HTTP 转 HTTPS、上传限制和访问日志策略。私稿、照片和响应不得经过公共缓存，避免记录请求正文。

```nginx
location / {
    client_max_body_size 25m;
    proxy_pass http://127.0.0.1:4381;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 75s;
    proxy_cache off;
    proxy_request_buffering off;
    proxy_http_version 1.1;
}
```

4. 只在 dist/social-impact/config.js 的 deployedOrigin 填入审核服务公开的 HTTPS 来源，例如 https://review.example.org。它不是凭据。单独打开该来源的 /review 登录。静态站点只会调用 /api/perspectives/。先用测试服务器核对一次投稿、批准、上图及撤回，再按项目原有流程发布选定版本的 dist。无需为每篇投稿重新构建。原站的现有本地素材与线上版本有差异，发布前请核对选定的主站版本。
5. 每天对 SQLite 做一致性备份，例如由有权限的专用用户运行下方命令。预先准备仅限该用户访问且加密的备份目录。运行期间不能只复制主文件而遗漏 WAL。测试恢复时隔离网络、重新配置凭据并核对删除记录。按适用政策明确备份轮换、照片授权、投稿保留和撤回联系人。磁盘容量和请求量需要监控。

```sh
umask 077
sqlite3 "$PERSPECTIVES_DB" ".backup '/private-backups/atlas-review.sqlite'"
```

## 边界与验证

- 图片仅允许 1–3 张静态 JPEG、PNG 或 WebP，每张最多 8 MiB、2400 万像素、最长边 8000 像素。服务仅保存最长边 2000 像素的展示图与 640 像素缩略图。公开读操作每次检查发布状态，旧链接在撤下后失效。
- 单管理员通过 scrypt 校验。生产 Cookie 使用 Secure、HttpOnly、SameSite=Strict、__Host- 前缀。跨站后台调用会被拒绝，写操作还需要同源校验及专用请求头。每个来源地址每 15 分钟限制登录尝试，连续失败 6 次后需等待。每个地址每小时最多 12 次投稿尝试。服务另设总量限制。
- 公开页运行在独立静态目录，不加载后台页面、密码或私有投稿。若未配置服务器，静态页面本身不能完成投稿。HTTPS 上线前确认存储、备份、访问与照片授权安排。
- 安全设计参考 [OWASP 密码存储](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)、[会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)、[文件上传](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) 和 [跨站请求防护](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)。
- 仓库根目录下运行以下测试。测试使用临时数据库和随机登录信息，不使用正式凭据。浏览器测试另需可用的 Playwright 和 Chrome。项目是直接发布 dist 的静态站点，没有前端编译命令。

```sh
node --test tests/perspectives.mjs
node tests/perspectives-browser.cjs
```
