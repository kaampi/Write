# Etappbeskrivning (utkast): beständigt kort-ID

**Status: GODKÄND av produktägaren 2026-12-15 (beslut 1–5, avsnitt 10). Förutsättningsproven är körda (avsnitt 9b); inget är byggt.** Skriven 2026-12-15 på produktägarens begäran. Enligt [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) byggs ingen ny etapp utan godkänd beskrivning. Etappen hör till Write 2.0 (`kaampi/write2`), inte den utgivna Write 1.x.

Märkning: **[Beslutat]** av produktägaren, **[Observerat i kod]** läst i Write 1.0.329 (`write2` har samma lagringskod, men jag har inte kört något av det här mot `write2`), **[Verifierat med prov]** prov körda, **[Föreslaget]** ej beslutat, **[Ej provat]**.

Underlag: [etapp-fordjupningssidor-och-lasta-fakta.md](etapp-fordjupningssidor-och-lasta-fakta.md) avsnitt 5 (där det beständiga kort-ID:t beslutades som egen föregående etapp), [write-2-0-scope.md](write-2-0-scope.md) punkt 5 och [etapp-koppla-karaktar-fran-codex.md](etapp-koppla-karaktar-fran-codex.md).

## 1. Mål

- Ett kort (en person, en plats, en händelse, en sak) har en **identitet som aldrig ändras och inte hänger på namnet**.
- Två olika personer med samma eller liknande namn kan inte längre blandas ihop av misstag.
- Senare etapper (fördjupningssidor, länkar, källankare, Codex-koppling) kan peka på ett kort utan att peka på ett namn.
- **Inget som finns idag ändras eller förloras.** Böcker, säkerhetskopior, serieimport och export till andra appar fungerar som förut.

## 2. Utanför etappen

- Sidor, länkar, ankare och låsta fakta med källa (nästa etapp).
- Codex-identitet. Kort-ID:t är **lokalt** och är aldrig en Codex-identitet (`codex_links` blir en egen kopplingstabell senare).
- Att ändra hur serier och andra appar identifierar kort (avsnitt 7), utöver att inte bryta dem.
- Att ändra någon lagrad prosa (`chapter.prose`). Etappen rör aldrig manustext.

## 3. Nuläget

**[Observerat i kod]**

- Det finns **ingen kortpost**. Ett kort är de uppgifter (`facts`) som delar samma `entity_ref`, plus sidotabeller som pekar på samma nyckel: `profiles`, `event_profiles`, `media`, `entity_private_notes`, `entity_kinds`, `entity_tracking` (alias och uteslutningar) och `hidden_entities`. Dessutom `claimed_by_ref` på uppgifter (vem som påstår något).
- `entity_ref` är `slugify(namn)` vid skapandet (`ids.ts`, `entityRefFromLabel`): gemener, diakritiska tecken borttagna, allt som inte är a–z eller 0–9 blir bindestreck, tomt namn blir `unnamed`. Omdöpning (`renameEntity`) ändrar `entity_label` men inte nyckeln.
- Nyckeln härleds på nytt ur namnet på flera ställen: faktaextraktionen (`extractFacts.ts`), nytt kort från Bible-panelen, serieflödet (`SeriesStore.tsx`) och aliasregistreringen.
- Cirka 290 förekomster av `entity_ref` i `src`. Mest i `BiblePanel.tsx`, `mergeEntities.ts`, `eventProfile.ts`, `bibleGroups.ts`, `deleteEntity.ts`, `characterProfile.ts`, `entityTracking.ts` och `SeriesStore.tsx`.
- Nyckeln används också utåt: `manuscriptAppExport.ts` exporterar `entity_ref` till andra appar, `sandboxExport.ts` bygger kort-ID som `sb-<bokId>-<entity_ref>`, och serieimporten (`seriesImport.ts`) lägger in föregående boks uppgifter under **samma `entity_ref`**. Att två böcker i en serie får samma nyckel för "Emma Vale" är alltså **avsiktligt och används**.

**Följder av det** (skrivet i fördjupningsdokumentet, här med kodgrund):

