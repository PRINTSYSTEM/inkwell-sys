const { chromium } = require("playwright");
const fs = require("fs"),
  assert = require("node:assert/strict");
(async () => {
  const src = String.raw`
import React from 'react'
import {createRoot} from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Dispatch from './ProductionDispatch'
import Post from './PostPrintProductionPage'
import Kcs from './KCSPage'
import Print from './PrintOrdersPage'
import {useWorkQueue} from './PrintQueue'
import {monthRange,shiftMonth,vietnamDay} from './printDates'
function Probe(){
 const q=useWorkQueue("processing","")
 return <p>{q.items.length}/{q.total} {q.failed?"error":q.incomplete?"loading":"done"}</p>
}
window.dates={monthRange,shiftMonth,vietnamDay}
const View=window.screenName==='post'?Post:window.screenName==='kcs'?Kcs:window.screenName==='dispatch'?Dispatch:window.screenName==='probe'?Probe:Print
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
createRoot(document.querySelector('#root')).render(<QueryClientProvider client={client}><View/></QueryClientProvider>)
`;
  const mock =
    String.raw`
export const apiRequest={get:async(url,{params:p,signal})=>{
 window.calls.push({url,...p});
 const completed=p.tab==='completed'||url.endsWith('/post-print/completed'), candidate=url.includes("dispatch-candidates");
 const count=completed?(p.search?1:p.fromDate==='2026-12-01'?301:0):candidate?168:p.status?51:window.amount;
 if(p.pageNumber===2&&window.fail){window.fail=false;throw Error("test failure")}
 if(completed&&window.historyFail){window.historyFail=false;throw Error("history failure")}
 const first=(p.pageNumber-1)*p.pageSize;
 const items=Array.from({length:Math.max(0,Math.min(p.pageSize,count-first))},(_,i)=>{
 const id=first+i+1;
 const day=id%2?'2026-12-31':'2027-01-01';
 return {proofingOrderCode:"JOB-"+id,proofingOrderId:id,proofingOrderCompletedAt:'2026-12-01T10:00:00',postPrintCompletedAt:completed?'2026-12-31T23:59:59':null,kcsCompletedAt:completed?'2026-12-31T23:59:59':null,items:[{designCode:'TEST-'+id,productionOrderItemId:id,designId:id,outputQty:completed?15:0}],steps:[],id:window.drift&&id===101?100:id,status:completed?'completed':candidate?'not_dispatched':'waiting',productionOrderId:id,designTypeId:1,designTypeName:'Hộp',isPaperReady:true,dispatchedAt:day+'T09:00:00',impositionCompletedAt:day+'T08:00:00',completedAt:completed?'2026-12-31T23:59:59':null,productionOrder:{proofingOrderCode:'JOB-'+id,proofingOrder:{plateExport:{isReceived:true},proofingOrderDies:[]}}}
 });
 return {data:{items,page:p.pageNumber,size:p.pageSize,total:count,totalPages:Math.ceil(count/p.pageSize)}}
}}
export const useAuth=()=>({user:{}}),useKcsDesignTypeSummary=(params)=>{window.summary=params;return {data:[],refetch(){}}},usePostPrintCounts=()=>({data:{active:window.amount,completed:301},refetch(){}}),useBulkUpdateProductionOrderItems=()=>({}),useUpdateProductionStep=()=>({}),useProductionStepHistory=()=>({}),useDiesByProofingOrder=()=>({}),PrintLabelDialog=()=>null,defectRecordKeys={all:[]}
export const API_SUFFIX={PRODUCTION_POST_PRINT:'/post-print',PRODUCTION_POST_PRINT_COMPLETED:'/post-print/completed',PRODUCTION_ORDERS_KCS:'/production-orders/kcs',PRINT_ORDER_DISPATCH_CANDIDATES:'/print-orders/dispatch-candidates',PRINT_ORDERS:'/print-orders'}
export const printOrderKeys={all:['print-orders']};
export const useDesignTypeList=()=>({data:{items:[{id:1,name:'Hộp'}]}})
export const usePrintOrderCounts=()=>({data:{notQueued:window.amount,completed:301}})
export const useDispatchCandidatesSummary=()=>({refetch:()=>{}})
export const PrintOrderHistoryModal=()=>null,ReadOnlyProofingDetailModal=()=>null,ImageViewerDialog=()=>null
` +
    [
      "useDispatchPrintOrders",
      "useConfirmPaperReady",
      "useConfirmFluteReady",
      "useReturnToProofing",
      "useUndoDispatchPrintOrder",
      "useReceivePlate",
      "useReceiveDie",
      "useStartPrintOrder",
      "usePausePrintOrder",
      "useCompletePrintOrder",
      "useReturnPrintOrder",
      "useReorderPrintOrders",
      "useEnqueuePrintOrders",
      "useDequeuePrintOrder",
    ]
      .map(
        (n) =>
          "export const " +
          n +
          '=()=>({mutate(){throw Error("unexpected mutation")}})',
      )
      .join("\n");
  const dir = process.cwd() + "/src/pages/production";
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
          b.onResolve({ filter: /^\.\/components\/PrintLabelDialog$/ }, () => ({
            path: "mock",
            namespace: "offline",
          }));
          b.onResolve(
            {
              filter:
                /^@\/(hooks\/use-(print-order|production|kcs|defect-record|auth|design-type|plate-export|die)|lib\/http|apis|components\/(design\/image-viewer-dialog|production\/PrintOrderHistoryModal|proofing\/ReadOnlyProofingDetailModal))$/,
            },
            () => ({ path: "mock", namespace: "offline" }),
          );
          b.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
            contents: mock,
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
      content: ["./src/pages/production/*.tsx", "./src/components/ui/*.tsx"],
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
      await page.addStyleTag({
        content:
          css.css + build.outputFiles.find((f) => f.path.endsWith(".css")).text,
      });
      await page.addScriptTag({
        content: build.outputFiles.find((f) => f.path.endsWith(".js")).text,
      });
      return page;
    }
    for (const name of ["post", "kcs"]) {
      const p = await open(name, 205, true);
      await p.getByText("Tải lại danh sách").click();
      await p
        .getByText("JOB-205", { exact: true })
        .first()
        .waitFor({ state: "attached" });
      assert.equal(await p.locator("tbody tr").count(), 205);
      assert(
        await p.evaluate(() =>
          calls.every(
            (c) =>
              !c.fromDate &&
              !c.toDate &&
              !c.proofingCompletedFromDate &&
              !c.proofingCompletedToDate &&
              c.pageSize === 100,
          ),
        ),
      );
      await p.evaluate(() => (window.historyFail = true));
      await p
        .getByText(name === "kcs" ? "Đã hoàn thành" : "Sản xuất hoàn thành", {
          exact: true,
        })
        .first()
        .click();
      await p.getByText("Thử lại", { exact: true }).click();
      await p.getByText("Trang 1 / 11").waitFor();
      if (process.env.PRINT_SCREENSHOT) {
        await p.setViewportSize({ width: 660, height: 830 });
        await p.screenshot({
          path: process.env.PRINT_SCREENSHOT.replace("print-new", name),
          clip: { x: 0, y: 0, width: 660, height: 460 },
        });
      }
      await p.getByText("Trang sau").click();
      await p.getByText("Trang 2 / 11").waitFor();
      assert.equal(await p.locator("tbody tr").count(), 30);
      await p.clock.fastForward(610000);
      await p
        .getByText("Chưa có bài hoàn thành trong tháng 01/2027.")
        .waitFor();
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
      await p.getByText("Trang 1 / 11").waitFor();
      await p.getByPlaceholder(/Tìm/).first().fill("JOB-1");
      await p.getByText("Tìm tất cả thời gian").click();
      await p.waitForFunction(() =>
        calls.some(
          (c) =>
            c.search === "JOB-1" &&
            !c.fromDate &&
            !c.toDate &&
            c.pageSize === 30,
        ),
      );
      if (name === "kcs")
        assert(
          await p.evaluate(
            () =>
              summary.tab === "completed" &&
              summary.search === "JOB-1" &&
              !summary.fromDate &&
              !summary.toDate,
          ),
        );
      await p.close();
      console.log(
        name + " 205 active, retry, 301 history, rollover, global search OK",
      );
    }
    let p = await open("probe", 1500);
    await p.getByText("1500/1500 done").waitFor();
    assert.equal(await p.evaluate(() => calls.length), 15);
    assert.deepEqual(
      await p.evaluate(() => [
        dates.monthRange("2028-02").toDate,
        dates.shiftMonth("2027-01", -1),
        dates.vietnamDay(new Date("2026-12-31T17:00:00Z")),
      ]),
      ["2028-02-29", "2026-12", "2027-01-01"],
    );
    console.log("1500 items and dates OK");
    await p.close();
    p = await open("probe", 168, false, true);
    await p.getByText("167/168 error").waitFor();
    await p.close();
    p = await open("dispatch", 305, true);
    await p.getByText("Tải lại danh sách").waitFor();
    assert.equal(await p.locator("tbody tr").count(), 100);
    assert(await p.locator("#select-all-eligible").isDisabled());
    await p.getByText("Tải lại danh sách").click();
    await p.waitForFunction(
      () => document.querySelectorAll("tbody tr").length === 168,
    );
    await p.getByPlaceholder("Lọc ngày...").fill("31122026");
    await p.waitForFunction(
      () => document.querySelectorAll("tbody tr").length === 84,
    );
    await p.locator("#select-all-eligible").click();
    assert.equal(
      await p.locator("[data-field=number] [aria-checked=true]").count(),
      84,
    );
    await p
      .getByText(/Điều lệnh Hoàn thành/)
      .first()
      .click();
    await p.waitForFunction(
      () => document.querySelectorAll("tbody tr").length === 51,
    );
    console.log("dispatch partial, retry, date selection and 51 waiting OK");
    await p.close();
    p = await open("print");
    await p.waitForFunction(() => calls.some((c) => c.pageNumber === 4));
    await p.setViewportSize({ width: 650, height: 900 });
    await p.evaluate(() => (window.historyFail = true));
    await p.getByText("Lệnh in hoàn thành", { exact: true }).click();
    await p.getByText("Thử lại", { exact: true }).click();
    await p.getByText("Trang 1 / 11").waitFor();
    if (process.env.PRINT_SCREENSHOT)
      await p.screenshot({
        path: process.env.PRINT_SCREENSHOT,
        clip: { x: 0, y: 0, width: 650, height: 500 },
      });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 650));
    await p.getByText("Trang sau").first().click();
    await p.getByText("Trang 2 / 11").waitFor();
    await p.clock.fastForward(610000);
    await p.getByText("Chưa có bài hoàn thành trong tháng 01/2027.").waitFor();
    await p.getByText("Xem tháng 12/2026").click();
    await p.getByText("Trang 1 / 11").waitFor();
    await p.getByLabel("Tháng sau", { exact: true }).click();
    await p.getByPlaceholder("Tìm mã bài, mã thiết kế...").fill("JOB-1");
    await p.getByText("Tìm tất cả thời gian").click();
    await p.getByText("Trang 1 / 1").waitFor();
    assert(
      await p.evaluate(() =>
        calls.some(
          (c) =>
            c.search === "JOB-1" &&
            !c.fromDate &&
            !c.toDate &&
            c.pageSize === 30,
        ),
      ),
    );
    console.log("history pagination, rollover, cross-month OK");
    await p.close();
    p = await open("print");
    await p.getByText("Lệnh in hoàn thành", { exact: true }).click();
    await p.getByLabel("Tháng trước", { exact: true }).click();
    await p.getByLabel("Tháng sau", { exact: true }).click();
    await p.getByText("Trang 1 / 11").waitFor();
    await p.clock.fastForward(610000);
    assert.equal(
      await p.getByLabel("Tháng hoàn thành in").inputValue(),
      "2026-12",
    );
    assert.deepEqual(errs, []);
    console.log("Manual month preserved OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
