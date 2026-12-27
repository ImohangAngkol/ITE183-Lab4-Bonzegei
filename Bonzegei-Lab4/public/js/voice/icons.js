const svg = (body) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
  body +
  '</svg>'

const microphone =
  '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'

export const micIcons = {
  on: svg(microphone),
  off: svg(microphone + '<path d="M4 4l16 16"/>'),
}

// Who can hear you: people for the team, a globe for everyone.
export const audienceIcons = {
  team: svg(
    '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3 5.5"/>',
  ),
  all: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q8 9 0 18q-8-9 0-18"/>'),
}
