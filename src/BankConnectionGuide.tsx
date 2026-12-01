import {useEffect,useState,type RefObject} from 'react';
import {BookOpen,CheckCircle2,ChevronDown,Clipboard,ExternalLink,HelpCircle,Plus} from 'lucide-react';
import {bankConnectionGuides,type ProviderGuide} from './bankConnectionGuides';
import './bank-connection-guide.css';

type GuideProvider={id:string;name:string;ready:boolean};

export function GuideSteps({steps,compact=false}:{steps:ProviderGuide['steps'];compact?:boolean}){
 return <ol className={'bc-guide-steps '+(compact?'compact':'')}>
  {steps.map((step,index)=><li key={step.title}><span className="bc-guide-step-number" aria-hidden="true">{index+1}</span><div><h4>{step.title}</h4><p>{step.text}</p></div></li>)}
 </ol>;
}

export function ConnectionFieldGuide({providerId,fieldKey}:{providerId:string;fieldKey:string}){
 const material=bankConnectionGuides[providerId]?.materials.find(item=>item.key===fieldKey);
 if(!material)return null;
 return <details className="bc-field-guide">
  <summary><HelpCircle size={14}/><span>如何获取{material.label}</span><ChevronDown size={13}/></summary>
  <div><p><strong>获取位置：</strong>{material.source}</p><p><strong>填写用途：</strong>{material.usage}</p><p><strong>是否需要：</strong>{material.required}</p></div>
 </details>;
}

export function ConnectionFormGuide({providerId,name}:{providerId:string;name:string}){
 const guide=bankConnectionGuides[providerId];
 if(!guide)return null;
 return <details className="bc-modal-guide">
  <summary><BookOpen size={17}/><span>{name}接入操作步骤<small>不知道凭证在哪里？先查看获取方法</small></span><ChevronDown size={16}/></summary>
  <div className="bc-modal-guide-content"><p>{guide.access}</p><GuideSteps steps={guide.steps} compact/><div className="bc-guide-links">{guide.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label}<ExternalLink size={13}/></a>)}</div></div>
 </details>;
}

export default function BankConnectionGuide({providers,selectedId,onSelect,onConnect,headingRef}:{providers:GuideProvider[];selectedId:string;onSelect:(id:string)=>void;onConnect:(id:string)=>void;headingRef:RefObject<HTMLHeadingElement|null>}){
 const provider=providers.find(item=>item.id===selectedId)||providers.find(item=>item.id==='airwallex')||providers[0];
 const guide=provider?bankConnectionGuides[provider.id]:undefined;
 const [copyStatus,setCopyStatus]=useState(''),[copying,setCopying]=useState(false);
 useEffect(()=>{setCopyStatus('')},[provider?.id]);
 if(!provider||!guide)return null;
 const copyRequest=async()=>{
  if(!guide.supportRequest)return;
  setCopying(true);setCopyStatus('');
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
   await navigator.clipboard.writeText(guide.supportRequest);
   setCopyStatus('申请说明已复制，你可以自行发给官方客户经理或客服。');
  }catch{setCopyStatus('复制未完成。请选中下方文本，手动复制。')}
  finally{setCopying(false)}
 };
 return <section className="card bc-guide" aria-labelledby="bc-guide-heading">
  <div className="bc-guide-heading-row"><div className="bc-guide-heading-icon"><BookOpen size={24}/></div><div><h2 id="bc-guide-heading" ref={headingRef} tabIndex={-1}>接入操作指南</h2><p>先选渠道，再按步骤准备资料。每个填写项都附有获取位置与用途。</p></div></div>
  <div className="bc-guide-provider-tabs" role="group" aria-label="选择查看操作步骤的银行或平台">{providers.map(item=><button type="button" key={item.id} aria-pressed={item.id===provider.id} onClick={()=>onSelect(item.id)}>{item.name}</button>)}</div>
  <div key={provider.id} className="bc-guide-content">
   <div className="bc-guide-intro"><div><div className="bc-guide-channel"><h3>{provider.name}</h3><span className={'bc-status '+(provider.ready?'bc-status-ready':'bc-status-pending')}>{provider.ready?'可填写凭证验证':'当前仅登记资料'}</span></div><p>{guide.summary}</p></div><button type="button" className="primary" onClick={()=>onConnect(provider.id)}><Plus size={16}/>{provider.ready?'准备好资料，去连接':'登记接入资料'}</button></div>
   <p className="bc-guide-access"><strong>开始前确认</strong>{guide.access}</p>
   <div className="bc-guide-steps-block"><h3>按顺序完成操作</h3><GuideSteps steps={guide.steps}/></div>
   <div className="bc-guide-materials"><div className="bc-guide-section-title"><h3>需要什么资料，在哪里获取</h3><span>以该企业账户后台实际显示为准</span></div>
    <table className="bc-guide-material-table" role="table"><caption className="bc-guide-sr">{provider.name}接入资料及获取方法</caption><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">填写什么</th><th scope="col" role="columnheader">到哪里获取</th><th scope="col" role="columnheader">在本模块怎么用</th><th scope="col" role="columnheader">是否需要</th></tr></thead><tbody role="rowgroup">{guide.materials.map(material=><tr key={material.key} role="row"><th scope="row" role="rowheader">{material.label}</th><td data-label="到哪里获取" role="cell">{material.source}</td><td data-label="在本模块怎么用" role="cell">{material.usage}</td><td data-label="是否需要" role="cell"><span className="bc-guide-required">{material.required}</span></td></tr>)}</tbody></table>
   </div>
   <div className="bc-guide-checks">
    <details><summary><CheckCircle2 size={18}/><span>完成后，如何确认读取正确</span><ChevronDown size={17}/></summary><ul>{guide.verify.map(item=><li key={item}>{item}</li>)}</ul></details>
    <details><summary><HelpCircle size={18}/><span>找不到信息或连接失败怎么办</span><ChevronDown size={17}/></summary><div className="bc-guide-troubleshooting">{guide.troubleshooting.map(item=><div key={item.problem}><h4>{item.problem}</h4><p>{item.solution}</p></div>)}</div></details>
   </div>
   {guide.supportRequest&&<details className="bc-guide-support"><summary><Clipboard size={18}/><span>向官方咨询时，可以这样说明需求</span><ChevronDown size={17}/></summary><div className="bc-guide-support-body"><div><p>复制后可自行发给官方客户经理或客服；本页面不会发送消息。</p><button type="button" disabled={copying} onClick={()=>void copyRequest()}><Clipboard size={15}/>{copying?'正在复制…':'复制申请说明'}</button></div><textarea aria-label={`${provider.name}接口开通咨询说明`} readOnly rows={5} value={guide.supportRequest} onFocus={event=>event.currentTarget.select()}/><p className="bc-guide-copy-status" role="status" aria-live="polite">{copyStatus}</p></div></details>}
   <div className="bc-guide-sources"><strong>官方入口与说明</strong><div className="bc-guide-links">{guide.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label}<ExternalLink size={13}/></a>)}</div></div>
  </div>
 </section>;
}
