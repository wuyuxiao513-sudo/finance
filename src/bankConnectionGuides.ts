export type ProviderGuide = {
  summary: string;
  access: string;
  steps: {title: string; text: string}[];
  materials: {key: string; label: string; required: string; source: string; usage: string}[];
  verify: string[];
  troubleshooting: {problem: string; solution: string}[];
  links: {label: string; url: string}[];
  supportRequest?: string;
};

const accountName = {
  key:'name',label:'账户名称',required:'必填',source:'自行填写便于识别的名称，例如“公司美元收款户”。',
  usage:'用于本页区分连接，可填写 1–80 字；不是银行或平台签发的客户编号。',
};
const bankNumber = {
  key:'accountNumber',label:'银行卡号 / 对公账号',required:'本页必填',source:'企业网银的账户详情，或开户资料中的企业结算账号。',
  usage:'登记待接入账户，列表仅显示尾号；签约时向银行核对完整账号和户名，填写账号本身不会获得读取权限。',
};
const platformNumber = {
  key:'accountNumber',label:'账户标识',required:'可选',source:'可填写企业账户尾号或内部识别备注，也可留空。',
  usage:'只用于列表识别；实际读取的账户由 API 凭证及企业账户标识决定，不能用此项切换授权账户。',
};
const bankEnvironment = {
  key:'environment',label:'连接环境',required:'当前登记无需选择',source:'后续由银行交付测试环境和生产环境安排。',
  usage:'当前只登记接入资料，不连接任何银行环境；正式查询需完成通道适配及银行联调。',
};
const platformEnvironment = {
  key:'environment',label:'连接环境',required:'必选',source:'以平台签发该组凭证时所属的正式或测试环境为准。',
  usage:'读取真实账户请选择正式环境；测试凭证只能读取平台测试数据，两种凭证不能混用。',
};
const memoryNote = '凭证、资料和结果仅在本机服务运行期间保留；刷新页面仍可用，重启服务后需重新连接。';
const pendingVerify = [
  '保存后显示“待完成接入”，表示资料已登记，不表示官方授权验证通过；此时不会显示真实余额或自动同步。',
  '后续需完成官方开通、通道适配及联调，再用账户余额和指定日期流水核对读取结果。',
  memoryNote,
];

