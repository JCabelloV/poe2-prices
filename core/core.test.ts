// npm test   (datos mínimos inventados; los reales están en demo.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBook, type SourceType } from "./book.ts";
import type { Resource } from "./cached.ts";
import { estimate, forget, remember, type Listing } from "./compare.ts";
import { loadLeagues } from "./leagues.ts";
import { estimateNotes, keyText, money, rangeText } from "./messages.ts";
import { add, EMPTY, reviewRares, valueSession } from "./session.ts";

const HOUR = 3_600_000;
const core = { primary: "divine", rates: { exalted: 100 } };
const flat = { data: [0, 0, 0, 0, 0, 0, 0] };
const good = (type: string): unknown => type.startsWith("Unique")
  ? { core, lines: type === "UniqueWeapons" ? [
      { name: "Foo", baseType: "Bow", primaryValue: 2, listingCount: 500, sparkLine: flat },
      { name: "Raro", baseType: "Bow", primaryValue: 2, listingCount: 19, sparkLine: flat },
      { name: "Sube", baseType: "Bow", primaryValue: 2, listingCount: 500, sparkLine: { data: [0, null, 0, 0, 0, 0, 200] } },
      { name: "Baja", baseType: "Bow", primaryValue: 2, listingCount: 500, sparkLine: { data: [0, 0, 0, 0, 0, 0, -90] } },
    ] : [{ name: type, baseType: "x", primaryValue: 1, listingCount: 500, sparkLine: flat }] }
  : { core, items: [{ id: "a", name: type === "Currency" ? "Exalted Orb" : type }, { id: "g", name: "Uncut Skill Gem (Level 19)" }],
      lines: ["a", "g"].map((id) => ({ id, primaryValue: 0.01, volumePrimaryValue: 1, sparkline: flat })) };

function world(download: (type: string) => unknown = good) {
  const w = { now: 0, calls: 0, download, cache: new Map<string, unknown>() };
  const resourceOf = (type: SourceType): Resource => ({
    now: () => w.now,
    download: async () => (w.calls++, w.download(type)),
    readCache: async () => w.cache.get(type) ?? null,
    writeCache: async (snapshot) => void w.cache.set(type, snapshot),
  });
  return Object.assign(w, { load: () => loadBook(resourceOf) });
}
const unique = (name: string, base = "Bow") => `Item Class: Bows\nRarity: Unique\n${name}\n${base}\n--------\nItem Level: 80`;
const orbs = (size: string) => `Item Class: Stackable Currency\r\nRarity: Currency\r\nExalted Orb\r\n--------\r\nStack Size: ${size}\r\n`;
const session = (...raws: string[]) => raws.reduce(add, EMPTY);
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("suma copias repetidas, y la sesión anterior sigue valiendo lo mismo", async () => {
  const book = await world().load();
  const before = session(orbs("9/20"), orbs("9/20"));
  near(valueSession(add(before, unique("Foo")), book).total.div, 2.18);
  near(valueSession(before, book).total.ex, 18);
});

test("lo que no es un objeto no deja rastro, y otro idioma no guarda texto", () => {
  for (const raw of ["", "hola", "clave: 123", "Título\n--------\nprivado", "Item Class: a\nRarity: Unique\nprivado"]) assert.equal(add(EMPTY, raw), EMPTY);
  assert.doesNotMatch(JSON.stringify(session("Clase de objeto: Cinturones\nRareza: Único\nSECRETO\n--------\nSECRETO")), /SECRETO|Cinturones/);
});

test("cantidades: miles, ilegibles y nivel de gema", async () => {
  const book = await world().load();
  assert.equal(valueSession(session(orbs("1,234/20")), book).lines[0].qty, 1234);
  for (const bad of ["0/20", "abc/20", "9007199254740999/20"]) assert.equal(valueSession(session(orbs(bad)), book).unpriced[0].reason, "unreadable");
  const gem = "Item Class: Uncut Skill Gems\nRarity: Currency\nUncut Skill Gem\n--------\nLevel: 19";
  assert.equal(valueSession(session(gem), book).lines.length, 1);
});

