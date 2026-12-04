# 财务 2.0 演示版源码

这是 YassClean 财务 2.0 的可编辑源文件，使用 React、TypeScript 和 Vite。原有报表从 public/demo 读取静态 JSON 示例数据；新增“企业现金流 → 银行与平台接入”提供独立的本机账户接入服务。

线上演示地址为 https://yassclean-finance-v2-demo.rocky-aspen-5004.chatgpt.site 。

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

构建生成 dist 目录，可以把 dist 中的全部文件发布到静态网站托管服务。预览网址以终端输出为准，通常是 http://127.0.0.1:4173 。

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
| public/demo | 静态示例数据，包含付款、店铺、报表快照及独立推广与 FBT 费用 |
| index.html | HTML 入口 |
| vite.config.ts | Vite 构建配置，资源使用相对路径 |
| tsconfig.json | TypeScript 配置 |
| package.json | 依赖与运行命令 |
| package-lock.json | 依赖锁文件 |

src/Commerce.tsx 保留了早期经营导入模块，当前入口没有引用它。若后续启用该模块，其 API 请求需要另行接入。

## 数据与交互范围

所有展示内容来自示例记录。报表文件按模块分组、店铺序号和周期命名，例如 store-0-7d.json。stores.json 中数组的位置对应店铺序号，0 代表全部店铺。修改数字或明细时，应同步维护受影响的快照。

时间筛选统一为开始日期和结束日期两个按钮，默认全部。日期弹窗支持自选范围及近 3 天、近 7 天、近 30 天、全部快捷选项，快捷日期以页面显示的数据基准日为准。

申报、审批、付款登记、租约及税务费用保存在当前浏览器 localStorage，刷新后仍保留；不支持多用户共享。付款操作只登记凭证及更新本机账簿，不向银行转账。网站无需数据库，运行本项目只需 Node.js 与 npm。

## 企业利润与成本

- 企业收入复用相同日期和店铺范围内的店铺收入；企业利润 = 企业收入 − 公司成本。
- 公司成本 = 店铺成本 + 办公室房租 + 税务成本 + 已审批/已支付员工报销 + 已确认的非采购对公经营费用。采购计划单独展示，房租按租约计费，广告充值按店铺实际消耗计费，避免重复扣减。
- 租约与所选日期相交的每个自然月均计整月租金。初始示例租约为 2026 年 10–12 月、每月 8,000 元，需按实际合同修改。选择全部日期时按现有订单、申报及税务记录的最早至最晚日期计算。
- 税务费用支持新增、修改、删除；采购和报销按申请日期筛选、按当前审批和付款状态自动汇总。已驳回不计入；采购待付款包含审批中的计划，报销审批中单独显示且不进入公司成本。
- 公司公共费用不自动分摊到店铺；历史无归属申报单单独标记。

`npm run test:shop`、`npm run test:dates`、`npm run test:enterprise` 验证店铺费用、日期筛选和企业账簿逻辑。生产环境的共享账簿、权限与持久化数据库需要另外接入。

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
