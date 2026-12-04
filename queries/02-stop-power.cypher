// This fixture has a power fault: which breakers switch it off, nearest first?
// params: fixture
MATCH (f:Fixture {name: $fixture}), (c:Breaker)
MATCH p = shortestPath((f)-[:POWER_FROM*1..12]->(c))
RETURN c.name AS control, c.main AS main, 'POWER_FROM' AS feed, length(p) AS steps,
  [n IN nodes(p) | n.name] AS route, [x IN relationships(p) | type(x)] AS links
ORDER BY steps, control
