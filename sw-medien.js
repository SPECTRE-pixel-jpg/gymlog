// Übungsvideos im Service Worker: einmal ganz holen, speichern und danach stückweise ausliefern.
// Safari fragt Videos nur in Stücken an (Range) und spielt sie ohne passende Teilantwort (206) nicht ab.
// build.js setzt diese Datei in docs/sw.js ein; die Testseite videotest/ lädt sie direkt.
const MEDIEN_SPEICHER = self.MEDIEN_NAME || "gymlog-medien";
const holtGerade = new Map();   // Adresse -> laufender Abruf, damit dasselbe Video nie doppelt geladen wird

// Adresse ohne ?… und #…
const videoAdresse = adresse => { const u = new URL(adresse); return u.origin + u.pathname; };

// Holt das ganze Video vom Server und speichert es. Erst wenn alles da ist, wird gespeichert: nie ein halbes Video.
async function ladeVideo(adresse) {
  const antwort = await fetch(adresse, { cache: "no-store" });
  if (antwort.status !== 200) return antwort;
  const inhalt = await antwort.blob();
  const ganz = () => new Response(inhalt, { headers: { "Content-Type": "video/mp4", "Content-Length": String(inhalt.size) } });
  try { await (await caches.open(MEDIEN_SPEICHER)).put(adresse, ganz()); } catch (e) { /* Speicher voll: läuft trotzdem, nur nicht offline */ }
  return ganz();
}

// Schneidet das angefragte Stück aus dem Video (bereich wie "bytes=0-1", "bytes=100-" oder "bytes=-50")
async function videoStueck(antwort, bereich) {
  const [, von, bis] = bereich.match(/^bytes=(\d*)-(\d*)$/) || [];
  if (!von && !bis) return antwort;   // unbekannte Schreibweise: das ganze Video
  const inhalt = await antwort.blob();
  const n = inhalt.size;
  const start = von ? Number(von) : Math.max(0, n - Number(bis));
  const ende = von && bis ? Math.min(Number(bis), n - 1) : n - 1;
  if (start > ende) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${n}` } });
  return new Response(inhalt.slice(start, ende + 1), { status: 206, headers: {
    "Content-Type": "video/mp4", "Content-Length": String(ende - start + 1), "Content-Range": `bytes ${start}-${ende}/${n}`, "Accept-Ranges": "bytes"
  } });
}

// Antwort auf eine Videoanfrage: aus dem Speicher, sonst aus dem Netz
async function videoAntwort(anfrage) {
  const adresse = videoAdresse(anfrage.url);
  let antwort = await caches.open(MEDIEN_SPEICHER).then(s => s.match(adresse)).catch(() => undefined);
  if (!antwort) {
    if (!holtGerade.has(adresse)) holtGerade.set(adresse, ladeVideo(adresse).finally(() => holtGerade.delete(adresse)));
    antwort = (await holtGerade.get(adresse)).clone();
  }
  const bereich = anfrage.headers.get("Range");
  return bereich && antwort.status === 200 ? videoStueck(antwort, bereich) : antwort;
}

// Löscht gespeicherte Videos, die nicht mehr in der Liste stehen (Adressen wie "./uebungen/latzug-1a2b3c4d.mp4")
async function raeumeMedienAuf(liste) {
  const bleibt = new Set(liste.map(d => new URL(d, self.location.href).href));
  const speicher = await caches.open(MEDIEN_SPEICHER);
  await Promise.all((await speicher.keys()).filter(a => !bleibt.has(a.url)).map(a => speicher.delete(a)));
}
