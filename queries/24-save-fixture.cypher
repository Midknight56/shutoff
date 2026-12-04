// Add or change a fixture: its room and each of its feeds. A feed only links to a control of its own supply.
// params: name, kind, critical, room, cold, hot, power, gas
MATCH (room:Room {name: $room})
MERGE (f:Fixture {name: $name})
SET f.kind = $kind, f.critical = $critical
WITH f, room
OPTIONAL MATCH (f)-[old:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM|IN]->()
WITH f, room, collect(old) AS olds
FOREACH (r IN olds | DELETE r)
CREATE (f)-[:IN]->(room)
WITH f
OPTIONAL MATCH (c:Valve {name: $cold, supply: 'water'})
OPTIONAL MATCH (h:Valve {name: $hot, supply: 'hot'})
OPTIONAL MATCH (p:Breaker {name: $power})
OPTIONAL MATCH (g:Valve {name: $gas, supply: 'gas'})
FOREACH (_ IN CASE WHEN c IS NULL THEN [] ELSE [1] END | CREATE (f)-[:WATER_FROM]->(c))
FOREACH (_ IN CASE WHEN h IS NULL THEN [] ELSE [1] END | CREATE (f)-[:HOT_FROM]->(h))
FOREACH (_ IN CASE WHEN p IS NULL THEN [] ELSE [1] END | CREATE (f)-[:POWER_FROM]->(p))
FOREACH (_ IN CASE WHEN g IS NULL THEN [] ELSE [1] END | CREATE (f)-[:GAS_FROM]->(g))
RETURN f.name AS name
