/* ------------------------------------------------------------ 擺放：桌機、平板、手機 × 訪客、學員、管理者 */
const GROUPS = ['01 訪客', '02 學員', '03 管理者']
const DEVS = ['d', 't', 'p']
const DEVNAME = { p: '手機版', t: '平板版', d: '桌機版' }
const SECNAMES = DEVS.flatMap(d => GROUPS.map(g => DEVNAME[d] + ' · ' + g))
const FLOWS = [['home', '01 訪客：瀏覽網站'], ['sHome', '02 學員：報名與上課'], ['aHome', '03 管理者：後台管理']]
const GAP = 120
const KEY = 'cta'

async function getPage() {
  let p = figma.root.children.find(x => x.name === PAGE_NAME)
  if (!p) {
    // 新檔案只有一個空白頁：直接改名使用；否則新增一頁
    const only = figma.root.children.length === 1 && figma.root.children[0].children.length === 0 ? figma.root.children[0] : null
    p = only || figma.createPage(); p.name = PAGE_NAME
  }
  try { await p.loadAsync() } catch (e) {}
  await figma.setCurrentPageAsync(p)
  return p
}
const isOurs = n => n.getPluginData(KEY) === '1'
function sectionFor(page, g) {
  let s = page.children.find(n => n.type === 'SECTION' && isOurs(n) && n.name === g)
  if (!s) { s = figma.createSection(); s.name = g; s.setPluginData(KEY, '1'); page.appendChild(s) }
  return s
}
function framesOf(page) {
  const out = []
  for (const s of page.children) if (s.type === 'SECTION' && isOurs(s)) for (const k of s.children) if (k.type === 'FRAME' && k.getPluginData('sid')) out.push(k)
  return out
}
function relayout(page) {
  const cover = page.children.find(n => n.getPluginData('cover') === '1')
  let y = cover ? cover.y + cover.height + 200 : 0
  for (const g of SECNAMES) {
    const s = page.children.find(n => n.type === 'SECTION' && isOurs(n) && n.name === g)
    if (!s) continue
    const kids = s.children.filter(k => k.type === 'FRAME').sort((a, b) => (+a.getPluginData('seq')) - (+b.getPluginData('seq')))
    let x = 100, h = 0
    for (const k of kids) { k.x = x; k.y = 160; x += k.width + GAP; h = Math.max(h, k.height) }
    s.resizeWithoutConstraints(Math.max(x - GAP + 100, 1600), h + 260)
    s.x = 0; s.y = y
    y += s.height + 200
  }
}

/* ------------------------------------------------------------ 封面說明 */
function makeCover(page) {
  for (const k of page.children.slice()) if (k.getPluginData('cover') === '1') k.remove()
  const f = figma.createFrame(); f.name = '說明 · 資安技能學院（作品集版）'; f.setPluginData('cover', '1')
  f.layoutMode = 'VERTICAL'; f.itemSpacing = 18; f.paddingTop = f.paddingBottom = 64; f.paddingLeft = f.paddingRight = 72
  f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'FIXED'; f.resize(1440, 100)
  f.fills = [paint([0.184, 0.22, 0.27])]; f.cornerRadius = 24
  const T = (s, z, w, c) => { const t = figma.createText(); t.fontName = FONT[w]; t.characters = s; t.fontSize = z; t.fills = [paint(c)]; t.layoutAlign = 'STRETCH'; t.textAutoResize = 'HEIGHT'; f.appendChild(t); return t }
  T('資安技能學院 CyberSkills Academy', 52, 'b', [1, 1, 1])
  T('政府｜教育體系資安職能訓練中心 — 作品集版（單位、人物、聯絡方式皆為虛構）', 22, 'm', [0.243, 0.714, 0.824])
  T('畫面直接擷取自線上網站（React + Node + MySQL），依身分分成訪客、學員、管理者三組，每組各有桌機 1440、平板 834、手機 390 三種尺寸。圖層保留可編輯的文字、色塊與圖示。', 20, 'r', [0.91, 0.92, 0.85])
  T('原型：右上角 ▶ Present 後，左側流程可切換「訪客／學員／管理者」與裝置尺寸；點連結、選單、按鈕會換到對應畫面，彈窗按鈕回到原頁。', 20, 'r', [0.91, 0.92, 0.85])
  T('配色：深灰藍 #2F3845　珊瑚紅 #DD4B39　青藍 #3EB6D2　米色 #E9EAD8 / #F3F2E9　淡粉 #FFF6F4　字體：Noto Sans TC', 18, 'r', [0.75, 0.78, 0.8])
  page.appendChild(f); f.x = 0; f.y = 0
}

