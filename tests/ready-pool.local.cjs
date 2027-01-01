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
import View from './ReadyDesignListPage'
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
window.cachedRows=()=>client.getQueryCache().findAll({queryKey:["ready-designs","window"]}).reduce((sum,q)=>sum+(q.state.data?.items?.length??0),0)
createRoot(document.querySelector('#root')).render(<QueryClientProvider client={client}><MemoryRouter><View/></MemoryRouter></QueryClientProvider>)
`;
  const mock = String.raw`
export const API_SUFFIX={READY_DESIGNS:"/ready-designs",DESIGN_TYPES:"/types",MATERIAL_TYPES:"/materials",MATERIAL_TYPES_BY_DESIGN_TYPE:id=>"/materials/"+id,CUSTOMERS:"/customers",CUSTOMER_ADDRESSES:id=>"/addresses/"+id}
const empty=()=>({})
export const useAuth=()=>({user:{id:1,role:"sale"}}),useResetReadyDesignAvailableQuantity=empty,useCancelDesignFromPool=empty,useUpdateReadyDesign=empty,useDeleteReadyDesign=empty,useCustomer=empty,useCreateCustomerAddress=empty,useCustomerAddresses=()=>({data:[{id:1,address:"test",isDefault:true}]}),EditDesignNotesDialog=()=>null,ImageViewerDialog=()=>null
export const useCreateOrderFromReadyDesigns=()=>({mutate:async payload=>{window.submitted=payload;return {id:1}}})
export const apiRequest={get:async(url,{params:p})=>{
 window.calls.push({url,...p})
 const pool=url.startsWith("/ready-designs")
 const fold=str=>str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
 const ids=Array.from({length:pool?window.amount:115},(_,i)=>i+1).filter(id=>!pool||(
   (!p.ids||p.ids.includes(id))&&
   (!p.customerId||p.customerId===(id===2?2:1))&&
   (!p.search||fold("JOB-"+id+" Thiết kế "+id+" Test").includes(fold(p.search)))&&
   (!p.designTypeId||p.designTypeId===(id===window.amount?115:1))&&
   (!p.materialTypeId||p.materialTypeId===(id===window.amount?114:1))&&
   (!p.dimensions||p.dimensions===(id%2===1?"120":"130"))&&
   (p.inBinhBai===undefined||p.inBinhBai===(id%3===0))))
 if(url.endsWith("/available-ids")){
   if(window.bulkFail) throw Error("ID failure")
   return {data:ids}
 }
 const total=ids.length
 if(pool&&window.fail&&p.pageNumber===2)throw Error("offline")
 const start=(p.pageNumber-1)*p.pageSize
 const items=ids.slice(start,start+p.pageSize).map(id=>{
 if(!pool)return {id,name:url+"-"+id,code:"C"+id,address:"Address "+id,isDefault:id===115}
 return {id,designId:5,designCode:"JOB-"+id,designName:"Thiết kế "+id,quantity:2,customerId:id===2?2:1,
 customerName:id===2?"Other":"Test",designTypeId:id===window.amount?115:1,materialTypeId:id===window.amount?114:1,
 materialTypeName:"Giấy",createdAt:id===1?"2026-12-31T23:59:59":"2027-01-01T00:00:00"}
 })
 return {data:{items,total:window.drift&&p.pageNumber===2?total+1:total,page:p.pageNumber,size:p.pageSize,totalPages:Math.ceil(total/p.pageSize)}}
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
                /^@\/(hooks|hooks\/use-(auth|design-type)|lib\/http|apis|components\/design\/(image-viewer-dialog|EditDesignNotesDialog))$/,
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
              body: '<!doctype html><body><div id="root" style="height:100vh"></div></body>',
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
    const p=await open("pool",10023)
    const box=id=>p.getByRole("checkbox",{name:"Chọn JOB-"+id+" #"+id,exact:true})
    const search=p.getByPlaceholder("Tìm theo mã, tên thiết kế...")
    const bulk=p.getByRole("checkbox",{name:/Chọn tất cả/})
    await box(1).waitFor()
    assert.equal(await p.evaluate(()=>calls.filter(c=>c.url==="/ready-designs").length),1)
    assert.ok(await p.locator('tbody tr').count()<100)
    assert.ok(await bulk.isDisabled())
    assert.equal(await p.evaluate(()=>calls.filter(c=>c.url.endsWith("available-ids")).length),0)
    await search.fill("JOB-10023")
    await box(10023).waitFor()
    assert.equal(await p.evaluate(()=>calls.filter(c=>c.url==="/ready-designs"&&c.pageNumber!==1).length),0)
    await search.fill("")
    await box(1).click()
    assert.ok(await box(2).isDisabled())
    await p.getByTestId("ready-scroll").evaluate(el=>el.scrollTop=el.scrollHeight)
    await box(10023).waitFor()
    assert.ok(await p.evaluate(()=>calls.some(c=>c.url==="/ready-designs"&&c.pageNumber===101)))
    assert.ok(await p.evaluate(()=>calls.filter(c=>c.url==="/ready-designs").length)<10)
    const cacheSizes=[]
    for(const fraction of [0.2,0.35,0.5,0.75,1]){
      await p.getByTestId("ready-scroll").evaluate((el,x)=>el.scrollTop=el.scrollHeight*x,fraction)
      await p.waitForFunction(x=>{
        const rows=[...document.querySelectorAll("tbody tr[data-index]")]
        return rows.length>0 && rows.some(row=>Math.abs(+row.dataset.index-10023*x)<100)
      },fraction)
      await p.waitForFunction(()=>window.cachedRows()<=300)
      cacheSizes.push(await p.evaluate(()=>window.cachedRows()))
    }
    console.log("Cached pool rows after jumps:",cacheSizes)
    await box(10023).click()
    await search.fill("JOB-10023")
    await p.getByText(/1 ngoài bộ lọc/).waitFor()
    await bulk.click()
    await p.getByText("Lên đơn hàng (1)").waitFor()
    await bulk.click()
    await p.getByText("Xem đã chọn").click()
    await box(1).waitFor()
    assert.ok(await box(10023).isChecked())
    await p.getByText("Quay lại danh sách").click()
    await search.fill("")
    await box(1).waitFor()
    await p.getByRole("combobox").filter({hasText:"Tất cả loại"}).click()
    await p.getByRole("option",{name:"/types-115",exact:true}).click()
    await p.getByRole("combobox").filter({hasText:"Tất cả chất liệu"}).click()
    await p.getByRole("option",{name:"/materials/115-114",exact:true}).click()
    await box(10023).waitFor()
    assert.equal(await p.locator('tbody tr[data-index]').count(),1)
    await p.getByText("Lên đơn hàng (2)").click()
    await p.getByRole("dialog").getByText("JOB-1",{exact:true}).waitFor()
    await p.getByRole("dialog").getByText("JOB-10023",{exact:true}).waitFor()
    await p.getByText("Xác nhận tạo đơn").click()
    assert.equal(await p.evaluate(()=>submitted.customerAddressId),115)
    assert.deepEqual(await p.evaluate(()=>submitted.readyDesignIds),[1,10023])
    await p.close()
    const stale=await open("pool",205)
    await stale.getByPlaceholder("Tìm theo mã, tên thiết kế...").fill("thiet ke 205")
    await stale.getByRole("checkbox",{name:"Chọn JOB-205 #205",exact:true}).click()
    await stale.evaluate(()=>window.amount=204)
    await stale.getByTitle("Làm mới dữ liệu").click()
    await stale.getByText(/Thiết kế đã chọn không còn/).waitFor()
    assert.ok(await stale.getByText("Lên đơn hàng (1)").isDisabled())
    await stale.close()
    for(const drift of [true,false]){
      const q=await open("pool",205,!drift,drift)
      await q.getByRole("checkbox",{name:"Chọn JOB-1 #1",exact:true}).waitFor()
      await q.getByTestId("ready-scroll").evaluate(el=>el.scrollTop=el.scrollHeight*0.55)
      await q.getByText(/Chưa tải đủ kho/).waitFor()
      assert.ok(await q.getByRole("checkbox",{name:/Chọn tất cả/}).isDisabled())
      await q.evaluate(()=>{window.fail=false;window.drift=false})
      await q.getByText("Tải lại",{exact:true}).click()
      await q.getByText(/Chưa tải đủ kho/).waitFor({state:"hidden"})
      await q.getByTestId("ready-scroll").evaluate(el=>el.scrollTop=0)
      await q.getByRole("checkbox",{name:"Chọn JOB-1 #1",exact:true}).click()
      await q.getByRole("checkbox",{name:/Chọn tất cả/}).click()
      await q.getByText("Lên đơn hàng (204)").waitFor()
      await q.getByText("Lên đơn hàng (204)").click()
      await q.getByText("Xác nhận tạo đơn").click()
      assert.deepEqual(await q.evaluate(()=>submitted.readyDesignIds),Array.from({length:205},(_,i)=>i+1).filter(id=>id!==2))
      await q.close()
    }
    const failIds=await open("pool",305)
    await failIds.getByRole("checkbox",{name:"Chọn JOB-1 #1",exact:true}).click()
    await failIds.getByText("Lên đơn hàng (1)").waitFor()
    await failIds.waitForFunction(()=>window.calls.some(c=>c.url.endsWith("available-ids")))
    await failIds.evaluate(()=>window.bulkFail=true)
    await failIds.getByRole("checkbox",{name:/Chọn tất cả/}).click()
    await failIds.getByText(/Chưa tải đủ kho/).waitFor()
    assert.ok(await failIds.getByText("Lên đơn hàng (1)").isDisabled())
    await failIds.close()
    const filtered=await open("pool",10023)
    await filtered.getByPlaceholder("Kích thước").fill("120")
    await filtered.getByRole("combobox").filter({hasText:"Tất cả bình bài"}).click()
    await filtered.getByRole("option",{name:"Đang bình bài",exact:true}).click()
    await filtered.getByRole("checkbox",{name:"Chọn JOB-3 #3",exact:true}).waitFor()
    const expected=Array.from({length:10023},(_,i)=>i+1).filter(i=>i%2===1&&i%3===0)
    const toggle=filtered.getByRole("checkbox",{name:/Chọn tất cả/})
    await toggle.click()
    await filtered.getByText("Lên đơn hàng ("+expected.length+")").click()
    await filtered.getByRole("dialog").getByText("JOB-3",{exact:true}).waitFor()
    assert.ok((await filtered.evaluate(()=>window.cachedRows()))<=300)
    await filtered.getByText("Xác nhận tạo đơn").click()
    assert.deepEqual(await filtered.evaluate(()=>submitted.readyDesignIds),expected)
    assert.ok(await filtered.evaluate(()=>calls.filter(c=>c.url==="/ready-designs").every(c=>c.pageNumber===1)))
    await filtered.close()
    const empty=await open("pool",0)
    await empty.getByText("Không có thiết kế nào sẵn sàng trong kho").waitFor()
    assert.deepEqual(errs,[])
    console.log("PASS: full pool, virtualization, selection, filters, submit, error, drift, retry and empty")
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
