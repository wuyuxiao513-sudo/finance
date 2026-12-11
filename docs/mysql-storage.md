# 本机 MySQL 数据存储

数据库为 `127.0.0.1:3306 / finance_v2`。在联盟佣金或智能推广页面的「MySQL 数据库配置」中填写用户名、密码，再点击「连接 MySQL 并迁移数据」。账号需具有该库建库、建表、视图及读写权限。原本的 `.local/tiktok/reports.json` 保留为迁移前备份。

连接成功后，报表读取、在线获取和手动 CSV 导入均使用 MySQL。未连接前只允许查看原本地数据，获取 / 导入会提示先连接数据库。已配置的数据库断开时会报错，不会悄悄改回文件保存。

密码使用当前 Windows 用户的 DPAPI 加密，保存在 `.local/mysql-config.json`。密码不返回给前端、不放入 localStorage、不打印日志；`.local/` 被 Git 忽略，开发服务也禁止直接访问。更换 Windows 用户或电脑后需重新填写密码。

认证固定使用本机 MySQL 安装目录中的公钥，不接受网络返回的未知公钥。当前默认路径为 `C:\Program Files\MySQL\MySQL Server 9.5\data\public_key.pem`；安装位置改变时可通过服务端环境变量 `FINANCE_MYSQL_PUBLIC_KEY_FILE` 指定可信公钥文件，再重新连接。公钥随连接配置保存，私钥不读取、不复制。

## 表及视图

| 表 / 视图 | 用途 |
| --- | --- |
| tiktok_report_versions | 完整报表版本、来源信息和保存时间 |
| tiktok_report_current | 每个模块当前生效的报表版本 |
| tiktok_affiliate_order_lines | 联盟订单逐行明细，金额 DECIMAL，订单和 SKU 编号为文本 |
| tiktok_smart_metrics | 智能营销期间指标 |
| tiktok_smart_products | 智能营销商品明细 |
| tiktok_current_affiliate_orders | 当前生效的联盟订单明细，日常查询使用此视图 |
| tiktok_current_smart_metrics | 当前生效的营销指标 |
| tiktok_current_smart_products | 当前生效的营销商品 |

历史版本保留，因此基础明细表包含多个版本。查询当前合计应使用 `tiktok_current_*` 视图，避免把历史版本重复相加。

每个模块的新版本、明细和当前版本切换在同一事务中完成。保存失败回滚；相同完整报表重复保存不新增版本。迁移只补充数据库尚不存在的模块，不用旧 JSON 覆盖数据库已有数据。现有两个模块的迁移在同一事务中完成。

本次仅将 TikTok 联盟佣金与智能营销报表入库。其他模块的演示数据、银行接入及本地报销记录未作存储迁移。

测试：普通测试中 MySQL 集成测试默认跳过，只有设置 `FINANCE_TEST_MYSQL_PORT=13306` 时才在独立测试实例上执行，不使用业务库的 3306 端口。