export const bankConnectionGuides: Record<string,ProviderGuide> = {
  cib: {
    summary:'兴业银行对公账户需要开通银企直联，并授权余额、交易流水查询。当前页面可登记账户，银行专用连接仍待适配。',
    access:'联系开户行客户经理；企业网银可查看“在线管理 → 银企直联 → 银企直联 API → API 申请”，实际菜单与权限以企业后台为准。',
    steps:[
      {title:'确认企业账户及签约状态',text:'准备公司户名和待查询对公账号，请开户行确认已签约银企直联、该账号是否纳入授权范围。企业网银能登录不等于已开通 API。'},
      {title:'申请只读查询范围',text:'申请账户余额查询、交易流水查询。由有管理权限的企业操作员查看 API 申请项目；看不到菜单时请开户行确认开通方式。'},
      {title:'取得银行交付的对接资料',text:'向银行取得适用接口版本、企业标识、授权账户清单及认证方案。证书保险箱、代理软件按银行方案配置，交由企业技术人员完成测试与生产联调。'},
      {title:'在本页登记并等待联调',text:'点击“准备接入”，填写账户名称和对公账号后保存。当前不会提交银行证书或调用银行接口；取得资料后仍需完成本系统的兴业银行通道适配。'},
    ],
    materials:[
      accountName,bankNumber,bankEnvironment,
      {key:'enterpriseIdentity',label:'银企直联企业标识及授权账户',required:'后续联调必需；当前表单不提交',source:'签约审批后由开户行或银企直联支持人员交付，以对应接口版本为准。',usage:'用于银行识别签约企业及可查询账户；不能用网页登录名或自行编造的编号代替。'},
      {key:'integrationPackage',label:'接口规范与认证配置',required:'后续按银行方案准备；当前表单不提交',source:'银行交付的接口说明和联调资料；官网“下载中心 → 银企直联”提供证书保险箱及代理软件入口。',usage:'供技术人员配置连接和证书环境；本页不收集网银密码、证书密码或短信验证码。'},
    ],
    verify:pendingVerify,
    troubleshooting:[
      {problem:'找不到银企直联或 API 申请菜单',solution:'请企业网银管理员和开户行确认是否签约、当前操作员是否具有管理权限；不要把个人网银作为对公直联入口。'},
      {problem:'银行已开通，但本页仍显示待完成接入',solution:'银行授权与本系统通道适配是两个步骤。当前尚未实现兴业专用连接，需根据银行资料完成适配和联调。'},
      {problem:'不清楚要向客户经理申请什么',solution:'复制下方沟通内容，请对方确认余额和完整交易流水查询，并提供适用版本及测试、投产安排。'},
    ],
    links:[
      {label:'兴业银行银企直联产品说明',url:'https://www.cib.com.cn/cn/corporate/cash/yinqi.html'},
      {label:'兴业银行银企直联软件下载入口',url:'https://www.cib.com.cn/common/download/yqzl.html'},
      {label:'官方企业网银 API 申请界面演示',url:'https://www.cib.com.cn/cn/demo/corporate/AdminWeb/main/ofx/apiApply/index.html?FUNID=990000%7C340000%7C340300%7C340310'},
    ],
    supportRequest:'您好，我司希望将兴业银行对公账户接入自有财务系统，仅查询账户余额和交易流水。请协助确认银企直联签约状态、授权账户范围及所需查询权限，并提供适用接口版本、企业标识、认证/证书方案和测试投产流程。此阶段不申请付款或转账功能。',
  },
  boc: {
    summary:'中国银行通过企业银企对接提供余额和交易查询。需由开户行确认签约和接口方案；当前页面仅登记资料，专用连接尚待适配。',
    access:'联系中国银行开户行客户经理或企业电子银行支持人员，说明需要“银企对接”的余额查询、交易查询。',
    steps:[
      {title:'核实银企对接是否开通',text:'提供企业户名和待查询的对公账户范围，请开户行确认银企对接渠道是否开通，以及这些账户是否已授权查询。'},
      {title:'确定接口与查询范围',text:'请银行确认 XML 报文型或 ISO 20022 文件型方案，以及余额、交易明细的查询范围。普通网银对账单下载权限不能直接替代银企对接授权。'},
      {title:'获取资料并安排联调',text:'由银行交付相应接口规范、企业或操作员标识、连接及认证要求，企业技术人员据此开发，并与银行完成测试和生产核验。'},
      {title:'登记待接入账户',text:'在本页点击“准备接入”，填写名称和对公账号后保存。当前不接收认证材料，也不会自动读数；还需完成中国银行通道适配。'},
    ],
    materials:[
      accountName,bankNumber,bankEnvironment,
      {key:'enterpriseIdentity',label:'签约企业标识与授权账户清单',required:'后续联调必需；当前表单不提交',source:'银企对接开通后由银行确认或交付；企业/操作员标识以签约版本为准。',usage:'确定哪个企业、哪些账户可以查询，不能用普通登录名替代接口要求的标识。'},
      {key:'integrationPackage',label:'报文规范及连接、认证资料',required:'后续联调必需；当前表单不提交',source:'向银行索取选定方案的 XML 或 ISO 20022 文档、测试环境和认证要求。',usage:'供技术人员实现和验证该版本连接；本页不收集网银密码、动态口令或短信验证码。'},
    ],
    verify:pendingVerify,
    troubleshooting:[
      {problem:'网银可以查余额，为什么不能自动读取',solution:'需要另外确认银企对接渠道及接口查询权限；网页查询能力不能证明 API 已开通。'},
      {problem:'银行给了多个版本的文档',solution:'请开户行明确当前企业签约使用的接口版本、环境和认证方案，按同一版本联调。'},
      {problem:'保存后没有余额',solution:'“待完成接入”是资料登记状态。银行开通及本系统中国银行通道适配均完成后才能验证真实数据。'},
    ],
    links:[
      {label:'中国银行银企对接说明',url:'https://www.boc.cn/ebanking/bocnet_cb/202611/t20261130_25708439.html'},
      {label:'中国银行企业网银对账说明',url:'https://www.boc.cn/ebanking/bocnet_cb/cb1/201003/t20100316_989498.html'},
    ],
    supportRequest:'您好，我司需要通过中国银行银企对接，在自有财务系统读取本企业账户余额和交易明细。请确认渠道开通状态、授权账户和查询权限，并提供适用的 XML/ISO 20022 接口版本、企业标识、认证要求及测试投产安排。此阶段仅查询，不接入支付。',
  },
  pab: {
    summary:'平安银行银企直联需要申请审批和银行技术联调。当前可以登记对公账户，平安专用连接仍待适配。',
    access:'向开户行申请银企直联；官方“下载中心”提供服务申请表、签约协议、B2BiC 客户端和免前置 SDK。',
    steps:[
      {title:'提交银企直联申请',text:'从官方渠道取得《平安银行银企直联服务使用申请表》，按开户行要求准备申请资料、加盖印鉴，提交开户行。说明仅需余额和交易明细查询。'},
      {title:'确认审批与对接方式',text:'开户行审核并报上级分行审批后，与银行确认采用 B2BiC 前置机模式还是免前置 SDK，以及企业账户的查询范围。'},
      {title:'取得配置并与银行联调',text:'银行技术人员与企业技术人员按选定方案开发调试，配置指令签名和通信加密。调试完成后按银行安排投产。'},
      {title:'在财务页面登记账户',text:'点击“准备接入”，填入名称和对公账号后保存。当前不上传 SDK、证书或密码；本系统还需按银行确定的方案完成通道适配。'},
    ],
    materials:[
      accountName,bankNumber,bankEnvironment,
      {key:'application',label:'服务申请表、签约和企业标识',required:'银行审批及后续联调必需；当前表单不提交',source:'官网“下载中心 → 银企直联协议及申请表”；签约标识和授权范围由开户行审批后确认。',usage:'向银行办理开通，供后续技术对接识别企业及授权账户。'},
      {key:'integrationPackage',label:'B2BiC / SDK 与签名通信配置',required:'后续按选定方案准备；当前表单不提交',source:'官网“下载中心 → 银企直联软件包”下载；具体配置和接口资料向银行技术人员获取。',usage:'二选一按银行方案配置客户端或 SDK，完成测试和生产联调；本页不收集网银密码或验证码。'},
    ],
    verify:pendingVerify,
    troubleshooting:[
      {problem:'申请表提交了，是否就能读取',solution:'还需开户行及分行审批、技术联调与投产；让客户经理确认当前进度和查询账户范围。'},
      {problem:'不确定应下载 B2BiC 还是 SDK',solution:'先让银行确认本企业的接入模式，再由技术人员安装配置，避免将两套方案的接口或凭证混用。'},
      {problem:'银行联调已完成，本页仍不能同步',solution:'当前财务系统的平安通道尚未适配，需要将银行确认的接口方案接入本系统后再验证。'},
    ],
    links:[
      {label:'平安银行银企直联申请流程',url:'https://bank.pingan.com/gongsi/dianziyinhang/yinqizhilian.shtml'},
      {label:'申请表、协议与银企直联软件包',url:'https://bank.pingan.com/xiazaizhongxin.shtml'},
    ],
    supportRequest:'您好，我司拟申请平安银行银企直联，仅在自有财务系统查询对公账户余额和交易明细。请提供申请材料要求、审批进度和授权范围，并确认使用 B2BiC 前置机还是免前置 SDK，以及企业标识、签名通信配置和联调投产流程。',
  },
  wise: {
    summary:'可用企业 Profile ID 与获准查询的 API Token 验证连接，读取 STANDARD、SAVINGS 余额及近 30 天对账单；实际可读范围受账户地区和授权限制。',
    access:'Wise 企业账户 → 点击账户名称打开设置 → Accounting integrations → Developer tools → API tokens。',
    steps:[
      {title:'在 Wise 企业账户创建令牌',text:'进入上述入口，选择 Add new token，按官方提示完成两步验证并保存专用令牌。密码和验证码只在 Wise 官方页面使用，令牌仅填写本页密钥框。'},
      {title:'确认对应企业的 Profile ID',text:'请企业技术人员在本地使用该令牌调用官方 GET /2026Q4/profiles，核对公司名称并选取 type 为 BUSINESS 的数字 id。可存在多个企业资料；不要填写 userId、publicId 或个人资料 ID。不清楚时联系 Wise 支持确认。'},
      {title:'填写资料并验证',text:'点击“连接账户”，填写名称、企业 Profile ID、API Token，选择与凭证一致的正式或测试环境。账户标识仅作备注。点击“验证并连接”后立即读取数据。'},
      {title:'核对结果并选择同步频率',text:'检查连接状态、各币种余额和近 30 天流水；普通令牌的对账单支持地区目前为美国、加拿大、澳大利亚、新西兰、新加坡、马来西亚。启用自动同步后，本机服务运行时每 15 分钟读取一次。'},
    ],
    materials:[
      accountName,platformNumber,platformEnvironment,
      {key:'profileId',label:'企业 Profile ID',required:'必填，数字',source:'官方 GET /2026Q4/profiles 返回所选企业 BUSINESS 资料的 id；请公司技术人员获取，或向 Wise 支持确认。',usage:'指定本次查询的企业资料；需与令牌授权对应，不能填写 userId、publicId、银行卡号或其他企业的 ID。'},
      {key:'token',label:'API Token',required:'必填，密钥',source:'Wise 企业设置 → Accounting integrations → Developer tools → API tokens → Add new token。',usage:'授权本机向 Wise 查询。仅填本页密钥框，不要粘贴到聊天或客服工单；实际权限以 Wise 批准范围为准。'},
    ],
    verify:[
      '“已连接”表示此次余额和对账单查询完成；在 Wise 后台核对相同企业、币种和时间范围。“部分数据可用”表示部分查询失败或读取受限，请查看具体提示。',
      '本页展示近 30 天返回的流水，最多保留 10,000 条；无流水不一定是故障，也可能该时段没有交易，截断或失败会单独提示。',
      memoryNote,
    ],
    troubleshooting:[
      {problem:'不知道 Profile ID 在哪里',solution:'目前没有核实到统一的网页显示位置。请企业技术人员通过官方 profiles 查询取 BUSINESS 的 id，或咨询 Wise；不要把令牌发到聊天中代查。'},
      {problem:'能看到余额，但对账单被拒绝',solution:'核对企业注册地区和令牌支持范围；其他地区或需要额外认证的账户请向 Wise 确认合作接入方案，本页不会绕过认证。'},
      {problem:'凭证无效、权限不足或连错企业',solution:'核对令牌是否撤销、环境是否一致，以及 Profile ID 是否属于该令牌获准访问的企业；需要更换凭证时移除旧连接后重新添加。'},
    ],
    links:[
      {label:'Wise 企业令牌创建与地区限制',url:'https://docs.wise.com/guides/developer/auth-and-security/personal-api-token'},
      {label:'查询企业 Profile ID 的官方接口',url:'https://docs.wise.com/api-reference/profile/profilelist'},
      {label:'Wise 企业 API 能力与限制',url:'https://docs.wise.com/guides/product/send-money/use-cases/payouts-smbs'},
    ],
    supportRequest:'您好，我司希望通过自有财务系统只读查询 Wise 企业账户余额和近 30 天对账单。请协助确认所选企业的 Profile ID、企业注册地区对应的 API 令牌能力，以及是否需要合作接入或额外认证。我会在官方安全渠道完成身份核验，不在工单中附上 API Token。',
  },
  worldfirst: {
    summary:'当前可连接正式环境的 Enhanced API Key，读取 NORMAL_BALANCE 标准电商可用余额及近 30 天对账单；不包含预算或同名充值等余额类型。',
    access:'万里汇 Developer Center → Integration Hub → Manage Applications。尚无开发者中心访问权限时，联系万里汇技术支持申请。',
    steps:[
      {title:'取得开发者中心访问权限',text:'使用企业 World Account 联系万里汇技术支持申请访问；企业子操作员请向组织管理员申请。在 Manage Applications 创建或选择企业应用，并确认 Enhanced API 版本。'},
      {title:'开通余额和对账单查询',text:'为应用选择 Query Account Balance 和 List Statements，只开需要的查询接口。按平台要求完成测试、提交 Go-Live 并等待审批；现有 RSA 签名应用需另行确认接入方式。'},
      {title:'取得正式密钥和分配网关',text:'按官方 API Key 认证流程创建正式环境 API Key，记录开发者中心分配的 Gateway URL。当前只支持下拉列表中的三个官方主机，必须逐字匹配；不能按公司所在地自行选站点。'},
      {title:'在本页连接并核对结果',text:'点击“连接账户”，填写名称，选择完全匹配的网关并填 Enhanced API Key，点击“验证并连接”。核对标准电商可用余额和近 30 天对账单，按需启用每 15 分钟自动同步。'},
    ],
    materials:[
      accountName,platformNumber,
      {key:'environment',label:'连接环境',required:'仅支持正式环境',source:'企业应用通过 Go-Live 审批后取得的正式环境凭证。',usage:'当前连接不支持测试凭证；不能用测试数据判断真实账户已经接通。'},
      {key:'gateway',label:'后台分配的官方网关',required:'必选，需完全匹配',source:'企业 Developer Center 中本应用的 Gateway URL；不确定时向万里汇技术支持核对。',usage:'仅支持 open-sea.worldfirst.com、open-eu.worldfirst.com、open-na.worldfirst.com。后台分配其他主机时暂不连接，不能选其他地区代替。'},
      {key:'apiKey',label:'Enhanced API Key',required:'必填，正式环境密钥',source:'在 Developer Center 创建 API Key 认证的应用/集成，勾选余额和对账单接口后取得正式 API Key。',usage:'仅填本页密钥框，不填 Client ID、RSA 私钥或旧版 access token；不要将密钥发送到聊天或工单中。'},
    ],
    verify:[
      '“已连接”表示此次标准电商余额和对账单读取完成；对照万里汇后台的相同余额类型、币种和时间范围核对。预算、同名充值余额不在本次范围内。',
      '“部分数据可用”可能是余额成功但对账单权限不足，或达到 10,000 条 / 100 页读取上限；查看提示后处理，不应视为全部流水已导入。',
      memoryNote,
    ],
    troubleshooting:[
      {problem:'只有 Client ID 和 RSA 私钥，没有 Enhanced API Key',solution:'当前连接不支持旧版 RSA 认证；联系万里汇确认是否可切换为 Enhanced API Key，或安排旧版接口适配，不要把私钥填入 API Key。'},
      {problem:'后台分配的网关不在选项中',solution:'请向万里汇确认应用版本和准确网关，由对接人员核实后扩展支持；不要自行选择相邻地区主机。'},
      {problem:'提示签约范围或账户授权不足',solution:'在应用中核对 Query Account Balance、List Statements 是否已开通，并请万里汇确认生产审批和企业账户授权；能创建密钥不等于所有接口都有权限。'},
    ],
    links:[
      {label:'万里汇开发者中心申请、测试与上线',url:'https://docs.worldfirst.com/wfdocs/developer-resources/getting_started'},
      {label:'Enhanced API Key 官方认证说明',url:'https://docs.worldfirst.com/wfdocs/api-sdk/authentication'},
      {label:'官方分配网关的使用要求',url:'https://docs.worldfirst.com/wfdocs/api-sdk/overview'},
      {label:'余额查询接口',url:'https://docs.worldfirst.com/wfdocs/api-sdk/query_account_balance'},
      {label:'对账单列表接口',url:'https://docs.worldfirst.com/wfdocs/api-sdk/list_statements'},
    ],
    supportRequest:'您好，我司需要在自有财务系统读取万里汇标准电商余额和近 30 天对账单。请协助确认 Developer Center 权限、Enhanced API Key 认证方式、Query Account Balance 与 List Statements 的生产权限、Go-Live 状态，以及本应用准确的 Gateway URL。若当前为 RSA 版本，请说明切换或适配方案。',
  },
  airwallex: {
    summary:'使用企业 Client ID 与受限 API Key 读取 cash 现金账户可用余额和近 30 天余额变动，不包含授信或理财账户。',
    access:'Airwallex 企业后台 → Settings → Developer → API keys；访问 Developer 应用需要 Owner、Admin 或 Developer 角色。',
    steps:[
      {title:'让有权限的企业人员创建密钥',text:'进入 API keys，点击 New scoped API key 并填写用途名称。在 Account-level permissions 选择需要读取的企业账户。没有入口时，请企业管理员检查角色权限。'},
      {title:'选择只读余额权限并保存凭证',text:'选择 Core Resources → Balances → Read，创建后复制 API Key 和对应 Client ID。API Key 只显示一次，请妥善保存；只在本页密钥框填写，不发送到聊天。'},
      {title:'确认账户与环境',text:'密钥只关联一个账户时可留空 Account ID；关联多个账户时，到 Settings → Account details → Account Information 复制目标 Account ID。正式和测试环境使用各自凭证；若有 IP 白名单，确认本机公网出口 IP 已获允许。'},
      {title:'验证连接并核对现金账户',text:'填写本页名称、Client ID、API Key 和所需 Account ID，点击“验证并连接”。对照后台 cash 现金账户的可用余额与近 30 天余额变动，按需开启每 15 分钟自动同步。'},
    ],
    materials:[
      accountName,platformNumber,platformEnvironment,
      {key:'clientId',label:'Client ID',required:'必填',source:'Airwallex 企业后台 Settings → Developer → API keys 中与该 API Key 对应的 Client ID。',usage:'与 API Key 配对用于授权；不是 Organization ID，也不是账户银行卡号。'},
      {key:'apiKey',label:'API Key',required:'必填，密钥',source:'在 API keys 创建 scoped API key，选择目标账户及 Core Resources → Balances → Read 后复制；密钥仅显示一次。',usage:'仅填本页密钥框，授予余额和余额变动读取能力；无需为此功能添加付款权限。'},
      {key:'accountId',label:'目标 Account ID',required:'密钥关联多个账户时必填；单账户可留空',source:'切换到目标企业账户，打开 Settings → Account details，在 Account Information 中复制 Account ID。',usage:'指定密钥授权范围中的目标账户；不能用 Organization ID 代替，也不会因此扩大密钥原有权限。'},
    ],
    verify:[
      '“已连接”表示此次 cash 可用余额和余额流水查询完成。应与后台可用余额比较，不要与包含待入账、冻结等金额的总余额混淆。',
      '“部分数据可用”表示有未完成的流水查询或读取上限提示；目前展示近 30 天、最多 10,000 条。按页面提示核对是否完整。',
      memoryNote,
    ],
    troubleshooting:[
      {problem:'找不到 Developer 或 API keys',solution:'请企业管理员确认当前人员具有 Owner、Admin 或 Developer 角色，并查看企业后台的 Settings → Developer。'},
      {problem:'授权成功但余额读取被拒绝',solution:'检查 scoped key 是否开通 Balances → Read、是否包含目标账户。多账户密钥必须填写目标 Account ID；同时核对已配置的 IP 白名单。'},
      {problem:'密钥丢失、凭证无效或环境不匹配',solution:'API Key 不能再次查看；请管理员在官网评估影响后创建专用新密钥或重新生成。旧密钥重新生成后会失效，本页移除旧连接并用同环境的新凭证重连。'},
    ],
    links:[
      {label:'创建密钥、Client ID 与 Account ID 获取方法',url:'https://www.airwallex.com/docs/developer-tools/api/manage-api-keys'},
      {label:'API Key 权限目录',url:'https://www.airwallex.com/docs/developer-tools/api/api-key-scopes'},
      {label:'现金余额和余额流水官方接口',url:'https://www.airwallex.com/docs/api/core_resources/balances/current'},
    ],
    supportRequest:'您好，我司拟用 scoped API key 在自有财务系统只读查询 cash 余额和余额变动。请协助确认 Developer 角色、Core Resources → Balances → Read 权限、目标账户是否包含在密钥范围内，以及多账户场景所需 Account ID 和 IP 白名单要求。请勿在回复中包含密钥。',
  },
  payoneer: {
    summary:'Payoneer 需要先确认企业适用的 API 接入产品及授权方式。当前可登记账户，尚未实现真实余额和流水读取。',
    access:'先联系 Payoneer 企业客户经理或官方客服确认本企业适用的接入方案；公开 PSD2 开发者门户面向符合其准入条件的接入方，不是所有企业收款账户的自助密钥入口。',
    steps:[
      {title:'先确认企业是否可使用相应 API',text:'说明需要查询自有企业账户余额和交易记录，向 Payoneer 确认可申请的产品、地区和权限范围。普通企业持有收款账户，并不意味着自动拥有合作伙伴或 PSD2 API 权限。'},
      {title:'按获批产品申请开发者接入',text:'由 Payoneer 指引完成开发者或合作接入审批。如果采用 PSD2 路径，需要满足官方开发者准入和证书要求；先确认适用性，不自行假定本企业符合条件。'},
      {title:'取得认证资料并完成账户授权',text:'在获批方案下，由平台签发应用凭证并确认余额、交易记录接口订阅。PSD2 文档采用 Client ID、Client Secret、预登记 Redirect URI 和账户授权流程，Account ID 随获授权令牌取得；账户持有人在官方页面完成授权。'},
      {title:'在本页登记，等待适配联调',text:'点击“准备接入”，填写账户名称和可选标识。当前不收集 Client Secret、访问令牌或证书；还需按 Payoneer 获批产品完成本系统通道适配及测试。'},
    ],
    materials:[
      accountName,platformNumber,
      {key:'environment',label:'连接环境',required:'当前登记无需选择',source:'由 Payoneer 为获批产品确认测试和正式环境。',usage:'当前登记不会请求任何环境；正式凭证和测试凭证不可混用。'},
      {key:'productApproval',label:'获批产品及接口权限',required:'后续接入前确认；当前表单不提交',source:'Payoneer 企业客户经理、官方客服或获批开发者门户。',usage:'明确自有企业可采用的接入路径、余额和交易记录查询范围；公开文档存在不代表该账户已获许可。'},
      {key:'applicationCredentials',label:'应用认证及回调资料',required:'按获批产品准备；当前表单不提交',source:'平台审批后签发；PSD2 路径为 Client ID、Client Secret、已登记 Redirect URI，并需符合其证书要求。',usage:'由技术人员配置官方授权流程，不用网银密码代替 API 凭证，不将密钥或证书私钥发到聊天中。'},
      {key:'authorizedAccount',label:'获授权 Account ID',required:'后续读取必需；当前表单不提交',source:'PSD2 方案中，在账户持有人完成官方授权后，从获授权令牌相关信息取得；其他产品以官方交付为准。',usage:'指定允许访问的企业账户；不能直接用收款银行卡号或登录邮箱替代。'},
    ],
    verify:pendingVerify,
    troubleshooting:[
      {problem:'企业后台没有创建 API Key 的按钮',solution:'不要据此填写登录密码。请先由 Payoneer 确认本企业是否可通过合作产品或符合条件的账户信息接入方读取数据。'},
      {problem:'PSD2 文档有余额接口，能否直接使用',solution:'公开接口还要求适用的开发者资格、证书、接口订阅和账户持有人授权；普通企业账户不能仅凭卡号直接调用。'},
      {problem:'保存资料后仍无余额和流水',solution:'当前连接状态应为“待完成接入”。取得官方产品授权后，还需完成本系统相应认证流程及数据接口适配。'},
    ],
    links:[
      {label:'Payoneer 账户信息 API 目录（PSD2）',url:'https://developer.payoneer.com/psd2/index.php/apis'},
      {label:'Payoneer 开发者接入与授权说明',url:'https://developer.payoneer.com/psd2/index.php/get-started'},
      {label:'Payoneer PSD2 开发者准入条款',url:'https://developer.payoneer.com/psd2/index.php/terms-and-conditions'},
    ],
    supportRequest:'您好，我司持有 Payoneer 企业账户，希望在自有财务系统只读查询余额和交易记录。请确认适用于我司账户地区及主体的 API 产品、接入资格和开通流程；若需合作方或 PSD2 接入，请说明资格、证书、接口订阅和账户授权要求。请提供对应官方文档和测试投产安排，无需在回复中提供密钥。',
  },
  lianlian: {
    summary:'连连国际 LianLian Global 提供跨境业务 API，需申请开发者账户并确认本企业获批的查询能力。当前仅登记资料，余额和完整流水连接尚待适配。',
    access:'从连连国际官方文档中心进入 LianLianGlobal API 接入说明；按官方要求注册连连国际账户并申请 developer account，具体开通由连连国际客户经理或技术支持确认。',
    steps:[
      {title:'确认是连连国际跨境账户',text:'核对当前账户属于 LianLian Global 跨境产品及签约主体，向客户经理说明本次用途。国内连连支付、聚数或 ipay 的商户接口不能直接套用到跨境账户。'},
      {title:'申请开发者账户和查询能力',text:'依据连连国际官方文档申请开发者账户，明确请求企业账户余额、完整账户流水或对账单查询；请平台确认该产品是否开放这些能力及所需审批。'},
      {title:'取得产品专属资料并联调',text:'请连连国际提供本企业适用版本的接口文档、企业/应用标识、认证方式、测试和生产网关，以及账户授权和网络要求。由技术人员完成适配并按官方要求测试。'},
      {title:'先在财务系统登记账户',text:'点击“准备接入”，填写账户名称和可选识别备注后保存。当前没有连连国际密钥输入项；平台开通及本系统通道适配完成后才能验证真实余额与流水。'},
    ],
    materials:[
      accountName,platformNumber,
      {key:'environment',label:'连接环境',required:'当前登记无需选择',source:'由连连国际为获批跨境产品分配的测试及生产环境资料。',usage:'当前不调用接口；后续按相同产品、版本和环境使用对应凭证。'},
      {key:'productIdentity',label:'跨境产品、企业与开发者标识',required:'后续接入前确认；当前表单不提交',source:'连连国际企业账户后台、客户经理及开发者申请审批结果，以平台实际签发为准。',usage:'确认对接的是该企业的跨境收款产品；不使用国内连连支付的商户号替代。'},
      {key:'integrationPackage',label:'余额、流水接口与认证资料',required:'后续联调必需；当前表单不提交',source:'连连国际官方文档和技术支持提供的产品版本资料，含查询范围、认证方式、网关及账户授权要求。',usage:'供技术人员实现实际查询；尚未核实统一的跨产品密钥字段，本页不要求猜填密钥或提交登录密码。'},
    ],
    verify:pendingVerify,
    troubleshooting:[
      {problem:'搜索到连连支付余额接口，是否可以使用',solution:'先由官方确认所属产品。国内连连支付或聚数的接口、商户号与认证规则，不代表适用于 LianLian Global 跨境账户。'},
      {problem:'找不到开发者入口或余额权限',solution:'从官方文档中心查看接入说明，并联系连连国际客户经理或技术支持确认开发者申请方式及本企业可用的查询产品。'},
      {problem:'已有企业账户，保存后仍没有数据',solution:'企业账户、开发者查询权限和本系统通道适配均需完成。当前仅登记资料，不代表已经连接或读取真实数据。'},
    ],
    links:[
      {label:'连连国际 LianLian Global 官方 API 文档中心',url:'https://docs.lianlianglobal.com/'},
      {label:'连连国际官方企业服务网站',url:'https://global.lianlianpay.com/'},
    ],
    supportRequest:'您好，我司使用连连国际 LianLian Global 跨境企业账户，希望在自有财务系统只读查询余额和完整账户流水/对账单。请确认我司适用的跨境产品、开发者账户申请及查询权限，并提供相应版本的接口文档、企业/应用标识、认证方式、账户授权及测试投产要求。请勿提供国内连连支付或聚数产品的替代接口。',
  },
  pingpong: {
    summary:'PingPong 需先确认签约产品、接口版本和企业账户授权。当前本页可登记资料，余额及流水连接仍待按获批版本适配。',
    access:'联系 PingPong 销售或企业客户技术支持申请 API 应用接入，明确需要账户余额查询和完整余额流水报表。',
    steps:[
      {title:'确认签约产品及所需查询',text:'向 PingPong 说明查询本企业账户余额、完整余额流水的用途，确认产品是否支持、企业是否已获授权。不能用单笔付款订单查询替代全账户流水。'},
      {title:'申请应用并取得版本资料',text:'按平台流程申请 API 应用，请技术支持确认当前版本、企业客户标识和所需应用凭证。新旧开放平台认证不同，必须使用同一版本的接口和签名方案。'},
      {title:'完成测试与生产安排',text:'由平台提供对应环境网关、测试凭证、签名配置和授权范围；按要求提供出口 IP 白名单并联调，再由平台确认生产接入。不要自行套用旧教程中的地址。'},
      {title:'先登记待接入账户',text:'本页点击“准备接入”，填写账户名称及可选标识后保存。当前不填写或上传 PingPong 密钥，需完成本系统对应产品和版本适配后才能开始读数。'},
    ],
    materials:[
      accountName,platformNumber,
      {key:'environment',label:'连接环境',required:'当前登记无需选择',source:'由 PingPong 技术支持提供该产品的测试及正式环境安排。',usage:'当前保存资料不调用任何环境；后续按同一获批版本联调。'},
      {key:'applicationIdentity',label:'应用标识、企业客户标识及授权范围',required:'后续联调必需；当前表单不提交',source:'API 接入申请获批后，由 PingPong 签发或确认，名称以该产品版本文档为准。',usage:'用于识别应用、企业及查询范围；收款账号或平台登录邮箱不能替代接口要求的标识。'},
      {key:'integrationPackage',label:'接口文档、认证和环境配置',required:'后续联调必需；当前表单不提交',source:'向 PingPong 技术支持索取获批产品的余额、余额流水接口和认证文档，以及签名、网关和白名单要求。',usage:'交由技术人员完成适配；新旧版本不能混用，本页不接收私钥、登录密码或验证码。'},
    ],
    verify:pendingVerify,
    troubleshooting:[
      {problem:'已有收款账户，是否默认有 API 权限',solution:'需要平台确认具体产品和查询权限。已有收款账号或能登录后台，不代表应用已获余额及流水接口授权。'},
      {problem:'查到的教程与平台交付接口不同',solution:'以 PingPong 为本企业确认的产品、版本及环境资料为准，避免混用旧版 appSecret 与新版签名方案。'},
      {problem:'保存了资料但没有数据',solution:'当前处于“待完成接入”，需先完成平台开通及本系统 PingPong 连接适配；保存资料本身不会发起查询。'},
    ],
    links:[
      {label:'PingPong 当前 API 接入说明',url:'https://docs.pingpongx.com/api/home/get-started'},
      {label:'余额流水报表接口示例（v3）',url:'https://docs.pingpongx.com/api/reconciliation/query-balances-movement?version=v3'},
      {label:'旧开放平台申请流程（仅限对应产品）',url:'https://open.pingpongx.com/docs/developer/guide/quick-access/'},
    ],
    supportRequest:'您好，我司希望将 PingPong 企业账户接入自有财务系统，仅查询账户余额和完整余额流水。请确认适用产品与 API 版本、应用开通方式、企业客户标识和授权范围，并提供对应接口、认证签名、测试生产网关、出口 IP 白名单及联调要求。',
  },
};
