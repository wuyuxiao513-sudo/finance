# 财务 2.0 演示版源码

这是 YassClean 财务 2.0 的可编辑源文件，使用 React、TypeScript 和 Vite。部分模块从 public/demo 读取静态示例；订单收入、商品成本、物流费用、平台佣金、联盟佣金、智能营销与 FBT 商品预计运费使用 TikTok 导出或采集数据，保存在本机 MySQL finance_v2。银行与平台接入提供独立本机服务。

线上演示地址为 https://yassclean-finance-v2-demo.rocky-aspen-5004.chatgpt.site 。

## 拉取后查看数据

首次启动后打开 [费用汇总](http://127.0.0.1:5174/#expense_summary)。仓库自带五类费用申请、七笔报销示例及原有演示台账。可从审批记录查看原单，在企业利润下核对头程整柜物流费用、广告成本、公司成本、采购成本和其他费用。无需导入 MySQL 即可查看这些示例。

已有浏览器账簿优先，更新代码不会覆盖个人申报。可用独立浏览器配置查看初始样例。浏览器中的个人申请、角色和类目设置不会随 Git 同步。

真实 TikTok 数据见 [2026-12-16 加密备份与恢复步骤](database/README.md)。拉取仓库不会自动导入或覆盖数据库。

## 本地运行

安装 Node.js 22.12 或更高版本，解压后在本文件所在目录执行：

```bash
npm ci
npm run dev
```

打开终端显示的本地网址，通常是 http://localhost:5173 。

## 构建与预览

```bash
npm run build
npm run preview
```

构建生成 dist 目录。静态托管只能展示前端和示例数据；真实数据接口与同步需要保持 Node.js 本机服务运行。预览网址以终端输出为准，通常是 http://127.0.0.1:4173 。

页面需要通过 HTTP 服务打开，直接双击 index.html 无法正确加载源码和 JSON 数据。子页面使用 URL 中的 # 路由。

## 文件说明

| 文件或目录 | 用途 |
| --- | --- |
| src/main.tsx | 应用入口、左侧导航和付款中心页面组织 |
| src/FinanceModules.tsx | 财务模块、统计卡片、筛选和明细 |
| src/PaymentCenter.tsx | 付款表单、审批展示和规则页面 |
| src/PaymentOverview.tsx | 付款总览 |
| src/CashflowSection.tsx | 现金流展示 |
| src/ReceiptForecast.tsx | 预计回款展示 |
| src/RefundCostMatrix.tsx | 退款成本展示 |
| src/demoData.ts | 静态示例数据加载 |
| src/*.css | 页面样式 |
| public/demo | 74 个静态 JSON 文件，包含付款、店铺和报表快照 |
| index.html | HTML 入口 |
| vite.config.ts | Vite 构建配置，资源使用相对路径 |
| tsconfig.json | TypeScript 配置 |
| package.json | 依赖与运行命令 |
| package-lock.json | 依赖锁文件 |

src/Commerce.tsx 保留了早期经营导入模块，当前入口没有引用它。若后续启用该模块，其 API 请求需要另行接入。

## 数据与交互范围

公开仓库的 public/demo 仅保留演示记录，真实数据通过本机 MySQL 提供。报表文件按模块分组、店铺序号和周期命名，例如 store-0-7d.json。stores.json 中数组的位置对应店铺序号，0 代表全部店铺。修改数字或明细时，应同步维护受影响的快照。

演示支持全部日期、近 3/7/14/30 天及本月至今等预设周期。日期输入框用于展示所选周期的范围。日期以示例数据时间为基准。

表单与部分业务状态使用浏览器本地存储；TikTok 报表、SKU 单位成本等使用 MySQL。演示页面可仅运行 Node.js，真实数据同步还需要本机 MySQL、Windows 和 Chrome。

## 银行与平台接入（本机功能）

入口：`http://127.0.0.1:5174/#bank_connections`。如默认端口被占用，运行 `npm run dev -- --port 5174 --strictPort`。新增页面使用同一 Vite 进程中的 `/api/banking/` 本机服务，不需要额外安装依赖。

- 兴业银行、中国银行、平安银行、PingPong、Payoneer 派安盈及连连国际 LianLian：展示权限申请指引、保存接入登记。当前为**待适配**，登记不等于成功绑定，也不会自动申请平台权限。需确认企业签约产品是否提供所需接口，并取得接口规范和授权后继续实施、联调。Payoneer 公开 PSD2 接口有开发者资格要求，不能将普通企业账号视为已具备接口资格；连连国际跨境产品与国内连连支付接口需区分。
- Wise：填写企业 Profile ID、API Token，读取可用余额与近 30 天对账单。使用官方 2026Q4 版本接口。普通令牌的对账单读取受企业注册地区限制，详见页面官方文档；余额成功但流水被拒绝时显示“部分同步”。
- 空中云汇 Airwallex：填写 Client ID、API Key；密钥覆盖多个企业账户时还需 Account ID。申请 `Core Resources → Balances → Read`，读取 cash 账户可用余额和近 30 天余额变动，使用官方游标分页。只显示现金账户，不含理财与授信账户。
- 万里汇 WorldFirst：仅支持正式环境 Enhanced API Key，应用需获得 `Query Account Balance` 和 `List Statements` 权限。选择必须与 Developer Center 分配信息一致的官方网关（当前仅允许 `open-sea.worldfirst.com`、`open-eu.worldfirst.com`、`open-na.worldfirst.com`），其他网关或旧版 RSA 应用需进一步适配。读取标准电商余额（NORMAL_BALANCE）与近 30 天流水；金额按币种最小单位精确转换，分页读取最多 100 页。参阅[官方接入流程](https://docs.worldfirst.com/wfdocs/developer-resources/getting_started)与[认证说明](https://docs.worldfirst.com/wfdocs/api-sdk/authentication)。
- 正式/测试环境分开选择。填入的账户标识仅作备注，实际账户范围由平台授予的企业 Profile ID 或 Client ID / Account ID 决定，不能凭卡号读取任意账户。
- 绑定后执行首次读取；可手动同步，或启用每 15 分钟自动同步。自动同步需要本机服务保持运行。缺少权限、网络异常或不完整分页会显示明确状态。
- 凭证、连接记录、余额和流水**仅保存在本机服务内存**。刷新网页仍可查看；重启服务、修改服务端代码导致重启后，必须重新填写。不会写入浏览器 localStorage、项目源码或日志。
- 新增服务仅允许本机、同源访问，凭证由服务端通过 HTTPS 发往固定的官方域名。不包含付款、转账和资金操作。
- 真实读取结果仅显示在新增接入页，不会混入原有的示例报表。页面保留原币金额，不将不同币种直接相加。单次最多展示 10,000 条流水，达到限制会标注未完整同步。

`npm run build` 检查前端类型并构建；`npm run test:banking` 使用模拟接口响应验证权限失败、分页、同步与本机访问限制，不会访问真实账户。尚未使用客户正式凭证进行实盘联调。

页面内的“操作步骤”覆盖九个渠道，包含按顺序执行的开通操作、所需资料及获取位置、填写用途、验证结果说明和常见问题。每个填写项旁都有对应的获取提示；尚未对接的渠道会区分当前登记资料与后续联调资料。官方文档链接与申请说明可直接在页面查看。

本机接入服务同时挂载于 `npm run dev` 与 `npm run preview`。单独发布 `dist` 到静态托管不会提供银行接口；新功能不适用于直接公开部署。原线上静态演示站不随本地修改更新。

## TikTok 与数据库（2026-12-16）

- 运行 `npm run dev -- --port 5174 --strictPort`，打开 http://127.0.0.1:5174/。TikTok 账号连接位于侧边栏底部，登录后点击获取最新数据。
- 订单导出覆盖平台默认过去 12 个月；结算单和未结算表各导出最近 90 天（含西班牙当地今天），提交后等待新的报表记录，不重复提交导出。
- 平台佣金读取结算单 `TikTok Shop commission fee`。FBT 为独立模块，保存商品编辑页的预计运费快照，不计为已发生费用。
- MySQL 连接配置保存在 `.local/mysql-config.json`，密码受 Windows 当前用户保护；该配置和 Chrome 登录目录不在仓库中，迁移时须重新配置并登录。
- 加密数据库备份与恢复说明见 [database/README.md](database/README.md)。解密密钥必须由维护者另行提供，禁止提交到 Git。
- `public/demo` 保持公开仓库原有演示数据，未上传本地导入的真实联盟订单或账户变更。
