// Add your own valve or breaker in a room, with its exact spot. A feed must exist and be of the right supply, or nothing is saved.
// params: name, kind, supply, main, room, from, spot
MATCH (room:Room {name: $room})
OPTIONAL MATCH (up {name: coalesce($from, '')})
OPTIONAL MATCH (taken {name: $name})
WITH room, up, taken, CASE
  WHEN taken IS NOT NULL THEN 'taken'
  WHEN coalesce($from, '') = '' THEN 'ok'
  WHEN up IS NULL THEN 'missing'
  WHEN $kind = 'Breaker' AND up:Breaker THEN 'ok'
  WHEN $kind = 'Valve' AND $supply = 'hot' AND ((up:Valve AND up.supply = 'hot') OR (up:Fixture AND up.heater = true)) THEN 'ok'
  WHEN $kind = 'Valve' AND $supply <> 'hot' AND up:Valve AND up.supply = $supply THEN 'ok'
  ELSE 'supply' END AS why
FOREACH (_ IN CASE WHEN why = 'ok' AND $kind = 'Valve' THEN [1] ELSE [] END |
  CREATE (v:Valve {name: $name, supply: $supply, main: $main, spot: $spot})-[:IN]->(room)
  FOREACH (__ IN CASE WHEN up IS NOT NULL AND $supply = 'gas' THEN [1] ELSE [] END | CREATE (v)-[:GAS_FROM]->(up))
  FOREACH (__ IN CASE WHEN up IS NOT NULL AND $supply = 'hot' THEN [1] ELSE [] END | CREATE (v)-[:HOT_FROM]->(up))
  FOREACH (__ IN CASE WHEN up IS NOT NULL AND $supply = 'water' THEN [1] ELSE [] END | CREATE (v)-[:WATER_FROM]->(up)))
FOREACH (_ IN CASE WHEN why = 'ok' AND $kind = 'Breaker' THEN [1] ELSE [] END |
  CREATE (b:Breaker {name: $name, main: $main, spot: $spot})-[:IN]->(room)
  FOREACH (__ IN CASE WHEN up IS NOT NULL THEN [1] ELSE [] END | CREATE (b)-[:POWER_FROM]->(up)))
RETURN $name AS name, why
