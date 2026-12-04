// Change a valve or breaker: its room, what feeds it, whether it is the main, and its spot. A loop, a missing feed or a feed of the wrong supply changes nothing.
// params: name, main, room, from, spot
MATCH (c:Valve|Breaker {name: $name}), (room:Room {name: $room})
OPTIONAL MATCH (c)<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*0..12]-(y)
WITH c, room, collect(DISTINCT y) AS seen
OPTIONAL MATCH (up {name: coalesce($from, '')})
WITH c, room, up, CASE
  WHEN coalesce($from, '') = '' THEN 'ok'
  WHEN up IS NULL THEN 'missing'
  WHEN up IN seen THEN 'loop'
  WHEN c:Breaker AND up:Breaker THEN 'ok'
  WHEN c:Valve AND c.supply = 'hot' AND ((up:Valve AND up.supply = 'hot') OR (up:Fixture AND up.heater = true)) THEN 'ok'
  WHEN c:Valve AND c.supply <> 'hot' AND up:Valve AND up.supply = c.supply THEN 'ok'
  ELSE 'supply' END AS why
OPTIONAL MATCH (c)-[old:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM|IN]->()
WITH c, room, up, why, collect(old) AS olds
FOREACH (r IN CASE WHEN why = 'ok' THEN olds ELSE [] END | DELETE r)
FOREACH (_ IN CASE WHEN why = 'ok' THEN [1] ELSE [] END |
  SET c.main = $main, c.spot = $spot
  CREATE (c)-[:IN]->(room))
FOREACH (_ IN CASE WHEN why = 'ok' AND up IS NOT NULL AND c:Breaker THEN [1] ELSE [] END | CREATE (c)-[:POWER_FROM]->(up))
FOREACH (_ IN CASE WHEN why = 'ok' AND up IS NOT NULL AND c.supply = 'water' THEN [1] ELSE [] END | CREATE (c)-[:WATER_FROM]->(up))
FOREACH (_ IN CASE WHEN why = 'ok' AND up IS NOT NULL AND c.supply = 'hot' THEN [1] ELSE [] END | CREATE (c)-[:HOT_FROM]->(up))
FOREACH (_ IN CASE WHEN why = 'ok' AND up IS NOT NULL AND c.supply = 'gas' THEN [1] ELSE [] END | CREATE (c)-[:GAS_FROM]->(up))
RETURN c.name AS name, why
