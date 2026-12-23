// Übernimmt fertige Übungsvideos aus dem Nachbarordner gymlog-animation und macht die Vorschaubilder.
// Aufruf: node medien.js latzug curls …   (Namen wie in gymlog-animation/bilder/videos; ohne Namen wird nur die Liste neu geschrieben)
// Mit --muskeln werden zusätzlich die 15 Muskelbilder aus gymlog-animation/bilder/muskeln übernommen (muskel-<name>.webp).
// Danach steht in gym-app.html in der Zeile "const MEDIEN", welche Übung ein Video hat.
const fs = require("node:fs");
const path = require("node:path");

const BILDER = path.join(__dirname, "..", "gymlog-animation", "bilder");
const MEDIEN = path.join(__dirname, "medien");
const APP = path.join(__dirname, "gym-app.html");
const KENNUNG = { kniebeuge: "kniebeugen", klimmzug: "klimmzuege", curls: "bizepscurls" };   // Dateien, die anders heißen als die Übung in der App

const MUSKELBILDER = ["brust", "lat", "trap", "ruecken", "dv", "ds", "dh", "biz", "triz", "ua", "bauch", "quad", "ham", "glut", "wade"];

// Verkleinert ein Bild auf groesse x groesse (WebP), in Schritten, damit es scharf bleibt
const verkleinere = (page, datei, groesse) => page.evaluate(async ({ png, groesse }) => {
  let quelle = new Image();
  quelle.src = "data:image/png;base64," + png;
  await quelle.decode();
  const male = (von, g) => {
    const c = document.createElement("canvas");
    c.width = c.height = g;
    const stift = c.getContext("2d");
    stift.imageSmoothingQuality = "high";
    stift.drawImage(von, 0, 0, g, g);
    return c;
  };
  while (quelle.width / 2 >= groesse) quelle = male(quelle, quelle.width / 2);
  return male(quelle, groesse).toDataURL("image/webp", 0.8).split(",")[1];
}, { png: fs.readFileSync(datei).toString("base64"), groesse }).then(webp => Buffer.from(webp, "base64"));

(async () => {
  fs.mkdirSync(MEDIEN, { recursive: true });
  const muskeln = process.argv.includes("--muskeln");
  const namen = process.argv.slice(2).filter(n => n !== "--muskeln");
  if (namen.length > 0 || muskeln) {
    const { chromium } = require("playwright");
    const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
    const page = await browser.newPage();
    for (const name of namen) {
      const ziel = path.join(MEDIEN, KENNUNG[name] || name);
      fs.writeFileSync(ziel + ".webp", await verkleinere(page, path.join(BILDER, "anim_" + name, "bild_000.png"), 360));
      fs.copyFileSync(path.join(BILDER, "videos", name + ".mp4"), ziel + ".mp4");
    }
    for (const m of muskeln ? MUSKELBILDER : []) fs.writeFileSync(path.join(MEDIEN, `muskel-${m}.webp`), await verkleinere(page, path.join(BILDER, "muskeln", m + ".png"), 240));
    await browser.close();
  }
  const ids = fs.readdirSync(MEDIEN).filter(d => d.endsWith(".mp4")).map(d => d.slice(0, -4)).sort();
  const liste = Object.fromEntries(ids.map(id => [id, [`medien/${id}.webp`, `medien/${id}.mp4`]]));
  const html = fs.readFileSync(APP, "utf8");
  if (!/^const MEDIEN = .*$/m.test(html)) throw new Error("Zeile const MEDIEN fehlt in gym-app.html");
  fs.writeFileSync(APP, html.replace(/^const MEDIEN = .*$/m, () => `const MEDIEN = ${JSON.stringify(liste)};`));
  console.log(`${ids.length} Übungsvideos: ${ids.join(", ")}`);
})().catch(e => { console.error(e.message); process.exit(1); });
