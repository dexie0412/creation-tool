// ai.js — vraagt een AI-model om een 3D-printbaar model in JSON te ontwerpen.

export const SYSTEM_PROMPT = `Je bent een ervaren ontwerper van 3D-printbare onderdelen. Je ontwerpt modellen voor FDM-printers (PLA/PETG) in een eenvoudige JSON-taal voor CSG (constructive solid geometry).

## Uitvoer
Antwoord met PRECIES één JSON-object in een \`\`\`json codeblok en verder niets ervoor. Na het codeblok mag je hooguit 2 korte zinnen printtips geven in de taal van de gebruiker.
Vorm:
{"name": "korte naam", "description": "één zin over het model", "model": <knoop>}

## Coördinaten
- Eenheden zijn millimeters. De Z-as wijst omhoog; het printbed is het XY-vlak.
- Het programma zet het eindmodel automatisch plat op het bed (laagste punt op z = 0) en centreert het, dus je hoeft niet zelf te verschuiven naar het bed.

## Velden die elke knoop mag hebben
- "pos": [x, y, z] verschuiving (standaard [0,0,0])
- "rot": [rx, ry, rz] rotatie in graden, toegepast in volgorde X, dan Y, dan Z (om de eigen oorsprong, vóór de verschuiving)
- "scale": [sx, sy, sz] of één getal

## Basisvormen
- {"type":"box","size":[x,y,z]} — gecentreerd op de oorsprong
- {"type":"roundedbox","size":[x,y,z],"radius":r} — gecentreerd, afgeronde randen
- {"type":"cylinder","r":r,"h":h} — gecentreerd, as langs Z. Voor een kegel: "r1" (onder) en "r2" (boven). Optioneel "segments" (standaard 64; 6 voor een zeshoek)
- {"type":"sphere","r":r} — gecentreerd
- {"type":"torus","R":ringstraal,"r":buisstraal} — gecentreerd, ligt in het XY-vlak
- {"type":"extrude","points":[[x,y],...],"holes":[[[x,y],...]],"h":h} — 2D-veelhoek in het XY-vlak, geëxtrudeerd van z=0 tot z=h. Punten zijn absolute XY-coördinaten; "holes" is optioneel
- {"type":"lathe","points":[[r,z],...]} — omwentelingslichaam om de Z-as; elk punt is [straal, hoogte]. Het profiel wordt automatisch gesloten op de as. Voor een holle vorm (vaas, beker): loop omhoog langs de buitenkant en terug omlaag langs de binnenkant, bijvoorbeeld [[0,0],[30,0],[35,80],[33,80],[28,2],[0,2]]
- {"type":"text","text":"ABC","size":10,"h":2,"font":"helvetiker_bold"} — tekst, gecentreerd in X/Y, van z=0 tot z=h. "size" is de letterhoogte. Lettertypen: helvetiker_bold, optimer_bold, gentilis_bold, helvetiker_regular. Alleen Latijnse tekens

## Bewerkingen
- {"type":"union","children":[...]} — samenvoegen
- {"type":"difference","children":[basis, uitsnede1, uitsnede2, ...]} — het eerste kind min alle volgende
- {"type":"intersection","children":[...]} — alleen het gemeenschappelijke deel
- {"type":"hull","children":[...]} — convex omhulsel (handig voor gladde overgangen en afgeronde platen)
- {"type":"repeat","count":n,"offset":[dx,dy,dz],"rotate":[rx,ry,rz],"child":<knoop>} — n kopieën; kopie i wordt i×rotate gedraaid om de oorsprong en dan i×offset verschoven. Voor een cirkelpatroon: plaats het kind op afstand van de oorsprong en gebruik "rotate":[0,0,360/n]
- {"type":"mirror","axis":"x","children":[...]} — spiegelt (gebruik samen met het origineel in een union voor symmetrie)

## Regels voor goed printbare modellen
1. Maak één solide, samenhangend object met een vlakke onderkant die stevig op het bed ligt. Onderdelen moeten elkaar minstens 0,5 mm overlappen in een union, anders zweven ze los.
2. Wanddikte minstens 1,2 mm (liefst 2 mm), kleinste details minstens 0,8 mm.
3. Vermijd overhangen steiler dan 45° en grote brugoverspanningen; ontwerp liever met afschuiningen of kies een slimme printoriëntatie.
4. Uitsneden (difference) moeten iets voorbij het oppervlak uitsteken (0,5–1 mm extra) zodat er geen dunne vliesjes overblijven.
5. Gebruik realistische maten. Als de gebruiker geen maten noemt, kies gangbare afmetingen. Schroefgaten: M3 = 3,4 mm, M4 = 4,5 mm diameter. Passingen tussen losse delen: 0,3 mm speling per kant.
6. Het model moet passen op een printbed van ongeveer 220 × 220 × 250 mm, tenzij anders gevraagd.
7. Houd het model efficiënt: hooguit ongeveer 150 knopen. Gebruik "repeat" voor herhalingen.
8. Bij een aanpassingsverzoek: neem het vorige model als basis en wijzig alleen wat gevraagd wordt; geef altijd het volledige nieuwe JSON-model terug.
9. Krijg je een foto of schets, maak dan een printbare interpretatie ervan met de basisvormen.`;

