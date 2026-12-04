// Add your own: a valve or a breaker in a room, its exact spot, fed by a control of the same supply or by nothing.
// params: name, kind, supply, main, room, from, spot
MATCH (room:Room {name: $room})
OPTIONAL MATCH (up {name: $from})
WITH room, up, CASE
  WHEN up IS NULL THEN false
  WHEN $kind = 'Breaker' THEN up:Breaker
  WHEN $supply = 'hot' THEN (up:Valve AND up.supply = 'hot') OR up:Fixture
  ELSE up:Valve AND up.supply = $supply END AS ok
FOREACH (_ IN CASE WHEN $kind = 'Valve' THEN [1] ELSE [] END |
  CREATE (v:Valve {name: $name, supply: $supply, main: $main, spot: $spot})-[:IN]->(room)
  FOREACH (__ IN CASE WHEN ok AND $supply = 'gas' THEN [1] ELSE [] END | CREATE (v)-[:GAS_FROM]->(up))
  FOREACH (__ IN CASE WHEN ok AND $supply = 'hot' THEN [1] ELSE [] END | CREATE (v)-[:HOT_FROM]->(up))
  FOREACH (__ IN CASE WHEN ok AND $supply = 'water' THEN [1] ELSE [] END | CREATE (v)-[:WATER_FROM]->(up)))
FOREACH (_ IN CASE WHEN $kind = 'Breaker' THEN [1] ELSE [] END |
  CREATE (b:Breaker {name: $name, main: $main, spot: $spot})-[:IN]->(room)
  FOREACH (__ IN CASE WHEN ok THEN [1] ELSE [] END | CREATE (b)-[:POWER_FROM]->(up)))
RETURN $name AS name
