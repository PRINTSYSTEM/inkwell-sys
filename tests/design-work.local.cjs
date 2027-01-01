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
export const useAuth=()=>({user:{id:7,role:'design'}}),useDesignTypeList=()=>({data:{items:[{id:1,name:"Hộp"}]}}),useUsers=()=>({data:{items:[]}}),useReprintDesign=()=>({}),useUpdateDesign=()=>({}),ImageViewerDialog=()=>null,DesignCreateDialog=()=>null
export const apiRequest={get:async(url,{params:p})=>{
 window.calls.push({url,...p});
 const total=p.search?1:p.history?(p.fromDate==='2026-12-01'?301:0):window.amount;
 const status=p.history?'confirmed_for_printing':'returned';
 if(url.endsWith('/summary'))return {data:{createdToday:2,byStatus:{[status]:total},confirmedByType:{1:total}}}
 if(p.pageNumber===2 && window.fail){window.fail=false;throw Error("offline failure")}
 if(p.history&&window.historyFail){window.historyFail=false;throw Error('history failure')}
 const start=(p.pageNumber-1)*p.pageSize;
 const items=Array.from({length:Math.min(p.pageSize,Math.max(0,total-start))},(_,i)=>{
 const id=p.search?205:start+i+1;
 return {id,code:"JOB-"+id,designName:"Thiết kế "+id,status,designType:{id:1,name:"Hộp"},materialType:{name:"Giấy"},createdAt:"2026-11-01T10:00:00",updatedAt:"2026-12-31T20:00:00"}
 });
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
        viewport: { width: 1140, height: 900 },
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
              body: '<!doctype html><body><div id="root"></div></body>',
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
      await p.getByText("Tải lại danh sách").click();
      await p.getByText("JOB-205", { exact: true }).waitFor();
      assert.equal(await p.locator("tbody tr").count(), 205);
      assert(
        await p.evaluate(() =>
          calls.every(
            (c) =>
              !c.history &&
              !c.fromDate &&
              !c.toDate &&
              c.mine === (screenName === "my") &&
              (!c.pageSize || c.pageSize === 100),
          ),
        ),
      );
      const search = p.getByPlaceholder(/Tìm/).first();
      await search.fill("JOB-205");
      await p.waitForFunction(
        () =>
          calls.some((c) => c.search === "JOB-205" && c.pageNumber === 1) &&
          document.querySelectorAll("tbody tr").length === 1,
      );
      await search.fill("");
      await p.waitForFunction(
        () => document.querySelectorAll("tbody tr").length === 205,
      );
      await p.evaluate(() => (window.historyFail = true));
      await p.getByText("Lịch sử chốt in và hủy").click();
      await p.getByText("Thử lại", { exact: true }).click();
      await p.getByText("1–30 / 301 thiết kế").waitFor();
      await p.getByText("Trang sau").click();
      await p.getByText("31–60 / 301 thiết kế").waitFor();
      assert.equal(await p.locator("tbody tr").count(), 30);
      if (process.env.PRINT_SCREENSHOT)
        await p.screenshot({
          path: process.env.PRINT_SCREENSHOT.replace(
            "print-new",
            "design-" + name,
          ),
          clip: { x: 0, y: 0, width: 1140, height: 370 },
        });
      await p.getByLabel("Số trang").fill("11");
      await p.getByLabel("Số trang").press("Enter");
      await p.getByText("301–301 / 301 thiết kế").waitFor();
      await p.clock.fastForward(610000);
      await p.getByText("Chưa có thiết kế trong tháng 01/2027.").waitFor();
      assert(
        await p.evaluate(() =>
          calls.some(
            (c) =>
              c.fromDate === "2027-01-01" &&
              c.toDate === "2027-01-31" &&
              c.pageNumber === 1,
          ),
        ),
      );
      await p.getByText("Xem tháng 12/2026").click();
      await p.getByText("1–30 / 301 thiết kế").waitFor();
      await p.clock.fastForward(32 * 86400000);
      assert.equal(
        await p.getByLabel("Tháng cập nhật").inputValue(),
        "2026-12",
      );
      await p.getByLabel("Từ ngày").fill("2027-01-02");
      await p
        .getByText("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.")
        .waitFor();
      await p.getByText("Tháng này", { exact: true }).click();
      await search.fill("JOB-205");
      await p.getByText("Tìm tất cả thời gian").click();
      await p.waitForFunction(() =>
        calls.some(
          (c) =>
            c.search === "JOB-205" &&
            c.history &&
            !c.fromDate &&
            !c.toDate &&
            c.pageSize === 30,
        ),
      );
      await p.getByText("Đang xử lý", { exact: true }).first().click();
      await search.fill("");
      await p.getByText("JOB-205", { exact: true }).waitFor();
      await p.waitForFunction(
        () => document.querySelectorAll("tbody tr").length === 205,
      );
      assert(
        await p.evaluate(() =>
          calls.every((c) => c.mine === (screenName === "my")),
        ),
      );
      await p.close();
      console.log(
        name + " active, retry, search, history, rollover, cross-month OK",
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
