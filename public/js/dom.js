export const $ = (selector) => document.querySelector(selector)

export const canvas = $('canvas')

/** Shows a large message over the arena, or hides it when empty. */
export function showNotice(text) {
  const notice = $('#notice')
  notice.hidden = !text
  notice.textContent = text
}
