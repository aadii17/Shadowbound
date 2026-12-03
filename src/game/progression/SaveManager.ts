// Versioned save system behind a backend interface (brief §18: localStorage for
// the prototype, IndexedDB when save data grows). Swap `saveManager.backend`
// for IndexedDBBackend without touching callers of the async API.
//
// File format: { game, version, savedAt, progress }. Older versions are
// migrated step by step on load; the legacy un-versioned save is imported once.

export interface SaveBackend {
  readonly name: string
  read(key: string): Promise<string | null>
  write(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
  /** sync access, if the backend supports it (localStorage does, IndexedDB doesn't) */
  readSync?(key: string): string | null
  writeSync?(key: string, value: string): void
  removeSync?(key: string): void
}

export class LocalStorageBackend implements SaveBackend {
  readonly name = 'localStorage'
  readSync(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  writeSync(key: string, value: string) {
    localStorage.setItem(key, value)
  }
  removeSync(key: string) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* storage blocked */
    }
  }
  async read(key: string) {
    return this.readSync(key)
  }
  async write(key: string, value: string) {
    this.writeSync(key, value)
  }
  async remove(key: string) {
    this.removeSync(key)
  }
}

/** ready for when saves outgrow localStorage; async-only */
export class IndexedDBBackend implements SaveBackend {
  readonly name = 'indexedDB'
  private db: Promise<IDBDatabase>
  constructor(dbName = 'shadowbound', private store = 'saves') {
    this.db = new Promise((res, rej) => {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(store)
      req.onsuccess = () => res(req.result)
      req.onerror = () => rej(req.error)
    })
  }
  private async tx(mode: IDBTransactionMode) {
    return (await this.db).transaction(this.store, mode).objectStore(this.store)
  }
  async read(key: string) {
    const s = await this.tx('readonly')
    return new Promise<string | null>((res, rej) => {
      const r = s.get(key)
      r.onsuccess = () => res((r.result as string) ?? null)
      r.onerror = () => rej(r.error)
    })
  }
  async write(key: string, value: string) {
    const s = await this.tx('readwrite')
    await new Promise<void>((res, rej) => {
      const r = s.put(value, key)
      r.onsuccess = () => res()
      r.onerror = () => rej(r.error)
    })
  }
  async remove(key: string) {
    const s = await this.tx('readwrite')
    await new Promise<void>((res, rej) => {
      const r = s.delete(key)
      r.onsuccess = () => res()
      r.onerror = () => rej(r.error)
    })
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Progress = Record<string, any>

export interface SaveFile {
  game: 'shadowbound'
  version: number
  savedAt: string
  progress: Progress
}

export const SAVE_VERSION = 2
export const SAVE_KEY = 'shadowbound-save'
const LEGACY_KEY = 'echobound-save-v1'

/** migrations[n] upgrades a file from version n to n + 1 */
const migrations: Record<number, (f: SaveFile) => SaveFile> = {
  1: (f) => {
    const p = { ...f.progress }
    // Phase 06 stored the reward as abilities.shadowStep; Phase 07 uses unlocked ability ids + a loadout
    const unlocked: Record<string, boolean> = { ...(p.unlocked || {}) }
    if (p.abilities && p.abilities.shadowStep) unlocked.shadow_step = true
    if (p.bossesDefeated && p.bossesDefeated.ren) unlocked.shadow_step = true
    delete p.abilities
    p.unlocked = unlocked
    if (!Array.isArray(p.loadout)) p.loadout = null
    return { ...f, version: 2, progress: p }
  },
}

export function migrate(f: SaveFile): SaveFile {
  let cur = f
  while (cur.version < SAVE_VERSION) {
    const step = migrations[cur.version]
    if (!step) throw new Error('no save migration from v' + cur.version)
    cur = step(cur)
  }
  return cur
}

function parse(raw: string | null): SaveFile | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw)
    // legacy: a bare progress object
    if (!data || typeof data !== 'object') return null
    const file: SaveFile = data.game === 'shadowbound' ? data : { game: 'shadowbound', version: 1, savedAt: '', progress: data }
    return migrate(file)
  } catch {
    return null
  }
}

export const saveManager = {
  backend: new LocalStorageBackend() as SaveBackend,
  key: SAVE_KEY,

  wrap(progress: Progress): SaveFile {
    return { game: 'shadowbound', version: SAVE_VERSION, savedAt: new Date().toISOString(), progress }
  },
  /** sync load (localStorage backend); imports the legacy save once */
  loadSync(): SaveFile | null {
    const b = this.backend
    if (!b.readSync) return null
    const f = parse(b.readSync(this.key))
    if (f) return f
    const legacy = parse(b.readSync(LEGACY_KEY))
    if (legacy && b.writeSync) {
      b.writeSync(this.key, JSON.stringify(legacy))
      b.removeSync?.(LEGACY_KEY)
    }
    return legacy
  },
  async load(): Promise<SaveFile | null> {
    return parse(await this.backend.read(this.key)) ?? parse(await this.backend.read(LEGACY_KEY))
  },
  saveSync(progress: Progress) {
    const b = this.backend
    const json = JSON.stringify(this.wrap(progress))
    if (b.writeSync) b.writeSync(this.key, json)
    else void b.write(this.key, json)
  },
  async save(progress: Progress) {
    await this.backend.write(this.key, JSON.stringify(this.wrap(progress)))
  },
  exists(): boolean {
    const b = this.backend
    if (!b.readSync) return false
    return !!(b.readSync(this.key) || b.readSync(LEGACY_KEY))
  },
  clear() {
    const b = this.backend
    if (b.removeSync) {
      b.removeSync(this.key)
      b.removeSync(LEGACY_KEY)
    } else {
      void b.remove(this.key)
      void b.remove(LEGACY_KEY)
    }
  },
}
