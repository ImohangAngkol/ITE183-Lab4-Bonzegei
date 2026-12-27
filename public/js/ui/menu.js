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

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
let leaving // the page currently animating out

function swapPage(name) {
  for (const panel of menu.querySelectorAll('[data-page]')) {
    panel.hidden = panel.dataset.page !== name
  }
  menu.querySelector('.back').hidden = name === 'main'
  // Keep Esc, Tab and Enter working from the new page.
  menu.querySelector(name === 'main' ? '[data-open]' : '.back').focus({ preventScroll: true })
}

// Going deeper slides pages to the left, going back slides them to the right.
function showPage(name, animate = true) {
  page = name
  leaving?.cancel()
  const current = menu.querySelector('[data-page]:not([hidden])')
  if (!animate || calm.matches || current.dataset.page === name) return swapPage(name)

  const shift = name === 'main' ? 32 : -32
  leaving = current.animate([{ opacity: 0, transform: `translateX(${shift}px)` }], {
    duration: 130,
    easing: 'ease-in',
    fill: 'forwards',
  })
  leaving.onfinish = () => {
    leaving.cancel()
    swapPage(name)
    menu.querySelector(`[data-page="${name}"]`).animate(
      [
        { opacity: 0, transform: `translateX(${-shift}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
  }
}

const showPercent = (slider) => (slider.nextElementSibling.textContent = slider.value + '%')

/** "name" is the page to open on. */
function showMenu(open, name = 'main') {
  menu.hidden = !open
  if (!open) return document.activeElement?.blur()
  showPage(name, false)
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
  // The icons on the call sign and lobby screens open a single page.
  for (const button of document.querySelectorAll('[data-shortcut]')) {
    button.onclick = () => showMenu(true, button.dataset.shortcut)
  }
  document.addEventListener('pointerlockchange', () => {
    if (!isPointerLocked()) unlockedAt = performance.now()
    showMenu(!isPointerLocked() && Boolean(session.key))
  })
  window.addEventListener('keydown', (e) => {
    // Outside a game there is no main page or mouse capture: Esc just closes.
    if (e.key === 'Escape' && !session.key) return showMenu(false)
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
    if (e.target.closest('[data-leave]')) return location.reload() // closes the connection
    const link = e.target.closest('[data-open]')
    if (!session.key) {
      // Back and the dimmed area both close the panel.
      if (link || e.target === menu) showMenu(false)
      return
    }
    if (link) return showPage(link.dataset.open)
    if (e.target !== menu) return
    showMenu(false)
    canvas.requestPointerLock()?.catch?.(() => {})
  }
}