test("avisos: pocos anuncios, subida y más de lo que se comercia; una bajada no avisa", async () => {
  const book = await world().load();
  const kinds = (raw: string) => valueSession(session(raw), book).lines[0].doubts.map((d) => d.kind);
  assert.deepEqual(kinds(unique("Foo")), []);
  assert.deepEqual(kinds(unique("Raro")), ["few-ads"]);
  assert.deepEqual(kinds(unique("Sube")), ["spike"]);
  assert.deepEqual(kinds(unique("Baja")), []);
  assert.deepEqual(kinds(orbs("9/20")), []);
  assert.deepEqual(kinds(orbs("101/20")), ["more-than-market"]);
});

test("sin precio: otra base, no listado y sin identificar son motivos distintos", async () => {
  const report = valueSession(session(unique("Foo", "Runemastered Bow"), unique("Nadie"), "Item Class: Bows\nRarity: Unique\nBow\n--------\nUnidentified"), await world().load());
  assert.deepEqual(report.unpriced.map((g) => g.reason), ["unidentified", "other-base", "not-listed"]);
  assert.equal(report.total.div, 0);
});

test("caché de una hora", async () => {
  const w = world();
  await w.load();
  const first = w.calls;
  w.now = HOUR - 1;
  await w.load();
  assert.equal(w.calls, first);
  w.now = HOUR;
  await w.load();
  assert.equal(w.calls, 2 * first);
});

test("una respuesta mala nunca lanza ni pisa la caché buena", async () => {
  const bad: Record<string, () => unknown> = {
    network: () => { throw new Error("HTTP 500"); },
    empty: () => ({ core, lines: [] }),
    nulo: () => null,
    lineaNula: () => ({ core, lines: [null], items: [null] }),
    precioTexto: () => ({ core, lines: [{ name: "Foo", baseType: "Bow", primaryValue: "5" }] }),
  };
  for (const [name, download] of Object.entries(bad)) {
    const w = world();
    await w.load();
    w.now = 2 * HOUR;
    w.download = download;
    const book = await w.load();
    assert.ok(book.sources.every((s) => s.state === "old" && s.at === 0), name);
    assert.equal((w.cache.get("Currency") as { at: number }).at, 0, name);
    near(valueSession(session(orbs("9/20")), book).total.ex, 9);
  }
});

test("un histórico malformado conserva el precio, y una caché corrupta se ignora", async () => {
  const w = world(() => ({ core, lines: [{ name: "Foo", baseType: "Bow", primaryValue: 2, listingCount: 500, sparkLine: { data: {} } }] }));
  for (const junk of ["x", { at: "ayer" }, { at: 0, data: { core, lines: [null] } }]) {
    w.cache.set("UniqueWeapons", junk);
    near(valueSession(session(unique("Foo")), await w.load()).total.div, 2);
  }
});

test("sin red ni caché no se afirma que el objeto no tenga precio", async () => {
  const book = await world(() => { throw new Error("sin red"); }).load();
  const [group] = valueSession(session(orbs("9/20")), book).unpriced;
  assert.equal(group.reason, "source-down");
  assert.equal(group.items[0].qty, 9);
});

test("ligas: misma tolerancia a fallos que los precios", async () => {
  let cache: unknown = null;
  let now = 0;
  const load = (download: () => Promise<unknown>) => loadLeagues({ now: () => now, download, readCache: async () => cache, writeCache: async (s) => void (cache = s) });
  assert.deepEqual(await load(async () => ({ error: "x" })), { state: "missing", problem: "invalid" });
  const first = await load(async () => [{ id: "Nueva", name: "Nueva" }, null, { id: 3 }, { id: "Standard", name: "Estándar" }]);
  assert.deepEqual(first, { state: "fresh", value: [{ id: "Nueva", name: "Nueva" }, { id: "Standard", name: "Estándar" }] });
  now = 2 * HOUR;
  const later = await load(() => Promise.reject(new Error("sin red")));
  assert.equal(later.state, "old");
  assert.deepEqual(later.state === "old" && later.value.map((l) => l.id), ["Nueva", "Standard"]);
});

