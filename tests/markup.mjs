import fs from 'node:fs'; import { start, makePdf, marks, wait, ok } from './common.mjs';
const t = await start(), pdf = await makePdf(t.browser, 'Drawing', 4), p = await t.device({ viewport: { width: 1100, height: 760 } });
await p.setInputFiles('#add', pdf); await p.waitForSelector('.page canvas'); await wait(700);
const top = () => p.evaluate(() => [document.getElementById('view').scrollLeft, document.getElementById('view').scrollTop]);
const drag = async (a, b, c, d, keys) => { if (keys) await p.keyboard.down(keys); await p.mouse.move(a, b); await p.mouse.down(); await p.mouse.move((a + c) / 2, (b + d) / 2, { steps: 4 }); await p.mouse.move(c, d, { steps: 4 }); await p.mouse.up(); if (keys) await p.keyboard.up(keys); await wait(120); };
const tool = t => p.click(`[data-tool=${t}]`), kind = n => p.click(`#opts [aria-label="${n}"]`);
// pan
await p.click('#zoomIn'); await p.click('#zoomIn'); await p.click('#zoomIn'); await wait(300); await tool('pan'); let a = await top(); await drag(700, 600, 600, 350); await wait(900); let b = await top(); ok('pan moves both ways', b[0] - a[0] > 60 && b[1] - a[1] > 200, `${a} ${b}`);
await tool('pen'); a = await top(); await drag(600, 300, 650, 500, 'Space'); await wait(900); b = await top(); ok('space bar pans in any tool', a[1] - b[1] > 150 && !(await marks(p)).length, `${a} ${b}`);
await p.click('#zoomFit'); await p.fill('#pageNo', '1'); await p.press('#pageNo', 'Enter'); await wait(500);
// shapes
await tool('shape'); await kind('Rectangle'); await drag(200, 420, 330, 520); await kind('Ellipse'); await p.click('#opts >> text=Fill'); await drag(360, 420, 500, 520); await kind('Triangle'); await p.click('#opts >> text=Fill'); await drag(530, 420, 660, 520); await kind('Cloud'); await drag(700, 420, 900, 520);
let m = await marks(p); ok('four shapes', m.map(x => x.sh).join() === 'rect,ellipse,poly,cloud' && m[1].f === 1 && !m[0].f, JSON.stringify(m.map(x => [x.sh, x.f])));
await kind('Cloud with your own corners'); for (const [x, y] of [[250, 580], [500, 570], [560, 660], [300, 690]]) { await p.mouse.click(x, y); await wait(60); } await p.mouse.click(251, 581); await wait(150);
await kind('Polygon'); for (const [x, y] of [[640, 580], [800, 590], [720, 680]]) { await p.mouse.click(x, y); await wait(60); } await p.click('#opts >> text=Finish'); await wait(150);
m = await marks(p); ok('corner shapes', m[4]?.sh === 'pcloud' && m[4].p.length === 8 && m[5]?.p.length === 6, JSON.stringify(m.slice(4)));
await p.mouse.click(650, 300); await p.keyboard.press('Escape'); ok('escape drops an unfinished shape', (await marks(p)).length === 6);
await p.screenshot({ path: process.env.SHOTS ? process.env.SHOTS + '/shapes.png' : undefined });
// select, resize, move
await tool('read'); await p.mouse.click(200, 470); await wait(200); ok('tap the edge to select', await p.locator('#pop').count() === 1); await drag(330, 520, 345, 545); let r = (await marks(p))[0]; ok('corner handle resizes', Math.abs(r.p[2] - m[0].p[2]) > 5 && r.p[0] === m[0].p[0], JSON.stringify([m[0].p, r.p]));
await p.click('#undo'); ok('undo resize', (await marks(p))[0].p.join() === m[0].p.join()); await p.mouse.click(430, 470); await wait(200); ok('filled shape selects from inside', await p.locator('#pop').count() === 1); await p.click('#pop >> text=Done');
await tool('erase'); await drag(695, 400, 705, 470); ok('eraser takes a cloud', (await marks(p)).length === 5); await p.click('#undo'); await wait(200);
// saved copy
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); const out = process.env.SHOTS ? process.env.SHOTS + '/copy.pdf' : await dl.path(); if (process.env.SHOTS) await dl.saveAs(out); const raw = fs.readFileSync(out); ok('saved copy is a PDF', raw.subarray(0, 5).toString() === '%PDF-');
ok('no page errors', !p.errs.length, p.errs.join('\n')); await t.end();
