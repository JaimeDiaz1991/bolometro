import {chromium} from "playwright";
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1100,height:392}});
await page.goto(new URL("./salida/cola-503/index.html",import.meta.url).href);
await page.evaluate(async()=>{clearTimeout(timer);await document.fonts.ready;document.body.style.display="block";document.querySelector("main").style.cssText="display:flex;width:1100px;height:392px;container-type:normal";for(const s of slides){s.hidden=false;s.style.cssText+=";width:220px;container-type:inline-size"}});
await page.addStyleTag({content:"section div{font-size:6cqw}"});
await page.screenshot({path:new URL("./salida/cola-503/planos.png",import.meta.url).pathname});
await browser.close();
