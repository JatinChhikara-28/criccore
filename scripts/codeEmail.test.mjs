import {it,expect} from "vitest";
import {codeEmail} from "../lib/codeEmail.mjs";

const sample={code:"012345",from:"Old Name <codes@example.invalid>",purpose:"register"};
it.each(["register","verify","reset","email","remove"])("renders both versions of %s",purpose=>{
  const mail=codeEmail({...sample,purpose});
  expect(mail.from).toBe("CricCore <codes@example.invalid>");
  expect(mail.subject).not.toContain(sample.code);
  for(const body of [mail.html,mail.text]){
    expect(body.split(sample.code)).toHaveLength(2);
    expect(body).toContain("Expires in 10 minutes");
    expect(body).toContain("Hi there,");
    if(purpose==="remove") expect(body).toContain("cannot be undone");
  }
  expect(mail.html).toContain("cid:"+mail.attachments[0].content_id);
  expect(mail.html).not.toContain("localhost");
  expect(Buffer.from(mail.attachments[0].content,"base64").subarray(0,2).toString("hex")).toBe("ffd8");
});
it("escapes profile names without changing the sender or code",()=>{
  const mail=codeEmail({...sample,purpose:"reset",displayName:'Sam & <img src=x>'});
  expect(mail.html).toContain('Hi Sam &amp; &lt;img src=x&gt;,');
  expect(mail.text).toContain("Hi Sam & <img src=x>,");
  expect(mail.from).not.toContain("Sam");
});
it("rejects a malformed code and unknown purpose",()=>{
  expect(()=>codeEmail({...sample,code:"<code>"})).toThrow();
  expect(()=>codeEmail({...sample,purpose:"unknown"})).toThrow();
});
