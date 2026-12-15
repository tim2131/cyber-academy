/* 資安技能學院 作品集整備 — 補上「回到頁首」按鈕的箭頭（只動這個按鈕，其他畫面不變） */
figma.showUI(__html__, { width: 360, height: 420 })
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="20" viewBox="0 0 384 512"><path fill="#3EB6D2" d="M214.6 9.4c-12.5-12.5-32.8-12.5-45.3 0l-160 160c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L160 109.3 160 480c0 17.7 14.3 32 32 32s32-14.3 32-32l0-370.7 105.4 105.4c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3l-160-160z"/></svg>'
figma.ui.postMessage({ type: 'info', text: '補上「回到頁首」按鈕的箭頭（桌機／平板／手機三頁）' })
const say = (t) => figma.ui.postMessage({ type: 'log', text: t })
figma.ui.onmessage = async (m) => {
  if (m.type !== 'run') return
  let n = 0, skip = 0
  for (const page of figma.root.children) {
    if (!/資安技能學院/.test(page.name)) continue
    await page.loadAsync()
    const btns = page.findAll((x) => x.name === '按鈕 · 回到頁首' && 'children' in x)
    for (const b of btns) {
      if (b.findOne((x) => x.name === '箭頭')) { skip++; continue }
      for (const k of b.children.slice()) if (k.type === 'FRAME' && k.children.length === 0 && k.width < 30) k.remove() // 空的圖示外框
      const v = figma.createNodeFromSvg(SVG); v.name = '箭頭'
      v.resize(15, 20)
      if (b.layoutMode && b.layoutMode !== 'NONE') { b.appendChild(v); b.primaryAxisAlignItems = 'CENTER'; b.counterAxisAlignItems = 'CENTER' }
      else { b.appendChild(v); v.x = Math.round((b.width - 15) / 2); v.y = Math.round((b.height - 20) / 2) }
      n++
    }
  }
  say('✓ 補上箭頭 ' + n + ' 個' + (skip ? '（已經有箭頭 ' + skip + ' 個，略過）' : '') + '\n完成。')
}
