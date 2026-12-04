// Which valves and breakers does this fixture depend on, across every supply, nearest first?
// params: fixture
MATCH (f:Fixture {name: $fixture}), (c:Valve|Breaker)
MATCH p = shortestPath((f)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]->(c))
RETURN c.name AS control, labels(c)[0] AS kind, c.main AS main, length(p) AS steps
ORDER BY steps, control
