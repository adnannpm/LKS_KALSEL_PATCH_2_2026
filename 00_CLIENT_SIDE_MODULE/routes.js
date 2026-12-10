'use strict';

const modes = {
  train: { name: 'Kereta', color: '#33E339', speed: 120, rate: 500 },
  bus: { name: 'Bus', color: '#A83BE8', speed: 80, rate: 100 },
  airplane: { name: 'Pesawat', color: '#000000', speed: 800, rate: 1000 },
};

function findRoutes(connections, from, to, sort, limit = 10) {
  const graph = new Map();
  for (const link of connections) {
    const mode = modes[link.mode];
    const edge = { link, time: link.distance / mode.speed, cost: link.distance * mode.rate };
    for (const [start, end] of [[link.from, link.to], [link.to, link.from]]) {
      if (!graph.has(start)) graph.set(start, []);
      graph.get(start).push({ ...edge, from: start, to: end });
    }
  }
  const weight = (steps) => steps.reduce((total, edge) => total + edge[sort], 0);
  const key = (steps) => steps.map(({ link }) => link.id).join(',');
  const compare = (left, right) => left.weight - right.weight;

  function shortest(start, excludedPoints, excludedLinks) {
    const pending = [{ point: start, steps: [], weight: 0 }];
    const best = new Map([[start, 0]]);
    while (pending.length) {
      pending.sort(compare);
      const current = pending.shift();
      if (current.weight !== best.get(current.point)) continue;
      if (current.point === to) return current;
      for (const edge of graph.get(current.point) ?? []) {
        if (excludedPoints.has(edge.to) || excludedLinks.has(edge.link.id)) continue;
        const distance = current.weight + edge[sort];
        if (distance >= (best.get(edge.to) ?? Infinity)) continue;
        best.set(edge.to, distance);
        pending.push({ point: edge.to, steps: [...current.steps, edge], weight: distance });
      }
    }
    return null;
  }

  const first = shortest(from, new Set(), new Set());
  if (!first || !first.steps.length) return [];

  // Yen's algorithm considers deviations from the last accepted path.
  const accepted = [first];
  const acceptedKeys = new Set([key(first.steps)]);
  const candidates = new Map();
  while (accepted.length < limit) {
    const previous = accepted.at(-1).steps;
    const excludedPoints = new Set();
    for (let i = 0; i < previous.length; i++) {
      const root = previous.slice(0, i);
      const rootKey = key(root);
      const excludedLinks = new Set(
        accepted.filter(({ steps }) => steps.length > i && key(steps.slice(0, i)) === rootKey)
          .map(({ steps }) => steps[i].link.id),
      );
      const spur = shortest(previous[i].from, excludedPoints, excludedLinks);
      if (spur) {
        const steps = [...root, ...spur.steps];
        const routeKey = key(steps);
        if (!acceptedKeys.has(routeKey)) candidates.set(routeKey, { steps, weight: weight(steps) });
      }
      excludedPoints.add(previous[i].from);
    }
    if (!candidates.size) break;
    const [nextKey, next] = [...candidates].sort((left, right) => compare(left[1], right[1]))[0];
    candidates.delete(nextKey);
    acceptedKeys.add(nextKey);
    accepted.push(next);
  }
  return accepted.map(({ steps }) => ({
    steps,
    time: steps.reduce((total, edge) => total + edge.time, 0),
    cost: steps.reduce((total, edge) => total + edge.cost, 0),
  }));
}
