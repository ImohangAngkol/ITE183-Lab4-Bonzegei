// Settings menu. Esc frees a captured mouse, which opens the menu.
import { releaseControls } from '../controls.js'
import { $, canvas } from '../dom.js'
import { session } from '../state.js'
import { voiceChat } from '../voice/voice-chat.js'

const menu = $('#menu')
let unlockedAt = 0

export const isMenuOpen = () => !menu.hidden
export const isPointerLocked = () => document.pointerLockElement === canvas

function showMenu(open) {
  menu.hidden = !open
  if (!open) return
  releaseControls()
  for (const radio of menu.querySelectorAll('[name=talk]')) {
    radio.checked = radio.value === voiceChat.mode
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
      showMenu(menu.hidden)
    }
  })
  menu.onchange = (e) => voiceChat.setMode(e.target.value)
  // Clicking the dimmed area closes the menu and captures the mouse again.
  menu.onclick = (e) => {
    if (e.target !== menu) return
    showMenu(false)
    canvas.requestPointerLock()?.catch?.(() => {})
  }
}
