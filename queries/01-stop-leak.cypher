// Something leaks at this fixture: which valves stop it, nearest first?
// params: fixture
MATCH (f:Fixture {name: $fixture}), (c:Valve)
MATCH p = shortestPath((f)-[:WATER_FROM|HOT_FROM*1..12]->(c))
RETURN c.name AS control, c.main AS main, length(p) AS steps
ORDER BY steps, control
