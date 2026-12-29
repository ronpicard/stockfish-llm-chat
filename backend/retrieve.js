// Rank source text locally. The stored MiniLM vectors can't be compared with
// vectors from a different embedding model.
const stop = new Set("and are can does for from how into stockfish that the this what when where which with you work explain tell about please".split(" "));
function tokens(text) {
  return (text.toLowerCase().match(/[a-z][a-z0-9_]+/g) || []).filter(word => !stop.has(word));
}

function buildSearch(docs) {
  const index = new Map();
  for (const { path, text, start_line, end_line } of docs) {
    const doc = { path, text, start_line, end_line };
    const names = new Set(tokens(path.split(/[\\/]/).pop()));
    for (const term of new Set([...tokens(text), ...names])) {
      if (!index.has(term)) index.set(term, []);
      index.get(term).push({ doc, weight: names.has(term) ? (text.includes("GNU General Public License") ? 2 : 4) : 1 });
    }
  }
  const count = docs.length;
  return function retrieve(query) {
    const scores = new Map();
    for (const term of new Set(tokens(query))) {
      const matches = index.get(term);
      if (!matches) continue;
      const rarity = Math.log(1 + count / matches.length);
      for (const { doc, weight } of matches) {
        scores.set(doc, (scores.get(doc) || 0) + weight * rarity);
      }
    }
    return [...scores].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([doc]) =>
      `${doc.path}:${doc.start_line}-${doc.end_line}\n\x60\x60\x60cpp\n${doc.text}\n\x60\x60\x60`
    );
  };
}

module.exports = buildSearch;
