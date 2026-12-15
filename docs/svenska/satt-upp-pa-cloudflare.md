# Sätt upp på Cloudflare

Du behöver bara en tillfällig token och ditt domännamn. Resten skapas, fylls i och deployas av ett skript.

1. **Aktivera R2** en gång i Cloudflare-dashboarden (R2). Det går inte att göra via API.
2. **Skapa en tillfällig token** med [den här förifyllda länken](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_r2%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_kv_storage%22%2C%22type%22%3A%22edit%22%7D%5D&accountId=*&zoneId=all&name=Workoholic%20setup%20(temporary)). Det måste vara ett **användartoken** (under My Profile). Workers Builds API:t stöder inte kontoägda tokens, så med ett sådant kan skriptet inte sätta build-kommandona. Länken fyller bara i formuläret, och poster som inte känns igen hoppas över utan fel, så kontrollera att D1, R2, Workers Scripts och Workers KV Storage syns. Lägg själv till **Secrets Store: Edit**, **Workers KV Storage: Edit**, **Workers CI: Edit** (för att skriptet ska kunna sätta build-kommandona) och, för egen domän, **Workers Routes: Edit** (zon). Länken sätter omfånget till alla konton och alla zoner. Välj under Account Resources bara det konto du använder för Workoholic, och skicka sedan formuläret.
3. Kör:

   ```sh
   cp setup.example.env setup.env      # fyll i CLOUDFLARE_API_TOKEN och PUBLIC_HOST
   npm ci --legacy-peer-deps
   npm run setup:cloudflare -- --check       # visar vad som skulle skapas, ändrar inget
   npm run setup:cloudflare               # skapar D1, R2 och nyckel, migrerar och deployar
   ```

4. Ett genererat inloggningslösenord hamnar i `.setup-secrets` (bara ägaren kan läsa filen). Spara det och radera filen. KV har också en tillfällig kopia (namnrymd `workoholic-config`, nyckel `first-login`); radera den nyckeln också när alla setup-körningar är klara. Saknas filen efter en avbruten körning ligger lösenordet i den KV-nyckeln.
5. Koppla repot under Workers & Pages → workoholic → Settings → Builds och kör `npm run setup:cloudflare` igen (tokenet behövs fortfarande). Skriptet sätter då build- och deploy-kommandon själv. Inställningarna (inga hemligheter) lagras i en KV-namnrymd, `workoholic-config`, och bygget läser dem därifrån, så inga build-variabler behövs. Saknas behörigheten **Workers CI: Edit** skriver skriptet i stället ut de två kommandona som ska fyllas i för hand. Kan bygget inte läsa eller skriva KV måste den valda Build-token få **Workers KV Storage: Edit** och setup köras igen; byggvariabler kringgår inte kravet på KV-åtkomst. **Radera den tillfälliga token** i dashboarden först när detta steg är klart.

Skriptet kan köras om utan risk: befintliga resurser återanvänds, och krypteringsnyckeln `WORKOHOLIC_CONFIG_KEY` ersätts aldrig.

**Efteråt**
- **Köra om setup:** för första uppsättningen och för att ändra inställningar, till exempel att byta inloggning till Cloudflare Access (`AUTH=access` plus `CF_ACCESS_TEAM_DOMAIN` och `CF_ACCESS_AUD` i `setup.env`). En omkörning behöver en token med setup-behörigheterna (D1, R2, Workers Scripts, Workers KV, Secrets Store och Workers CI). Har du raderat den första, skapa en ny med länken i steg 2. Bara en körning åt gången tillåts per kopia av repot (`.setup-lock`). Körs skriptet från flera kopior, samordna körningarna själv, annars kan två lösenord genereras och bara det sista fungerar.
- **Kodändringar och nya migreringar** på en körande installation går via Workers Builds. Om bygget stoppar vid migreringssteget kan Workers Builds standardtoken sakna D1-åtkomst. Välj då en egen token med D1: Edit, Workers Scripts: Edit, Workers KV Storage: Edit och Secrets Store: Edit under Settings → Builds → API token. Bygget både läser och skriver inställningarna i KV och behöver åtkomst till Secrets Store för krypteringsnyckeln.
- **Fler hemligheter**, till exempel `STUDENTCONSULTING_EMAIL` och `STUDENTCONSULTING_PASSWORD`, läggs i filen `secrets.env` (rader av typen `NAMN=värde`, ligger i git-ignore) och skickas med `npm run secrets:push`. Bara namnen skrivs ut. Det räcker med en token med Workers Scripts: Edit som `CLOUDFLARE_API_TOKEN` i `setup.env`.
- **Krav:** Node 22.12 eller nyare (Node läser in `setup.env` med `--env-file-if-exists`) samt macOS, Linux eller WSL. Skripten fungerar inte direkt på Windows.

`docker/entrypoint.sh` renderar och startar appen från miljövariabler i en container, med data i `/data`.
