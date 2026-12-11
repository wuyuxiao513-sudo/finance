# 数据库备份

本目录保存 finance_v2 的加密备份，包含 9 张表、3 个视图和 7,868 条记录。备份生成于 2026-12-11（北京时间），加密方式为 AES-256-GCM。解密密钥仅保留在维护者本机，未上传仓库。

## 恢复

需要 Node.js 和单独保管的密钥文件，执行：

```powershell
node scripts/decrypt-database.mjs database/finance_v2_20261211160231.zip.enc "E:/WORK/财务2.0-演示版源码/数据库/finance_v2_20261211160231.key.json" "E:/WORK/财务2.0-演示版源码/数据库/finance_v2_20261211160231-restored.zip"
```

解压恢复得到的 ZIP，按其中的恢复说明导入 MySQL。原数据库版本为 MySQL 9.5，恢复会替换目标库中的同名表，恢复前请备份目标库。

不要把密钥、解密后的 ZIP 或 SQL 提交到仓库。该备份不包含 MySQL 用户密码、TikTok 登录状态、网站源码或浏览器本地数据。
