// npm test   (datos mínimos inventados; los reales están en demo.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBook, type SourceType } from "./book.ts";
import type { Resource } from "./cached.ts";
import { estimate, forget, remember, type Listing } from "./compare.ts";
import { loadLeagues } from "./leagues.ts";
import { money, rangeText } from "./messages.ts";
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
const LIFE = '{ Prefix Modifier "Fecund" (Tier: 1) — Life }\n+161(150-174) to maximum Life';
const FAST = '{ Suffix Modifier "of Speed" (Tier: 1) — Speed }\n35% increased Movement Speed';
const FIRE = (tier: number) => `{ Desecrated Suffix Modifier "of the Volcano" (Tier: ${tier}) — Fire, Resistance }\n+32(31-35)% to Fire Resistance (desecrated)`;
const review = (raw: string) => reviewRares(session(raw))[0].verdict;

test("raros: tres modificadores buenos para el mismo comprador prometen, y se dice cuáles buscar", () => {
  const v = review(rare("Boots", FIRE(3), LIFE, FAST));
  assert.equal(v.level, "high");
  assert.deepEqual(v.search.map((m) => m.text), ["+161 to maximum Life", "35% increased Movement Speed", "+32% to Fire Resistance"]);
});

test("raros: ni las botas lentas, ni los niveles bajos, ni lo que sirve a compradores distintos", () => {
  assert.equal(review(rare("Boots", LIFE, FIRE(1))).missing, "#% increased Movement Speed");
  assert.equal(review(rare("Belts", LIFE.replace("Tier: 1", "Tier: 8"), FIRE(7))).level, "cheap");
  const fire = '{ Prefix Modifier "a" (Tier: 1) }\n90(80-90)% increased Fire Damage';
  const cold = '{ Prefix Modifier "b" (Tier: 1) }\n90(80-90)% increased Cold Damage';
  assert.equal(review(rare("Wands", fire, cold)).level, "cheap");
});

