import fs from 'node:fs/promises';
import {createDecipheriv,createHash} from 'node:crypto';
const [input,keyFile,output]=process.argv.slice(2);
if(!input||!keyFile||!output){console.error('用法：node scripts/decrypt-database.mjs <备份.zip.enc> <密钥.key.json> <恢复.zip>');process.exit(1)}
try{
 const bytes=await fs.readFile(input),saved=JSON.parse(await fs.readFile(keyFile,'utf8'));
 if(bytes.length<36||bytes.subarray(0,8).toString()!=='FINDB001'||saved.format!=='FINDB001'||!/^[0-9a-f]{64}$/i.test(saved.keyHex))throw Error('无效的备份或密钥格式');
 const decipher=createDecipheriv('aes-256-gcm',Buffer.from(saved.keyHex,'hex'),bytes.subarray(8,20));decipher.setAuthTag(bytes.subarray(20,36));
 const archive=Buffer.concat([decipher.update(bytes.subarray(36)),decipher.final()]);
 if(createHash('sha256').update(archive).digest('hex')!==saved.archiveSha256)throw Error('备份校验失败');
 await fs.writeFile(output,archive,{flag:'wx'});console.log('解密及完整性校验成功：'+output);
}catch(e){console.error(e.code==='EEXIST'?'输出文件已存在，请选择其他文件名。':'解密失败，请核对备份和密钥是否匹配、文件是否完整，以及输出目录是否可写。');process.exitCode=1}
