// Qué vale la pena buscar en un raro: pasos 2 y 3 de CRITERIO.md. No da precios.
import type { Mod, Rare } from "./item.ts";
import { MAXIMA } from "./maxima.ts";

/** Lo que se compara entre dos objetos: un texto del juego con "#", o una de las sumas de `Rare.totals`. */
export type Traits = ReadonlyMap<string, number>;
/** Algo que marcar en el buscador. La defensa es una sola clave, aunque sean armadura y evasión. */
export type Key = {
  traits: string[];
  signals: number;
  share: number; // qué parte de su máximo natural alcanza
  mods: Mod[];
};

export type Level = "high" | "look" | "none";
export type Verdict = {
  level: Level | null; // null = tipo sin señales medidas, como las joyas: solo se compara
  signals: number;
  skills: boolean; // trae niveles de habilidades altos, que bastan solos
  search: Key[]; // de más a menos importante
  also: Key[]; // también son señales, pero marcarlo todo deja la búsqueda sin resultados
  rest: Mod[];
};

export const RESISTANCE = "elementalResistance";
const SIGNAL = 0.6;
const KEYS = 3;
const SPEED = "#% increased Movement Speed";
const SKILLS = /Level of all .*Skills/;
const DEFENCES = ["armour", "evasion", "energyShield"] as const;
const ARMOUR = ["Body Armours", "Helmets", "Gloves", "Boots", "Bucklers", "Targes", "Crest Shields", "Tower Shields"];
const JEWELLERY = ["Rings", "Amulets", "Belts"];
// Cuánto pueden faltar para el máximo los niveles de habilidades y seguir bastando solos. El resto, 2.
const SKILLS_GAP: Record<string, number> = Object.fromEntries([
  ...["Wands", "Staves", "Sceptres", "Foci", "Quivers"].map((c) => [c, 1]),
  ...[...ARMOUR, "Rings", "Belts"].map((c) => [c, 0]),
]);
// Nadie paga más por ellos, salvo en joyas.
const IGNORED = /Accuracy|Regeneration|Strength|Dexterity|Intelligence|Attribute|Stun|Light Radius|Leech|per Enemy|Thorns|reduced|to maximum Mana|Rarity/i;
const FLAT_DEFENCE = /^# to (Armour|Evasion Rating|maximum Energy Shield)$/;
const DEFENCE = /^#% increased (?!.*Recharge).*(Armour|Evasion|Energy Shield)/;
const PHYSICAL = /^(#% increased Physical Damage|Adds # to # Physical Damage)$/;
const ELEMENTAL = /^Adds # to # (Fire|Cold|Lightning) Damage$/;
const ATTACK_SPEED = "#% increased Attack Speed";

const isArmour = (itemClass: string) => ARMOUR.includes(itemClass);
const defencesOf = ({ itemClass, totals }: Rare) => (isArmour(itemClass) ? DEFENCES.filter((d) => totals[d]) : []);
/** El buscador separa las armaduras por su combinación de defensas: son mercados distintos. */
export const sameMarket = (a: Rare, b: Rare) => a.itemClass === b.itemClass && defencesOf(a).join() === defencesOf(b).join();

/** El total que ya incluye este modificador, con la base y la calidad. null = se compara por sí mismo. */
function totalsWith(stat: string, rare: Rare): string[] | null {
  const { physicalDps = 0, elementalDps = 0 } = rare.totals;
  if (physicalDps && PHYSICAL.test(stat)) return ["physicalDps"];
  if (elementalDps && ELEMENTAL.test(stat)) return ["elementalDps"];
  if ((physicalDps || elementalDps) && stat === ATTACK_SPEED) return [physicalDps >= elementalDps ? "physicalDps" : "elementalDps"];
  const defences = defencesOf(rare);
  return defences.length && (DEFENCE.test(stat) || FLAT_DEFENCE.test(stat)) ? defences : null;
}

/** Cuántos de los tres elementos cubre: "a todas" cuenta tres veces. */
function elementsIn(stat: string): number {
  if (!stat.includes("Resistance") || /maximum|Minions|Allies|Penetrat/i.test(stat)) return 0;
  return stat.includes("all Elemental") ? 3 : ["Fire", "Cold", "Lightning"].filter((e) => stat.includes(e)).length;
}
const CHAOS = "#% to Chaos Resistance";

/** Todo lo útil de un raro, sumado. */
export function traitsOf(rare: Rare): Traits {
  const traits = new Map<string, number>();
  const sum = (name: string, value: number) => traits.set(name, (traits.get(name) ?? 0) + value);
  for (const name of ["physicalDps", "elementalDps", ...defencesOf(rare)] as const) if (rare.totals[name]) sum(name, rare.totals[name]);
  for (const { stats, values } of rare.mods) stats.forEach((stat, i) => {
    if (totalsWith(stat, rare) || isIgnored(stat, rare.itemClass)) return;
    const elements = elementsIn(stat);
    if (elements) sum(RESISTANCE, elements * values[i]);
    if (elements && stat.includes("Chaos")) sum(CHAOS, values[i]);
    if (!elements) sum(stat, values[i]);
  });
  return new Map([...traits].filter(([, value]) => value > 0));
}

const isIgnored = (stat: string, itemClass: string) =>
  itemClass !== "Jewels" && (IGNORED.test(stat) || (isArmour(itemClass) && FLAT_DEFENCE.test(stat)));

function shareOf(itemClass: string, stat: string, value: number): number {
  const max = MAXIMA[itemClass][stat];
  if (max) return value / max;
  // En anillos, amuletos y cinturones, lo que no sale en la lista natural suele ser especial.
  return JEWELLERY.includes(itemClass) ? SIGNAL : 0;
}

function skillsAreEnough(itemClass: string, stat: string, value: number): boolean {
  const max = MAXIMA[itemClass][stat] ?? Math.max(0, ...Object.entries(MAXIMA[itemClass]).filter(([s]) => SKILLS.test(s)).map(([, v]) => v));
  return value >= Math.max(1, max - (SKILLS_GAP[itemClass] ?? 2));
}

/** null = no hay reglas para ese tipo de objeto. */
export function judge(rare: Rare): Verdict | null {
  const { itemClass, mods } = rare;
  if (!Object.hasOwn(MAXIMA, itemClass)) return null;

  const sums = new Map<string, { value: number; mods: Mod[] }>();
  for (const mod of mods) mod.stats.forEach((stat, i) => {
    const known = sums.get(stat) ?? { value: 0, mods: [] };
    sums.set(stat, { value: known.value + mod.values[i], mods: [...known.mods, mod] });
  });

  const keys = new Map<string, Key>();
  const addTo = (traits: string[], share: number, signals: number, from: Mod[]) => {
    const id = traits.join();
    const key = keys.get(id) ?? { traits, share: 0, signals: 0, mods: [] };
    keys.set(id, { traits, share: Math.max(key.share, share), signals: key.signals + signals, mods: [...key.mods, ...from] });
  };

  let skills = false;
  let resistance = 0, defence = 0;
  const resistanceMods: Mod[] = [], defenceMods: Mod[] = [], defenceStats: string[] = [];
  for (const [stat, { value, mods: from }] of sums) {
    if (isIgnored(stat, itemClass) || value <= 0) continue;
    const elements = elementsIn(stat);
    if (elements) {
      resistance += elements * value;
      resistanceMods.push(...from);
      if (stat.includes("Chaos")) addTo([CHAOS], shareOf(itemClass, CHAOS, value), value >= SIGNAL * (MAXIMA[itemClass][CHAOS] ?? Infinity) ? 1 : 0, from);
    } else if (isArmour(itemClass) && DEFENCE.test(stat)) {
      defence += value;
      defenceMods.push(...from);
      defenceStats.push(stat);
    } else if (SKILLS.test(stat) && itemClass !== "Jewels") {
      const enough = skillsAreEnough(itemClass, stat, value);
      skills ||= enough;
      // Primero los niveles: son lo que más sube el precio.
      addTo([stat], enough ? Infinity : shareOf(itemClass, stat, value), enough ? 1 : 0, from);
    } else {
      const share = shareOf(itemClass, stat, value);
      const signal = stat === SPEED ? value >= 30 : share >= SIGNAL;
      addTo(totalsWith(stat, rare) ?? [stat], share, signal ? 1 : 0, from);
    }
  }
  if (resistance > 0) addTo([RESISTANCE], resistance / 100, resistance >= 90 ? 2 : resistance >= 60 ? 1 : 0, resistanceMods);
  const totals = defencesOf(rare);
  if (defence > 0) addTo(totals.length ? totals : defenceStats, defence * SIGNAL / 100, defence >= 100 ? 1 : 0, defenceMods);

  const sorted = [...keys.values()].sort((a, b) => Math.sign(b.signals) - Math.sign(a.signals) || (a.share === b.share ? 0 : b.share - a.share));
  // Con menos de dos señales se completa con lo mejor que haya: con una sola clave sale de todo.
  const search = sorted.filter((k, i) => i < (k.signals ? KEYS : 2));
  const also = sorted.filter((k) => k.signals && !search.includes(k));
  const signals = sorted.reduce((n, k) => n + k.signals, 0);
  const used = new Set([...search, ...also].flatMap((k) => k.mods));
  return {
    level: itemClass === "Jewels" ? null : skills || signals >= 3 ? "high" : signals === 2 ? "look" : "none",
    signals, skills, search, also,
    rest: mods.filter((m) => !used.has(m)),
  };
}