/* ------------------------------------------------------------ 原型連線 */
const T_TAB = { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.2 }
const T_FWD = { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.25 }
const T_OPEN = { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.2 }
const nav = (dest, tr) => ({ type: 'NODE', destinationId: dest, navigation: 'NAVIGATE', transition: tr, preserveScrollPosition: false, resetVideoPosition: false, resetScrollPosition: true, resetInteractiveComponents: false })
async function wireLinks(page) {
  const frames = {}
  for (const f of framesOf(page)) frames[f.getPluginData('sid')] = f
  relayout(page)
  let n = 0; const miss = []
  for (const [sid, f] of Object.entries(frames)) {
    const suf = (sid.match(/@[td]$/) || [''])[0]
    const links = JSON.parse(f.getPluginData('links') || '[]')
    const hot = new Map()
    for (const k of f.findAll(k => !!k.getPluginData('hot'))) hot.set(k.getPluginData('hot'), k)
    const top = f.children[0]
    for (const L of links) {
      const node = hot.get(L.hot); if (!node) { miss.push(sid + ' 缺熱區 ' + L.hot); continue }
      let act
      if (L.self) { if (!top) continue; act = { type: 'NODE', destinationId: top.id, navigation: 'SCROLL_TO', transition: { type: 'SCROLL_ANIMATE', easing: { type: 'EASE_OUT' }, duration: 0.3 }, preserveScrollPosition: false, resetVideoPosition: false } }
      else {
        const dst = frames[L.to + suf]
        if (!dst) { miss.push(sid + ' 缺目標 ' + L.to + suf); continue }
        act = nav(dst.id, L.kind === 'tab' ? T_TAB : L.kind === 'open' ? T_OPEN : T_FWD)
      }
      try { await node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [act] }]); n++ } catch (e) {
        if (L.self) continue
        miss.push(sid + ' › ' + (node.name || '') + '：' + String(e.message || e).slice(0, 160))
      }
    }
  }
  const starts = []
  for (const d of DEVS) for (const [id, name] of FLOWS) {
    const fr = frames[id + (d === 't' ? '@t' : d === 'd' ? '@d' : '')]
    if (fr) starts.push({ nodeId: fr.id, name: name + '（' + DEVNAME[d] + '）' })
  }
  try { page.flowStartingPoints = starts } catch (e) { miss.push('流程起點：' + e.message) }
  say('✓ 原型連線 ' + n + ' 條、流程起點 ' + starts.length + ' 個')
  if (miss.length) say('⚠ 沒接上 ' + miss.length + ' 條：' + miss.slice(0, 10).join('；'))
}

/* ------------------------------------------------------------ 建立畫面 */
async function runBuild(page) {
  for (const k of page.children.slice()) if (k.type === 'SECTION' && isOurs(k) && SECNAMES.indexOf(k.name) < 0) k.remove()
  const old = {}
  for (const f of framesOf(page)) old[f.getPluginData('sid')] = f
  let made = 0
  for (const st of BATCH.states) {
    let f
    try { f = build(st.root) } catch (e) { say('✗ ' + st.name + '：' + String(e.message || e)); continue }
    if (old[st.id]) old[st.id].remove()
    f.name = st.name
    f.setPluginData('sid', st.id); f.setPluginData('seq', String(st.seq)); f.setPluginData('links', JSON.stringify(st.links || []))
    f.clipsContent = true
    if (!f.fills || !f.fills.length) f.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }]
    sectionFor(page, DEVNAME[st.dev] + ' · ' + st.group).appendChild(f)
    made++
    if (made % 5 === 0) { say('… ' + made + ' / ' + BATCH.states.length); await new Promise(r => setTimeout(r, 0)) }
  }
  if (!page.children.find(n => n.getPluginData('cover') === '1')) makeCover(page)
  relayout(page)
  say('✓ 建好 ' + made + ' 張（' + BATCH.label + '）')
  for (const w of WARN) say('⚠ ' + w)
  let bad = []
  for (const st of BATCH.states) { const f = framesOf(page).find(k => k.getPluginData('sid') === st.id); if (f) bad = bad.concat(auditFrame(f)) }
  say(bad.length ? '⚠ 文字超框 ' + bad.length + ' 處：\n  ' + bad.slice(0, 12).join('\n  ') : '✓ 檢查：沒有文字超框或被裁切')
}
async function runExport(page) {
  const fr = framesOf(page).filter(f => !BATCH.exportIds || BATCH.exportIds.indexOf(f.getPluginData('sid')) >= 0)
  for (const f of fr) {
    const bytes = await f.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 1 } })
    figma.ui.postMessage({ type: 'collect', name: f.getPluginData('sid'), bytes })
  }
  figma.ui.postMessage({ type: 'flush', name: 'cta-figma-export.json' })
  say('✓ 匯出 ' + fr.length + ' 張到「下載」資料夾（比對用）')
}
async function loadImages() {
  for (const [k, b64] of Object.entries(BATCH.images || {})) {
    try { IMAGES[k] = figma.createImage(figma.base64Decode(b64)).hash } catch (e) { WARN.add('圖片 ' + k + '：' + e.message) }
  }
}
async function main() {
  await loadFonts()
  await loadImages()
  const page = await getPage()
  if (BATCH.cover) makeCover(page)
  if (BATCH.states) await runBuild(page)
  if (BATCH.links) await wireLinks(page)
  if (BATCH.export) await runExport(page)
  const secs = page.children.filter(k => k.type === 'SECTION' && isOurs(k))
  if (secs.length) figma.viewport.scrollAndZoomIntoView(secs)
  say('完成。')
}
figma.ui.onmessage = async m => {
  if (m.type === 'run') { try { await main() } catch (e) { say('✗ ' + String(e.stack || e.message || e)) } }
}
figma.ui.postMessage({ type: 'info', text: BATCH.label || '' })
