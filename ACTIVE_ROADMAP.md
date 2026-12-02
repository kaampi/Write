# kaampi Write – aktiv roadmap

Datum: 2026-12-02. Stabiliseringskandidaten 1.0.323 är sammanfogad; publiceringsbygge och lokal uppdatering återstår. Övriga implementationer kräver respektive avgränsning och beslut.

Se [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), [AI_STRATEGY.md](AI_STRATEGY.md) och [roadmap-ideas.md](roadmap-ideas.md).

| ID | Prioritet | Uppgift | Status |
|---|---|---|---|
| W-001 | P1 | Fastställ utvecklingsbasen och dokumentera riktning | Ny gemensam main-bas etablerad; slutlig release och lokal installation återstår |
| W-002 | P1 | Stabilitet: Linux #28 och PR #29 | Fix integrerad; Linux CI godkänd, CachyOS hos rapportören ej omtestad |
| W-003 | P1/P2 | Harper och privata entitetsanteckningar | Integrerat och testat; Harper har tillfällig ankarsäkerhetsbegränsning |
| W-004 | P1 | Data Protection Foundation | Planerad; separat avgränsning och samordning |
| W-005 | P3 | RC2, integrationsgrund och Creative Exchange A | Inväntar gemensamt godkännande av etapper 0–2/A |
| W-006 | Strategisk | AI Freedom, Transparency & Reference Implementation | ENABLE; separat 2.0-kandidat, inte aktiv implementation |

P0: kritisk dataförlust/obrukbart verk. P1: stabilitet och regressioner. P2: direkt författarnytta. P3: godkänd integration. P4: större förbättringar. P5: framtida idéer. Kritiska fel kan omprioritera kön genom uttryckligt beslut.

## Stabilisering 1.0.323 – resultat 2026-12-02

- Write PR #32 sammanfogad till main (`1c6ef5b`). Codex PR #2 sammanfogad (`36022c9`); Write använder exakt verifierad Codex-revision `160ebbd`.
- Den gamla lokala arbetskatalogen har bevarats med backup; ny arbetskatalog etablerad från GitHub-bas. Slutlig installerad 1.0.323 är ännu inte verifierad.
- Lokala Windows-tester: samtliga fem regressionstestkommandon och tio manuella desktopkontroller rapporterade godkända. npm audit rapporterade noll kända fynd för Write och Codex, även inklusive utvecklingsberoenden.
- Linux CI [46949789259](https://github.com/kaampi/Write/actions/runs/46949789259): 1379 enhetstester godkända, AppImage byggd, 15 ytskiften i WebKitGTK utan anrop till View Transitions och godkänt starttest av extraherat AppImage. Detta är inte ett omtest på rapportörens CachyOS eller navigering i själva paketerade Tauri-fönstret.
- Harper: automatisk ersättning är tills vidare spärrad i dokument med placeholders/Darlings; diagnostik kvarstår. Fullständig atomisk metadata/undo-verifiering återstår. Privat anteckningsfunktion testad; skydd vid avslut och alla framtida AI-vägar får fortsatt granskas.
- Publiceringsbygget för 1.0.323 och installation av slutpaketet återstår. W-004 är nästa planerade område efter avslutad stabilisering; ingen ny implementation godkänns här.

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
