// Run against a local CricCore server. Only the existing logo, fonts and
// decorative ball are used. Email clients get a single self-contained banner.
import { chromium } from "@playwright/test";
import sharp from "sharp";
const browser=await chromium.launch({channel:"msedge"});
try {
  const page=await browser.newPage({viewport:{width:560,height:156},deviceScaleFactor:2});
  await page.goto("http://localhost:3000/",{waitUntil:"domcontentloaded"});
  const art=await page.locator(".home-hero .cricket-ball").evaluate(ball=>({
    ball:ball.outerHTML,fonts:[...document.querySelectorAll('link[rel="stylesheet"]')].map(el=>el.href),
    sans:getComputedStyle(document.body).fontFamily,
    mono:getComputedStyle(document.querySelector(".label")).fontFamily,
    background:getComputedStyle(ball.closest(".ribbed")).backgroundImage
  }));
  await page.setContent(`<!doctype html><html><head>
    ${art.fonts.map(href=>'<link rel="stylesheet" href="'+href+'">').join("")}
    <style>body{margin:0;background:${art.background};color:white;height:156px;padding:0 36px;overflow:hidden;
    display:flex;flex-direction:column;justify-content:center;gap:16px;font-family:${art.sans}}
    .word{font-size:36px;letter-spacing:-1.7px;font-weight:650;display:flex;align-items:center;gap:12px}
    .word img{border-radius:14px;box-shadow:0 0 0 1px #ffffff50}
    .tag{font:500 11px ${art.mono};letter-spacing:1.5px;display:flex;align-items:center;gap:9px}
    .tag span{width:8px;height:8px;background:#2bd49a;border-radius:50%}
    body svg.cricket-ball{position:absolute;right:15px;top:52%;width:211px;transform:translateY(-50%);filter:drop-shadow(0 12px 18px #030b4580)}
    </style></head><body><div class="word"><img src="http://localhost:3000/icon.svg" width="44" height="44">CricCore</div>
    <div class="tag"><span></span>ACCOUNT SECURITY</div>${art.ball}</body></html>`);
  await page.evaluate(()=>document.fonts.ready);
  await sharp(await page.screenshot()).jpeg({quality:91,chromaSubsampling:"4:4:4"}).toFile("lib/criccore-mail.jpg");
} finally {await browser.close();}
