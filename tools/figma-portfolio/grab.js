// 資安技能學院：用 Playwright 開網站，依身分登入示範帳號後逐頁擷取，轉成 Figma 外掛用的節點樹
// 用法：APP=http://127.0.0.1:5174 DEVS=p,t,d ROLES=guest,student,admin node grab.js [id,id]
// 輸出 out/<id>[@t|@d].json ＋ 同名 png（比對用）
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const STATES = require('./states.js')
const route = STATES.route
const ALL = new Set(STATES.map((s) => s.id))
const APP = process.env.APP || 'http://127.0.0.1:5174'
const LIB = fs.readFileSync(path.join(__dirname, 'extract-lib.js'), 'utf8')
const FA = path.join(process.env.FA_DIR || path.join(__dirname, '../../node_modules/@fortawesome/fontawesome-free'), 'svgs')
// Figma 端用 Noto Sans TC 重建，擷取時也統一字型，換行位置才會一樣
const FONT = '*,*::before,*::after{font-family:"Noto Sans CJK TC","Noto Sans TC",sans-serif!important;animation:none!important;transition:none!important;caret-color:transparent!important}'
const DEV = {
  p: { w: 390, h: 844, suffix: '', label: '手機' },
  t: { w: 834, h: 1112, suffix: '@t', label: '平板' },
  d: { w: 1440, h: 900, suffix: '@d', label: '桌機' },
}
const ACC = { student: '學員', admin: '管理者' }
const only = process.argv[2] ? process.argv[2].split(',') : null
const devs = (process.env.DEVS || 'p,t,d').split(',')
const roles = (process.env.ROLES || 'guest,student,admin').split(',')

function faSvg(style, name) {
  for (const dir of [style, 'solid', 'regular', 'brands']) {
    const f = path.join(FA, dir, name + '.svg')
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '')
  }
  return null
}

async function session(b, role, dv) {
  const D = DEV[dv]
  const ctx = await b.newContext({ viewport: { width: D.w, height: D.h }, reducedMotion: 'reduce' })
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort())
  const p = await ctx.newPage()
  p.on('pageerror', (e) => console.error('  pageerror', e.message.slice(0, 120)))
  if (role !== 'guest') {
    await p.goto(APP + '/login?role=' + role)
    await p.waitForSelector('form button.btn-primary')
    await p.click('form button.btn-primary')
    await p.waitForURL((u) => !/login/.test(u.pathname))
    await p.waitForTimeout(600)
  }
  return { ctx, p }
}

async function settle(p) {
  await p.waitForLoadState('networkidle').catch(() => {})
  await p.waitForFunction(() => !document.querySelector('.skel, .placeholder-glow, .spinner-border'), null, { timeout: 8000 }).catch(() => {})
  await p.waitForTimeout(500)
}

async function load(p, st, D) {
  await p.setViewportSize({ width: D.w, height: D.h })
  if (st.from) {
    await p.goto(APP + st.from); await settle(p)
    await p.waitForSelector(st.click, { timeout: 10000 })
    await p.click(st.click)
  } else await p.goto(APP + st.path)
  await settle(p)
  if (st.open) { await p.click(st.open); await p.waitForTimeout(600) }
  if (st.wait) await p.waitForSelector(st.wait, { timeout: 8000 }).catch(() => {})
  await p.addStyleTag({ content: FONT })
  await p.evaluate(() => window.scrollTo(0, 0))
  await p.waitForTimeout(200)
}

