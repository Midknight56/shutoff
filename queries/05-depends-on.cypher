// What feeds this fixture? Every valve and breaker it depends on, across every supply, with the route to each.
// params: fixture
MATCH (f:Fixture {name: $fixture}), (c:Valve|Breaker)
MATCH p = shortestPath((f)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]->(c))
RETURN c.name AS control, labels(c)[0] AS kind, c.main AS main, length(p) AS steps,
  [n IN nodes(p) | n.name] AS route, [x IN relationships(p) | type(x)] AS links
ORDER BY steps, control
