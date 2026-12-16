// Reads and writes public/data/price-history.json, the price history of the tracked offers.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { emptyHistory, mergeHistory, pruneHistory, serializeHistory } from '../../src/deals/priceHistory.ts'

export const HISTORY_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/data/price-history.json')

export async function readHistory(file = HISTORY_FILE) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return emptyHistory()
    throw error
  }
}

/** Day (YYYY-MM-DD) of an ISO timestamp in Prague, where the offers are valid. */
export function pragueDay(iso) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(new Date(iso))
}

/** Adds the offers seen at `seenAt` (ISO timestamp), drops old ones and saves the file. */
export async function recordHistory(history, deals, seenAt, file = HISTORY_FILE) {
  const day = pragueDay(seenAt)
  const updated = pruneHistory(mergeHistory(history, deals, day, seenAt), day)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, serializeHistory(updated))
  return updated
}
