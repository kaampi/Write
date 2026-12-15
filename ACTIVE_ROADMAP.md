# kaampi Write – aktiv roadmap

Datum: 2026-12-02. Stabiliseringskandidaten 1.0.323 är sammanfogad; publiceringsbygge och lokal uppdatering återstår. Övriga implementationer kräver respektive avgränsning och beslut.

Se [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), [AI_STRATEGY.md](AI_STRATEGY.md) och [roadmap-ideas.md](roadmap-ideas.md).

| ID | Prioritet | Uppgift | Status |
|---|---|---|---|
| W-001 | P1 | Fastställ utvecklingsbasen och dokumentera riktning | Ny gemensam main-bas etablerad; slutlig release och lokal installation återstår |
| W-002 | P1 | Stabilitet: Linux #28 och PR #29 | Fix integrerad; Linux CI godkänd, CachyOS hos rapportören ej omtestad |
| W-003 | P1/P2 | Harper och privata entitetsanteckningar | Integrerat och testat; Harper har tillfällig ankarsäkerhetsbegränsning. 1.0.324: Harper följer manusets engelska (se uppdatering 2026-12-07) |
| W-004 | P1 | Data Protection Foundation | **Prioriteras (beslut 2026-12-09).** Påbörjad 2026-12-07: läsande inventering och prov i Write (se uppdatering 2026-12-07 – W-004); rättningar endast där prov visar en lucka |
| W-005 | P3 | RC2, integrationsgrund och Creative Exchange A | Inväntar gemensamt godkännande av etapper 0–2/A. **Beslut 2026-12-09:** A (Explore → Write-import av Brainstorm-kort) flyttas till Explore 2.0, där importbeslutet (mottagare, nytt eller befintligt manus) tas upp. Ej aktivt i Write 1.x. |
| W-006 | Strategisk | AI Freedom, Transparency & Reference Implementation | ENABLE; separat 2.0-kandidat, inte aktiv implementation |

P0: kritisk dataförlust/obrukbart verk. P1: stabilitet och regressioner. P2: direkt författarnytta. P3: godkänd integration. P4: större förbättringar. P5: framtida idéer. Kritiska fel kan omprioritera kön genom uttryckligt beslut.

## Stabilisering 1.0.323 – resultat 2026-12-02

