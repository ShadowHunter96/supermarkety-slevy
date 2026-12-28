# Slevy v supermarketech

Web: https://shadowhunter96.github.io/supermarkety-slevy/

Stránka porovnává akční ceny kuřete, hovězího, vepřového a krůtího masa (jen syrové kusy, bez uzenin a hotových jídel), vnitřností (játra, srdce, žaludky, ledvinky, dršťky, jazyk), lososa a tuňáka, kalamárů a chobotnice, mléka a pizzy v Lidlu, Kauflandu, Albertu, Penny a Makru. Ceny přepočítává na stejnou jednotku (kg, 100 g, litr) a zvýrazňuje nejnižší cenu i výši slevy. Má světlý a tmavý režim: výchozí se řídí nastavením zařízení a volba přepínačem se pamatuje v prohlížeči. Čte soubor `public/data/deals.json`, který vytváří `npm run update-deals`:

- **Lidl:** stránky kategorií potravin s aktuální a nadcházející nabídkou. Vyhledávání Lidl robotům v `robots.txt` zakazuje, proto se nepoužívá.
- **Kaufland:** stránka s nabídkou aktuálního týdne.
- **Albert:** nemá e-shop ani strojově čitelné nabídky, takže se ceny čtou z PDF letáku pro hypermarkety podle rozložení textu na stránce ([`albertLayout.mjs`](./scripts/deals/albertLayout.mjs)). Cena se k produktu přiřadí podle vytištěné jednotkové ceny, a kde ji leták neuvádí, podle polohy. Takové položky jsou na webu označené a odkazují na stranu letáku, kde se dají ověřit.
- **Penny:** veřejná stránkovaná kategorie online akcí a k ní tištěný leták (FlippingBook na `files.rewe.co.at`, odkaz ze stránky [penny.cz/letaky](https://www.penny.cz/letaky)), protože online akce často neobsahují maso a ryby z letáku. Leták se čte z PDF podle rozložení textu ([`pennyLeaflet.mjs`](./scripts/deals/pennyLeaflet.mjs)): cenovka se k produktu přiřadí podle vytištěné jednotkové ceny, jinak podle polohy, ale jen když produkt i cenovka jsou si navzájem nejblíž a cenovka leží vůči textu stejně jako ověřené cenovky na téže stránce. Nejistý pár se raději vynechá. Položky z letáku jsou na webu označené k ověření a odkazují na stranu letáku. Položku, kterou mají online akce za stejnou cenu, bere z online akcí. Když se leták nepodaří přečíst, zůstanou online akce. Cenu s PENNY kartou zobrazuje zvlášť.
- **Makro:** pouze veřejný leták Nonstop nízké ceny, nikoli všechny letáky. Ceny s DPH se z PDF přiřazují podle polohy a je nutné je ověřit v letáku. Nákup vyžaduje registraci; některé produkty se prodávají jen ve větších baleních.

Slevy se obnovují automaticky dvakrát denně a při ručním spuštění workflow. Obchod, který se nepodaří načíst, si na webu ponechá poslední uložené nabídky a běh workflow skončí chybou, aby o tom přišlo upozornění.

Které produkty se sledují a jak se třídí, určují pravidla v [`classify.mjs`](./scripts/deals/classify.mjs).

## Historie cen: je to opravdu sleva?

Obchody před akcí často zvednou „běžnou“ cenu, aby sleva vypadala větší. Proto si web vede historii cen v souboru `public/data/price-history.json`:

- **Ukládání:** každý běh `npm run update-deals` přidá do historie nabídky, které právě načetl (nabídky obchodu, který se nepodařilo načíst, se nepřidávají). Workflow soubor commitne spolu s `deals.json` (`git add public/data`), takže se historie plní dvakrát denně a při ručním spuštění.
- **Produkt** se pozná podle obchodu, názvu (bez ohledu na velikost písmen a diakritiku) a velikosti balení. Ke každému akčnímu období se ukládá platnost, první a poslední den, kdy jsme ho viděli, akční cena, přeškrtnutá běžná cena, cena s kartou a jednotková cena.
- **Bez dvojího počítání:** stejná akce viděná ve středu i v sobotu je v historii jednou (pozná se podle stejné platnosti; u akcí bez platnosti podle stejné ceny a odstupu nejvýš 8 dní). Akce starší než 2 roky se mažou.
- **Statistiky** ([`priceHistory.ts`](./src/deals/priceHistory.ts)) porovnávají aktuální nabídku jen s minulými akcemi téhož produktu: průměrná akční a běžná cena, nejnižší a nejvyšší akční cena, počet minulých akcí a cena v poslední z nich.
- **Upozornění:** *Uměle navýšená běžná cena*, když je přeškrtnutá cena o víc než 10 % nad mediánem běžné ceny z minulých akcí (panel ukáže i skutečnou slevu proti obvyklé ceně); *Není levnější než obvykle*, když akční cena není nižší než průměr minulých akcí; *Nejnižší cena v historii*, když je nižší než všechny dosavadní. Bez minulých akcí panel napíše „Zatím bez historie“.

Kliknutím na kartu nabídky (nebo na „Historie ceny“) se otevře postranní panel se statistikami, grafem akční a běžné ceny a seznamem minulých akcí; na telefonu se vysune zespodu. Platí-li některé upozornění, je vidět i přímo na kartě.

## Zveřejněný web

Workflow [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) web sestaví a zveřejní při každém pushi do větve `main`, dvakrát denně (v 6:15 a 18:15 SEČ) obnoví slevy a při ručním spuštění v záložce **Actions** (**Run workflow**) udělá obojí. V repozitáři musí být v **Settings → Pages → Source** zvoleno **GitHub Actions**.

Navigace na další projekty (Eurojackpot přehled, Letenky z Prahy, Hlídání bot) je v patičce ([`SiteNav.tsx`](./src/site/SiteNav.tsx)). Projekt se původně vyvíjel v repozitáři [eurojackpot-prehled](https://github.com/ShadowHunter96/eurojackpot-prehled), odkud převzal i dosavadní historii cen.

## Lokální spuštění

Požadavky: Node.js 22+.

```powershell
npm install
npm run update-deals   # volitelné: stáhne aktuální nabídky
npm run dev
```

## Ověření

```powershell
npm test
npm run lint
npm run build
```
