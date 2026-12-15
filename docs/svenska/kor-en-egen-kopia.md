# Kör en egen kopia

Det finns tre sätt, och alla ger samma app. Välj ett.

| Sätt | Du behöver | Körs på |
|---|---|---|
| [Docker](kor-en-egen-kopia.md#docker) | Docker | Din egen dator eller server |
| [Direkt med Wrangler](kor-en-egen-kopia.md#direkt-med-wrangler) | Node.js 22.12 eller nyare, ett Cloudflare-konto | Cloudflare |
| [Cloudflare Workers Builds](kor-en-egen-kopia.md#cloudflare-workers-builds) | Ett GitHub- eller GitLab-konto, ett Cloudflare-konto | Cloudflare, vid varje push till `main` |

Ett GitHub-konto behövs för Workers Builds. För Docker och lokal Wrangler räcker det att ladda ned källkoden som ZIP-fil eller klona den.

### Docker

```sh
ADMIN_PASSWORD='minst-16-tecken' docker compose up -d
```

Välj ett eget lösenord i stället för exemplet. Öppna <http://localhost:8787>, logga in med lösenordet och fyll i inställningarna. All data, även en genererad krypteringsnyckel, sparas i volymen `data`, så säkerhetskopiera den volymen. Jobbsajten besöks med en Chrome som containern laddar ned första gången den behövs; `compose.yaml` lägger till behörigheten `SYS_ADMIN` så att Chrome kan köra i sin egen sandlåda. Sätt `PUBLIC_URL` om appen nås på en annan adress. I stället för att skriva värdena på kommandoraden kan du lägga dem i en fil med namnet `.env` bredvid `compose.yaml`; git ignorerar den.

Porten publiceras bara på den här datorn. För att nå appen från andra datorer sätter du en omvänd proxy med HTTPS framför den; `BIND_ADDRESS=0.0.0.0` publicerar porten okrypterad på alla nätverksgränssnitt, så använd det bara i ett nätverk du litar på. Använd Docker Engine 28.3.3 eller senare; äldre versioner låter andra datorer i samma nätverk nå portar som publicerats på 127.0.0.1.

### Dina värden hos Cloudflare

Värdena i `cloudflare.example.env` används vid lokal Wrangler-driftsättning. Workers Builds hämtar resursvärdena från Cloudflare automatiskt i deploy-steget.

| Namn | Värde |
|---|---|
| `PUBLIC_HOST` | Värdnamnet som appen körs på, till exempel `app.example.com`. Domänen måste finnas i ditt Cloudflare-konto. Vid byte på en befintlig installation krävs också en Cloudflare Access-applikation för den nya värden och dess AUD-tagg i `CF_ACCESS_AUD`; setup återanvänder den sparade målgruppen och skapar inte automatiskt en ersättare. |
| `CF_ACCESS_TEAM_DOMAIN` | Din teamdomän i Cloudflare Access, `your-team.cloudflareaccess.com`. |
| `CF_ACCESS_AUD` | AUD-taggen (Application Audience) för Access-applikationen framför appen. Ligger den egna domänen, produktionens `workers.dev`-adress och Previews bakom olika Access-applikationer, lista alla taggar, åtskilda med kommatecken utan mellanslag (högst tio). Utan den kan ingen logga in, så `tools/deploy.sh` vägrar driftsätta så länge den är tom. |
| `D1_DATABASE_NAME`, `D1_DATABASE_ID` | Namn och ID för din D1-databas. |
| `SECRETS_STORE_ID` | ID för din Secrets Store, som håller nyckeln som krypterar de sparade inställningarna. |
| `CONFIG_NAMESPACE` | Ett namn som blandas in i nyckelhärledningen för krypteringen. Välj det före första driftsättningen och behåll det oförändrat under hela installationens livstid. Ett senare byte gör befintliga krypterade D1-inställningar oläsbara. |
| `THEME_KEY_PREFIX` | Namnet som temainställningen sparas under i webbläsaren, till exempel `workoholic`. |
| `THEME_COOKIE_DOMAIN` | Valfritt. En överordnad domän att dela temainställningen med dina andra sajter på. |
| `SITE_FAMILY` | Namnet som visas för standardtemat. |

Kommandona nedan kräver Node.js. Installera projektets beroenden en gång med `npm ci --legacy-peer-deps`; det installerar även Wrangler. Varje steg går också att göra i Cloudflares kontrollpanel.

Aktivera R2 en gång i Cloudflare-dashboarden innan du skapar bucketen; API:t kan inte aktivera R2 för kontot. Gör detta före den första driftsättningen. Det första och det tredje kommandot skriver ut ID:n till tabellen ovan; ett konto har en enda Secrets Store, så om du redan har en använder du dess ID från `npm exec -- wrangler secrets-store store list --remote` i stället för att skapa en:

```sh
npm exec -- wrangler d1 create workoholic
```

```sh
npm exec -- wrangler r2 bucket create workoholic-evidence
```

```sh
npm exec -- wrangler secrets-store store create workoholic --remote
```

Skapa krypteringsnyckeln i din Secrets Store. Kommandot frågar efter värdet; använd utdata från `openssl rand -base64 32`, spara en kopia och byt den aldrig:

```sh
npm exec -- wrangler secrets-store secret create DITT_STORE_ID --name WORKOHOLIC_CONFIG_KEY --scopes workers --remote
```

Lägg också till en egen Access-applikation (self-hosted) för `PUBLIC_HOST` under Zero Trust → Access → Applications och kopiera dess AUD-tagg, slå på Email Routing för domänen (Workern har en `send_email`-bindning) och skapa en API-token för driftsättning från mallen "Edit Cloudflare Workers" med behörigheterna Account: D1: Edit och Account: Secrets Store: Edit tillagda. Token är värdet för `CLOUDFLARE_API_TOKEN` nedan.

Efter första driftsättningen öppnar du appen och fyller i inställningarna. Tabellerna skapas och uppdateras av filerna i `migrations/` vid varje driftsättning.

### Direkt med Wrangler

```sh
cp cloudflare.example.env .cloudflare.env
```

Fyll i `.cloudflare.env` (git ignorerar alla `*.env`-filer utom exemplet), logga in en gång och driftsätt:

```sh
npm exec -- wrangler login
```

```sh
sh tools/deploy.sh .cloudflare.env
```

Kör det sista kommandot igen när du vill driftsätta en nyare version. `tools/deploy.sh` fyller i värdena i en tillfällig kopia, kör nya databasmigreringar, driftsätter kopian och tar bort den. Extra argument går vidare till `wrangler deploy`; `sh tools/deploy.sh .cloudflare.env --dry-run` bygger utan att röra databasen eller ladda upp något. Om `.cloudflare.env` också har raderna `CLOUDFLARE_API_TOKEN=...` och `CLOUDFLARE_ACCOUNT_ID=...` används de, och `wrangler login` behövs inte; om någon av de två redan är exporterad i skalet går det värdet före filen.

### Cloudflare Workers Builds

Aktivera R2 en gång i Cloudflare-dashboarden innan du skapar Workern; API:t kan inte aktivera R2 för kontot. Skapa sedan en Worker med namnet `workoholic` från ditt repo i Cloudflares kontrollpanel (Workers & Pages → Create → Import a repository). Använd följande kommandon under Settings → Builds:

```sh
Build command: npm ci --legacy-peer-deps
Deploy command: node tools/setup.mjs --workers-build && npm exec -- wrangler deploy
```

Workers Builds har två separata faser. Build command installerar bara de låsta beroendena: `npm ci --legacy-peer-deps`. Deploy command kör sedan `node tools/setup.mjs --workers-build && npm exec -- wrangler deploy`. I den fasen hämtar skriptet resurs-ID:n och övriga inställningar med Workerns valda Build-token, skapar resurser som saknas, sparar icke-hemliga inställningar i KV och fyller i `wrangler.jsonc`. Därefter tillämpas D1-migreringarna och Wrangler driftsätter den färdiga konfigurationen. Inga manuellt inmatade Workers Build-variabler eller GitHub-hemligheter behövs.

Om ingen egen `PUBLIC_HOST` har konfigurerats använder installationen kontots workers.dev-adress. Inloggning sker via Cloudflare Access och driftsättningen skapar själv Access-applikationen för adressen: den läser teamdomänen, hittar eller skapar applikationen och sparar dess AUD-tagg bland de övriga sparade inställningarna. Policyn släpper in kontots medlemmar, eller adressen i byggvariabeln `ADMIN_EMAIL` om du anger den. En applikation som redan finns för adressen lämnas orörd. En installation som tidigare sparats med `AUTH=password` behåller lösenordsinloggning.

Inga variabelvärden behöver anges för standardinstallationen. Sparade inställningar läses från KV vid varje nytt bygge och skrivs inte över av standardvärden. Vill du anpassa installationen kan du ange `PUBLIC_HOST`, `D1_DATABASE_NAME`, `SITE_FAMILY`, `THEME_KEY_PREFIX` eller `THEME_COOKIE_DOMAIN` som Workers Build variables. De värdena får företräde framför sparade inställningar. `CONFIG_NAMESPACE` får bara anges före den första driftsättningen; lägg inte till den som Build variable och ändra den inte när installationen väl har sparat krypterade inställningar. `D1_DATABASE_ID` och `SECRETS_STORE_ID` hämtas automatiskt och ska inte anges manuellt.

Build-token måste ha behörighet för resurserna som konfigurationen hanterar. Cloudflares automatiskt skapade token har normalt Workers Scripts, KV, R2 och Routes, men saknar D1 och Secrets Store. Lägg till **D1: Edit**, **Secrets Store: Edit**, **Access: Apps and Policies: Edit** och **Access: Organizations, Identity Providers, and Groups: Read** på just den token som valts under Settings → Builds → API token. Utan Access-behörigheterna lyckas bygget ändå, men appen förblir låst och installationsguiden stängd tills ett senare bygge kan skapa Access-applikationen. Lägg även till **Account Settings: Read** om policyn ska byggas från kontots medlemmar i stället för `ADMIN_EMAIL`.

### Installationsguide

Tills en admin finns skickas varje besök på dashboarden till `/setup`. Guiden nås bara via Cloudflare Access: den första identitet som Access intygar trycker på "Bli admin" och sparas som admin i D1 (tabellen `admin_account`). Admin styr bara guiden: alla som Access-policyn släpper in kan fortfarande använda dashboarden. Admin kan köra guiden igen från `/setup` ("Kör guiden igen"), vilket släpper admin-kontot. Utan Access är guiden stängd, aldrig öppen.

Under Settings → Build → Branch control får Enable Preview Builds vara påslaget. Låt Preview command stå kvar på standardvärdet `npx wrangler preview`: det skapar eller uppdaterar en Preview av grenen från `previews`-blocket i `wrangler.jsonc`, och Previews ärver inte produktionens bindningar (databas, bucket, Secrets Store). Använd aldrig produktionens Deploy command för previews, eftersom `tools/setup.mjs --workers-build` skapar och migrerar produktionsresurser och bara hör hemma på produktionsgrenen. En Worker som kopplades till Builds innan Worker Previews fanns behåller den tidigare preview-modellen, som använder produktionens inställningar, tills du genomför Cloudflares engångsbyte: välj **Set up** i bannern **Set up Worker Previews** under Settings → Builds (se Cloudflares [Build branches guide](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)). Bytet kan inte ångras, och efteråt sätter Workers Builds Preview command till `npx wrangler preview`. Varje inställning i `wrangler.jsonc` har en kommentar som säger vad den gör, varför den är satt så och vilket resultat den ger, med en länk till Cloudflares dokumentation. `wrangler.jsonc` håller båda `workers.dev`-adresserna på (`workers_dev` för produktion, `preview_urls` för Previews), eftersom varje driftsättning av produktion sätter båda till det som står i filen och gör om en annan inställning som gjorts i kontrollpanelen. Båda är publika tills Cloudflare Access skyddar dem, och produktionsadressen serverar produktionsresurserna utan den egna domänens zonregler (med `AUTH=password` gäller det även lösenordsinloggningen). Utan `PUBLIC_HOST` skapar setup själv Access-applikationen för produktionens `workers.dev`-värd; med en egen värd skyddar den bara den värden, så skydda produktionens `workers.dev`-adress och förhandsadresserna under Workerns Domains → Worker URL: för en befintlig Worker innan en ändring som slår på dem mergas, för en ny direkt efter första driftsättningen. Cloudflare Access kan skydda dem på tre sätt: för alla Workers i kontot (Workers & Pages → Access), för den här Workern (Domains → Worker URL, med "All traffic" eller "Previews only"), eller per värdnamn i Zero Trust. En policy på Worker-nivå för all trafik täcker även den egna domänen, och den mest specifika applikationen vinner (värdnamn, sedan Worker, sedan konto). Varje Access-applikation signerar sina token med sin egen audience-tagg, så lägg taggen för varje applikation framför appen i `CF_ACCESS_AUD`, åtskilda med kommatecken; en token från en applikation som inte finns med avvisas (en 403-sida i webbläsaren, 401 från API:t). Filen har ingen Preview-route. Dess `previews`-block stänger av Workers Caching och håller Previews egna loggar, spår och Issues, men har varken databas-, bucket- eller Secrets Store-bindning, så den saknar också `CF_ACCESS_TEAM_DOMAIN` och `CF_ACCESS_AUD`. Förhandsadressen förblir låst (503 "Autentisering är inte redo") tills båda Access-variablerna är satta under `previews.vars`; håll den bakom Cloudflare Access.
