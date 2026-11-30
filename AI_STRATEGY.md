# kaampi Write – AI Freedom, Transparency & Reference Implementation

Datum: 2026-11-30. W-006: ENABLE, strategisk kandidat för 2.0. Write är utsedd pionjär och referens för övriga appar; ingen Cloud AI-implementation är godkänd genom detta dokument.

**Writer first. AI optional. Local first. User controlled. Privacy follows the content. AI transparency.**

## Tre arbetslägen

| Läge | Beteende |
|---|---|
| Without AI | Inga generativa anrop, även i bakgrunden. Editor, planering, lokal Story Bible, statistik, regelbaserade hjälpmedel och export fungerar oberoende av generativ AI. |
| Local AI | Använd godkänd lokal behandling; modell och kapacitet avgör vilka AI-funktioner som fungerar. |
| Cloud AI | Frivillig extern behandling med eget API-konto och uttryckligt godkännande; leverantörsvillkor och kostnader gäller. |

Ingen automatisk fallback till extern AI. Behandlingsplats avgör klassificering, inte URL. Känd lokal, känd extern och okänd hålls isär; okänd lämplighet blockerar skyddat innehåll. Ingen garanti om att extern server aldrig vidarebefordrar data.

## Settings och informationspolicy

App/enhet: anslutningar, profiler, tillgängliga modeller, säkert lagrade API-uppgifter och standard för nya verk. Manuskript: AI Mode (arbetsläge) och separat AI Data Policy (tillåten behandling), tillåtna leverantörer och eventuella modellval. Appens standard får inte automatiskt ändra befintliga manuskript. Policy följer delade resurser och relevanta härledningar; mottagaren får inte utöka rättigheter på egen hand. Privat anteckningsmaterial hålls utanför AI och automatisk delning.

Läsning, lokal användning, lokal AI, extern AI, härledning och vidare delning är skilda ändamål. Saknad/okänd policy ger ingen AI-rättighet för importerat material men blockerar inte tillåten lokal redigering. Bevara okända restriktioner vid sparning, återställning och överföring; försvaga dem aldrig. Kontrollera faktisk kontext före anrop, även sammanfattningar, embeddings, extraktioner, cache och bakgrundsjobb där relevant. Vid blandad kontext: använd tillåten lokal behandling, uteslut skyddat material tydligt eller avstå. Ingen tyst uppluckring via mottagande app. Manuellt kopierat material utanför kaampi kan inte kontrolleras av Codex.

Exempel: ett lokalt skyddat Write-manus delas till Explore som har Cloud AI. Explore får inte skicka manuskriptet eller dess skyddade härledningar externt. AI Mode är inte i sig ett delningstillstånd. Vid A kan all importerad text uteslutas från AI-kontext som enkel säker lösning; A kräver inte en full policyeditor eller gateway.

## Föreslaget innehåll för W-006

Återanvänd Writes befintliga Ollama/OpenAI-kompatibla providerarkitektur, anslutningsprofiler, modellhämtning, testanslutning, streaming, timeout och skriv-/gransknings-/översättningsmodeller. Nuvarande 1.0.322 blockerar kända molnhosts, lagrar lokala servernycklar i klartext lokalt och Tauri-HTTP-scope behöver anpassas. Ta inte bara bort spärrarna: inför uttrycklig policykontroll, godkända HTTPS-destinationer och säker nyckellagring; nycklar får inte ingå i verk, backup, Codex eller loggar.

Leverantörskandidater: OpenAI, Mistral, xAI/Grok, Anthropic/Claude, Google/Gemini och anpassad OpenAI-kompatibel anslutning; andra (t.ex. DeepSeek/OpenRouter) kan utvärderas senare. Börja med en liten verifierad leverantörsuppsättning; återanvänd adaptrar där kompatibilitet faktiskt verifierats. Ingen garanti om fullt stöd för samtliga modeller. Testa modellhämtning, streaming, avbrott, parametrar, strukturerade svar, embeddings, fel och kontextgränser.

AI Transparency:
- Visa modell, destination, policy och vilken kontext som får skickas.
- Visa använd kontext, reserverat svarsutrymme och återstående kontext; skilj uppskattning från rapporterade tokens.
- Grundläggande tokenförbrukning och uppskattad kostnad hör till föreslagen första Cloud AI-leverans när godkänd; märk priser och uppskattningar tydligt.
- Statistik per manuskript/funktion och frivillig lokal budget är ENABLE-kandidater; återstående personlig budget är inte leverantörens faktiska saldo. Visa verifierat saldo endast om leverantören tillhandahåller det.
- Förbrukningshistorik lagras lokalt utan manuskripttext, promptar eller hemligheter. Budgetgräns måste hantera pågående och okända kostnader; lova inte exakt extern kostnadskontroll.

## Referensimplementation och gemensam standard

1. Fastställ gemensamma säkerhetsprinciper med Codex och berörda appar.
2. Avgränsa och godkänn W-006 separat; bygg i Write först.
3. Verifiera i verkligt författararbete med och utan AI, inklusive nekade anrop, policybyte, återställning och delat innehåll.
4. Förädla och dokumentera gemensamma designprinciper, terminologi, ikoner, varningar, Settings-beteende och tekniska kontrakt.
5. Övriga appar återanvänder verifierade lösningar med appspecifika tillägg (spel, bild, ljud/TTS); mätning kan behöva andra enheter än texttokens.
6. Gemensam kod övervägs först när flera appar har verifierade gemensamma behov.

Ingen central AI Gateway, gemensam kontextmotor, central ekonomihantering i Codex eller obligatorisk AI-tjänst. Gemensam budget och avancerad automatisk modellväxling: EXPLORE LATER. Ingen ändring av W-001–W-005 genom detta beslut.

## Releasegrind för Cloud AI

Verifiera inga generativa anrop i Without AI; ingen extern överföring i Local AI; explicit godkännande per verk/resurs för Cloud AI; okänd policy/anslutning nekas där tillstånd inte kan fastställas; restriktioner överlever sparning, restore och delning; skyddade härledningar läcker inte; inga nycklar i export eller logg; realistisk användningsinformation. Äldre klienter och v1 får inte kunna kringgå skyddet för delat material; om säker kompatibilitet saknas blockeras den berörda delningen/behandlingen, inte lokal redigering. Samordna med RC2 före aktivering för delat material.

Underlag: tidigare Write-granskningar, kaampi 2.0 Strategic Direction (2026-11-30), och [Explore PR #91, bd11b92](https://github.com/kaampi/Explore/commit/bd11b9296f9f3ba65a17588de22e7f5adf217d05). Detta är Writes strategiska riktning, inte ett påstående att hela familjens slutliga RC2 redan är fastställd.
