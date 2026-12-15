# Write 2.0: scope (utkast)

**Status: UTKAST.** Skrivet 2026-12-09 på produktägarens begäran som samlad bild av vad som ska in i Write 2.0 (repot `kaampi/write2`, import av Write v1.0.323). Dokumentet beslutar inget nytt. Det samlar beslut och förslag som redan finns, och märker vilket som är vilket. Planen i [ACTIVE_ROADMAP.md](../ACTIVE_ROADMAP.md) och [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) gäller: W-004 först, ingen ny etapp utan godkänd beskrivning, ett större arbete i taget.

Statusmärken: **[Beslutat]** av produktägaren, **[Följer av]** nödvändigt för att ett beslutat ska fungera, **[Öppet]** ej beslutat.

**Beslut 2026-12-09:** första lanseringen fokuserar på Write 2.0 och Codex 2.0. W-004 prioriteras. W-005 A (Explore → Write-import) flyttas till Explore 2.0 och ingår inte här.

## 1. Principer

- **Write 1.x rörs så lite som möjligt.** Inget namnbyte, inga migreringar och ingen databashöjning där **[Beslutat]**.
- Write 2.0 har egen identitet och egen databas, så att den inte delar profil med utgivna Write **[Följer av]** (se avsnitt 3, punkt 4).
- Böcker flyttas från Write 1.x till 2.0 uttryckligen (backup/import), inte genom delad profil **[Följer av]**.
- Allt är lokalt först. Ingen moln-AI.

## 2. Beslutat

| # | Del | Underlag |
|---|---|---|
| 1 | **Namnbyte** till kaampi Write (alternativt Write): egen identifierare, databas, lagringsnycklar, deep-link-schema och installationsfilnamn. Lanseras med 2.0. | ACTIVE_ROADMAP punkt 5 |
| 2 | **Världslore som del av Codex, med Write som editor.** Världsfakta ägs av Codex och kan finnas före någon bok. Boken länkar till en bestämd revision och har en läsbar offlinekopia. Att ändra, kopiera eller radera boken lämnar världens uppgift intakt. Källstycket kan förbli privat. Kräver ett eget Codex-kontrakt som inte finns än. | [etapp-fordjupningssidor-och-lasta-fakta.md](etapp-fordjupningssidor-och-lasta-fakta.md) avsnitt 2b och 10 |
| 3 | **Fördjupningssidor och bokens egna fakta med källa.** Höjd IndexedDB-version, gemensam databas, backupformat 3, källcitat upp till 500 tecken, ankarregler. Byggs i Write 2.0, inte 1.x. Efter W-004. | samma dokument, avsnitt 5–7 och 12 |

## 3. Följer av de beslutade

| # | Del | Status |
|---|---|---|
| 4 | **Egen appidentitet och databas** (Write Dev-profilen). `write2` har idag samma databasnamn (`storybook-ai`, version 3) och appidentitet (`se.ocedo.storybookai`) som Write 1.x, så databashöjningen i punkt 3 skulle annars drabba utgivna Write (tom bokhylla i äldre version, verifierat i profilprov). Namn, deep-link och vem som öppnar PR i `write2` är **[Öppet]**. | Behövs före punkt 3 |
| 5 | **Beständigt kort-ID.** Namnoavhängigt UUID, äldre `entity_ref` kvar som `legacy_refs`. Redan sammanförda personer kräver författarens val. Samordnas med W-004:s genomgång av namnkollisioner. Egen etapp med eget prov, **före** beständiga länkar. | **[Beslutat]** som princip. Etappbeskrivning (godkänd 2026-12-15): [etapp-bestandigt-kort-id.md](etapp-bestandigt-kort-id.md) |
| 6 | **Dialogen "säkerhetskopiera först"** före databashöjning, versionsanteckning om att äldre appar visar tom bokhylla, och en väg för att flytta böcker från 1.x till 2.0. Utformning saknas. | **[Följer av]** punkt 3 |
| 7 | **Karaktärskoppling mot Codex Världsdata.** Läsande etapp: delad karaktärsrevision som läsbar kopia i boken (`codex_links`). Det första konkreta steget mot punkt 2. Vilar på Codex PR #39 (öppen) och Codex v2 (`/v2/capabilities`, `/v2/write/shared-characters`). | Utkast: [etapp-koppla-karaktar-fran-codex.md](etapp-koppla-karaktar-fran-codex.md), **ej godkänd** |
| 8 | **Codex-kontrakt för världsfakta**: identitet, revision, återkallelse, radering, delning per mottagare. Finns inte. | **[Öppet]**, kräver Codex |

## 4. Gäller oavsett version: W-004 Data Protection Foundation

W-004 kommer först och påverkas inte av detta dokument.

- Synlig återhämtning för oläsbara manus (förslag, väntar på godkännande). Oläsbara rader raderas aldrig idag men syns inte.
- Köerna (`storybook-core-outbox`, `storybook-core-sharing`) saknar mottagar- och serveridentitet. Kräver ett Codex-kontrakt för identitet.
- Prov mot serverbyte (WCG-02) är skrivet (`tests/persistence/core-server-switch.test.ts`): nuläget uppfyller inte kravet, eftersom en köad ändring inte bär med sig vilken Core den hör till. Fix kräver ett Codex-kontrakt för Core-identitet.
- Kvar att verifiera: saknad egen illustrationsstil efter återställning, äldre backupformat än 1, serier som oläsbara poster, återställning mot en riktig Core.

## 5. Inte beslutat