test("una liga que cotiza en exalted se valora igual que una en divine", async () => {
  const inExalted = { core: { primary: "exalted", rates: { divine: 0.05 } }, items: [{ id: "a", name: "Exalted Orb" }], lines: [{ id: "a", primaryValue: 1, volumePrimaryValue: 100, sparkline: flat }] };
  const book = await world((type) => (type === "Currency" ? inExalted : { core, lines: [] })).load();
  const report = valueSession(session(orbs("20/20")), book);
  near(report.total.div, 1);
  near(report.total.ex, 20);
  assert.deepEqual(report.lines[0].doubts, []);
});

const rare = (itemClass: string, ...mods: string[]) => `Item Class: ${itemClass}\nRarity: Rare\nDoom Song\nBase\n--------\nItem Level: 80\n--------\n{ Implicit Modifier — Life }\n+30(20-30) to maximum Life\n--------\n${mods.join("\n")}`;
const LIFE = '{ Prefix Modifier "Fecund" (Tier: 1) — Life }\n+125(120-139) to maximum Life';
const FAST = '{ Prefix Modifier "x" (Tier: 1) — Speed }\n35% increased Movement Speed';
const FIRE = (value: number) => `{ Desecrated Suffix Modifier "of the Volcano" (Tier: 3) — Fire, Resistance }\n+${value}(31-45)% to Fire Resistance (desecrated)`;
const COLD = '{ Suffix Modifier "x" (Tier: 2) }\n+40(36-40)% to Cold Resistance';
const mods = (...texts: string[]) => texts.map((text) => `{ Prefix Modifier "x" (Tier: 3) }\n${text}`);
const review = (raw: string) => reviewRares(session(raw))[0].verdict;
const level = (itemClass: string, ...texts: string[]) => review(rare(itemClass, ...mods(...texts))).level;

test("raros: vida, velocidad y resistencias sumadas son tres señales, y se dice qué marcar", () => {
  const item = session(rare("Boots", FIRE(32), LIFE, COLD, FAST))[0];
  assert.ok(item.kind === "rare");
  const v = reviewRares([item])[0].verdict;
  assert.equal(v.level, "high");
  assert.deepEqual(v.search.map((k) => keyText(k, item)).sort(), ["# to maximum Life: mínimo 113", "#% increased Movement Speed: mínimo 32", "resistencias elementales, sumadas: mínimo 65"]);
});

test("raros: los niveles de habilidades bastan solos, y dos señales piden comprobarlo", () => {
  assert.equal(level("Amulets", "+1 to Level of all Melee Skills"), "high");
  assert.equal(level("Wands", "+3 to Level of all Fire Spell Skills"), "high");
  assert.equal(level("Wands", "+1 to Level of all Fire Spell Skills"), "none");
  assert.equal(level("Boots", "+130 to maximum Life", "35% increased Movement Speed"), "look");
  assert.equal(level("Boots", "+20 to maximum Life", "+30 to Strength", "+90 to Stun Threshold"), "none");
});

test("raros: reglas de la versión 1.0", () => {
  assert.equal(level("Wands", "55% more Spell Damage", "28% increased Cast Speed", "70% increased Critical Hit Chance for Spells"), "high");
  assert.equal(level("Bows", "170% increased Physical Damage", "60% increased Critical Hit Chance", "18% increased Attack Speed"), "high");
  for (const type of ["Crest Shields", "Tower Shields", "Traps"]) assert.equal(level(type, "+1 to Strength"), "none");
  assert.equal(level("Jewels", "10% increased Attack Damage"), null);
});

test("una moneda de Prospero no se esconde entre los mágicos", async () => {
  const coin = "Item Class: x\nRarity: Magic\nProspero's Coin - Thrilling Chase\n--------\nItem Level: 80";
  assert.equal(valueSession(session(coin), await world().load()).unpriced[0].reason, "coin");
});

