// Ability unlocks + the four-slot loadout (brief §14). The loadout is edited
// before entering an arena and locked while a fight is running.
import { useGame } from '../store'
import { sfx } from '../audio'
import { ABILITIES, STARTER_LOADOUT, type AbilityDef } from '../abilities/abilities.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export const SLOTS = 4

export function isUnlocked(id: string): boolean {
  const def = ABILITIES[id]
  if (!def) return false
  if (def.unlockCondition.type === 'starter') return true
  return !!(useGame.getState() as Any).unlocked?.[id]
}

export function unlockedAbilities(): AbilityDef[] {
  return Object.values(ABILITIES).filter((a) => a.implemented && isUnlocked(a.id))
}

/** the current loadout, sanitised (unknown / locked ids dropped) */
export function getLoadout(): (string | null)[] {
  const raw = ((useGame.getState() as Any).loadout as (string | null)[] | null) || STARTER_LOADOUT
  const out: (string | null)[] = []
  for (let i = 0; i < SLOTS; i++) {
    const id = raw[i] ?? null
    out.push(id && ABILITIES[id]?.implemented && isUnlocked(id) && !out.includes(id) ? id : null)
  }
  return out
}

/** loadout changes are refused during a boss fight */
export function loadoutLocked(): boolean {
  const st = useGame.getState() as Any
  return !!st.arena && st.arenaHud?.phase !== 'victory'
}

export function setSlot(slot: number, id: string | null): boolean {
  if (loadoutLocked()) {
    useGame.getState().toast('Loadout locked', 'You can change abilities before a fight.', 'locked')
    return false
  }
  if (id && !isUnlocked(id)) return false
  const l = getLoadout()
  // moving an ability that's already slotted swaps the two slots
  const prev = l.indexOf(id)
  if (id && prev >= 0) l[prev] = l[slot]
  l[slot] = id
  useGame.setState({ loadout: l } as Any)
  ;(useGame.getState() as Any).save()
  sfx('ui', 0.5)
  return true
}

/** permanent unlock (saved); auto-slots the ability if there is a free slot */
export function unlockAbility(id: string) {
  const st = useGame.getState() as Any
  if (st.unlocked?.[id]) return false
  const unlocked = { ...(st.unlocked || {}), [id]: true }
  const l = getLoadout()
  const free = l.indexOf(null)
  useGame.setState({ unlocked } as Any)
  if (free >= 0) {
    l[free] = id
    useGame.setState({ loadout: l } as Any)
  }
  ;(useGame.getState() as Any).save()
  return true
}