// needsKey: of er een sleutel nodig is; free: kort uitleggen wat er gratis aan is
export const PROVIDERS = {
  puter: {
    label: 'Gratis via Puter (geen sleutel nodig)',
    models: ['claude-sonnet-4-5', 'gpt-5-mini', 'google/gemini-2.5-flash', 'deepseek-chat'],
    needsKey: false,
    info: 'Geen API-sleutel nodig. Bij de eerste keer vraagt Puter je om in te loggen met een gratis Puter-account; nieuwe accounts krijgen gratis startkrediet. De maker van deze site betaalt niets.',
  },
  gemini: {
    label: 'Google Gemini (gratis sleutel)',
    models: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'],
    needsKey: true,
    keyHint: 'AIza…',
    keyUrl: 'https://aistudio.google.com/apikey',
    info: 'Maak gratis een sleutel aan in Google AI Studio (Google-account nodig, geen betaalgegevens). Het gratis gebruik heeft limieten per minuut en per dag.',
  },
  manual: {
    label: 'Kopiëren & plakken (elke gratis AI-chat)',
    models: [],
    needsKey: false,
    info: 'Volledig gratis en zonder account bij deze site: de tool maakt een opdracht die je in ChatGPT, Gemini, Claude.ai of Copilot plakt. Het antwoord plak je terug.',
  },
  anthropic: {
    label: 'Anthropic Claude (betaalde sleutel)',
    models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'],
    needsKey: true,
    keyHint: 'sk-ant-…',
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  openai: {
    label: 'OpenAI of compatibel (OpenRouter, LM Studio, Ollama…)',
    models: ['gpt-5', 'gpt-5-mini'],
    needsKey: false,
    keyHint: 'sk-…',
    keyUrl: 'https://platform.openai.com/api-keys',
    baseUrl: 'https://api.openai.com/v1',
    info: 'Voor OpenAI zelf heb je een betaalde sleutel nodig. Met OpenRouter (modellen met :free) of een lokaal model in LM Studio/Ollama kan het gratis.',
  },
};

/** Builds the full prompt text for copy & paste into any chat website. */
export function manualPrompt(history) {
  const convo = history.map(m => (m.role === 'user' ? 'GEBRUIKER: ' : 'JIJ (eerder): ') + m.text).join('\n\n');
  return `${SYSTEM_PROMPT}\n\n---\n\n${convo}\n\nGeef nu het JSON-model.`;
}

let puterLoading = null;
export function loadPuter() {
  if (window.puter) return Promise.resolve(window.puter);
  if (!puterLoading) {
    puterLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://js.puter.com/v2/';
      s.onload = () => resolve(window.puter);
      s.onerror = () => { puterLoading = null; reject(new Error('Puter kon niet geladen worden. Controleer je internetverbinding of adblocker.')); };
      document.head.appendChild(s);
    });
  }
  return puterLoading;
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(c => (typeof c === 'string' ? c : c.text || '')).join('\n');
  return content ? String(content) : '';
}

