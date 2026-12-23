import {chromium,expect} from "@playwright/test";
import {codeEmail} from "../lib/codeEmail.mjs";
import {mkdir} from "node:fs/promises";

const browser=await chromium.launch({channel:"msedge"});
try {
  await mkdir("docs/previews",{recursive:true});
  const page=await browser.newPage();
  for(const purpose of ["register","verify","reset","email","remove"]){
    const {html,attachments}=codeEmail({purpose,displayName:purpose==="register"?null:"Sam",
      code:"012345",from:"scorer@example.invalid"});
    for(const width of [720,390,320]){
      await page.setViewportSize({width,height:720});
      await page.setContent(html.replace("cid:criccore-header","data:image/jpeg;base64,"+attachments[0].content));
      await expect(page.locator("img")).toHaveJSProperty("naturalWidth",1120);
      await expect(page.locator(".digits")).toHaveText("012345");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
      if((purpose==="reset" && width===720)||(purpose==="register" && width===390)){
        await page.locator("body").screenshot({path:"docs/previews/email-"+width+".png"});
      }
    }
  }
  console.log("All five email purposes passed at 720, 390 and 320 pixels.");
} finally {await browser.close();}
