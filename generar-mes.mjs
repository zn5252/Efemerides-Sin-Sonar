// Genera un borrador de efemérides musicales para el mes actual (o el que se pase como argumento)
// y lo fusiona dentro de data.json. Se ejecuta automáticamente vía GitHub Actions el día 1 de cada mes.
// El resultado SIEMPRE queda como Pull Request para revisión humana antes de publicarse.

import { readFile, writeFile } from 'fs/promises';

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

const targetMonth = process.argv[2] ? parseInt(process.argv[2], 10) : (new Date().getMonth() + 1);
const nombreMes = MESES[targetMonth - 1];

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('Falta la variable de entorno GEMINI_API_KEY');
  process.exit(1);
}

const prompt = `Eres un investigador musical riguroso. Necesito efemérides musicales REALES y verificables para el mes de ${nombreMes} (mes número ${targetMonth}), repartidas en tres categorías:
- "intl": hitos de la música internacional (nacimientos, fallecimientos, lanzamientos de discos, conciertos históricos).
- "latam": hitos de música latinoamericana.
- "cl": hitos de música chilena específicamente.

Reglas estrictas:
1. Solo incluye hechos de los que estés realmente seguro (fecha, año y datos correctos). Si tienes dudas sobre el día exacto, NO lo incluyas.
2. Entre 5 y 8 entradas por categoría.
3. Responde ÚNICAMENTE con un array JSON válido, sin texto adicional, con este formato exacto por entrada:
{"day": <número de día 1-31>, "year": <año o null si es un evento anual sin año>, "cat": "intl"|"latam"|"cl", "type": "nacimiento"|"fallecimiento"|"lanzamiento"|"evento", "title": "<título corto>", "desc": "<una frase de contexto>"}

Responde solo el array JSON.`;

async function generar() {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2 }
    })
  });

  if (!res.ok) {
    throw new Error(`Error de la API: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const clean = text.replace(/```json|```/g, '').trim();

  let entradas;
  try {
    entradas = JSON.parse(clean);
  } catch (e) {
    console.error('La IA no devolvió JSON válido:', text);
    process.exit(1);
  }

  // Marcamos todo como pendiente de revisión
  entradas = entradas.map(e => ({ ...e, revisar: true }));

  const dataPath = new URL('../data.json', import.meta.url);
  const actual = JSON.parse(await readFile(dataPath, 'utf-8'));
  actual[String(targetMonth)] = entradas;

  await writeFile(dataPath, JSON.stringify(actual, null, 2), 'utf-8');
  console.log(`Borrador de ${nombreMes} generado con ${entradas.length} entradas. Revisa data.json antes de aprobar el Pull Request.`);
}

generar();
