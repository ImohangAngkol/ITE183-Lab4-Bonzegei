// Works out which announcer lines a player should hear between two snapshots.
import { BASES } from './constants.js'

const COLOURS = ['blue', 'red'] // by team: CYAN, ROSE
const AT_BASE = 200 // units from its base at which a flag still counts as being there

const nearBase = (flag, team) =>
  Math.hypot(flag.x - BASES[team].x, flag.y - BASES[team].y, flag.z - BASES[team].z) < AT_BASE

// A dropped flag can time out and be taken from its base again within one server tick.
const stolenFromBase = (was, flag, team) =>
  !was.carrier && flag.carrier && (!was.drop || (!nearBase(was, team) && nearBase(flag, team)))

/** Returns clip names for someone on "team". "before" is the previous snapshot. */
export function voiceLines(before, after, team) {
  // Nothing to compare with on the first snapshot after joining.
  if (!before.scores || (team !== 0 && team !== 1)) return []
  const lines = []
  after.flags.forEach((flag, owner) => {
    // The flag was captured by the other team. Scores going down is just a new round.
    const scorer = 1 - owner
    if (after.scores[scorer] > before.scores[scorer]) {
      lines.push(team === scorer ? `${COLOURS[owner]}-captured` : 'enemy-captured')
    }
    if (stolenFromBase(before.flags[owner], flag, owner)) {
      lines.push(team === owner ? 'enemy-stolen' : `${COLOURS[owner]}-taken`)
    }
  })
  return lines
}