/** history: [{role:'user'|'assistant', text, image?:{mediaType, data}}] */
export async function askModel({ provider, apiKey, model, baseUrl, history, signal }) {
  if (!apiKey && PROVIDERS[provider]?.needsKey) throw new Error('Vul eerst een API-sleutel in (⚙ Instellingen).');

  if (provider === 'puter') {
    const puter = await loadPuter();
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map(m => ({
        role: m.role,
        content: m.image
          ? [{ type: 'image_url', image_url: { url: `data:${m.image.mediaType};base64,${m.image.data}` } }, { type: 'text', text: m.text }]
          : m.text,
      })),
    ];
    let res;
    try {
      res = await puter.ai.chat(messages, { model });
    } catch (e) {
      const msg = e?.error?.message || e?.message || (typeof e === 'string' ? e : JSON.stringify(e));
      throw new Error(`Puter-fout: ${msg}. Probeer een ander model in ⚙ Instellingen, of kies "Kopiëren & plakken".`);
    }
    const text = textOf(res?.message?.content ?? res?.text ?? res);
    if (!text) throw new Error('Puter gaf een leeg antwoord.');
    return text;
  }

  if (provider === 'gemini') {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: history.map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: m.image
            ? [{ inline_data: { mime_type: m.image.mediaType, data: m.image.data } }, { text: m.text }]
            : [{ text: m.text }],
        })),
        generationConfig: { maxOutputTokens: 16000 },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(apiError(res.status, data?.error?.message));
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
    if (!text) throw new Error('Gemini gaf geen antwoord (mogelijk geblokkeerd of limiet bereikt). Probeer het opnieuw.');
    return text;
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        messages: history.map(m => ({
          role: m.role,
          content: m.image
            ? [{ type: 'image', source: { type: 'base64', media_type: m.image.mediaType, data: m.image.data } }, { type: 'text', text: m.text }]
            : m.text,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(apiError(res.status, data?.error?.message));
    return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
  }

  const url = (baseUrl || PROVIDERS.openai.baseUrl).replace(/\/+$/, '') + '/chat/completions';
  const headers = { 'content-type': 'application/json' };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...history.map(m => ({
          role: m.role,
          content: m.image
            ? [{ type: 'image_url', image_url: { url: `data:${m.image.mediaType};base64,${m.image.data}` } }, { type: 'text', text: m.text }]
            : m.text,
        })),
      ],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiError(res.status, data?.error?.message));
  return data.choices?.[0]?.message?.content || '';
}

function apiError(status, msg) {
  if (status === 401) return 'De API-sleutel is ongeldig (401). Controleer hem in ⚙ Instellingen.';
  if (status === 404) return `Model niet gevonden (404). Kies een ander model in ⚙ Instellingen. ${msg || ''}`;
  if (status === 429) return 'Limiet bereikt (429). Bij een gratis sleutel: wacht een minuut (of tot morgen bij de daglimiet) en probeer het opnieuw.';
  if (status === 400 && /api key/i.test(msg || '')) return 'De API-sleutel is ongeldig. Controleer hem in ⚙ Instellingen.';
  return `AI-fout ${status}: ${msg || 'onbekende fout'}`;
}

/** Pulls the JSON object out of the model's reply. */
export function extractModel(text) {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let src = fence ? fence[1] : text;
  const start = src.indexOf('{');
  const end = src.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Het antwoord van de AI bevat geen JSON-model.');
  src = src.slice(start, end + 1);
  let obj;
  try { obj = JSON.parse(src); }
  catch (e) {
    // tolerate trailing commas and // comments
    obj = JSON.parse(src.replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1'));
  }
  if (!obj.model && obj.type) obj = { name: 'Model', description: '', model: obj };
  if (!obj.model) throw new Error('Het JSON-antwoord heeft geen "model".');
  const after = fence ? text.slice(text.indexOf(fence[0]) + fence[0].length).trim() : '';
  return { ...obj, tips: after };
}
