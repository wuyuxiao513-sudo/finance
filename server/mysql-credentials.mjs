import {spawn} from 'node:child_process';
// Password travels through stdin, never through command arguments, browser storage or logs.
async function dpapi(value,decrypt){
 if(process.platform!=='win32')throw Error('此本机配置需要 Windows 凭据保护。');
 const script=`Add-Type -AssemblyName System.Security; $value=[Console]::In.ReadToEnd(); `+(decrypt?`$bytes=[Convert]::FromBase64String($value); [Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))`:`$bytes=[Text.Encoding]::UTF8.GetBytes($value); [Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))`);
 return new Promise((resolve,reject)=>{const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});const chunks=[];const timer=setTimeout(()=>{child.kill();reject(Error('Windows 凭据保护超时。'))},15000);child.stdout.on('data',chunk=>chunks.push(chunk));child.stderr.resume();child.once('error',()=>{clearTimeout(timer);reject(Error('无法使用 Windows 凭据保护。'))});child.once('close',code=>{clearTimeout(timer);code===0?resolve(Buffer.concat(chunks).toString('utf8')):reject(Error('无法保存或解密数据库密码，请在本机重新配置。'))});child.stdin.on('error',()=>{});child.stdin.end(value)});
}
export const protectPassword=password=>dpapi(password,false);
export const unprotectPassword=password=>dpapi(password,true);