| Del | Läge |
|---|---|
| Explore → Write-import av idékort (W-005 A) | **Flyttad till Explore 2.0 (beslut 2026-12-09).** Importbeslutet tas upp där. Ingår inte i första lanseringen. Fel för tomma kapitel ej åtgärdat. |
| Extern AI / molnläge (W-006) | Ej aktivt och ingår inte i första lanseringen. Codex har inte svarat på delad data till externa leverantörer. |
| AI-granskning mot låsta uppgifter ("uråldrig", behåll repliken vid avsiktlig lögn) | Senare etapp efter den lokala. Lagring av avfärdande öppen. |
| Delning av enskilda uppgifter via Codex | Senare, kräver kontrakt (punkt 8). |
| Språkpaket (idé #64), svensk ordlista för ovanliga ord | Idé, ej planerad. |
| Modellrekommendationer | Pausad. |
| Mallen "Världsbok" | Kan komma om den tillför något. |

## 6. Föreslagen ordning

**[Öppet]**, mitt förslag. Ett större arbete i taget:

1. **W-004** (pågår, oförändrad).
2. **Write Dev-identitet** (punkt 4): egen identifierare, databas, nycklar och profil. Första PR i `write2`.
3. **Namnbyte** (punkt 1). Kan göras tillsammans med 2 eftersom identiteten ändå sätts då.
4. **Kort-ID** (punkt 5).
5. **Karaktärskoppling mot Codex** (punkt 7), när Codex PR #39 är klar.
6. **Fördjupningssidor** (punkt 3) med databashöjning, backup-dialog och flyttväg (punkt 6).
7. **Världsfakta** (punkt 2 och 8), när Codex-kontraktet finns.

Jag har inte kontrollerat Codex-sidans tidsplan för v2. Ordningen mellan 5 och 6 kan behöva bytas om kort-ID-prov visar att kopplingen kan vänta.

## 7. Beslut som saknas

1. Namn och identifierare för Write 2.0 (visningsnamn, `identifier`, deep-link-schema, databasnamn, nyckelprefix, installationsfilnamn) och vem som öppnar PR i `write2`.
2. Placering av karaktärskopplingen (punkt 7) i planen och hur Codex v2 nås (port, parkoppling).
3. Hur böcker flyttas från 1.x till 2.0.
4. Backportpolicy: ska något från Write 1.0.324–327 föras över till `write2`? Grenen `feat/unreadable-manuscripts-recovery` (återhämtning av oläsliga manus, samma som 1.0.327) ligger lokal och pushas inte förrän detta är bestämt.
5. Ska `write2` få en `CLAUDE.md` med arbetsreglerna?

## 8. Begränsningar

- Första lanseringens exakta innehåll utöver Write 2.0 och Codex 2.0 är inte avgränsat här.
- Sammanställt ur våra egna dokument och samtal. `write2` är inte genomgången i detalj. Det jag vet om den är att den är en import av v1.0.323 med samma lagringsnamn.
- Beskrivningarna i punkt 3, 5 och 7 är utkast, inte godkända etapper.

## 9. Namn för Write 2.0 (beslutat 2026-12-09, Dev först)

**Beslut:** visningsnamnet är **kaampi Write** (kortform **Write**). Under förlansering heter bygget **kaampi Write Dev**. Bara "kaampi" används inte, eftersom det är familjens märke. Gamla backuper ska kunna läsas in antingen som backup direkt eller via Import.

| Vad | Dev (byggt) | Lansering (förslag, ej byggt) |
|---|---|---|
| Visningsnamn | kaampi Write Dev | kaampi Write |
| Identifierare | `se.ocedo.kaampiwrite.dev` | `se.ocedo.kaampiwrite` |
| Deep-link | `kaampiwritedev://` | `kaampiwrite://` |
| Nyckelring | tjänst `se.ocedo.kaampiwrite.dev.core`, poster `write-token`, `write-verified-codex` | `se.ocedo.kaampiwrite.core` |
| Bokdatabas | `kaampi-write-dev` | `kaampi-write` |
| Ködatabaser | `kaampi-write-dev-core-outbox`, `kaampi-write-dev-core-sharing` | `kaampi-write-core-…` |
| `localStorage`-prefix | `kaampi-write-dev.` | `kaampi-write.` |
| Cargo / npm | `kaampi-write-desktop` / `kaampi-write` | samma |
| Backupens `kind` | skriver `kaampi-write.manuscript`, läser även `storybook-ai.manuscript` | samma |
| `sourceApp` i exporten | `storybook-ai` (oförändrad: kontrakt mot andra appar) | byts när Codex, Explore och Comic accepterar det nya värdet |

**Byggt i `kaampi/write2`, gren `feat/write-dev-names`** (pushad 2026-12-09, ingen PR; bygger på `feat/pinned-codex-identity`): ett ställe (`src/profile.ts`) namnger böcker, köer och inställningar; resten av appen använder det. Dev delar därmed inga data, ingen nyckelring och ingen databas med Write 1.x, och en äldre Write kan aldrig öppna eller tömma en bunden kö. Ett prov säger att namnen i `index.html` och `profile.ts` är lika, att de inte är de gamla, och att backupar skrivs med nya `kind` men läses med båda. Äldre utgåvors backuper (v1.0.0 till v1.0.279) läses fortfarande (fixturerna provas).

**Kvar:** installationsfilernas namn och CI-arbetsflödena (artefaktnamn som `storybook-ai-windows-installer`, `StoryBook-AI-Setup.exe`) är inte ändrade; uppdateringskontrollen frågar fortfarande efter nyaste Write 1.x och bör inte erbjuda 1.x som uppdatering till Dev (öppet: var 2.0 publiceras); Codex-värdena `app: "storybook"` och `owner_app: "storybook"` är kontrakt mot Codex och ändras inte ensidigt; Windows- och macOS-installationen är inte provad med de nya namnen.