// 頁面前處理：Font Awesome 字型圖示 → 內嵌 SVG、<img>／<canvas> → data URI
async function prep(p) {
  const need = await p.evaluate(() => {
    const out = new Set()
    document.querySelectorAll('i[class*="fa-"]').forEach((el) => {
      const cl = [...el.classList]
      const style = cl.includes('fa-brands') ? 'brands' : cl.includes('fa-regular') ? 'regular' : 'solid'
      const name = cl.find((c) => /^fa-/.test(c) && !/^fa-(solid|regular|brands|fw|spin|pulse|lg|sm|xs|xl|2x|3x|beat|fade|bounce|shake|flip|rotate-by)$/.test(c))
      if (name) { el.dataset.fa = style + '/' + name.slice(3); out.add(style + '/' + name.slice(3)) }
    })
    return [...out]
  })
  const map = {}
  for (const k of need) { const [s, n] = k.split('/'); const svg = faSvg(s, n); if (svg) map[k] = svg }
  const miss = need.filter((k) => !map[k])
  if (miss.length) console.log('  缺圖示', miss.join(','))
  await p.evaluate(async (map) => {
    // 圖示：保留原本的 <i>（CSS 的定位規則還套得到），把字型圖示換成裡面的 SVG
    const fst = document.createElement('style'); fst.textContent = 'i[data-fa]::before,i[data-fa]::after{content:none!important;display:none!important}'; document.head.appendChild(fst)
    document.querySelectorAll('i[data-fa]').forEach((el) => {
      const src = map[el.dataset.fa]; if (!src) return
      const cs = getComputedStyle(el)
      const t = document.createElement('template'); t.innerHTML = src.trim()
      const svg = t.content.firstElementChild
      const vb = (svg.getAttribute('viewBox') || '0 0 512 512').split(/\s+/).map(Number)
      const fw = el.classList.contains('fa-fw')
      const fs = parseFloat(cs.fontSize)
      const h = fs, w = fw ? fs * 1.25 : fs * vb[2] / vb[3]
      svg.removeAttribute('class')
      svg.setAttribute('width', w.toFixed(2)); svg.setAttribute('height', h.toFixed(2))
      svg.setAttribute('aria-hidden', 'true')
      svg.style.cssText = `display:block;fill:${cs.color};width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;overflow:visible`
      // 圖示本身就是一個格子（例如側欄的圖示格：flex 置中、固定寬度、有格線）：保留格子的排版，只把圖示放進去
      if (/flex|grid/.test(cs.display)) { el.textContent = ''; el.appendChild(svg); return }
      el.style.display = cs.display === 'none' ? 'none' : (cs.position === 'absolute' || cs.position === 'fixed' ? 'block' : 'inline-block')
      el.style.width = w.toFixed(2) + 'px'; el.style.height = h.toFixed(2) + 'px'; el.style.lineHeight = '0'
      if (cs.position === 'static') el.style.verticalAlign = '-0.125em'
      el.textContent = ''; el.appendChild(svg)
    })
    // React 會把同一段文字拆成好幾個相鄰的文字節點：合併，換行位置才會正確
    document.getElementById('root').normalize()
    // 子頁上方的灰階背景帶是 ::before 的背景圖，擷取不到：換成一張真的圖片
    for (const w of document.querySelectorAll('.sheet-wrap')) {
      const cs = getComputedStyle(w, '::before')
      if (!cs || cs.content === 'none' || cs.display === 'none') continue
      const img = document.createElement('img'); img.src = '/img/band.jpg'; img.alt = ''; img.dataset.fname = '背景帶'
      img.style.cssText = `position:absolute;top:0;left:0;width:100%;height:${cs.height};object-fit:cover;z-index:0;display:block`
      w.insertBefore(img, w.firstChild)
    }
    // 主視覺左側的壓暗漸層也是 ::after：換成真的圖層
    for (const sl of document.querySelectorAll('.hero-carousel .slide')) {
      const cs = getComputedStyle(sl, '::after')
      if (!cs || cs.content === 'none') continue
      const d = document.createElement('div'); d.dataset.fname = '壓暗漸層'
      d.style.cssText = `position:absolute;top:0;left:0;right:0;bottom:0;background-image:${cs.backgroundImage};z-index:1;pointer-events:none`
      const bg = sl.querySelector('.bg'); if (bg) bg.after(d); else sl.insertBefore(d, sl.firstChild)
    }
    const st = document.createElement('style'); st.textContent = '.sheet-wrap::before,.hero-carousel .slide::after{display:none!important}'; document.head.appendChild(st)
    // 多行截斷（line-clamp）在 Figma 沒有對應：把文字裁到放得下並加上「…」
    for (const el of document.querySelectorAll('#root *')) {
      const cs = getComputedStyle(el)
      const lc = cs.webkitLineClamp || cs.lineClamp
      if (!lc || lc === 'none' || el.children.length) continue
      if (el.scrollHeight <= el.clientHeight + 1) continue
      const full = el.textContent; let lo = 0, hi = full.length
      while (lo < hi) { const m = (lo + hi + 1) >> 1; el.textContent = full.slice(0, m) + '…'; if (el.scrollHeight <= el.clientHeight + 1) lo = m; else hi = m - 1 }
      el.textContent = full.slice(0, lo).trimEnd() + '…'
    }
    // <picture> 的 <source> 會蓋過 img.src：先拿掉，才能換成 data URI
    document.querySelectorAll('#root picture source').forEach((x) => x.remove())
    // 圖片 → JPEG／PNG data URI（2 倍解析度），依 object-fit: cover 裁切
    for (const img of document.querySelectorAll('#root img')) {
      try {
        if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 4000) })
        const r = img.getBoundingClientRect(); if (!r.width) continue
        const scale = Math.min(2, 2400 / r.width)
        const c = document.createElement('canvas'); c.width = Math.round(r.width * scale); c.height = Math.round(r.height * scale)
        const g = c.getContext('2d')
        const nw = img.naturalWidth, nh = img.naturalHeight
        if (getComputedStyle(img).objectFit === 'cover' && nw && nh) {
          const k = Math.max(c.width / nw, c.height / nh), sw = c.width / k, sh = c.height / k
          const pos = (getComputedStyle(img).objectPosition || '50% 50%').split(' ').map((v) => parseFloat(v) / 100)
          g.drawImage(img, (nw - sw) * (isNaN(pos[0]) ? 0.5 : pos[0]), (nh - sh) * (isNaN(pos[1]) ? 0.5 : pos[1]), sw, sh, 0, 0, c.width, c.height)
        } else g.drawImage(img, 0, 0, c.width, c.height)
        const big = c.width * c.height > 400000
        img.removeAttribute('srcset'); img.src = c.toDataURL(big ? 'image/jpeg' : 'image/png', 0.86); img.style.objectFit = 'fill'
        await new Promise((res) => (img.complete ? res() : (img.onload = res)))
      } catch (e) {}
    }
    for (const cv of document.querySelectorAll('#root canvas')) {
      try {
        const r = cv.getBoundingClientRect(); if (!r.width) continue
        const img = document.createElement('img'); img.src = cv.toDataURL('image/png')
        img.style.cssText = getComputedStyle(cv).cssText || ''
        img.style.position = getComputedStyle(cv).position; img.style.inset = '0'; img.style.width = r.width + 'px'; img.style.height = r.height + 'px'
        img.className = cv.className; img.dataset.fname = '網路線條背景'
        cv.replaceWith(img)
        await new Promise((res) => (img.complete ? res() : (img.onload = res)))
      } catch (e) {}
    }
  }, map)
}

