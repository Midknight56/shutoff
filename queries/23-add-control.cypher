// Add your own: a valve or a breaker in a room, fed by another control or by nothing.
// params: name, kind, supply, main, room, from
MATCH (room:Room {name: $room})
OPTIONAL MATCH (up:Valve|Breaker {name: $from})
FOREACH (_ IN CASE WHEN $kind = 'Valve' THEN [1] ELSE [] END |
  CREATE (v:Valve {name: $name, supply: $supply, main: $main})-[:IN]->(room)
  FOREACH (__ IN CASE WHEN up IS NULL THEN [] ELSE [1] END |
    FOREACH (___ IN CASE WHEN $supply = 'gas' THEN [1] ELSE [] END | CREATE (v)-[:GAS_FROM]->(up))
    FOREACH (___ IN CASE WHEN $supply = 'hot' THEN [1] ELSE [] END | CREATE (v)-[:HOT_FROM]->(up))
    FOREACH (___ IN CASE WHEN $supply = 'water' THEN [1] ELSE [] END | CREATE (v)-[:WATER_FROM]->(up))))
FOREACH (_ IN CASE WHEN $kind = 'Breaker' THEN [1] ELSE [] END |
  CREATE (b:Breaker {name: $name, main: $main})-[:IN]->(room)
  FOREACH (__ IN CASE WHEN up IS NULL THEN [] ELSE [1] END | CREATE (b)-[:POWER_FROM]->(up)))
RETURN $name AS name