1. Två kort med samma namn är samma kort. `Åsa` och `Asa` ger båda `asa`.
2. Ett nytt kort med ett gammalt namn kan, efter en omdöpning, hamna på det gamla kortets nyckel.
3. Nyckeln är ingen stabil identitet mellan böcker eller mot något annat än den bokens eget namnval.

**[Ej provat]** Hur ofta detta händer i riktiga böcker. Jag har ingen mätning av kollisioner i verkliga manus.

## 4. Förslag

Två vägar beskrevs; produktägaren valde väg A (avsnitt 10).

### Väg A (**[Beslutat]** 2026-12-15): kortregister, `entity_ref` behålls oförändrad

- Ny valfri lista i boken: `cards: [{ card_id, entity_ref, label, legacy_refs[] }]`.
  - `card_id`: UUID, skapas en gång, ändras aldrig, återanvänds aldrig.
  - `entity_ref`: bokens nuvarande nyckel för kortet. **Behåller sitt värde**, och alla befintliga tabeller fortsätter peka på den.
  - `legacy_refs`: nycklar som kortet tidigare haft eller tagit över (efter sammanslagning, avsnitt 6).
- Nytt material (sidor, länkar, ankare, `codex_links`) pekar på **`card_id`**, aldrig på `entity_ref`.
- Skapande av kort: registret ger **unik** `entity_ref`. Om `slugify(namn)` redan tillhör ett *annat* kort får det nya kortet en unik nyckel (`asa-2`), och författaren får veta att det finns ett kort med liknande namn.
- Faktaextraktion och Bible-panelen **slår upp kortet via registret** (namn, alias, äldre nycklar) i stället för att härleda nyckeln ur namnet. Ett nytt kort med ett gammalt namn efter omdöpning blir inte längre det gamla kortet utan att författaren väljer det.
- **Fördel:** inget befintligt data skrivs om, och export, serieimport och sandbox-ID:n fungerar oförändrat. **Nackdel:** två identiteter lever sida vid sida (`entity_ref` för det som finns, `card_id` för det nya). Det måste stå tydligt i koden vem som får använda vilken.

### Väg B (vald bort): byt nyckeln överallt

- Alla tabeller (cirka tio) och alla uppgifter skrivs om så att `entity_ref` blir `card_id`.
- **Fördel:** en enda identitet. **Nackdel:** en stor migrering av varje bok, serieimport och export mot andra appar måste skrivas om, och en felaktig migrering kan skada riktiga böcker. Valdes bort.

## 5. Migrering av befintliga böcker

**[Föreslaget]** (väg A)

- Vid öppning av en bok utan `cards` skapas ett register ur befintliga `entity_ref`-värden. Det är en ren tilläggning: inga uppgifter och inga sidotabeller ändras.
- **Redan sammanförda personer.** Om uppgifter under samma `entity_ref` bär olika `entity_label` (det går att upptäcka eftersom varje uppgift bär sin etikett) kan det vara två personer. Migreringen **gissar inte**: kortet markeras "Kan vara två kort", och författaren väljer vilka uppgifter som hör till vilket kort, eller behåller dem ihop. Tills dess förblir allt som det var. **[Ej provat]** att sådana fall faktiskt förekommer.
- Etiketter som skiljer sig bara i skiftläge eller diakritiska tecken (`Åsa`/`Asa`) räknas som samma kort tills författaren säger annat.
- Misslyckas migreringen för en bok ändras ingenting, boken öppnas som förut och en synlig notis säger det. Ett skadat register får aldrig radera eller dölja en bok (samma princip som oläsliga manus i W-004).

## 6. Omdöpning, sammanslagning och radering

**[Föreslaget]**

