// Change a valve or breaker: its room, what feeds it, whether it is the main, and its exact spot.
// params: name, main, room, from, spot
MATCH (c:Valve|Breaker {name: $name}), (room:Room {name: $room})
OPTIONAL MATCH (c)-[old:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM|IN]->()
WITH c, room, collect(old) AS olds
FOREACH (r IN olds | DELETE r)
SET c.main = $main, c.spot = $spot
CREATE (c)-[:IN]->(room)
WITH c
OPTIONAL MATCH (up {name: $from})
WITH c, up, CASE
  WHEN up IS NULL OR up = c THEN false
  WHEN c:Breaker THEN up:Breaker
  WHEN c.supply = 'hot' THEN (up:Valve AND up.supply = 'hot') OR up:Fixture
  ELSE up:Valve AND up.supply = c.supply END AS ok
FOREACH (_ IN CASE WHEN ok AND c:Breaker THEN [1] ELSE [] END | CREATE (c)-[:POWER_FROM]->(up))
FOREACH (_ IN CASE WHEN ok AND c.supply = 'water' THEN [1] ELSE [] END | CREATE (c)-[:WATER_FROM]->(up))
FOREACH (_ IN CASE WHEN ok AND c.supply = 'hot' THEN [1] ELSE [] END | CREATE (c)-[:HOT_FROM]->(up))
FOREACH (_ IN CASE WHEN ok AND c.supply = 'gas' THEN [1] ELSE [] END | CREATE (c)-[:GAS_FROM]->(up))
RETURN c.name AS name
