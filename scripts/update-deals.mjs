// Collects supermarket offers on chicken, beef, pork, turkey, offal, salmon/tuna, squid/octopus, milk and pizza into public/data/deals.json.
// Every run also adds the offers it read to public/data/price-history.json.
// Run with `npm run update-deals`. A store that cannot be read keeps its previously saved offers.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scrapeAlbert, SOURCE_URL as ALBERT_URL } from './deals/albert.mjs'
import { uniqueDeals } from './deals/classify.mjs'
import { scrapeKaufland, SOURCE_URL as KAUFLAND_URL } from './deals/kaufland.mjs'
import { scrapeLidl, SOURCE_URL as LIDL_URL } from './deals/lidl.mjs'
import { scrapeMakro, SOURCE_URL as MAKRO_URL } from './deals/makro.mjs'
import { scrapePenny, SOURCE_URL as PENNY_URL } from './deals/penny.mjs'
import { readHistory, recordHistory } from './deals/historyFile.mjs'

const DATA_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../public/data/deals.json')
const CATEGORY_ORDER = ['chicken', 'beef', 'pork', 'turkey', 'offal', 'fish', 'seafood', 'milk', 'pizza']
const STORES = [
  { id: 'lidl', name: 'Lidl', sourceUrl: LIDL_URL, scrape: scrapeLidl },
  { id: 'kaufland', name: 'Kaufland', sourceUrl: KAUFLAND_URL, scrape: scrapeKaufland },
  { id: 'albert', name: 'Albert', sourceUrl: ALBERT_URL, scrape: scrapeAlbert },
  { id: 'penny', name: 'Penny', sourceUrl: PENNY_URL, scrape: scrapePenny },
  { id: 'makro', name: 'Makro', sourceUrl: MAKRO_URL, scrape: scrapeMakro },
]

async function readPrevious() {
  try {
    return JSON.parse(await readFile(DATA_FILE, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return { stores: [], deals: [] }
    throw error
  }
}

const previous = await readPrevious()
const now = new Date().toISOString()
const stores = []
const deals = []
// Offers read in this run; offers kept from the previous run are not seen again.
const freshDeals = []

for (const { id, name, sourceUrl, scrape } of STORES) {
  try {
    const result = await scrape()
    if (result.offersSeen === 0) throw new Error('Stránka neobsahovala žádné nabídky.')
    deals.push(...result.deals)
    freshDeals.push(...result.deals)
    stores.push({ id, name, sourceUrl, ok: true, fetchedAt: now })
    console.log(`${name}: ${result.offersSeen} nabídek, z toho ${result.deals.length} sledovaných.`)
  } catch (error) {
    const last = previous.stores.find((store) => store.id === id)
    deals.push(...previous.deals.filter((deal) => deal.store === id))
    stores.push({ id, name, sourceUrl, ok: false, fetchedAt: last?.fetchedAt ?? null, error: error.message })
    console.warn(`::warning::${name}: nabídky se nepodařilo načíst (${error.message}). Zůstávají poslední uložené.`)
  }
}

if (stores.every((store) => !store.ok)) {
  console.error('::error::Nepodařilo se načíst nabídky z žádného obchodu, soubor zůstává beze změny.')
  process.exit(1)
}

const sorted = uniqueDeals(deals).sort((a, b) =>
  CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
  a.unitPrice - b.unitPrice ||
  a.name.localeCompare(b.name, 'cs'))
const lines = sorted.map((deal) => `    ${JSON.stringify(deal)}`).join(',\n')
await mkdir(dirname(DATA_FILE), { recursive: true })
await writeFile(DATA_FILE, `{\n  "generatedAt": ${JSON.stringify(now)},\n  "stores": ${JSON.stringify(stores)},\n  "deals": [\n${lines}\n  ]\n}\n`)
console.log(`Uloženo ${sorted.length} nabídek.`)
const history = await recordHistory(await readHistory(), uniqueDeals(freshDeals), now)
console.log(`Historie cen: ${Object.keys(history.products).length} produktů.`)
// The file is written either way; a non-zero exit only reports that some store could not be read.
if (stores.some((store) => !store.ok)) process.exitCode = 1