test("raros: sin detalle, sin identificar o sin reglas se dice por qué, y sin precios se revisan igual", async () => {
  const book = await world().load();
  const reason = (raw: string) => valueSession(session(raw), book).unpriced[0].reason;
  assert.equal(reason("Item Class: Rings\nRarity: Rare\nDoom Song\nIron Ring\n--------\n+5 to maximum Life"), "no-details");
  assert.equal(reason("Item Class: Rings\nRarity: Rare\nIron Ring\n--------\nUnidentified"), "unidentified");
  assert.equal(reason(rare("Waystones", LIFE)), "no-rules");
  assert.deepEqual(valueSession(session(rare("Belts", LIFE)), book).unpriced, []);
});

// Un cinturón con esa vida y, si es un anuncio, su precio.
const belt = (life: number, note = "", name = `Cinto ${life} ${note}`, ...more: string[]) => {
  const raw = rare("Belts", ...mods(`+${life}(1-200) to maximum Life`), FIRE(32), ...more).replace("Doom Song", name);
  const r = session(note ? `${raw}\n--------\nNote: ${note}` : raw)[0];
  assert.ok(r.kind === "rare");
  return r;
};
const market = (...listings: ReturnType<typeof belt>[]) => listings.reduce<Listing[]>((m, l) => remember(m, l, 0), []);
const asking = (...divines: number[]) => market(...divines.map((d, i) => belt(95, `~b/o ${d} divine`, `Cinto ${i}`)));

test("precio: el más barato de tres que coinciden, y lo que quede por debajo se avisa", async () => {
  const book = await world().load();
  const e = estimate(belt(100), asking(110, 1, 105, 95, 100), book);
  assert.ok(e.kind === "price");
  assert.deepEqual([e.div, e.high, e.below.map((m) => m.div)], [95, 105, [1]]);
  const [first] = estimateNotes(e, belt(100), book, "divine", 0);
  assert.match(first, /hay uno parecido desde 1 div/);
});

test("precio: un anuncio peor no cuenta, pida lo que pida", async () => {
  const book = await world().load();
  assert.deepEqual(estimate(belt(100), market(belt(50, "~b/o 3000 divine")), book), { kind: "none", seen: 1, matches: [] });
  const e = estimate(belt(100), [...asking(2, 2, 2), ...market(belt(50, "~b/o 0.1 divine"))], book);
  assert.deepEqual(e.kind === "price" && [e.div, e.below], [2, []]);
});

test("precio: sin acuerdo solo hay rango; con uno o dos, techo si es igual o mejor", async () => {
  const book = await world().load();
  const range = estimate(belt(100), asking(5, 40, 300), book);
  assert.deepEqual(range.kind === "range" && [range.low, range.high], [5, 300]);
  const about = estimate(belt(100), asking(3), book);
  assert.deepEqual(about.kind === "about" && about.div, 3);
  const ceiling = estimate(belt(100), [...asking(3), ...market(belt(120, "~price 400 exalted"))], book);
  assert.deepEqual(ceiling.kind === "at-most" && ceiling.div, 4);
});

test("precio: lo bueno del tuyo que no tiene ninguno de los tres se dice", async () => {
  const book = await world().load();
  // Cuatro claves con señal: la búsqueda usa tres, y la vida, la más floja, queda fuera.
  const strong = mods("+27% to Chaos Resistance", "+42% to Cold Resistance", "+44% to Lightning Resistance", "38% increased Flask Charges gained");
  const mine = belt(130, "", "Mío", ...strong);
  const trio = (life: number) => market(...[1, 2, 3].map((i) => belt(life, "~b/o 2 divine", `Otro ${i}`, ...strong)));
  const e = estimate(mine, trio(20), book);
  assert.ok(e.kind === "price" && e.plus);
  assert.equal(keyText(e.plus, mine), "# to maximum Life: mínimo 117");
  const same = estimate(mine, trio(130), book);
  assert.ok(same.kind === "price" && same.plus === null);
});

