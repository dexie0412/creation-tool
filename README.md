# 🧊 Creation Tool – AI 3D-printmodellen

**Open de tool:** https://dexie0412.github.io/creation-tool/

Beschrijf wat je wilt printen ("een pennenbak met zeshoekig patroon, 80 mm hoog") en de AI ontwerpt er een 3D-printbaar model van. Je ziet het meteen in 3D en downloadt het als **STL** (of OBJ) voor je slicer (Cura, PrusaSlicer, Bambu Studio, OrcaSlicer…).

## Wat kan het?
- ✨ **AI-ontwerp** – typ een beschrijving, stuur eventueel een foto of schets mee, en vraag daarna aanpassingen ("maak de wanden dikker", "voeg een schroefgat toe").
- 📐 **Sjablonen** – sleutelhanger met naam, plantenpot, telefoonstandaard, doosje met vakken, wandhaak en kalibratiekubus. Werken zonder AI en zonder sleutel.
- `{ }` **Code** – het model als JSON bekijken, zelf aanpassen, opslaan en weer openen.
- Afmetingen, volume, filamentschatting en een waarschuwing als het model niet op je printbed past.
- Alles draait in je browser; er is geen server.

## AI instellen
Klik op **⚙ Instellingen** en vul een eigen API-sleutel in:
- **Anthropic (Claude)** – sleutel via https://console.anthropic.com/settings/keys
- **OpenAI of compatibel** – ook OpenRouter, LM Studio of Ollama via een eigen API-adres.

De sleutel wordt alleen in de `localStorage` van jouw browser bewaard en gaat rechtstreeks naar de aanbieder. Iedereen die de site gebruikt, vult zijn eigen sleutel in.

## Hoe werkt het?
De AI schrijft geen losse driehoeken, maar een model in een kleine CSG-taal (blokken, cilinders, bollen, tekst, extrusies, omwentelingslichamen, samenvoegen/aftrekken/convex omhulsel/herhalen). `builder.js` zet dat met [three.js](https://threejs.org) en [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg) om in een gesloten, printbaar 3D-object. Als het model een fout geeft, vraagt de tool de AI één keer automatisch om het te herstellen.

| Bestand | Inhoud |
|---|---|
| `index.html` | De pagina: interface, 3D-weergave en export |
| `builder.js` | JSON-model → 3D-geometrie |
| `ai.js` | Systeemprompt en API-aanroepen |
| `templates.js` | Sjablonen zonder AI |

## Lokaal draaien
Omdat de pagina ES-modules gebruikt, open je hem via een kleine webserver, bijvoorbeeld:
```
python3 -m http.server
```
en ga dan naar http://localhost:8000.