- **Omdöpning** ändrar `label`, inte `card_id` eller `entity_ref`. Det gamla namnet läggs som alias så att extraktionen känner igen det.
- **Sammanslagning** (`mergeEntities`) behåller det överlevande kortets `card_id`. Det borttagna kortets `card_id` sparas på det överlevande som en **omdirigering**, så att länkar och sidor som pekade på det följer med (fördjupningsdokumentet: sidor och ankare flyttas till det överlevande kortet). Dess `entity_ref` läggs i `legacy_refs`.
- **Radering** (`deleteEntity`) tar bort kortposten men aldrig ett länkat material: en sida får bli en sida utan kort (samma regel som i fördjupningsdokumentet).
- Ett kort-ID som en gång funnits återanvänds aldrig.
- **Ångra sammanslagning [Beslutat som mål, begränsad form föreslagen].** `applyMerge` är en ren funktion (bok in, bok ut) som ändrar åtta tabeller (`facts`, `profiles`, `media`, `event_profiles`, `hidden_entities`, `entity_kinds`, `entity_tracking`, `entity_private_notes`) och aldrig raderar något **[Observerat i kod]**. Därför går det att ångra, men inte helt enkelt om författaren hunnit ändra mer. Förslag: vid sammanslagningen sparas en **ångerpost** (bara de berörda raderna: de flyttade uppgifternas ursprungliga `entity_ref`, `entity_label` och `superseded_by`, samt de förlorande korten och sidotabellernas rader för dem) tillsammans med en fingeravtryckssumma av de berörda raderna efter sammanslagningen. **Ångra är tillgängligt så länge de raderna är oförändrade**; har författaren ändrat dem sedan dess (en ny uppgift på det sammanslagna kortet, redigerad profil) erbjuds i stället "Dela upp kort" som inte är byggd i den här etappen, och dialogen säger det. Prosa påverkas aldrig. Arbetet är medelstort (avsnitt 9 har prov) och byggs som **sista steget i etappen**, så att det kan lyftas ut utan att resten blockeras. **[Ej provat]**.

## 7. Serier och andra appar

**Se avsnitt 9b (P5, P6): serieimporten måste slå upp mot registret.**

**[Observerat i kod]** och **[Föreslaget]**

- `entity_ref` i export (`manuscriptAppExport.ts`) och i serieimport är **kontrakt mot andra appar och mellan böcker**. De fortsätter använda `entity_ref` oförändrat. Det är skälet till väg A.
- `card_id` exporteras inte i den här etappen. Om en annan app senare behöver en stabil identitet är det ett eget beslut med den appen.
- **[Ej provat]** Hur serieböckers kort ska hållas ihop när ett kort får en annan nyckel än det har i föregående bok (till exempel `asa-2`). Serieimporten lägger in under föregående boks nyckel, så ett kort i serien kan fortsatt matcha på nyckeln. Detta behöver ett prov innan bygget.

## 8. Lagring och kompatibilitet

- `cards` är ett nytt valfritt fält på bokraden. Gamla böcker utan fältet öppnas oförändrade.
- **[Verifierat med prov]** (se [kompatibilitetsprov/README.md](kompatibilitetsprov/README.md)): en äldre Write som öppnar och sparar en bok tar bort okända fält tyst. En Write 1.x som öppnade en bok från Write 2.0 skulle alltså tappa `cards` och, efter en ny extraktion, kunna dela samma nyckel för två personer.
- Skyddet är det som redan beslutats: **Write 2.0 har egen appidentitet och egen databas** (`kaampi-write`, Dev: `kaampi-write-dev`), så 1.x öppnar aldrig en 2.0-bok. Böcker flyttas uttryckligen via backup/import.
- **Backupformat.** Säkerhetskopior med `cards` ska inte kunna läsas tyst som äldre format av en äldre app. Den höjning av backupformatet som fördjupningsetappen planerar (format 3) måste därför införas **i den här etappen** om registret ska med i backupen. **[Beslutat, överlåtet till mig 2026-12-15]** Den här etappen tar **format 3**; sidor och ankare får **format 4** i sin etapp. Skäl: varje tillägg som en äldre app skulle tappa tyst kräver sin egen spärr, och två etapper som levereras var för sig ska inte tvingas levereras ihop. Det kostar ett format till men ingen extra migrering, eftersom äldre appar redan avvisar nyare format (`newer-format`).
- Importen av en äldre backup (format 1–2, utan `cards`) bygger registret enligt avsnitt 5.
- Databasversionen (IndexedDB) behöver inte höjas av den här etappen, eftersom `cards` bor i bokraden. Fördjupningsetappen höjer den.