;(async () => {
  const b = await chromium.launch()
  for (const role of roles) for (const dv of devs) {
    const list = STATES.filter((s) => s.role === role && (!only || only.includes(s.id)) && (!s.devs || s.devs.includes(dv)))
    if (!list.length) continue
    const D = DEV[dv]
    const { ctx, p } = await session(b, role, dv)
    for (const st of list) {
      const id = st.id + D.suffix
      try { await load(p, st, D) } catch (e) { console.log(id.padEnd(22), '✗ 載入失敗', e.message.split('\n')[0]); continue }
      const modal = !!(st.open || st.wait)
      await prep(p)
      // 熱區：會換畫面的連結與按鈕
      const links = await p.evaluate(([sid, st, role, modal, opener]) => {
        let i = 0; const out = []
        const mark = (el, to, kind) => { if (!el || !to) return; const h = el.dataset.hot || (sid + '#' + (i++)); if (!el.dataset.hot) el.dataset.hot = h; out.push(to === sid.replace(/@[td]$/, '') ? { hot: h, self: true, kind } : { hot: h, to, kind }) }
        if (modal) {
          const box = document.querySelector('.mdl, .modal-dialog, [role="dialog"]')
          if (box) box.querySelectorAll('button, a[href]').forEach((el) => mark(el, st.close, 'back'))
          const scrim = document.querySelector('.mdl-bg, .modal-backdrop, .mdl-wrap, .drawer-bg')
          if (scrim) scrim.dataset.fname = '遮罩 · 彈窗'
          if (box) box.dataset.fname = '彈窗'
          return { out, hrefs: [] }
        }
        const hrefs = []
        document.querySelectorAll('#root a[href]').forEach((el) => { const h = el.getAttribute('href'); if (h && h.startsWith('/')) hrefs.push([el, h]) })
        hrefs.forEach(([el, h], k) => { el.dataset.hk = String(k) })
        if (st.rows) document.querySelectorAll('tr.go').forEach((el) => mark(el, st.rows, 'fwd'))
        // 開彈窗的按鈕
        for (const [sel, to] of opener) { const el = document.querySelector(sel); if (el) mark(el, to, 'open') }
        // 登入：送出後進學員專區（示範流程）
        if (sid.replace(/@[td]$/, '') === 'login') { const b = document.querySelector('form button.btn-primary'); if (b) mark(b, 'sHome', 'fwd') }
        if (/^register/.test(sid)) { const b = document.querySelector('form button.btn-primary'); if (b) mark(b, 'login', 'fwd') }
        return { out, hrefs: hrefs.map(([el, h]) => [el.dataset.hk, h]) }
      }, [id, st, role, modal, STATES.filter((x) => x.role === role && x.open && (x.path === (st.path || '')) && !modal).map((x) => [x.open, x.id])])
      // 連結的網址交給 Node 端換成畫面 id
      const hk = {}
      for (const [k, h] of links.hrefs) { const to = route(h, role); if (to && ALL.has(to)) hk[k] = to }
      const more = await p.evaluate(([sid, hk]) => {
        let i = 1000; const out = []
        document.querySelectorAll('#root a[data-hk]').forEach((el) => {
          const to = hk[el.dataset.hk]; if (!to || el.dataset.hot) return
          const h = sid + '#' + (i++); el.dataset.hot = h
          const kind = el.closest('.hd-nav, .dash-side, .admin-side, .side-nav, .tabbar, .admin-tabs') ? 'tab' : 'fwd'
          out.push(to === sid.replace(/@[td]$/, '') ? { hot: h, self: true, kind } : { hot: h, to, kind })
        })
        return out
      }, [id, hk])
      const all = links.out.concat(more)
      // 回到頂端按鈕：捲動後才會出現，整頁擷取時看不到；先捲一下把它的樣子複製下來，等一下放回內容結尾右下方（跟原稿位置一樣）
      let toTop = null
      if (!modal) {
        await p.evaluate(() => window.scrollTo(0, 400)); await p.waitForTimeout(700)
        toTop = await p.evaluate(() => { const t = document.querySelector('.to-top'); return t ? t.outerHTML : null })
        await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300)
      }
      // 整頁擷取：一般頁面把視窗拉到整頁高度；彈窗畫面維持一個螢幕高
      if (!modal) {
        // 「至少一個螢幕高」的設定（100vh）會跟著視窗變高：先換成目前的螢幕高度再量
        await p.evaluate((vh) => { const st = document.createElement('style'); st.textContent = `.dash,.admin-dash{min-height:calc(${vh}px - var(--hd))!important}body{min-height:${vh}px!important}`; document.head.appendChild(st) }, D.h)
        // 視窗拉高後版面可能再變（例如底部頁籤、頁尾留白），量到高度不再變為止，固定在底部的元素才會在真正的頁面最下方
        let H = await p.evaluate(() => Math.ceil(document.documentElement.scrollHeight))
        for (let k = 0; k < 4; k++) {
          await p.setViewportSize({ width: D.w, height: Math.max(D.h, H) })
          await p.waitForTimeout(350)
          const H2 = await p.evaluate(() => Math.ceil(document.documentElement.scrollHeight))
          if (Math.abs(H2 - Math.max(D.h, H)) <= 1) break
          H = H2
        }
      } else await p.addStyleTag({ content: `#root{height:${D.h}px;overflow:hidden}` })
      await p.evaluate(() => { document.querySelectorAll('.toast-wrap, .toasts, .to-top').forEach((e) => e.remove()) })
      if (toTop) await p.evaluate(([html, arrow]) => {
        const root = document.querySelector('#root'), ft = document.querySelector('.site-ft')
        if (!ft) return
        const box = document.createElement('div'); box.innerHTML = html; const b = box.firstElementChild
        // 按鈕是捲動後才出現的，圖示還是字型圖示：換成箭頭 SVG（和其他圖示一樣），Figma 裡才看得到
        const ic = b.querySelector('i'); if (ic && arrow) { const t = document.createElement('template'); t.innerHTML = arrow.trim(); const svg = t.content.firstElementChild; svg.removeAttribute('class'); svg.setAttribute('width', '15'); svg.setAttribute('height', '20'); svg.style.cssText = 'display:block;width:15px;height:20px;fill:currentColor'; ic.replaceWith(svg) }
        b.removeAttribute('style'); b.style.cssText = `position:absolute;right:1.25rem;top:${Math.round(ft.getBoundingClientRect().top + scrollY - 48 - 20)}px;opacity:1;transform:none`
        root.style.position = 'relative'; root.appendChild(b)
        b.querySelector('svg')?.setAttribute('fill', getComputedStyle(b).color)
      }, [toTop, faSvg('solid', 'arrow-up')])
      await p.addScriptTag({ content: LIB })
      const root = await p.evaluate(() => window.__X.grab(document.querySelector('#root')))
      root.n = '畫面'
      await p.screenshot({ path: path.join(__dirname, 'out', id + '.png'), fullPage: !modal })
      fs.writeFileSync(path.join(__dirname, 'out', id + '.json'), JSON.stringify({ id, base: st.id, dev: dv, name: st.name + '（' + D.label + '版）', group: st.group, root, links: all, widgets: [] }))
      const kb = (fs.statSync(path.join(__dirname, 'out', id + '.json')).size / 1024).toFixed(0)
      console.log(id.padEnd(22), String(Math.round(root.h)).padStart(5) + 'px', 'links', String(all.length).padStart(3), kb + 'KB')
    }
    await ctx.close()
  }
  await b.close()
})()
