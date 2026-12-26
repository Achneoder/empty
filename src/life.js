// Was alle Lebewesen gemeinsam haben: Sie erben, verbrauchen Energie und sterben.
//
// Es gibt absichtlich keine Bewertung, wer "gut" ist. Wer genug Energie findet,
// bekommt Nachwuchs. Auslese entsteht allein daraus.
//
// Eine Art ist ein Ding mit `genes`, zum Beispiel
//   genes: { size: { min: 1, max: 9, drift: 0.4 } }
// `drift` ist die größte Abweichung, mit der ein Kind von seinen Eltern abweicht.

export function firstGenes(spec, chance) {
  return mapGenes(spec, ({ min, max }) => chance.between(min, max));
}

export function inheritGenes(spec, parents, chance) {
  return mapGenes(spec, ({ min, max, drift }, name) => {
    const from = parents[Math.floor(chance.next() * parents.length)];
    const value = from.genes[name] + chance.drift() * drift;
    return Math.min(max, Math.max(min, value));
  });
}

// `parents` ist leer (Urwesen), ein Wesen (Teilung, Samen) oder mehrere.
// `experience` gehört dem einzelnen Wesen: Was es lernt, wird nicht vererbt.
export function bear(state, kind, { at, energy, parents = [] }, chance) {
  const being = {
    id: state.nextBeing++,
    kind: kind.id,
    at,
    energy,
    born: state.tick,
    generation: parents.length ? 1 + Math.max(...parents.map((p) => p.generation)) : 0,
    parents: parents.map((p) => p.id),
    genes: parents.length
      ? inheritGenes(kind.genes, parents, chance)
      : firstGenes(kind.genes, chance),
    experience: {},
  };
  state.beings.push(being);
  return being;
}

export function beingsOf(state, kind) {
  return state.beings.filter((being) => being.kind === kind.id);
}

export function buryDead(state) {
  if (state.beings.some((being) => being.energy <= 0)) {
    state.beings = state.beings.filter((being) => being.energy > 0);
  }
}

function mapGenes(spec, fn) {
  return Object.fromEntries(Object.entries(spec).map(([name, rule]) => [name, fn(rule, name)]));
}
