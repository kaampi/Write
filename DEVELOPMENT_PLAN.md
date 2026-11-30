# kaampi Write – utvecklingsplan mot 2.0

Datum: 2026-11-30. Version 1.0 – godkänd riktning, dokumentation för granskning i PR.

**Write your world. Better alone. Stronger together.**

Write är ett författarverktyg med valfritt AI-stöd, inte ett AI-verktyg för författande. Författaren äger berättelsen. Write fungerar självständigt utan Codex och utan generativ AI. AI-specifika funktioner behöver inte fungera utan AI.

## Styrning

- Protect first: skydda befintliga data, historik och bakåtkompatibilitet; verifiera återställning.
- Writer first: prioritera konkret författarnytta, även utan AI.
- Improve before expanding: återanvänd fungerande kod; små testbara leveranser.
- Connect without dependency: Codex är frivillig infrastruktur, inte ägare av lokal editor, Story Bible eller AI-motor.
- BUILD är en uttryckligen godkänd, avgränsad leverans. ENABLE betyder möjliggör utan att bygga spekulativ infrastruktur. EXPLORE LATER bevarar idéer utan leveranslöfte.
- Påminn aktivt produktägaren om nya idéer som förändrar riktningen, påverkar Codex, ökar risk eller tränger undan prioriterat arbete. Dokumentera alternativ och begär ett medvetet prioriteringsbeslut före implementation.
- Högst ett större aktivt produktarbete åt gången som normal arbetsregel; mindre rättningar kan löpa parallellt. Varje uppgift inventeras, avgränsas, godkänns, testas och utvärderas.
- Ingen ny Codex-etapp implementeras utan godkänd etappbeskrivning. Ingen automatiskt gemensam release eller versionsnummer.

## Självständiga produktspår

| Område | Inriktning |
|---|---|
| Stabilitet och dataskydd | Backup, återställning, historik, regressionsprov och säker lagring |
| Skrivmiljö | Förädla editor, kapitel, scener, navigering, formatering och dialoger |
| Korrekturläsning | Verifiera Harper och befintlig språklig, stilistisk och redaktionell granskning |
| Story Bible | Lokala fakta, relationer, privata anteckningar, seriearv och referenser |
| Narrativ intelligens | Förädla befintlig kontext, kontinuitet, faktagranskning och AI-transparens |
| Planering | Förbättra befintliga Brainstorm, Synopsis, Timeline och Plotlines |
| Publicering | Verifiera export, typografi och arbetsflöde till färdig bok |
| AI-strategi | Write som referensimplementation; se [AI_STRATEGY.md](AI_STRATEGY.md) |

Spåren är riktning, inte ett godkännande av alla tänkbara funktioner. Bevara tidigare Continuity 2.0 och Story Core-planer i [roadmap-ideas.md](roadmap-ideas.md), utan att återimplementera redan byggda delar.

## Codex

| Etapp | Nivå och gräns |
|---|---|
| 0 Architecture Foundation | BUILD som gemensam plan: riktad RC2-kontroll, inte ny omfattande granskning |
| 1 Data Protection Foundation | BUILD efter godkänd avgränsning: backupmatris, historiska data, serieberoenden, migration och recovery |
| 2 Integration Foundation | BUILD efter godkännande: endast kontrakt, mottagaridentitet, behörighet och leveransmekanismer för A |
| A Creative Discovery | BUILD efter godkännande: Explore till redigerbart Brainstorm-kort i befintligt Write-manus; inget projektkrav, inget nytt manus, ingen automatisk canon |
| B Shared Creative Identity | ENABLE efter utvärdering av A; lokal Story Bible och lokala identiteter bevaras |
| C/D Visual/Auditory | ENABLE efter relevanta föregående etapper; ingen förtida medieplattform |
| Avancerad gemensam kontinuitet, fler Exchange-riktningar | EXPLORE LATER |

A kräver beständiga leverans-ID:n, atomisk import med kvitto, skydd mot dubbletter och återupplivning av raderade kort, verifierad återställning av alla berörda data, exakt delningsurval och syftesbaserad AI-filtrering. Privata anteckningar får inte automatiskt läsas av AI eller delas. Äldre Codex-v1 och äldre ID-semantik bevaras. Dataskydd är en verifierbar releasegrind, inte ett absolut löfte om noll risk.

## Releaseprinciper

Write 2.0 har verifierad lokal skrivmiljö, dataåterställning, kompatibilitet, manuellt författarflöde, befintlig export och inga kända kritiska regressioner. Nya integrationer ingår endast om godkända och testade. Cloud AI är kandidat, inte ett bindande releasekrav. Ingen gemensam lanseringsdag är fastställd.

Aktuell arbetskö: [ACTIVE_ROADMAP.md](ACTIVE_ROADMAP.md). Idébank: [roadmap-ideas.md](roadmap-ideas.md). Ändra arbetskön när uppgifter godkänts eller slutförts; ändra strategin endast genom uttryckligt beslut.
