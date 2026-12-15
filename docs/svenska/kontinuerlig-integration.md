# Kontinuerlig integration

| Arbetsflöde | Utlösare | Gör |
|---|---|---|
| `ci.yml` | Pull requests mot `dev` eller `main`, eller manuell körning | Installerar beroenden, kör tester och typkontroll, torrkör driftsättningen och kontrollerar adresser. |
| `docs.yml` | Pull requests mot `main`, pushar till `main` eller manuell körning | Bygger dokumentationen med Zensical och publicerar den på GitHub Pages vid körningar som inte är pull requests på `main`. |

Workflow-åtgärdernas versioner och upplösta SHA-värden finns i `.github/workflows/actions.lock`. Pull requests kräver ägarens godkännande och mergas med squash. Repot använder ingen merge-kö.

English: see [README.md](https://github.com/TheRuneForge/workoholic/blob/main/README.md).
