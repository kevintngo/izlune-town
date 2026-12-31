'use strict'

const glass = (() => {
  const { rooms, plain, fetchScript, redraw } = town
  const sheet = document.getElementById('sheet'), pane = document.getElementById('glass')
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const SEEN = ['page', 'fair', 'calm', 'flow', 'tooth', 'glow', 'lamps']
  const FAR = 1.3
  let gl = null, dead = false, soon = null, book = null
  let bags = {}, tools = new Map(), broken = new Set()
  let W = 0, H = 0, fine = 1
  let choice = null, laid = null

  function able() {
    if (!gl && !dead) {
      gl = pane.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false })
      if (gl) dress(); else dead = true
    }
    return !dead
  }
  function dress() {
    soon = gl.getExtension('KHR_parallel_shader_compile')
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.bindVertexArray(gl.createVertexArray())
    gl.blendEquation(gl.MAX)
  }

  function skin(w, h, small, wrap = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(gl.TEXTURE_2D, t)
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    return t
  }
  function bag(w, h, small, wrap) {
    const b = { skin: skin(w, h, small, wrap), frame: gl.createFramebuffer(), w, h }
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.skin, 0)
    return b
  }
  function shrink(b) {
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(gl.TEXTURE_2D, b.skin)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  function cut() {
    const w = Math.round(sheet.width * fine), h = Math.round(sheet.height * fine)
    if (bags.page && w === W && h === H && bags.page.w === sheet.width && bags.page.h === sheet.height) return
    W = pane.width = w; H = pane.height = h
    for (const k of ['page', 'fair', 'calm', 'flow', 'glow']) if (bags[k]) { gl.deleteTexture(bags[k].skin); gl.deleteFramebuffer(bags[k].frame) }
    const hw = W + 1 >> 1, hh = H + 1 >> 1
    bags.page = bag(sheet.width, sheet.height)
    bags.fair = bag(hw, hh)
    bags.calm = bag(hw, hh, true)
    bags.flow = bag(hw, hh)
    bags.glow = bag(hw + 1 >> 1, hh + 1 >> 1, true)
    if (!bags.tooth) { bags.tooth = bag(512, 512, true, gl.REPEAT); pass('tooth', bags.tooth); shrink(bags.tooth) }
  }

  function tool(name) {
    let t = tools.get(name)
    if (!t) {
      t = { made: gl.createProgram() }
      for (const [kind, text] of [[gl.VERTEX_SHADER, name === 'hang' ? book.part : book.whole], [gl.FRAGMENT_SHADER, book.styles[name]?.glsl ?? book[name]]]) {
        const s = gl.createShader(kind)
        gl.shaderSource(s, text)
        gl.compileShader(s)
        gl.attachShader(t.made, s)
        gl.deleteShader(s)
      }
      gl.linkProgram(t.made)
      tools.set(name, t)
    }
    if (t.at) return t
    if (soon && !gl.getProgramParameter(t.made, soon.COMPLETION_STATUS_KHR)) return
    if (!gl.getProgramParameter(t.made, gl.LINK_STATUS)) { if (!gl.isContextLost()) { console.warn(`${name} does not work here`); broken.add(name) } return }
    t.at = new Map()
    for (let i = 0; i < gl.getProgramParameter(t.made, gl.ACTIVE_UNIFORMS); i++) { const { name, type } = gl.getActiveUniform(t.made, i); t.at.set(name, [gl.getUniformLocation(t.made, name), type]) }
    return t
  }
  function pass(name, to, values = {}) {
    const { made, at } = tool(name)
    gl.useProgram(made)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null)
    gl.viewport(0, 0, to?.w ?? W, to?.h ?? H)
    for (const [key, [where, type]] of at) {
      const unit = SEEN.indexOf(key), v = key === 'hung' ? +!to : values[key]
      if (unit >= 0) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v ?? bags[key].skin); gl.uniform1i(where, unit) }
      else if (type === gl.FLOAT) gl.uniform1f(where, v)
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(where, v)
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(where, v)
      else gl.uniform4fv(where, v)
    }
    gl.drawArrays(name === 'hang' ? gl.TRIANGLE_STRIP : gl.TRIANGLES, 0, name === 'hang' ? 4 : 3)
  }

  const needs = (name, c) => { const f = book.styles[name].first; return [...(f && f !== 'lamps' || c.pens !== 1 ? ['fair', 'calm'] : []), ...(f === 'flat' || f === 'lean' ? [f] : []), ...(f === 'lamps' ? ['hang'] : []), name] }

  function light(shot, now) {
    const { glow } = bags
    gl.bindFramebuffer(gl.FRAMEBUFFER, glow.frame)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    for (const r of rooms) {
      if (r.bare) continue
      if (!r.night && r.far < 0.4) { r.night = 'coming'; fetchScript({ src: `page/${r.name}-night.js`, size: 9e4, came: () => r.night !== 'coming' }) }
      if (!r.lamps) continue
      if (r.far > FAR) { gl.deleteTexture(r.lamps); r.lamps = r.night = r.lit = undefined; continue }
      if (r.far > 0) continue
      const lit = calm ? 1 : Math.min(1, (now - (r.lit ??= now)) / 1100), k = shot.zoom / sheet.width, l = shot.zoom / sheet.height
      const x = shot.x / sheet.width + r.x * k, y = shot.y / sheet.height + r.foot * l
      pass('hang', glow, { lamps: r.lamps, lit: lit * lit * (3 - 2 * lit), place: [x, y, x + r.w * k, y + (r.y + r.h - r.foot) * l] })
      if (lit < 1) requestAnimationFrame(redraw)
    }
    gl.disable(gl.BLEND)
    shrink(glow)
  }
  function lamps(name, text) {
    const r = rooms.find(q => q.name === name)
    r.night = 'here'
    createImageBitmap(new Blob([plain(text)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }).then(pic => {
      r.lamps = skin(0, 0, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, pic)
      gl.generateMipmap(gl.TEXTURE_2D)
      pic.close()
      redraw()
    }).catch(e => console.warn(`${name} by night: ${e.message}`))
  }

  let fence = null, began = 0, slow = 0, waiting = false
  function watch() {
    if (!fence || gl.isContextLost()) return
    const took = performance.now() - began
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED && took < 400) { requestAnimationFrame(watch); return }
    gl.deleteSync(fence)
    fence = null
    slow = took > 42 ? slow + 1 : Math.max(0, slow - 0.25)
    if (slow > 6 && fine > 0.5) { fine -= 0.25; slow = 0; waiting = true }
    if (waiting) { waiting = false; redraw() }
  }

  const untouched = c => c.style === 'drawn' && c.mood === 'drawn' && c.pens === 1 && !c.turn[0] && !c.turn[1] && c.turn[2] === 1 && c.turn[3] === 1
  function hang(on) {
    pane.hidden = !on
    sheet.style.opacity = on ? 0 : ''
  }
  function after(shot, now) {
    if (!choice || untouched(choice) || broken.has(choice.style)) { hang(false); laid = null; return }
    if (!able() || gl.isContextLost()) return
    if (fence) { waiting = true; return }
    const ready = name => [...needs(name, choice), ...(bags.tooth ? [] : ['tooth'])].map(tool).every(Boolean)
    if (ready(choice.style)) laid = choice.style
    else {
      requestAnimationFrame(redraw)
      if (!laid || !ready(laid)) return
    }
    cut()
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(gl.TEXTURE_2D, bags.page.skin)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
    const scale = shot.zoom * fine, dots = shot.dpr * fine
    const marks = Math.max(1.1 / dots, Math.min(1.15, Math.max(0.55, (shot.laid / shot.dpr / 1.6) ** 0.35))) * choice.marks, k = shot.laid / shot.dpr / marks
    const values = {
      size: [W, H], each: k / scale, seat: [-shot.x / shot.zoom * k, -shot.y / shot.zoom * k], reach: Math.min(7, Math.max(2.2, 1 + 1.35 * shot.zoom)) * fine,
      here: [(sheet.width / 2 - shot.x) / shot.zoom, (sheet.height / 2 - shot.y) / shot.zoom, scale], now: troupe.tick(now) / 12,
      strength: laid === 'drawn' ? 0 : choice.strength, pens: choice.pens, turn: choice.turn, ...book.moods[choice.mood]
    }
    for (const name of needs(laid, choice)) {
      if (name === 'hang') light(shot, now)
      else pass(name, name === laid ? null : bags[name === 'flat' || name === 'lean' ? 'flow' : name], values)
      if (name === 'calm') shrink(bags.calm)
    }
    hang(true)
    began = performance.now()
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    requestAnimationFrame(watch)
  }

  pane.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    bags = {}; tools = new Map(); fence = laid = null
    for (const r of rooms) if (r.lamps) r.lamps = r.night = r.lit = undefined
    hang(false)
  })
  pane.addEventListener('webglcontextrestored', () => { dress(); redraw() })
  town.after = after

  return {
    lamps,
    styles(b) { book = b; panel(b) },
    able,
    lay(c) { choice = c; redraw() },
    get broken() { return !!choice && !untouched(choice) && (dead || broken.has(choice.style)) },
    get busy() { return !!choice && !untouched(choice) && laid !== choice.style && !this.broken }
  }
})()
