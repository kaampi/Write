# Etappbeskrivning (utkast): koppla en karaktär från Codex Världsdata till en Write-bok

**Status: UTKAST, ej godkänd.** Skriven 2026-12-08 på produktägarens begäran, som underlag för beslut. Enligt [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) implementeras ingen ny Codex-etapp utan godkänd etappbeskrivning, och inget i denna beskrivning är påbörjat.

Gäller Write-sidan av Codex [PR #39](https://github.com/kaampi/Codex2/pull/39) ("Dela en vald karaktärsrevision med Write Dev") och Codex [integrationsunderlag](https://github.com/kaampi/Codex2/blob/foundation/write-character-sharing/docs/development/WRITE-2-INTEGRATION.md). Codex-sidan (dela och återkalla en revision, lista delade karaktärer) är enligt PR:en klar och testad där. Jag har läst PR:ens diff men inte kört Codex tester.

## 1. Mål

En författare kan i Write välja en karaktär som en Codex-ägare uttryckligen delat med just den här Write-installationen, få en bekräftad koppling och en läsbar kopia sparad i boken, spara boken och öppna den igen **utan Codex** och fortfarande se karaktären. Återkallar ägaren delningen slutar framtida hämtning, men kopian i boken finns kvar.

**Det här är en läsande etapp.** Write skickar inget till Codex. Alla anrop är `GET`. Det sänker risken avsevärt jämfört med flödet "Lägg till i Codex" (Write skriver till Codex), som är en separat, senare etapp.

## 2. Utanför etappen

- Att skapa eller uppdatera en Codex-karaktär från Write (`POST`/`PUT /v2/entities`), kön, återupptagning efter förlorat svar och revisionskonflikter.
- Bilder, porträtt och referenskort.
- Flera användare/LAN ("Eget bruk" först).
- Bokspecifika anpassningar (till exempel ålder 19 respektive 40 för samma delade revision). Författaren kan använda Writes befintliga karaktärskort för det, men etappen bygger ingen ärva/ersätta/utelämna-modell.
- Webbappen. Nyckeln ska ligga i systemets nyckellager, som bara skrivbordsappen har.
- Moln-AI (W-006) och Explore → Write-idéer (W-005 A). Ingen koppling.

## 3. Beslut som krävs innan något byggs

1. **Var hör etappen hemma i planen?** Utvecklingsplanen har etapp 2 (Integration Foundation: kontrakt, mottagaridentitet, behörighet, leverans för A) och B (Shared Creative Identity, "ENABLE efter utvärdering av A"). Karaktärskoppling liknar B, men roadmapen (W-005) väntar på godkännande av etapper 0–2/A. Produktägaren avgör placering och ordning mot W-004, som ligger först.
2. **Vilken kodbas är "Write Dev"?** Codex underlag talar om "det separata 2.0-repot" och en installerad Write Dev med isolerade inställningar, nycklar och böcker. Det här repot är kaampi Write (v1.0.326). Jag vet inte om ett separat 2.0-repo finns, eller om Write Dev ska vara en byggkanal härifrån. Det avgör var koden skrivs och hur den installeras.
3. **Hur nås Codex v2?** Write är idag fast kopplad till `http://127.0.0.1:43127` och Codex v1 (`/v1/…`) via Rust-bryggan (`src-tauri/src/core_bridge.rs`), med identitetskontroll `app == "storybook"`. Codex v2 har installationer med `app_type` `write`/`codex` och en egen nyckel. Samma tjänst och port, eller en annan? Hur parkopplas Write mot v2 (och används samma pairing-fil)?
4. **Var sparas kopplingen?** Se avsnitt 5. Jag rekommenderar i boken.

## 4. Funktion (författarens flöde)

1. **Anslut.** I Settings ansluter författaren till Codex v2 (parkoppling enligt beslut 3). Write läser `GET /v2/capabilities`, kontrollerar att `list:shared-characters` finns och visar sitt publika `installationId` så att ägaren kan ange det i Världsdata. Installationsnyckeln används aldrig som mottagar-ID.
2. **Ägaren delar** en bestämd revision av karaktären i Codex Världsdata (Codex-sidan, klar).
3. **Välj.** I boken öppnar författaren Story Bible → karaktärer → *Koppla till karaktär från Codex*. Write hämtar `GET /v2/write/shared-characters` och visar en lista `{titel, revision}`. Tomt urval ger ett lugnt "Inget har delats med den här installationen än". Samma namn räcker aldrig för att upprätta en koppling, bara ett val av en rad.
4. **Förhandsgranska och bekräfta.** Write läser `GET /v2/entities/{id}/revisions/{revision}` och visar vad som kommer in. Författaren väljer *Koppla till ny karaktär i boken* eller *Koppla till en befintlig karaktär* (då visas skillnader mot kortet och inget skrivs över utan val).
5. **Spara.** Kopplingen och en läsbar kopia sparas i boken, i samma lokala transaktion som bokens vanliga sparning.
6. **Offline.** Boken öppnas utan Codex och visar karaktären, vilken revision den utgår från, och vilken källa den kommer från.
7. **Återkallelse.** Vid nästa uppdatering ger 404 eller utebliven rad att listan uppdateras och kopplingen märks "inte längre delad". Kopian finns kvar. Inget hämtas mer.

## 5. Datamodell och kompatibilitet

Karaktärer i Write identifieras av `entity_ref` (bokunikt, ändras inte vid namnbyte, eftersom omdöpning bara ändrar `entity_label`) med sidotabeller (`profiles`, `entity_private_notes`, `entity_tracking`, `entity_media`). Kopplingen följer samma mönster:

```
codex_links: [{
  entity_ref,        // Writes stabila karaktär-ID i boken
  codex_id,          // Codex entitets-ID
  revision,          // delad revision boken utgår från
  title,             // titel i den revisionen
  copy,              // de fält som lästes, så att karaktären går att visa offline
  installation_ref,  // icke-hemlig referens till Codex-installationen
  linked_at,
  status             // "delad" | "inte längre delad"
}]
```

Det jag har verifierat:
- Ett nytt valfritt fält med standardvärde ändrar inte hur äldre böcker öppnas i en ny version.
- **Men** schemat tar bort okända fält vid inläsning (provat: ett `codex_links`-fält finns inte kvar efter `parseBook`). En äldre Write (≤ 1.0.326) som öppnar och sparar en bok med kopplingar **tappar kopplingarna** (boken i övrigt påverkas inte). Det måste vara känt och accepterat, eller hanteras (till exempel genom att behålla okända fält i en framtida version).
- Backupformat 2 bär `book`, så kopplingarna följer med en backup. En återställning på en annan installation visar kopian och "inte ansluten", utan väntande överföringar och utan anrop.
- Nyckeln och anslutningen ligger **inte** i boken. De hör till nyckellagret respektive enhetens inställningar, på samma sätt som API-nyckeln och Core-parkopplingen idag.
- Karaktärer slås ihop (`mergeEntities`) och tas bort (`deleteEntity`). Kopplingen måste följa med eller rensas där, annars pekar den på en `entity_ref` som inte finns.

Alternativ som jag avråder från: en egen lagring utanför boken (som delningsvalen). Den överlever äldre Write-versioner men följer inte med en backup, och Codex krav är att boken ska kunna visa karaktären offline och efter återställning.

## 6. Anslutning och nycklar

- Ny Rust-kommandon för v2 (hämta capabilities, lista delade karaktärer, läsa en revision), som bara använder `GET`. Mönstret finns i `core_bridge.rs`.
- Nyckeln sparas i systemets nyckellager (finns i bygget för Windows, Linux och macOS), under en **egen** post, skild från v1-uppgiften. Den lämnar aldrig Rust-sidan och loggas inte.
- Samma regel som idag: ingen hemlighet i bok, backup, export eller promptlogg. Nyckeln visas aldrig i gränssnittet efter parkoppling.

## 7. Integritet och AI

- Importerade karaktärsfält markeras **dolda för AI som standard** (`hidden_from_ai`, finns redan på fakta), tills författaren själv tar fram dem. Utvecklingsplanen säger att saknad policy inte ger någon AI-rättighet för importerat material.
- Importerade fält blir **förslag** i Writes granskningskö, aldrig automatiskt låsta fakta, i linje med "ingen automatisk canon".
- Privata anteckningar, undantagsfraser och "dölj för AI" stannar i Write och påverkas inte. Taggar undantas från AI-underlaget.

## 8. Fel och gränsfall

| Fall | Beteende |
|---|---|
| Codex avstängd eller utom räckhåll | Valet av karaktär är otillgängligt med ett lugnt meddelande. Redan kopplade karaktärer visas från kopian. Inget blockeras. |
| Nyckel saknas/ogiltig | Parkoppla om. Befintliga kopior påverkas inte. |
| 404 på en vald rad | Uppdatera listan, förklara att delningen återkallats. Skapa ingen koppling. |
| Delning återkallad efter koppling | Status "inte längre delad", kopian kvar, ingen hämtning. |
| Samma revision kopplas till två böcker | Tillåtet. Varje bok får sin egen koppling och kopia. |
| Äldre Write öppnar boken | Boken fungerar, kopplingarna tappas (se avsnitt 5). |

## 9. Verifiering

Write-sidan, utan att kräva en riktig Codex:
- **Falsk Codex v2-server** (samma upplägg som den falska modellservern i e2e-sviten): kapabiliteter, delade rader, en revision, 404 vid återkallelse.
- **Enhetstester:** schemat med och utan `codex_links`, sammanslagning och borttagning av karaktär, att en backup bär kopplingarna, och att okända fält tappas av ett äldre schema (karakteriserat och dokumenterat).
- **Playwright:** välj en delad karaktär, spara, ladda om med servern avstängd, karaktären finns kvar; återkalla, uppdatera, kopian finns kvar och inget hämtas.
- **Codex gemensamma acceptansprov 5 och 6** (delad post och återkallelse; kompatibilitet med Write v1.0.323) är definierade i deras underlag och körs i den installerade Write Dev. Jag kan inte köra dem härifrån.

Inte verifierat idag: hur Codex v2 faktiskt parkopplas mot Write, och att Tauri-bryggan når den. Det beror på beslut 3.

## 10. Beroenden och risker

- **W-004** ligger först och rör samma sak (lagrad data, backup och återställning). Den här etappen ändrar lagrad data och måste följa W-004:s regler: ingen destruktiv migration, äldre bok måste kunna öppnas, återställd backup får inte skicka något.
- **Högst ett större aktivt arbete åt gången** (utvecklingsplanen).
- **Beroende av Codex PR #39**, som vid skrivande är öppen och väntar på granskning (inte sammanfogad), och av beslut 2 och 3 ovan.
- **Risk: kopplingar tappas i äldre Write** (avsnitt 5). Låg konsekvens, men kräver tydlig information.

## 11. Storlek (relativ, inga tidsuppskattningar)

Schema och tester: liten. Rust-kommandon för tre `GET`-anrop och nyckellager: liten till medel. Gränssnitt för urval, förhandsgranskning och status: medel. Falsk server och Playwright: medel. Mest osäkert är beslut 2–3, som avgör var koden bor och hur v2 når Write.

## 12. Frågor till produktägaren och Codex

1. Placering i planen (etapp 2 eller B) och ordning mot W-004?
2. Är "Write Dev" en separat kodbas, och i så fall var?
3. Samma Codex-tjänst och port för v2 som för v1? Hur parkopplas Write mot v2?
4. Accepteras att äldre Write-versioner tappar kopplingar, eller ska vi först göra schemat tåligt för okända fält?
5. Ska importerade fält alltid bli granskningsförslag och dolda för AI som standard (min rekommendation)?
