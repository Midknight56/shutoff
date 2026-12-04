// I smell gas at this appliance: which valves close its gas, nearest first?
// params: fixture
MATCH (f:Fixture {name: $fixture}), (c:Valve)
MATCH p = shortestPath((f)-[:GAS_FROM*1..12]->(c))
RETURN c.name AS control, c.main AS main, length(p) AS steps
ORDER BY steps, control
