// Run from the FE root with Playwright and Chrome available. No network access.
const { chromium } = require("playwright");
const fs = require("fs"),
  assert = require("node:assert/strict");
(async () => {
  const src = String.raw`
import React from 'react'
import {createRoot} from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {MemoryRouter} from 'react-router-dom'
import My from './MyWorkPage'
import All from './AllDesignsPage'
const View=window.screenName==='my'?My:All
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
createRoot(document.querySelector('#root')).render(<QueryClientProvider client={client}><MemoryRouter><View/></MemoryRouter></QueryClientProvider>)
`;
  const mock = String.raw`
export {useFilters} from "@/hooks/use-filters"
export const API_SUFFIX={DESIGNS:"/designs"}
export const useAuth=()=>({user:{id:7,role:'design'}}),useDesignTypeList=()=>({data:{items:[{id:1,name:"Hộp"},{id:2,name:"Nhãn giấy"},{id:3,name:"Túi"}]}}),useUsers=()=>({data:{items:[]}}),useReprintDesign=()=>({}),useUpdateDesign=()=>({}),ImageViewerDialog=()=>null,DesignCreateDialog=()=>null
export const apiRequest={get:async(url,{params:p})=>{
 window.calls.push({url,...p});
 const names=["Hộp trà sen 100 g","Nhãn cà phê rang mộc","Túi giấy đựng bánh","Hộp quà mùa xuân","Tem mật ong hoa nhãn","Túi kraft quai giấy"];
 const make=(id,status,date)=>({id,code:"QD-"+id,designName:names[id%6],status,designer:{fullName:"Minh Anh"},customer:{name:["An Nhiên","Mộc An","Bếp Nhà"][id%3]},designType:{id:id%3+1,name:["Hộp","Nhãn giấy","Túi"][id%3]},materialType:{name:["Ivory 350","Decal giấy","Kraft 150"][id%3]},createdAt:date+"T10:30:00",updatedAt:"2027-01-01T09:00:00"});
 const records=[make(123,"returned","2026-12-03"),make(124,"returned","2026-11-08"),make(125,"editing","2026-12-27"),make(126,"designing","2026-12-31"),make(127,"confirmed_for_printing","2026-12-02"),...Array.from({length:16},(_,i)=>make(300+i,["designing","waiting_for_customer_approval","received_info","confirmed_for_printing","editing","cancelled"][i%6],"2027-01-01"))];
 if(p.mine)records.splice(1,1);
 const now=new Date(Date.now()+7*3600000);
 const today=now.toISOString().slice(0,10);
 const earliest=new Date(now.getTime()-29*86400000).toISOString().slice(0,10);
 const pinned=r=>r.status==="returned"&&r.createdAt.slice(0,10)>=earliest&&r.createdAt.slice(0,10)<=today;
 const rows=records.filter(r=>{
 if(p.search&&![r.code,r.designName,r.customer.name,r.materialType.name,r.designType.name].some(x=>x.toLowerCase().includes(p.search.toLowerCase())))return false;
 if(p.designTypeId&&p.designTypeId!==r.designType.id)return false;
 const day=r.createdAt.slice(0,10);
 const backlog=pinned(r)||(r.id===125&&day>=earliest&&day<=today);
 const period=!backlog&&(!p.fromDate||day>=p.fromDate)&&(!p.toDate||day<=p.toDate);
 return p.section==="combined"?backlog||period:p.section==="backlog"?backlog:period;
 });
 if(url.endsWith("/summary")){
 const byStatus={},confirmedByType={};
 for(const r of rows){byStatus[r.status]=(byStatus[r.status]||0)+1;if(r.status==="confirmed_for_printing")confirmedByType[r.designType.id]=(confirmedByType[r.designType.id]||0)+1}
 return {data:{createdToday:16,byStatus,confirmedByType}}}
 if(window.fail&&p.section==="combined"){window.fail=false;throw Error("offline")}
 const filtered=rows.filter(r=>!p.status||r.status===p.status);
 filtered.sort((a,b)=>Number(pinned(b))-Number(pinned(a))||b.createdAt.localeCompare(a.createdAt));
 const total=filtered.length,start=(p.pageNumber-1)*p.pageSize,items=filtered.slice(start,start+p.pageSize);
 return {data:{items,total,page:p.pageNumber,size:p.pageSize,totalPages:Math.ceil(total/p.pageSize)}}
}}
`;
  const dir = process.cwd() + "/src/pages/design";
  const build = await require("esbuild").build({
    stdin: { contents: src, resolveDir: dir, loader: "tsx" },
    alias: { "@": process.cwd() + "/src" },
    define: { "import.meta.env": "{}" },
    jsx: "automatic",
    bundle: true,
    write: false,
    outdir: "tmp",
    plugins: [
      {
        name: "offline",
        setup(b) {
          b.onResolve(
            {
              filter:
                /^@\/(hooks|hooks\/use-(auth|design-type)|lib\/http|apis|components\/design(\/image-viewer-dialog)?)$/,
            },
            () => ({ path: "mock", namespace: "offline" }),
          );
          b.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
            contents: mock,
            resolveDir: dir,
          }));
        },
      },
    ],
  });
  const css = await require("postcss")([
    require("tailwindcss")({
      presets: [
        require("tailwindcss/loadConfig")(
          process.cwd() + "/tailwind.config.ts",
        ),
      ],
      content: ["./src/pages/design/*.tsx", "./src/components/ui/*.tsx"],
    }),
  ]).process(fs.readFileSync("src/index.css", "utf8"), { from: undefined });
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--disable-background-networking"],
  });
  const errs = [];
  try {
    async function open(screenName, amount = 305, fail = false, drift = false) {
      const page = await browser.newPage({
        timezoneId: "Asia/Ho_Chi_Minh",
        serviceWorkers: "block",
        viewport: { width: 1540, height: 820 },
      });
      page.setDefaultTimeout(7500);
      page.on("pageerror", (e) => {
        console.error(e.message);
        errs.push(e.message);
      });
      await page.route("**/*", (r) =>
        r.request().url() === "http://localhost/"
          ? r.fulfill({
              contentType: "text/html",
              body: '<!doctype html><body><div id="root" style="height:100vh;padding:18px"></div></body>',
            })
          : r.abort(),
      );
      await page.goto("http://localhost/");
      await page.context().setOffline(true);
      await page.clock.install({ time: new Date("2026-12-31T16:50:00Z") });
      await page.evaluate((x) => Object.assign(window, x, { calls: [] }), {
        screenName,
        amount,
        fail,
        drift,
      });
      await page.addStyleTag({ content: css.css });
      await page.addScriptTag({
        content: build.outputFiles.find((f) => f.path.endsWith(".js")).text,
      });
      return page;
    }
    for (const name of ["my", "all"]) {
      const p = await open(name, 205, true);
      await p.getByText("Thử lại", { exact: true }).click();
      const code = (id) => p.getByText("QD-" + id, { exact: true });
      await code(127).waitFor();
      await p.clock.fastForward(610000);
      await code(300).waitFor();
      await code(123).waitFor();
      assert.equal(await p.locator("tbody tr").count(), 10);
      assert.match(await p.locator("tbody tr").first().innerText(), /QD-123/);
      assert.equal(await code(124).count(), 0);
      assert.equal(await code(127).count(), 0);
      assert.equal(await p.getByLabel("Năm tạo").textContent(), "2027");
      assert(
        await p.evaluate(() =>
          calls.every(
            (c) =>
              c.mine === (screenName === "my") &&
              c.section === "combined" &&
              (!c.pageSize || c.pageSize === 10),
          ),
        ),
      );
      const capture = async (suffix) => {
        if (process.env.DESIGN_PREVIEW) {
          await p.waitForTimeout(250);
          await p.screenshot({
            path: process.env.DESIGN_PREVIEW + "/" + name + suffix + ".png",
          });
        }
      };
      await capture("-recent");
      assert.equal(await p.getByRole("navigation").count(), 1);
      await p.getByText("Trang sau").click();
      await code(125).waitFor();
      assert.equal(await code(126).count(),0);
      const search = p.getByPlaceholder(/Tìm/).first();
      if(name==="all"){
        await search.fill("QD-124");
        await code(124).waitFor();
      }
      await search.fill("QD-127");
      await code(127).waitFor();
      assert.equal(await code(315).count(), 0);
      await p.getByLabel("Tìm tất cả thời gian").uncheck();
      await code(127).waitFor({ state: "hidden" });
      await search.fill("");
      await code(300).waitFor();
      const pick = async (label, value) => {
        await p.getByLabel(label).click();
        await p.getByRole("option", { name: value, exact: true }).click();
      };
      await pick("Năm tạo", "2026");
      await pick("Tháng tạo", "Tháng 12");
      await code(127).waitFor();
      await p.clock.fastForward(610000);
      assert.equal(await p.getByLabel("Năm tạo").textContent(), "2026");
      await pick("Năm tạo", "2027");
      await pick("Tháng tạo", "Tháng 1");
      await code(300).waitFor();
      await p
        .getByText(/Bị trả về|Trả về/i)
        .first()
        .click();
      await p.waitForFunction(() => calls.some((c) => c.status === "returned"));
      await code(300).waitFor({ state: "hidden" });
      assert.equal(await code(123).count(), 1);
      await capture("-recent-returned");
      await p.clock.fastForward(86400000);
      await code(123).waitFor({state:"hidden"});
      await search.fill("QD-123");
      await code(123).waitFor();
      await p.close();
      console.log(
        name + " retry, rollover, backlog, period, search, return filter OK",
      );
    }
    assert.deepEqual(errs, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
