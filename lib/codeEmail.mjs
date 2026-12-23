import { readFileSync } from "node:fs";
import { join } from "node:path";

export const codeMinutes = 10;
const messages = {
  adminVerify: ["Verify admin", "access", "Enter this code in CricCore to renew administrator access on this device for 15 minutes. Permanent deletion still requires a separate code."],
  adminDelete: ["Confirm permanent", "deletion", "Only enter this code if you reviewed the selected match or competition in CricCore Admin. Its scoring history will be permanently deleted. This cannot be undone."],
  register: ["Verify your", "email", "Enter this code in CricCore to finish creating your account."],
  verify: ["Verify your", "email", "Enter this code in CricCore to verify your email and sign in."],
  reset: ["Reset your", "password", "Enter this code in CricCore to choose a new password."],
  email: ["Confirm your", "new email", "Enter this code in CricCore to use this address for your account."],
  remove: ["Confirm account", "deletion", "Only enter this code if you want to permanently delete your CricCore account and all your cricket data. This cannot be undone."]
};
const entities={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const escape=value=>value.replace(/[&<>"']/g,c=>entities[c]);
let banner;

export function codeEmail({purpose,code,displayName,from}) {
  if(!Object.hasOwn(messages,purpose) || !/^\d{6}$/.test(code)) throw new Error("Invalid verification email");
  const address=(from.match(/<([^<>]+)>\s*$/)?.[1]??from).trim();
  if(!/^[^\s,<>@]+@[^\s,<>@]+$/.test(address)) throw new Error("Invalid sender address");
  const [title,accent,instruction]=messages[purpose];
  const name=displayName?.replace(/\s+/g," ").trim();
  const greeting=name?"Hi "+name+",":"Hi there,";
  const safety="Never share this code. If you didn’t request it, you can ignore this email.";
  const heading=title+" "+accent;
  const expiry="Expires in "+codeMinutes+" minutes";
  const subject=heading+" · CricCore";
  const text=[heading,greeting,instruction,code,expiry+".",safety,"CricCore"].join("\n\n");
  const html=`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${subject}</title>
<style>
@media only screen and (max-width:480px){
  .outer{padding:14px 10px!important}
  .body{padding:24px 18px!important}
  .heading{font-size:28px!important;line-height:34px!important}
  .digits{font-size:34px!important;line-height:44px!important;letter-spacing:5px!important;padding-left:5px!important}
}
</style></head>
<body style="margin:0;padding:0;background:#f6f4f0;color:#0a0b10">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${instruction} Your code expires in ${codeMinutes} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f4f0">
<tr><td align="center" class="outer" style="padding:36px 14px">
<!--[if mso]><table role="presentation" width="560"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;border-radius:24px;box-shadow:0 10px 28px #0a0b100d">
<tr><td bgcolor="#0b1e7a" style="border-radius:24px 24px 0 0;color:#ffffff;font:bold 24px Arial,sans-serif">
<img src="cid:criccore-header" width="560" alt="CricCore · Account security" style="border:0;width:100%;max-width:560px;height:auto;display:block;border-radius:24px 24px 0 0">
</td></tr>
<tr><td class="body" style="padding:30px 36px 28px;font:16px/24px Arial,Helvetica,sans-serif;color:#0a0b10">
<h1 class="heading" style="margin:0 0 18px;font:600 34px/41px Arial,Helvetica,sans-serif;letter-spacing:-1.2px;color:#0a0b10">${title} <em style="font:italic 1.08em Georgia,serif;color:#1f4fff">${accent}</em></h1>
<p style="margin:0 0 6px;overflow-wrap:anywhere;word-break:break-word">${escape(greeting)}</p>
<p style="margin:0 0 22px;color:#454b5e">${instruction}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" bgcolor="#dce3ff" style="border-radius:18px;padding:21px 4px">
<div style="font:bold 11px/16px 'Courier New',monospace;letter-spacing:1.5px;color:#374882">ONE-TIME CODE</div>
<div dir="ltr" class="digits" style="font:bold 44px/56px 'Courier New',monospace;letter-spacing:8px;padding:5px 0 12px 8px;white-space:nowrap;color:#0b1e7a;user-select:all">${code}</div>
<span style="display:inline-block;background:#bcf6e2;border-radius:40px;padding:5px 13px;color:#07563e;font:bold 12px/18px Arial,sans-serif">${expiry}</span>
</td></tr></table>
<p style="margin:22px 0 0;font:14px/21px Arial,sans-serif;color:#515667"><strong style="color:#0a0b10">Never share this code.</strong> If you didn’t request it, you can ignore this email.</p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
<p style="margin:20px 0 0;font:13px/20px Arial,sans-serif;color:#515667"><strong style="color:#0a0b10">CricCore</strong> &nbsp;·&nbsp; Cricket scoring</p>
</td></tr></table></body></html>`;
  banner??=readFileSync(join(process.cwd(),"lib","criccore-mail.jpg")).toString("base64");
  return {from:"CricCore <"+address+">",subject,text,html,attachments:[{
    filename:"criccore.jpg",content:banner,content_id:"criccore-header",content_type:"image/jpeg"
  }]};
}