## 9. Förstaprov (acceptans) före bygget och efter

**[Föreslaget]**

Före (förutsättningsprov med dokumenterat utfall, som fördjupningsdokumentet kräver):
1. Två kort med samma namn (`Åsa`, `Asa`).
2. Ett omdöpt kort och sedan ett nytt kort med det gamla namnet.
   (Provens utfall tas med i W-004:s namnkollisionsgenomgång, beslut 5.)
3. Sammanslagning av två kort och vad som händer med profil, bilder, alias, dolda kort och `claimed_by_ref`.
4. Serieimport där namnet redan finns, och där nyckeln skiljer sig.

Efter bygget:
- En gammal bok (till exempel de som finns i `tests/fixtures/backups/`) öppnas, migreras och exporteras med **identiska** uppgifter, profiler, bilder och export till andra appar. Jämförelse fält för fält.
- Rundtur backup → återställning bevarar `card_id`.
- Sammanslagning följd av ångra ger en bok med identiska uppgifter, profiler, bilder och alias som före sammanslagningen; ångra erbjuds inte när de berörda raderna ändrats.
- Två personer med liknande namn förblir två kort i extraktion, sammanslagning och serieflöde.
- Ett skadat register stoppar inte boken, och `chapter.prose` är byte för byte oförändrad.
- Offline-omstart.

## 9b. Utfall av förutsättningsproven (2026-12-15)

**[Verifierat med prov]** `docs/kompatibilitetsprov/card-identity.probe.ts`, syntetisk data, kört mot Write 1.0.329-koden **och** mot `write2` (`integrate/write-dev-v2`, 7 av 7 prov, identiskt utfall). Provet är en engångskörning (kopieras till `tests/`, inte en del av ordinarie testkörning).

| Prov | Vad som hände i nuläget | Följd för etappen |
|---|---|---|
| P1: `Åsa` finns, extraktionen hittar `Asa` | Båda hamnar på kortet `asa`. Extraktionens "smith" visas som **konflikt** mot Åsas "baker", och "green" läggs som förslag på **Åsas kort**. | Författaren ser en konflikt, inte en ny person. Kollisionsregeln (unik nyckel + upplysning, beslut 3) löser det, men extraktionen måste slå upp via registret och inte via namnets nyckel. |
| P2: `Anna` döps om till `Annika`, extraktionen hittar en ny `Anna` | Den nya "Anna" hamnar på **Annikas kort** (`anna`), samma konfliktbild. | Samma slutsats. Registret måste komma ihåg att `anna` hör till Annika, och en ny Anna är en fråga till författaren ("samma kort som Annika, eller ny person?"). |
| P3: sammanslagning `kael` + `captain-kael` | Uppgifter, alias (`K`, `Cap`, `Captain Kael`), dolt-flagga och händelsens deltagare (dubbletter tas bort) följer med korrekt. **`claimed_by_ref` följs inte med:** den pekar kvar på `captain-kael`, ett kort som inte längre finns. | **Ny brist i nuläget.** Sammanslagningen måste flytta `claimed_by_ref` till det överlevande kortet (och `claimed_by_label` får ligga kvar som läsbar text). Läggs till som del av etappen. |
| P3b: återställning av före-raderna | Uppgifternas id bevaras och antalet är detsamma, så en ångerpost med de berörda uppgifterna går att återställa exakt. Aliasen som sammanslagningen lade till måste tas bort vid ångra. | Stöder ångra-förslaget (avsnitt 6). Ångerposten måste också innehålla före-raderna för alias, profil, bilder, dolt-flagga, kind, händelsedeltagare och privata anteckningar, och `claimed_by_ref`. |
| P4: radering av `captain-kael` | Kortets uppgifter, profil, bilder och alias tas bort (avsiktligt, på författarens uppmaning). Händelsens deltagare rensas. **`claimed_by_ref` på andras uppgifter blir hängande** (pekar på ett borttaget kort). | Samma brist som P3: radering ska hantera `claimed_by_ref` (rensa eller visa som "okänt kort"). **Rättelse till avsnitt 6:** `deleteEntity` raderar uppgifterna, så "inget raderas" gäller sammanslagning, inte radering. Radering följer redan en uttrycklig bekräftelse. |
| P5: serieimport av föregående boks `Åsa` mot en annan person `Asa` i nya boken | Importens utkast läggs på `asa`, alltså på **den andra personens kort**: en konflikt och ett förslag ("blue") dyker upp på fel person. | Importen ska inte lägga uppgifter under föregående boks nyckel utan att först fråga registret. |
| P6: samma person, nya boken har kortet under `asa-2` (väg A) | Importen skapar ett **andra kort** `asa|Asa` bredvid `asa-2|Asa`: två kort för samma person. | **Viktigast.** Utan en uppslagning via registret ger väg A dubbletter vid serieimport. Importen måste matcha på namn, alias och äldre nycklar mot registret (`label`, alias, `legacy_refs`) och visa "Åsa finns redan som kort i den här boken. Samma person?" innan något läggs in. Detta svarar på det öppna serieförslaget (avsnitt 7). |