test("precio: sin anuncios, de otro tipo, otra defensa u otra moneda no se inventa", async () => {
  const book = await world().load();
  assert.deepEqual(estimate(belt(100), [], book), { kind: "none", seen: 0, matches: [] });
  assert.equal(estimate(belt(100), market(belt(98, "~b/o 5 mirror"), belt(97, "~b/o 1/2 divine")), book).kind, "none");
  assert.equal(estimate({ ...belt(100), itemClass: "Rings" }, market(belt(99, "~b/o 1 divine")), book).kind, "none");
  const gloves = (totals: object) => ({ ...belt(100, "~b/o 1 divine"), itemClass: "Gloves", totals });
  assert.equal(estimate(gloves({ armour: 100 }), market(gloves({ evasion: 100 })), book).kind, "none");
  assert.equal(estimate(gloves({ armour: 100 }), market(gloves({ armour: 100 })), book).kind, "at-most");
});

test("precio: se avisa si los anuncios tienen más de un día", async () => {
  const book = await world().load();
  const notes = (now: number) => estimateNotes(estimate(belt(100), asking(3), book), belt(100), book, "auto", now).join();
  assert.doesNotMatch(notes(HOUR), /más de un día/);
  assert.match(notes(25 * HOUR), /más de un día/);
});

test("moneda: la elegida se respeta, y sin saber el cambio se usa la automática", () => {
  const m = { div: 0.5, ex: 150, chaos: 14 };
  assert.deepEqual((["auto", "divine", "chaos", "exalted"] as const).map((u) => money(m, u)), ["150 ex", "0,5 div", "14 chaos", "150 ex"]);
  assert.equal(money({ ...m, chaos: 0 }, "chaos"), "150 ex");
  assert.equal(rangeText({ div: 0.5, ex: 150, chaos: 14 }, { div: 2, ex: 600, chaos: 56 }, "auto"), "0,5 a 2 div");
});

test("anuncios: repetir actualiza el precio, caducan en una semana y no son objetos tuyos", async () => {
  const twice = market(belt(100, "~b/o 5 divine", "A"), belt(100, "~b/o 3 divine", "A"));
  assert.deepEqual(twice.map((l) => l.ask?.amount), [3]);
  assert.deepEqual(forget(twice, belt(100, "", "A")), []);
  assert.equal(remember(twice, belt(90, "~b/o 1 divine"), 8 * 24 * HOUR).length, 1);
  assert.deepEqual(reviewRares([belt(100, "~b/o 5 divine")]), []);
});

test("el formato simple de Ctrl+C también sirve, y es el mismo anuncio que con detalle", async () => {
  const plain = session("Item Class: Belts\nRarity: Rare\nCinto 100\nBase\n--------\nItem Level: 80\n--------\n+30 to maximum Life (implicit)\n--------\n+100 to maximum Life\n+32% to Fire Resistance (desecrated)\n--------\nCorrupted\n--------\nNote: ~b/o 2 divine")[0];
  assert.ok(plain.kind === "rare");
  assert.deepEqual(plain.mods.map((m) => m.text), ["+100 to maximum Life", "+32% to Fire Resistance"]);
  assert.equal(market(belt(100, "~b/o 5 divine", "Cinto 100"), plain).length, 1);
  assert.equal(estimate(belt(100), market(plain), await world().load()).matches[0].better, true);
});

test("armas y armaduras se comparan por su total, con la base incluida", () => {
  const raw = "Item Class: Bows\nRarity: Rare\nA\nB\n--------\nPhysical Damage: 76-124 (augmented)\nElemental Damage: 27-33 (fire), 5-15 (cold)\nAttacks per Second: 1.50\n--------\n" + LIFE;
  const [bow] = session(raw);
  assert.deepEqual(bow.kind === "rare" && bow.totals, { physicalDps: 150, elementalDps: 60 });
});
