> **Flyttet.** Dette er den aller første prototypen. Kjør den fra denne mappen med `npm start`. Det nye spillet beskrives i
> [README i rotmappen](../../README.md).

# Tankduell

Et lite turbasert tankspill for to. En spiller oppretter et rom, og den andre blir med med romkoden. Begge må åpne samme serveradresse.

## Start på din egen maskin

Du trenger Node.js 18 eller nyere. Åpne en terminal i denne mappen og kjør:

```sh
npm start
```

Åpne <http://localhost:3000>. Dette fungerer på din egen maskin; `localhost` kan ikke deles med en spiller i et annet land. For å spille over internett må serveren legges ut på en offentlig tjeneste som støtter en vanlig Node.js-server og langvarige HTTP-forbindelser (Server-Sent Events), eller gjøres tilgjengelig via en sikker tunnel. Tjenesten må starte `npm start` og sette `PORT`, som spillet bruker automatisk. Del deretter den offentlige adressen og romkoden med medspilleren.

Rom og spill lagres bare i serverens minne og forsvinner når den starter på nytt. Bruk én serverinstans; flere instanser deler ikke rom. Den som kjenner en romkode kan bli med som spiller nummer to.

## Spill

Velg navn, opprett et spill og del romkoden. Den andre skriver inn koden og velger «Bli med». Spillerne bytter på å justere vinkel og kraft og skyte. Direkte treff gir 40 skade og treff i nærheten 20. Førstemann som får motstanderen ned til 0 HP vinner.