**Sammanfattning av vad proven ändrade i planen**
1. Registret får inte bara skapas vid skapande utan måste **slås upp av extraktionen, Bible-panelen och serieimporten** (P1, P2, P5, P6). Det är den största delen av bygget.
2. `applyMerge` och `deleteEntity` måste även hantera `claimed_by_ref` (P3, P4). En rättelse som behövs oavsett kort-ID.
3. Ångra sammanslagning går att bygga som beskrivet (P3b), men ångerposten blir större än först tänkt.
4. Kollisionsregeln räcker inte ensam: för P2 och P6 måste författaren få frågan "samma kort eller ny person?" i stället för att systemet väljer.

**Ej provat**
- Att kollisioner av det här slaget förekommer i riktiga böcker.
- Hur användargränssnittet ska formuleras och placeras.
- Serieböcker där **föregående** bok redan har ett suffixnamn (`asa-2`).

## 10. Beslut

**Beslutade av produktägaren 2026-12-15**

1. **Väg A** (kortregister, `entity_ref` oförändrad).
2. **Backupformat:** överlåtet till mig, vald så att det blir smidigast: format 3 i den här etappen, format 4 för sidor (avsnitt 8).
3. **Namnkollision:** unik nyckel (`asa-2`) med tydlig information till författaren, och möjlighet att slå samman korten.
4. **Ångra sammanslagning:** ja, om det inte är krångligt. Bedömning: **medelstort, ej trivialt** (avsnitt 6). Byggs i begränsad form som sista steg; kan lyftas ut utan att blockera resten. Säg till om du hellre vill vänta med det.
5. **Samordning med W-004:** överlåtet till mig. Förslag: namnkollisionsgenomgången i W-004 görs **som del av förutsättningsproven** (avsnitt 9) i den här etappen, inte som ett eget arbete före den. Skäl: provets utfall är det som avgör hur migreringen och kollisionsregeln ska se ut, och W-004:s skyddsregler gäller redan här (inget raderas, skadat register stoppar aldrig en bok, `chapter.prose` rörs aldrig).

**Kvar [Öppet]**
- Serieböcker: hur korten hålls ihop när ett kort får annan nyckel än i föregående bok. Provet (P6, avsnitt 9b) visar att importen måste matcha mot registret och fråga författaren; utformningen är inte beslutad.

## 11. Begränsningar

- Skriven ur koden i Write 1.0.329 och dokumenten. Jag har **inte** läst `write2` fil för fil och inte kört något av förslaget.
- Antalet berörda tabeller och ställen (cirka tio tabeller, cirka 290 förekomster) är räknat med sökning, inte granskat ett och ett. Det kan finnas fler ställen som härleder nyckeln ur namnet.
- Ingen mätning av hur ofta kollisioner eller redan sammanförda personer förekommer i riktiga böcker.
- Etappen är inte godkänd. Ingen kod är påbörjad.
