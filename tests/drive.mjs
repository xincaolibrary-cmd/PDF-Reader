import { start, makePdf, pretendDrive, marks, lib, until, wait, ok } from './common.mjs'; import fs from 'node:fs'; import path from 'node:path'; import { root } from './common.mjs';
const cfg = fs.readFileSync(path.join(root, 'config.js'), 'utf8').replace(/googleClientId = '[^']*'/, "googleClientId = 'test'"), t = await start({ '/config.js': cfg }), d = pretendDrive(), pdf = await makePdf(t.browser, 'Bridge report'), two = await makePdf(t.browser, 'Second');
const dev = () => t.device({ viewport: { width: 1100, height: 760 } }, c => d.setup(c)), status = p => p.textContent('#sync'), synced = (n, p) => until(n, async () => /^Synced with Google/.test(await status(p)) && !await lib(p, "async S=>[...S.books.values()].some(b=>b.dirty||!b.cloud&&!b.del)"));
const A = await dev(); await A.setInputFiles('#add', pdf); await A.waitForSelector('.page canvas'); const line = async (p, y) => { await p.keyboard.press('l'); await p.mouse.move(300, y); await p.mouse.down(); await p.mouse.move(500, y, { steps: 3 }); await p.mouse.up(); await wait(100); };
await line(A, 500); await A.click('#back'); await A.waitForSelector('#library:not([hidden])'); await A.click('#driveOn'); await synced('A sends its library', A);
ok('folder holds the PDF and its data', d.names().filter(n => n.endsWith('.pdf')).join() === 'Bridge report.pdf' && d.names().includes('PDF Reader') && d.names().includes('App data'), d.names().join());
const B = await dev(); await B.click('#driveOn'); await until('B receives the book', async () => await B.locator('#books li').count() === 1); await synced('B is up to date', B); ok('no second copy of the PDF', d.names().filter(n => n.endsWith('.pdf')).length === 1);
await B.click('#resume .btn'); await B.waitForSelector('.page canvas'); await until('B has the line', async () => (await marks(B)).length === 1);
// both change the same page at the same time
await A.click('#resume .btn'); await A.waitForSelector('.page canvas'); await Promise.all([line(A, 560), line(B, 620)]);
for (let i = 0; i < 3; i++) { await Promise.all([lib(A, 'S=>S.syncNow()'), lib(B, 'S=>S.syncNow()')]); await wait(900); }
await until('both devices end with all three lines', async () => (await marks(A)).length === 3 && (await marks(B)).length === 3);
// AI bookmarks reach the other device, and an older version of the app cannot wipe them
await lib(A, "S=>S.editBook([...S.books.keys()][0],{ai:{at:5,list:[{n:2,x:0,top:null,title:'Sent across',level:0}]}})"); const ai = p => lib(p, 'S=>[...S.books.values()][0].ai?.list[0]?.title'), both = async () => { for (const p of [A, B]) { await lib(p, 'S=>S.syncNow()'); await wait(400); } };
await until('AI bookmarks sync', async () => { await both(); return await ai(B) === 'Sent across'; });
const f = [...d.files.values()].find(f => !f.trashed && f.body && /"app":"pdf-reader"/.test(f.body.toString('utf8', 0, 400))), old = JSON.parse(f.body); delete old.book.ai; old.book.title = 'Renamed on 2.1'; old.book.t = Date.now() + 1; f.body = Buffer.from(JSON.stringify(old));
await until('and survive an older version', async () => { await both(); const t = await lib(B, 'S=>[...S.books.values()][0].title'); return t === 'Renamed on 2.1' && await ai(A) === 'Sent across' && await ai(B) === 'Sent across' && JSON.parse(f.body).book.ai?.at === 5; });
// trouble
d.fail = 500; await line(A, 660); await lib(A, 'S=>S.syncNow()'); await until('failure is reported plainly', async () => /could not be reached/.test(await status(A))); d.fail = null; await lib(A, 'S=>S.syncNow()'); await until('caught up afterwards', async () => { await lib(B, 'S=>S.syncNow()'); await wait(300); return (await marks(B)).length === 4; });
// sign-in expiry in a new session: no surprise window, just a button
// (the test tool's own page checks count as taps, which a person opening the app has not made)
await A.addInitScript(() => Object.defineProperty(navigator, 'userActivation', { value: { isActive: false } })); await A.reload(); await A.waitForFunction(() => document.getElementById('version').textContent); await until('asks to sign in again', async () => /Sign in to Google Drive again/.test(await status(A)));
// deleting
await B.click('#back'); await B.waitForSelector('#library:not([hidden])'); await B.click('#books .more'); await B.click('dialog >> text=Remove'); await wait(200); await B.click('dialog .strong'); await until('PDF goes to the Drive bin', async () => !d.names().some(n => n.endsWith('.pdf')));
if (await A.locator('#reader').isVisible()) await A.click('#back'); await A.waitForSelector('#library:not([hidden])'); // going back to the library renewed the sign-in by itself
await until('and leaves the other device', async () => await A.locator('#books li').count() === 0);
// disconnect and reconnect does not duplicate
await A.setInputFiles('#add', two); await A.waitForSelector('.page canvas'); await A.click('#back'); await synced('second PDF sent', A); await A.click('#driveOff'); await wait(100); await A.click('dialog .strong'); await wait(200); await A.click('#driveOn'); await synced('reconnected', A); ok('no duplicate after reconnecting', d.names().filter(n => n.endsWith('.pdf')).length === 1, d.names().join());
for (const p of [A, B]) ok('no page errors', !p.errs.length, p.errs.join('\n')); await t.end();