// Precios dichos por un jugador el 2026-12-22 (1 divine = 28 chaos = 303 exalted).
test("raros con precio conocido: el orden de los veredictos sigue al de los precios", () => {
  const mods = (...list: [number, string][]) => list.map(([tier, text]) => `{ Prefix Modifier "x" (Tier: ${tier}) }\n${text}`);
  const mace = review(rare("One Hand Maces", ...mods([2, "+3 to Level of all Melee Skills"], [4, "118% increased Physical Damage"], [4, "Adds 5 to 103 Lightning Damage"],
    [5, "Adds 22 to 37 Cold Damage"], [1, "Leeches 8.21% of Physical Damage as Mana"], [5, "Gain 12 Mana per enemy killed"])));
  const chest = review(rare("Body Armours", ...mods([2, "+125 to Evasion Rating\n+42 to maximum Energy Shield"], [2, "97% increased Evasion and Energy Shield"],
    [3, "+27 to Dexterity"], [3, "60 to 63 Physical Thorns damage"], [6, "9.3 Life Regeneration per second"], [8, "+7% to Cold Resistance"])));
  const gloves = review(rare("Gloves", ...mods([4, "25% increased Evasion and Energy Shield\n+22 to maximum Life"], [4, "+29% to Cold Resistance"],
    [7, "Adds 7 to 13 Fire damage to Attacks"], [5, "+62 to maximum Mana"], [1, "Gain 5 Life per Enemy Hit with Attacks"], [2, "Leech 7.71% of Physical Attack Damage as Mana"])));
  assert.deepEqual([mace.level, chest.level, gloves.level], ["high", "look", "cheap"]); // 3 divine, 5 chaos, 1 chaos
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
const belt = (life: number, note = "", name = `Cinto ${life}`) => {
  const raw = rare("Belts", `{ Prefix Modifier "x" (Tier: 3) }\n+${life}(1-200) to maximum Life`, FIRE(3)).replace("Doom Song", name);
  const r = session(note ? `${raw}\n--------\nNote: ${note}` : raw)[0];
  assert.ok(r.kind === "rare");
  return r;
};
const market = (...listings: ReturnType<typeof belt>[]) => listings.reduce<Listing[]>((m, l) => remember(m, l, 0), []);

test("comparar: el precio sale de los anuncios más parecidos, en cualquier moneda", async () => {
  const book = await world().load();
  const listings = market(belt(100, "~b/o 2 divine"), belt(98, "~price 200 exalted"), belt(96, "~b/o 2 divine"), belt(95, "~b/o 2 divine"), belt(94, "~b/o 2 divine"), belt(5, "~b/o 90 divine"));
  const e = estimate(belt(101), listings, book);
  assert.ok(e);
  assert.ok(e.low > 1 && e.low <= 2 && e.high >= 2 && e.high < 4, `${e.low} a ${e.high}`);
  assert.equal(e.matches[0].listing.name, "Cinto 100");
});

test("comparar: uno mejor y más barato marca el tope", async () => {
  const e = estimate(belt(100), market(belt(150, "~b/o 1 divine"), belt(99, "~b/o 9 divine"), belt(98, "~b/o 9 divine"), belt(97, "~b/o 9 divine"), belt(96, "~b/o 9 divine")), await world().load());
  assert.equal(e?.rival?.listing.name, "Cinto 150");
  assert.equal(e.quick, 1);
  assert.equal(e.high, 1);
});

test("comparar: hay rango desde el primer anuncio, y se estrecha con más", async () => {
  const book = await world().load();
  const width = (...l: Listing[]) => { const e = estimate(belt(100), l, book)!; return e.high / e.low; };
  const [one, two, three] = market(belt(99, "~b/o 2 divine"), belt(98, "~b/o 2 divine"), belt(97, "~b/o 2 divine"));
  assert.ok(width(one) > width(one, two) && width(one, two) > width(one, two, three));
});

test("comparar: sin anuncios, de otro tipo o en otra moneda no se inventa un precio", async () => {
  const book = await world().load();
  assert.equal(estimate(belt(100), [], book), null);
  assert.equal(estimate(belt(100), market(belt(98, "~b/o 5 mirror"), belt(97, "~b/o 1/2 divine")), book), null);
  assert.equal(estimate({ ...belt(100), itemClass: "Rings" }, market(belt(99, "~b/o 1 divine")), book), null);
});

test("moneda: la elegida se respeta, y sin saber el cambio se usa la automática", () => {
  const m = { div: 0.5, ex: 150, chaos: 14 };
  assert.deepEqual((["auto", "divine", "chaos", "exalted"] as const).map((u) => money(m, u)), ["150 ex", "0,5 div", "14 chaos", "150 ex"]);
  assert.equal(money({ ...m, chaos: 0 }, "chaos"), "150 ex");
  assert.equal(rangeText({ div: 0.5, ex: 150, chaos: 14 }, { div: 2, ex: 600, chaos: 56 }, "auto"), "0,5 a 2 div");
});

test("anuncios: repetir actualiza el precio, caducan en una semana y no son objetos tuyos", async () => {
  const twice = market(belt(100, "~b/o 5 divine"), belt(100, "~b/o 3 divine"));
  assert.deepEqual(twice.map((l) => l.ask?.amount), [3]);
  assert.deepEqual(forget(twice, belt(100)), []);
  assert.equal(remember(twice, belt(90, "~b/o 1 divine"), 8 * 24 * HOUR).length, 1);
  assert.deepEqual(reviewRares([belt(100, "~b/o 5 divine")]), []);
});

test("el formato simple de Ctrl+C también sirve, y es el mismo anuncio que con detalle", async () => {
  const plain = session("Item Class: Belts\nRarity: Rare\nCinto 100\nBase\n--------\nItem Level: 80\n--------\n+30 to maximum Life (implicit)\n--------\n+100 to maximum Life\n+32% to Fire Resistance (desecrated)\n--------\nCorrupted\n--------\nNote: ~b/o 2 divine")[0];
  assert.ok(plain.kind === "rare" && !plain.detailed);
  assert.deepEqual(plain.mods.map((m) => m.text), ["+100 to maximum Life", "+32% to Fire Resistance"]);
  assert.equal(market(belt(100, "~b/o 5 divine"), plain).length, 1);
  assert.equal(estimate(belt(100), market(plain), await world().load())?.matches[0].similarity, 1);
});

test("armas y armaduras se comparan por su total, con la base incluida", () => {
  const raw = "Item Class: Bows\nRarity: Rare\nA\nB\n--------\nPhysical Damage: 76-124 (augmented)\nElemental Damage: 27-33 (fire), 5-15 (cold)\nAttacks per Second: 1.50\n--------\n" + LIFE;
  const [bow] = session(raw);
  assert.deepEqual(bow.kind === "rare" && bow.totals, { physicalDps: 150, elementalDps: 60 });
});
