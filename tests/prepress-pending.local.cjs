// Run from the FE root with Playwright and Chrome. No network access.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const src = `
    import React from "react";
    import {createRoot} from "react-dom/client";
    import {PrepressOrderRow} from "./PrepressOrderRow";
    const root = createRoot(document.querySelector("#root"));
    window.show = (n, special, term="", pending=true) => {
      const proofingOrderDesigns = Array.from({length:n}, (_,i)=>({
        id:i+1,design:{id:i+1,code:"0249HX-N"+String(i).padStart(3,"0")},
        ...special[i]
      }));
      root.render(<table className="text-sm"><tbody><PrepressOrderRow
        order={{id:1,code:"11528",status:pending?"not_completed":"completed",proofingOrderDesigns}}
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
    await p.setContent(
      "<style>" +
        css +
        '</style><div id="root"></div><div style="height:2000px"></div>',
    );
    await p.addScriptTag({ content: bundle.outputFiles[0].text });
    const cell = p.locator("td").nth(4);
    const codes = () => cell.locator("span.font-mono").allTextContents();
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
    assert.match(await cell.innerText(), /Còn 5 mã/);
    const region = cell.getByRole("region");
    const before = await cell.boundingBox();
    await region.hover();
    await p.waitForTimeout(510);
    assert.equal((await codes()).length, 10);
    const after = await cell.boundingBox();
    console.log("pinned", before, after);
    assert.equal(before.height, after.height);
    await p.mouse.wheel(0, 160);
    await p.waitForTimeout(240);
    const scroll = () =>
      region.evaluate(
        (el) =>
          [el, ...el.querySelectorAll("*")].find((e) => e.scrollTop > 0)
            ?.scrollTop || 0,
      );
    assert((await scroll()) > 0);
    assert(await region.evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert(
      await region.evaluate(
        (el) => el.scrollHeight - el.scrollTop <= el.clientHeight + 1,
      ),
    );
    assert.equal(await p.evaluate(() => scrollY), 0);
    await p.mouse.wheel(0, 160);
    await p.waitForTimeout(280);
    assert(await p.evaluate(() => scrollY > 0));
    await p.mouse.move(1, 1);
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForTimeout(100);
    assert.equal((await codes()).length, 5);
    for (const term of ["11528", "0249HX-N009"]) {
      await show(10, special, term);
      assert.equal((await codes()).length, 10);
      assert.equal(await region.count(), 0);
      if (term === "11528")
        assert.equal(
          await p.locator("td").nth(1).locator(".bg-emerald-500").count(),
          1,
        );
      else assert.equal(await cell.locator(".bg-emerald-500").count(), 1);
    }
    await show(10, special, "");
    assert.equal((await codes()).length, 5);
    await show(10, {}, "", false);
    assert.equal((await codes()).length, 1);
    await show(30, {});
    await region.getByText("Còn 27 mã").click();
    await p.waitForTimeout(80);
    assert.equal((await codes()).length, 30);
    assert(!(await p.evaluate(() => window.navigated)));
    await p.mouse.move(1, 1);
    await p.waitForTimeout(100);
    const normal = await cell.boundingBox();
    await region.hover();
    await p.waitForTimeout(510);
    console.log("normal", normal, await cell.boundingBox());
    assert.equal((await cell.boundingBox()).height, normal.height);
    assert.equal((await codes()).length, 30);
    assert(await region.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await region.hover({ position: { x: 15, y: 90 } });
    await p.mouse.wheel(0, 180);
    await p.waitForTimeout(350);
    assert((await scroll()) > 0);
    assert.equal(await p.evaluate(() => scrollY), 0);
    await p.mouse.move(1, 1);
    await p.waitForTimeout(100);
    await region.hover();
    await p.mouse.wheel(0, 300);
    await p.waitForTimeout(550);
    assert(await p.evaluate(() => scrollY > 0 && !window.navigated));
    assert.equal((await codes()).length, 3);
    console.log("PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 600));
  process.exitCode = 1;
});