- Write PR #32 sammanfogad till main (`1c6ef5b`). Codex PR #2 sammanfogad (`36022c9`); Write använder exakt verifierad Codex-revision `160ebbd`.
- Den gamla lokala arbetskatalogen har bevarats med backup; ny arbetskatalog etablerad från GitHub-bas. Slutlig installerad 1.0.323 är ännu inte verifierad.
- Lokala Windows-tester: samtliga fem regressionstestkommandon och tio manuella desktopkontroller rapporterade godkända. npm audit rapporterade noll kända fynd för Write och Codex, även inklusive utvecklingsberoenden.
- Linux CI [46949789259](https://github.com/kaampi/Write/actions/runs/46949789259): 1379 enhetstester godkända, AppImage byggd, 15 ytskiften i WebKitGTK utan anrop till View Transitions och godkänt starttest av extraherat AppImage. Detta är inte ett omtest på rapportörens CachyOS eller navigering i själva paketerade Tauri-fönstret.
- Harper: automatisk ersättning är tills vidare spärrad i dokument med placeholders/Darlings; diagnostik kvarstår. Fullständig atomisk metadata/undo-verifiering återstår. Privat anteckningsfunktion testad; skydd vid avslut och alla framtida AI-vägar får fortsatt granskas.
- Publiceringsbygget för 1.0.323 och installation av slutpaketet återstår. W-004 är nästa planerade område efter avslutad stabilisering; ingen ny implementation godkänns här.

## Uppdatering 2026-12-07 – 1.0.324 och öppna beslut

Endast faktauppdatering; ingen prioritering, riktning eller godkännande har ändrats här.

**Levererat sedan 1.0.323**
- **1.0.324 (W-003, Harper):** Harper kontrollerar nu den engelska varianten som anges i manusets Prose language: amerikansk, brittisk, australisk, kanadensisk eller indisk (ord som "British English" eller koder som `en-GB`, `English (UK)`). Tidigare kontrollerades alltid amerikansk engelska, så brittiska stavningar som "colour" markerades som fel. Ospecificerat eller bara "English" förblir amerikansk. en-NZ, en-IE och en-ZA använder brittisk stavning, eftersom Harper saknar egna dialekter för dem. Byte av språk analyserar om texten utan omskrivning. Verifierat med Harper-WASM i enhetstester och i riktig webbläsare (Playwright); mutationskontrollerat. **Ej provkört i skrivbordsappen (Tauri).** Den tillfälliga ankarsäkerhetsbegränsningen (ingen automatisk ersättning i dokument med placeholders/Darlings) är oförändrad.
- **Bygge och taggar:** Taggen `v1.0.323` finns (`b571fc9`) och `v1.0.324` finns (`4b2e0b4`). Actions-listan visar grönt "Desktop build" för sammanfogningen av PR #32 (#310) och för 1.0.324 (#311). Releasesidan och installationsfilerna är inte kontrollerade i denna uppdatering, och den lokala installationen av 1.0.323 är fortfarande inte verifierad.
- **Utöver W-nummer (utvecklingsarbete i Write sedan 1.0.305, ej godkännanden av nya spår):** API-nyckel för lokala servrar (1.0.322, valfri Bearer-token, lagras lokalt per sparad anslutning), uppdelning av `BookStore.tsx` (3 786 → cirka 1 060 rader) och en Playwright-svit. Lagringsformatet (`BookSchema.ts`, `src/persistence`) och Codex-exporten (`manuscriptAppExport.ts`) ändrades inte av detta arbete.

**Observerat, ingen åtgärd gjord**
- Att importera en manuskriptbackup (`kind: "storybook-ai.manuscript"`) med **noll kapitel** via Files → Import a backup… ger en tom sida: schemat tillåter en tom kapitellista men editorn visar ingenting utan kapitel (`Editor.tsx`: `if (!chapter) return null`). Ett manus med ett tomt kapitel och Brainstorm-kort öppnas däremot direkt i Brainstorm. Relevant för W-005 A, men gäller Write oberoende av A. Ingen prioritet satt.
- Write avvisar uttryckligen Explores kortfiler (`kind: "ai-sandbox-library"`) vid import.

**Beslut som väntar på produktägaren**
1. **W-005 A, mottagare:** Utvecklingsplanen anger "redigerbart Brainstorm-kort i befintligt Write-manus; inget nytt manus". Det underlag som gavs (ett "idémanus" som importeras och öppnas i Brainstorm) beskriver i stället ett importerat manus. Vilket gäller? Etappbeskrivning och godkännande krävs enligt planen före implementation; själva exportfilen från Explore (kind, format, kortets struktur) har inte lämnats.
   **Beslut 2026-12-09:** W-005 A flyttas till Explore 2.0 och importbeslutet tas upp där, inte i Write 1.x. Ingen Explore-import byggs nu.
2. **W-006 och ordning mot W-004:** En användare har efterfrågat valfri extern AI (moln) och profiler per anslutning med modell per uppgift (skriva/granska/översätta) samt fritt modell-ID. Det ligger inom W-006 (ENABLE, inte aktiv). Ska något av det, till exempel profiler och fritt modell-ID som del av W-006:s återanvändning av providerarkitekturen, tidigareläggas, eller vänta på W-004? Fråga till Codex-gänget: får delad data (Story Bible, seriefakta via Codex) skickas till en extern leverantör, eller kräver det eget samtycke?
3. **Karaktärskoppling mot Codex Världsdata (förslag, ej godkänt):** Codex PR #39 (öppen, väntar på granskning) ger Codex-sidan för att dela en karaktärsrevision med en Write-installation. Write-sidan saknas helt idag. Etappbeskrivning (utkast) finns i [docs/etapp-koppla-karaktar-fran-codex.md](docs/etapp-koppla-karaktar-fran-codex.md) och väntar på beslut om placering i planen (etapp 2 eller B), ordning mot W-004, vad "Write Dev" är för kodbas och hur Codex v2 nås. Inget är påbörjat.
4. **Fördjupningssidor och låsta fakta med källa (förslag, ej godkänt):** etappbeskrivning (utkast) i [docs/etapp-fordjupningssidor-och-lasta-fakta.md](docs/etapp-fordjupningssidor-och-lasta-fakta.md), placerad efter W-004. Skiljer bokens egna fakta från världsfakta i Codex (första etappen bygger bara det förra). Beslutat: höjd IndexedDB-version och beständigt kort-ID (egen föregående etapp, samordnas med W-004; etappbeskrivning (godkänd 2026-12-15, förutsättningsprov körda, inget byggt) i [docs/etapp-bestandigt-kort-id.md](docs/etapp-bestandigt-kort-id.md)). Profilprov mot v1.0.323 visar att äldre Write tyst tappar okända bokfält, men att en höjd databasversion stoppar både läsning och sparning (bokhyllan ser då tom ut) ([docs/kompatibilitetsprov/](docs/kompatibilitetsprov/README.md)). Inget är påbörjat.
5. **Namnbyte bort från "Storybook" (beslutat riktning, ej påbörjat):** görs i Write 2.0 som en del av lanseringen av 2.0 (nytt appnamn "kaampi Write" / "Write", egen identifierare, egen databas, egna lagringsnycklar, eget deep-link-schema, nya installationsfilnamn). **Write 1.x rörs så lite som möjligt**: inget namnbyte där, inga migreringar av lagringsnycklar, databasnamn, backup-`kind` (`storybook-ai.manuscript`), `sourceApp` i exporten eller releasefilen `StoryBook-AI-Setup.exe` (den är hårdkodad i den publika online-installationsstubben). Inventering och indelning i tre nivåer gjordes 2026-12-09 i Write 1.x. Namnen beslutades 2026-12-09 (kaampi Write; Dev först) och är byggda i `write2` på grenen `feat/write-dev-names` (pushad, commit `2f63114`): se [docs/write-2-0-scope.md](docs/write-2-0-scope.md) avsnitt 9.
   Samlad bild av vad som ska in i Write 2.0 (beslutat, följer av, öppet, föreslagen ordning): [docs/write-2-0-scope.md](docs/write-2-0-scope.md) (utkast).
6. **Åtgärdad i 1.0.329, väntar på testarens bekräftelse:** Fel i Analys/Polish/Critic/Facts (anslutningen föll efter ~16 s) och "no reply text" i Draft/Talk it through/Interview med Strata + Gemma 4 (tänkande modell). `chat()` strömmar nu, och ett svar som tog slut medan modellen tänkte körs om en gång med större budget. Kvar: samma ändring i Write 2.0. 1.0.330: tystnadsgräns i stället för fast 120 s, diagnostik för tomma svar och avbruten anslutning, rullbart Ask-fönster. Critics (tomt svar) och "decoding response body" (Talk it through) väntar på testarens nya felmeddelande.

## Beslut 2026-12-09 – prioritering och första lansering

- **W-004 prioriteras.**
- **W-005 A flyttas till Explore 2.0.** Importbeslutet (mottagare, nytt eller befintligt manus, godkänt underlag) tas upp där.
- **Första lanseringen fokuserar på Write 2.0 och Codex 2.0.** Sådant som inte hör ihop med dem (Explore-import, extern AI/W-006, språkpaket) ingår inte i första lanseringen.
- Den lokala grenen `feat/unreadable-manuscripts-recovery` i `write2` (samma ändring som 1.0.327) pushas **inte** förrän backportpolicyn är bestämd.

## Uppdatering 2026-12-07 – W-004 påbörjad (inventering och prov)

Produktägaren gav klartecken till avgränsningen: inventering, prov med falsk Core-transport, rättningar endast där prov visar en lucka. Ingen Codex-kod rörs.

**Codex svar (återgivet av produktägaren 2026-12-07):** W-004 ligger först enligt roadmapen; från Codex-sidan finns inget beroende som kräver att moln-AI eller anslutningsprofiler tidigareläggs. Gemensamt prov för W-004: en godkänd, väntande överföring går att återuppta efter omstart, medan en återställd backup kan visa en redan bekräftad länk utan att skicka en gammal begäran. Obesvarat: om delad data (Story Bible, seriefakta via Codex) får skickas till en extern leverantör (W-006).

**Backupmatris (läst ur koden och verifierad med prov där det anges)**

| Data | Lagring | I manuskriptbackup | Vid återställning på annan installation |
|---|---|---|---|
| Book (manus) | IndexedDB `storybook-ai` / `books` | Ja, format 1 och 2 (format 1 provas; nyare format avvisas; Explore-kortfil avvisas) | Sparas; frågar innan ersättning om samma id finns |
| Series | IndexedDB, store `series` | Nej (Book bär bara `series_id`) | Saknad serie flaggas i gränssnittet; delat manus pausar med fel "Resolve the missing series…" och behåller valet (provat) |
| Delningsval (Sandbox/Comic) | IndexedDB `storybook-core-sharing` | Nej | Inget val finns; inget skickas; Cores faktiska behörigheter adopteras när Core-dialogen öppnas (provat) |
| Core privata ögonblicksbilder (kö) | IndexedDB `storybook-core-outbox` | Nej | Ej inventerat i detalj |
| Illustrationsstilar | IndexedDB, store `illustration_styles` | Bara promptstexten (i `Book.illustration_style`); stilens namn, taggar och exempelbild ingår inte | Texten överlever och visas som "egen stil"; biblioteksraden saknas (provat) |
| Anslutning, API-nyckel, modellval, anslutningsprofiler | localStorage (enhetslokalt) | Nej, avsiktligt | Anges om på ny installation |

**Provresultat:** Båda halvorna av Codex gemensamma prov håller redan i Writes del: väntande överföring överlever omstart och skickas en gång med senaste manus (sändningen laddar om vid sändtillfället, ingen gammal begäran ligger i kön); en återställd backup på annan installation skickar inget och adopterar Cores bekräftade länk, och Cores svar skriver aldrig över ett väntande lokalt val. 9 nya prov i `tests/persistence/core-restore-sharing.test.ts`.

**Fynd och beslut (2026-12-08):** Att återställa en äldre backup över ett manus som redan delas publicerade den återställda, äldre texten till läsarna (återställningen går via samma `save` som markerar det väntande; delning speglar varje sparning). Det är inte en gammal begäran men gammalt innehåll. **Beslut (produktägaren): fråga först.** Genomfört i 1.0.326: att ersätta ett delat manus med en backupfil, eller med en kaampi Codex-version över det öppna manuset, ställer nu en fråga som namnger läsarna (kaampi Explore/Comic) och säger att den återställda versionen skickas till dem; Avbryt ändrar ingenting; ett privat manus får samma fråga som förut. Codex-vägen är läst men inte körd mot en riktig Core.

**Fynd, ej åtgärdat – oläsliga manus är osynliga:** Ett lagrat manus som inte klarar schemat (skrivet av en nyare version, eller skadat) utelämnas ur hyllan utan något tecken; `get()` kastar `SchemaValidationError` med id; raden raderas eller skrivs aldrig om (provat). Det är icke-destruktivt men inte synligt. Roadmapens krav "synlig recovery för inkompatibla poster" saknas alltså för manus. Förslag (ej påbörjat, kräver godkänd avgränsning): hyllan visar en lugn rad "N manus kunde inte läsas" med en åtgärd som sparar den råa raden som en fil (rescue) utan att ändra något lagrat. Serier har samma mönster (`SeriesSchemaValidationError`) och är inte undersökta.

**Inventerat sedan förra uppdateringen:** Core privata ögonblicksbilder (`CoreSyncOutbox`): nycklad på manus-id, nyare spar ersätter det köade, lagrar en kopia av Book (ögonblicksbild i tid, inte en spegel), bara aktiv med automatisk kontrollpunkt påslagen, av som standard på ny installation. Illustrationsstilar: `Book.illustration_style` är en stil-id-sträng, stilarna ligger i egen store; beteende vid saknad egen stil efter återställning **ej verifierat**.

**Genomfört 2026-12-09 (1.0.327):** synlig återhämtning för oläsliga manus (hyllnotis + rå export, inget raderas eller repareras). Automatisk reparation är inte gjord och kräver eget beslut.

**Kontroller 2026-12-09 (endast prov, ingen appkod ändrad):**
- **Äldre backupformat:** format 0 har aldrig funnits; äldsta formatet är 1 (v1.0.0). Backuper genererade av riktiga äldre utgåvor (v1.0.0, v1.0.29, v1.0.100: format 1; v1.0.200, v1.0.278, v1.0.279: format 2) återställs, behåller prosan och rundar genom lagringen, och nyare fält får standardvärden. Saknat `format` tolkas som nuvarande, `format > 2` avvisas. Fixturerna ligger i `tests/fixtures/backups/`.
- **Egen illustrationsstil efter återställning:** `Book.illustration_style` är själva promptstexten (inte ett id), så texten överlever. Stilens namn, taggar och exempelbild ligger bara i biblioteket och ingår inte i backupen, så på en annan installation visas texten som "egen stil" utan det namngivna biblioteksvalet. Fynd, ej åtgärdat.
- **Serier som oläsliga poster:** en serie som inte klarar schemat utelämnas ur listan utan tecken, `get()` kastar `SeriesSchemaValidationError`, raden rörs aldrig, och manus som hör till serien öppnas som vanligt. Samma osynlighet som för manus tidigare. **Åtgärdat i 1.0.328** (hyllnotis + rå export, som för manus).

**WCG-02 (byt Core-adress med väntande arbete), prov skrivet 2026-12-09 – `tests/persistence/core-server-switch.test.ts`:** provet kör de riktiga köerna, den riktiga körtidskopplingen och den riktiga transporten med en låtsas-`invoke` som noterar vilken adress varje anrop gick till. **Writes nuläge uppfyller inte WCG-02.** Adressen läses av `getCoreUrl()` vid sändtillfället och sparas inte med den köade ändringen (kövärdena har bara `bookId/readers/pending/token` respektive `id/token/scope/kind/book`). Därför:
- en väntande publicering, ett väntande återkallande och en väntande privat backup går till **den adress som är satt när de skickas**, inte den de godkändes för;
- byts adressen mitt i en aktiv sändning delas samma flush upp: första anropet går till gamla, nästa till nya instansen;
- Cores rättigheter (`reconcile`) adopteras utan att Write vet vilken instans de kommer från.
Fem prov beskriver nuläget; fem `it.fails`-prov uttrycker WCG-02-förväntan och vänder (vitest rapporterar då fel) när en köad ändring bär med sig sin Core. Att fixa det kräver ett val av identitet för en Core-instans (Codex-kontrakt), som saknas. Frågan till Codex: *"Vilken stabil identitet har en Codex-instans (installations-id, serverns publika nyckel eller annat) som Write kan spara med varje väntande ändring och jämföra vid sändning och vid läsning av rättigheter? Vad ska Write göra när identiteten inte stämmer: pausa, fråga eller kasta ändringen?"*

**Svar och beslut 2026-12-09:** pausa ändringen och behåll den i boken; författaren kan fortsätta skriva; text "Överföringen av {titel} är pausad. Återanslut till den Codex där du godkände överföringen."; en väntande ändring tas bara bort om författaren avbryter den (även äldre poster utan identitet). Codex bekräftar att v2 bara har Write-installationens `installationId` och saknar ett verifierbart ID för Codex-instansen; förslag: fingeravtryck av en beständig publik servernyckel sparad vid parkoppling, med bevis på innehav av privata nyckeln före nyckelutlämning, rättighetsläsning eller dataöverföring (ett tillägg i Codex). Etappbeskrivning: [docs/etapp-pausa-vid-ny-codex.md](docs/etapp-pausa-vid-ny-codex.md), **godkänd från Codex-sidan för Write 2.0** med verifierbar serveridentitet som leveranskrav. Köerna, pausläget, förhandsvisningen och proven är byggda lokalt i `kaampi/write2` (gren `feat/pause-on-core-identity`, ej pushad). Rust-bryggans serveridentitet (pinnad TLS 1.3, `src-tauri/core-identity`) och det gemensamma A/B-provet mot riktiga Codex Dev (PR #40, `a4b3762`) är körda på Linux med positivt utfall (B fick noll HTTP-anrop): `write2` gren `feat/pinned-codex-identity`, commit `b859865`, senare `f5fbb0a` (pushad, ingen PR; Codex godkände serverbytet 2026-12-09 och bekräftade att en overifierbar Codex, även v1/http på välkänd adress, aldrig får nyckel eller data). Codex körde A/B-provet på Windows 2026-12-10 (4/4); v2-väg för publicering saknas (v1 ger 401 med installationsnyckeln) och köposterna behålls tills den levererats (se avsnitt 14). **2026-12-11 (senare):** mina grenar är sammanslagna ovanpå `write2` `main` (Write Dev-profil + destinationsbundna köer) i `integrate/write-dev-v2`, commit `d157662` (pushad, ingen PR; ersätter de tre äldre grenarna); se docs/etapp-pausa-vid-ny-codex.md avsnitt 16. PR #1 och #3 återstår att ombasera. **2026-12-11:** manusintegrationen över Codex v2 (PR #41, `0e7eded`) är byggd i `write2` på grenen `feat/v2-manuscripts` (commit `ef6191c`, pushad, ingen PR) och verifierad mot riktiga Codex Dev A/B på Linux, inklusive A:s kvittens och läsning tillbaka (se avsnitt 15). Kvar före leverans: nyckelringsprov i vanlig Windows-session efter omstart, egna ködatabaser i Write 2.0 (namn ej beslutade), bekräftad lyckad publicering hos A (kräver Codex v2-väg för publicering), och ombyggnad av den bokfria Codex-dialogen (se avsnitt 13).

**Återstår inom W-004:** återställning på annan installation mot en faktisk Core (kräver er Codex-installation), köernas Core-identitet (WCG-02: prov skrivet, nuläget uppfyller det inte, fix kräver ett Codex-kontrakt för identitet), och beslut om illustrationsstilens namn/taggar/exempelbild (ingår inte i backupen; texten överlever).

## W-001 – ursprunglig inventering (historik)

GitHub-bas: main, commit 1952ac5b29c1939940a60213eb03172c8f316dc0, package.json 1.0.322 (release 25 november). Repositoryträdet har 109 test-/spec-filer under tests och e2e; ändringsloggen dokumenterar 25 E2E-prov. Senaste desktop-build för bascommit rapporterades success (Actions 45702398508). Det är inte en ny testkörning.

- [x] Identifiera GitHub-bas och version.
- [x] Inventera roadmap, ändringslogg, kända öppna uppgifter och centrala kodområden.
- [x] Dokumentera utvecklingsplan, arbetskö och AI-strategi för PR-granskning.
- [ ] Kontrollera lokal Git-branch, HEAD och arbetskatalog (inklusive otrackade filer).
- [ ] Kontrollera faktiskt installerad Tauri-version.
- [ ] Fastställ status för Harper och privata entitetsanteckningar i lokal kod och installerad app.
- [ ] Kör relevanta tester efter fastställd bas; notera resultat.
- [ ] Godkänn vilken kodbas som används vidare.

Ingen lokal Windows-miljö är åtkomlig i denna inventering. Harper och privata entitetsanteckningar har inga tydliga namngivna filer i GitHub-trädet; Harper saknas i granskade package.json-beroenden. Detta bevisar inte att lokala eller annorlunda namngivna implementationer saknas. Inga lokala ändringar får skrivas över för att förenkla jämförelsen.

Lokal kontroll (skrivskyddad, i rätt Git-repository): git status --short --branch, git rev-parse HEAD, git branch --show-current, git diff --stat, git diff --cached --stat, git ls-files --others --exclude-standard. Kontrollera installerad version i appen/Windows. Dela inte manuskript, nycklar eller hemliga inställningar.

## Acceptansgränser för nästa uppgifter

W-002: verifiera Linux-felet i [#28](https://github.com/kaampi/Write/issues/28) och befintlig [PR #29](https://github.com/kaampi/Write/pull/29) mot fastställd bas. PR rapporterar tester, inte oberoende verifiering. Undvik versionskollision med befintlig 1.0.322. Testa navigering på berörd WebKitGTK och regression på övriga stödda plattformar.

W-003: verifiera befintliga funktioner före ny kod. Privata anteckningar ska förbli utanför AI-kontext och automatisk delning; sparning, redigering och återläsning testas. Harper ska ge konkret författarnytta utan generativ AI där möjligt.

W-004: backupmatris, äldre format, serieberoenden och återställning på annan installation. Manuskriptbackup format 2 omfattar Book men inte automatiskt separat Series. Synlig recovery för inkompatibla poster; ingen destruktiv migration. Verifiera vad befintligt system redan klarar innan ny lösning.

W-005: kontrollera RC2 när tillgänglig. För A krävs korrekt mottagare, bevarade identiteter, atomisk import/kvitto, skydd mot dubbletter, återställning även efter äldre backup, exakt urval och AI-skydd. Genomför ett representativt författarflöde utan AI. Inget gemensamt projektkrav.

W-006: se AI-strategin; inga externa AI-anrop aktiveras genom detta dokument.

## Underhåll

Tidigare roadmap innehåller statusavvikelser (bl.a. #26, #32, #52, #55); använd aktuell kod och senare avsnitt före ny implementation. Äldre öppna Codex-PR:er inventeras skrivskyddat innan eventuella beslut; ingen automatisk merge eller branchradering. Nya idéer förs till befintlig idébank och ändrar inte denna kö utan beslut.
