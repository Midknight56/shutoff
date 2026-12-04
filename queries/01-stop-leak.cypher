// Something leaks at this fixture: which valves cut each of its water feeds (cold, hot), nearest first?
// params: fixture
MATCH (f:Fixture {name: $fixture})-[r:WATER_FROM|HOT_FROM]->(h:Valve), (c:Valve)
MATCH p = shortestPath((h)-[:WATER_FROM|HOT_FROM*0..11]->(c))
RETURN c.name AS control, c.main AS main, type(r) AS feed, length(p) + 1 AS steps,
  [f.name] + [n IN nodes(p) | n.name] AS route, [type(r)] + [x IN relationships(p) | type(x)] AS links
ORDER BY steps, control
