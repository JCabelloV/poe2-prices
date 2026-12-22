// Qué busca la gente en un raro. Reglas escritas a mano: orientan, no dan un precio.
import type { Mod } from "./item.ts";

/** Un comprador típico. `core` es lo que da valor; `extra` solo lo completa. */
export type Buyer = { who: string; core: string[]; extra: string[] };
type Rules = { must?: string; buyers: Buyer[] };

export type Level = "high" | "look" | "cheap";
export type Verdict = {
  level: Level;
  who: string;
  search: Mod[]; // los que conviene dejar marcados en el buscador, de más a menos importante
  also: Mod[]; // también suman, pero marcarlos todos deja la búsqueda sin resultados
  rest: Mod[]; // no suman para ese comprador, o son de nivel bajo
  missing: string | null; // modificador sin el que casi nadie lo compra
};

const LIFE = "# to maximum Life";
const ENERGY = ["# to maximum Energy Shield", "#% increased Energy Shield", "#% increased maximum Energy Shield"];
const SPEED = "#% increased Movement Speed";
const SPIRIT = "# to Spirit";
const RARITY = "#% increased Rarity of Items found";
const ATTRIBUTES = ["# to Strength", "# to Dexterity", "# to Intelligence", "# to all Attributes"];
const RESISTANCES = ["#% to Fire Resistance", "#% to Cold Resistance", "#% to Lightning Resistance", "#% to Chaos Resistance", "#% to all Elemental Resistances",
  "#% to Fire and Cold Resistances", "#% to Fire and Lightning Resistances", "#% to Cold and Lightning Resistances",
  "#% to Fire and Chaos Resistances", "#% to Cold and Chaos Resistances", "#% to Lightning and Chaos Resistances"];
const DEFENCES = ["# to Armour", "# to Evasion Rating", "#% increased Armour", "#% increased Evasion Rating", "#% increased Armour and Evasion",
  "#% increased Armour and Energy Shield", "#% increased Evasion and Energy Shield", "#% increased Armour, Evasion and Energy Shield"];
const ELEMENTS = [["fuego", "Fire"], ["frío", "Cold"], ["rayo", "Lightning"]] as const;

// `local`: en armaduras y escudos, la defensa de la propia pieza es parte de lo que se paga.
const armour = (local: string[], extra: string[] = []): Buyer[] => [
  { who: "personajes de vida y defensas", core: [LIFE, ...local], extra: [...RESISTANCES, ...ATTRIBUTES, RARITY, ...extra] },
  { who: "personajes de escudo de energía", core: [...ENERGY, ...local.filter((s) => s.includes("Energy Shield"))], extra: [LIFE, ...RESISTANCES, ...ATTRIBUTES, RARITY, ...extra] },
];

const weapon = (skills: string[], extra: string[] = []): Buyer[] => {
  const shared = ["#% increased Attack Speed", "#% to Critical Hit Chance", "#% to Critical Damage Bonus", "# to Level of all Attack Skills", ...skills];
  const elemental = ELEMENTS.map(([, e]) => `Adds # to # ${e} Damage`);
  return [
    // El daño elemental plano del arma también suma en cada golpe de quien busca daño físico.
    { who: "daño físico", core: ["#% increased Physical Damage", "Adds # to # Physical Damage", ...elemental, ...shared], extra },
    { who: "daño elemental", core: [...elemental, "#% increased Elemental Damage with Attacks", ...shared], extra },
  ];
};

const caster: Buyer[] = [...ELEMENTS, ["caos", "Chaos"], ["físico", "Physical"]].map(([who, e]) => ({
  who: `hechizos de ${who}`,
  core: ["#% increased Spell Damage", "#% increased Cast Speed", "# to Level of all Spell Skills", `# to Level of all ${e} Spell Skills`,
    e === "Physical" ? "#% increased Spell Physical Damage" : `#% increased ${e} Damage`, `Gain #% of Damage as Extra ${e} Damage`],
  extra: ["#% increased Critical Hit Chance for Spells", "#% increased Critical Spell Damage Bonus", "# to maximum Mana", "#% increased Mana Regeneration Rate"],
}));

const attackJewellery: Buyer = {
  who: "personajes de ataque",
  core: ["Adds # to # Physical Damage to Attacks", ...ELEMENTS.map(([, e]) => `Adds # to # ${e} damage to Attacks`), "#% increased Elemental Damage with Attacks"],
  extra: [LIFE, "# to Accuracy Rating", ...RESISTANCES, ...ATTRIBUTES],
};
const rarity: Buyer = { who: "quien busca más botín", core: [RARITY], extra: [LIFE, ...ENERGY, ...RESISTANCES, ...ATTRIBUTES] };

const melee: Rules = { buyers: weapon(["# to Level of all Melee Skills"]) };
const shield: Rules = { buyers: armour(DEFENCES, ["#% increased Block chance"]) };
const spells: Rules = { buyers: caster };

