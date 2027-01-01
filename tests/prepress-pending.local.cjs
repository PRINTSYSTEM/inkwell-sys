// Run from the FE root with Playwright and Chrome. No network access.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const src = `
    import React from "react";
    import {createRoot} from "react-dom/client";
    import {PrepressOrderRow} from "./PrepressOrderRow";
    const root = createRoot(document.querySelector("#root"));
    window.show = (n, special, term="", pending=true, id=1) => {
      const proofingOrderDesigns = Array.from({length:n}, (_,i)=>({
        id:i+1,design:{id:i+1,code:"0249HX-N"+String(i).padStart(3,"0")},
        ...special[i]
      }));
      root.render(<table className="text-sm"><tbody><PrepressOrderRow
        order={{id,code:"11528",status:pending?"not_completed":"completed",proofingOrderDesigns}}
        compactPendingDesigns={pending} shouldShowExpand={false} onNavigate={()=>window.navigated=true}
        debouncedSearchTerm={term} searchTermLower={term.toLowerCase()}/>
      </tbody></table>);
    };
  `;
  const bundle = await require("esbuild").build({
    stdin: {
      contents: src,
      loader: "tsx",
      resolveDir: process.cwd() + "/src/pages/prepress/components",
    },
    bundle: true,
    write: false,
    tsconfig: "tsconfig.app.json",
    define: { "import.meta.env": "{}" },
    plugins: [
      {
        name: "mock",
        setup(build) {
          build.onResolve(
            { filter: /use-customer$|image-viewer-dialog$/ },
            () => ({ path: "mock", namespace: "mock" }),
          );
          build.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
            contents:
              "export const useToggleCustomerVip=()=>({}),ImageViewerDialog=()=>null",
          }));
        },
      },
    ],
  });
  const css = (
    await require("postcss")([
      require("tailwindcss")({
        content: [
          "src/pages/prepress/components/PrepressOrderRow.tsx",
          "src/components/ui/*.tsx",
          "src/components/ui/button.variants.ts",
        ],
      }),
    ]).process("@tailwind base;@tailwind utilities;", { from: undefined })
  ).css;
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await b.newPage({
      offline: true,
      viewport: { width: 1800, height: 850 },
    });
    p.on("pageerror", (e) => console.error(e.message.slice(0, 150)));
    p.setDefaultTimeout(2200);
    const mount = async () => {
      await p.setContent(
        "<style>" + css + '</style><div id="root"></div><div style="height:2000px"></div>',
      );
      await p.addScriptTag({ content: bundle.outputFiles[0].text });
    };
    await mount();
    const cell = p.locator("td").nth(4);
    const codes = () => cell.locator("span.font-mono.whitespace-nowrap").allTextContents();
    const show = async (...args) => {
      await p.mouse.move(1, 1);
      await p.evaluate((args) => window.show(...args), args);
      await cell.waitFor();
      await p.waitForTimeout(80);
    };
    const urgent = { isUrgent: true },
      vip = { customerIsVip: true },
      again = { isReprint: true };
    const special = {
      3: again,
      4: vip,
      6: urgent,
      7: { ...urgent, ...again, ...vip },
      8: { design: { code: "0249HX-N008", customer: { isVip: true } } },
    };
    for (const [n, s, count] of [
      [0, {}, 0],
      [2, {}, 2],
      [10, {}, 3],
      [10, { 4: vip, 7: urgent }, 3],
      [10, special, 5],
      [5, [vip, vip, urgent, again, again], 5],
    ]) {
      await show(n, s);
      assert.equal((await codes()).length, count);
    }
    await show(10, special);
    assert.deepEqual(
      (await codes()).map((c) => +c.slice(-3)),
      [6, 7, 4, 8, 3],
    );
    const hint = cell.getByRole("button", { name: /mã khác/ });
    const expectCount = async (count) => {
      await p.waitForFunction(
        n => document.querySelectorAll("td:nth-child(5) span.font-mono.whitespace-nowrap").length === n,
        count,
      );
      assert.equal((await codes()).length, count);
    };
    assert.equal(await hint.innerText(), "+5 mã khác");

    // A quick pass, leaving before 300 ms, and scrolling must not pin rows.
    await hint.hover();
    await p.waitForTimeout(120);
    await p.mouse.move(1, 1);
    await p.waitForTimeout(330);
    assert.equal((await codes()).length, 5);
    await hint.hover();
    await p.mouse.wheel(0, 30);
    await p.waitForTimeout(400);
    assert.equal((await codes()).length, 5);
    await p.mouse.move(1, 1);
    await p.evaluate(() => scrollTo(0, 0));

    const before = await cell.boundingBox();
    await cell.locator("span.font-mono.whitespace-nowrap").first().hover();
    await expectCount(10);
    assert.deepEqual((await codes()).slice(0, 5).map(c => +c.slice(-3)), [6, 7, 4, 8, 3]);
    await p.mouse.move(1, 1);
    await p.waitForTimeout(350);
    assert.equal((await codes()).length, 10);
    assert.equal(await hint.count(), 0);
    assert((await cell.boundingBox()).height > before.height);

    // Searching expands even a different order, without pinning it afterwards.
    for (const term of ["11528", "0249HX-N009"]) {
      await show(10, special, term, true, 2);
      await expectCount(10);
      assert.equal(await hint.count(), 0);
      assert.deepEqual((await codes()).slice(0, 5).map(c => +c.slice(-3)), [6, 7, 4, 8, 3]);
      const target = term === "11528" ? p.locator("td").nth(1) : cell;
      assert.equal(await target.locator(".bg-emerald-500").count(), 1);
    }
    await show(10, special, "", true, 2);
    await expectCount(5);
    await show(15, {}, "", true, 2);
    assert.equal(await hint.innerText(), "+12 mã khác");
    const small = await cell.boundingBox();
    await hint.hover();
    await p.waitForTimeout(150);
    assert.equal((await codes()).length, 3);
    await p.waitForTimeout(220);
    assert.equal((await codes()).length, 15);
    const large = await cell.boundingBox();
    assert(large.height > small.height + 200);
    assert(await cell.evaluate(el => ![...el.querySelectorAll("*")].some(child =>
      ["scroll", "auto"].includes(getComputedStyle(child).overflowY) &&
      child.scrollHeight > child.clientHeight,
    )));
    await p.mouse.wheel(0, 180);
    await p.waitForTimeout(250);
    assert(await p.evaluate(() => scrollY > 0));
    await p.mouse.move(1, 1);
    await p.evaluate(() => scrollTo(0, 0));
    await show(10, special, "", true, 1);
    await expectCount(10);
    await show(15, {}, "", true, 2);
    await expectCount(15);
    await show(10, {}, "", false);
    await expectCount(1);
    await show(30, {}, "", true, 3);
    await hint.click();
    await expectCount(30);
    assert(!(await p.evaluate(() => window.navigated)));
    await p.reload();
    await mount();
    await show(15, {}, "", true, 2);
    await expectCount(3);
    await show(10, special, "", true, 1);
    await expectCount(5);
    console.log("15 codes, row heights:", small.height, large.height);
    console.log("PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 600));
  process.exitCode = 1;
});
