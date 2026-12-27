// The pause menu and its Settings, Controls and Credits pages. Esc frees a captured mouse, which opens the menu.
import { getVolume, setVolume } from '../audio.js'
import { releaseControls } from '../controls.js'
import { $, canvas } from '../dom.js'
import { session } from '../state.js'
import { voiceChat } from '../voice/voice-chat.js'

const menu = $('#menu')
let unlockedAt = 0

export const isMenuOpen = () => !menu.hidden
export const isPointerLocked = () => document.pointerLockElement === canvas

let page = 'main'

function showPage(name) {
  page = name
  for (const panel of menu.querySelectorAll('[data-page]')) {
    panel.hidden = panel.dataset.page !== name
  }
  menu.querySelector('.back').hidden = name === 'main'
  // Keep Esc, Tab and Enter working from the new page.
  menu.querySelector(name === 'main' ? '[data-open]' : '.back').focus({ preventScroll: true })
}

const showPercent = (slider) => (slider.nextElementSibling.textContent = slider.value + '%')

function showMenu(open) {
  menu.hidden = !open
  if (!open) return document.activeElement?.blur()
  showPage('main')
  releaseControls()
  for (const radio of menu.querySelectorAll('[name=talk]')) {
    radio.checked = radio.value === voiceChat.mode
  }
  for (const slider of menu.querySelectorAll('[data-volume]')) {
    slider.value = getVolume(slider.dataset.volume)
    showPercent(slider)
  }
}

export function initMenu() {
  document.addEventListener('pointerlockchange', () => {
    if (!isPointerLocked()) unlockedAt = performance.now()
    showMenu(!isPointerLocked() && Boolean(session.key))
  })
  window.addEventListener('keydown', (e) => {
    // Ignore the Esc press that has just released the mouse.
    if (e.key === 'Escape' && session.key && performance.now() - unlockedAt > 300) {
      // Esc steps back from a page before it closes the menu.
      if (!menu.hidden && page !== 'main') showPage('main')
      else showMenu(menu.hidden)
    }
  })
  menu.onchange = (e) => {
    if (e.target.name === 'talk') voiceChat.setMode(e.target.value)
  }
  menu.oninput = (e) => {
    const name = e.target.dataset.volume
    if (!name) return
    setVolume(name, Number(e.target.value))
    showPercent(e.target)
  }
  // Clicking the dimmed area closes the menu and captures the mouse again.
  menu.onclick = (e) => {
    const link = e.target.closest('[data-open]')
    if (link) return showPage(link.dataset.open)
    if (e.target !== menu) return
    showMenu(false)
    canvas.requestPointerLock()?.catch?.(() => {})
  }
}