// La clave es el texto de "Item Class:".
const RULES: Record<string, Rules> = {
  Boots: { must: SPEED, buyers: armour([SPEED]) },
  Gloves: { buyers: [...armour([]), { ...attackJewellery, core: [...attackJewellery.core, "#% increased Attack Speed", "#% increased Critical Damage Bonus", "# to Level of all Melee Skills"] }] },
  Helmets: { buyers: armour([], [SPIRIT]).concat({ who: "invocadores", core: ["# to Level of all Minion Skills", SPIRIT], extra: [LIFE, ...ENERGY, ...RESISTANCES] }) },
  "Body Armours": { buyers: armour([...DEFENCES, SPIRIT]) },
  Belts: { buyers: armour([]) },
  Shields: shield,
  Targes: shield,
  Bucklers: shield,
  Rings: { buyers: [...armour([]), attackJewellery, { who: "lanzadores de hechizos", core: ["#% increased Cast Speed", "#% increased Spell Damage", ...ELEMENTS.map(([, e]) => `#% increased ${e} Damage`), "#% increased Chaos Damage"], extra: ["# to maximum Mana", "#% increased Mana Regeneration Rate", LIFE, ...ENERGY, ...RESISTANCES, ...ATTRIBUTES] }, rarity] },
  Amulets: { buyers: [
    ...armour([SPIRIT], ["#% increased maximum Life"]),
    ...[["hechizos", "Spell", ["#% increased Spell Damage", "#% increased Cast Speed"]], ["cuerpo a cuerpo", "Melee", []], ["proyectiles", "Projectile", []], ["invocadores", "Minion", []]].map(([who, skill, more]) => ({
      who: skill === "Minion" ? "invocadores" : `personajes de ${who}`,
      core: [`# to Level of all ${skill} Skills`, SPIRIT, ...(skill === "Minion" ? [] : ["#% increased Critical Hit Chance", "#% increased Critical Damage Bonus"]), ...(more as string[])],
      extra: [LIFE, ...ENERGY, ...RESISTANCES, ...ATTRIBUTES],
    })),
    rarity,
  ] },
  Quivers: { buyers: weapon(["# to Level of all Projectile Skills", "Adds # to # Physical Damage to Attacks", ...ELEMENTS.map(([, e]) => `Adds # to # ${e} damage to Attacks`), "#% increased Damage with Bow Skills", "#% increased Critical Hit Chance for Attacks", "#% increased Critical Damage Bonus for Attack Damage"], [LIFE, ...RESISTANCES]) },
  Foci: { buyers: caster.map((b) => ({ ...b, core: [...b.core, ...ENERGY] })) },
  Wands: spells,
  Staves: spells,
  Sceptres: { buyers: [{ who: "invocadores", core: ["#% increased Spirit", "# to Level of all Minion Skills", "Minions deal #% increased Damage", "Allies in your Presence deal #% increased Damage", "Allies in your Presence have #% increased Attack Speed", "Allies in your Presence have #% increased Cast Speed"], extra: ["Minions have #% increased maximum Life", "# to maximum Mana", "#% increased Mana Regeneration Rate"] }] },
  Bows: { buyers: weapon(["# to Level of all Projectile Skills", "Bow Attacks fire # additional Arrows", "Bow Attacks fire an additional Arrow"]) },
  Crossbows: { buyers: weapon(["# to Level of all Projectile Skills", "Loads an additional bolt", "Loads # additional bolts"]) },
  Spears: { buyers: weapon(["# to Level of all Melee Skills", "# to Level of all Projectile Skills"]) },
  Quarterstaves: melee,
  Talismans: melee,
  "One Hand Maces": melee,
  "Two Hand Maces": melee,
  "One Hand Swords": melee,
  "Two Hand Swords": melee,
  "One Hand Axes": melee,
  "Two Hand Axes": melee,
  Flails: melee,
  Daggers: melee,
  Claws: melee,
};
export const rules: Readonly<Record<string, Rules>> = RULES;

/** Cuánto importa un modificador en ese tipo de objeto, sea quien sea el comprador. */
export function roleOf(itemClass: string, stat: string): "core" | "extra" | "none" {
  const buyers = Object.hasOwn(RULES, itemClass) ? RULES[itemClass].buyers : [];
  if (buyers.some((b) => b.core.includes(stat))) return "core";
  return buyers.some((b) => b.extra.includes(stat)) ? "extra" : "none";
}

/** Niveles 1 y 2 = 2 puntos; 3 y 4 = 1; el resto no atrae a nadie. Los de esencia no traen nivel: 1. */
const strength = (mod: Mod) => (mod.tier === null ? 1 : mod.tier <= 2 ? 2 : mod.tier <= 4 ? 1 : 0);
const gives = (mod: Mod, stats: string[]) => mod.stats.some((s) => stats.includes(s));

/** null = no hay reglas para ese tipo de objeto. */
export function judge(itemClass: string, mods: Mod[]): Verdict | null {
  const found = Object.hasOwn(RULES, itemClass) ? RULES[itemClass] : null;
  if (!found) return null;
  const useful = mods.filter((m) => strength(m) > 0);
  const missing = found.must && !useful.some((m) => gives(m, [found.must!])) ? found.must : null;

  // No se suman modificadores de compradores distintos: se elige el que más aprovecha el objeto.
  const [best] = found.buyers.map((buyer) => {
    const strongest = (some: Mod[]) => some.sort((a, b) => strength(b) - strength(a));
    const core = strongest(useful.filter((m) => gives(m, buyer.core)));
    const extra = strongest(useful.filter((m) => !core.includes(m) && gives(m, buyer.extra)));
    return { who: buyer.who, core, extra, points: core.reduce((n, m) => n + strength(m), 0) };
  }).sort((a, b) => b.points - a.points || b.extra.length - a.extra.length);

  const all = [...best.core, ...best.extra];
  // Un atributo completa un objeto bueno, pero no lo hace bueno.
  const solid = all.filter((m) => !gives(m, ATTRIBUTES));
  const level = missing ? "cheap"
    : best.points >= 4 && solid.length >= 3 ? "high"
    : (best.points >= 2 && solid.length >= 2) || solid.filter((m) => strength(m) === 2).length >= 3 ? "look"
    : "cheap";
  return { level, who: best.who, search: all.slice(0, 3), also: all.slice(3), rest: mods.filter((m) => !all.includes(m)), missing };
}
