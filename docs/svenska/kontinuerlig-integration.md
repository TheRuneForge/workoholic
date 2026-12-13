# Kontinuerlig integration

| Arbetsflöde | Utlösare | Gör |
|---|---|---|
| `ci.yml` | merge queue | installerar beroenden, kör testerna och typkontrollen, torrkör driftsättningen och kontrollerar adresser |
| `docs.yml` | pull requests, `main` | bygger dokumentationen och publicerar den på GitHub Pages från `main` |
| `security.yml` | merge queue, varje vecka | Semgrep och Trivy (filsystemsskanning) med SARIF-uppladdning till kodskanningen; pull requests från forks laddar inte upp SARIF utan får en textsammanfattning i jobbloggen |

Åtgärderna är fästa vid commit-SHA. Merge sker via GitHubs egen merge queue.

English: see [README.md](https://github.com/TheRuneForge/workoholic/blob/main/README.md).
