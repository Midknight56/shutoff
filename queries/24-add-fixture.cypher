// Add your own: a fixture in a room, fed by one control.
// params: name, kind, critical, room, supply, from
MATCH (room:Room {name: $room}), (up:Valve|Breaker {name: $from})
CREATE (f:Fixture {name: $name, kind: $kind, critical: $critical})-[:IN]->(room)
FOREACH (_ IN CASE WHEN $supply = 'water' THEN [1] ELSE [] END | CREATE (f)-[:WATER_FROM]->(up))
FOREACH (_ IN CASE WHEN $supply = 'hot' THEN [1] ELSE [] END | CREATE (f)-[:HOT_FROM]->(up))
FOREACH (_ IN CASE WHEN $supply = 'power' THEN [1] ELSE [] END | CREATE (f)-[:POWER_FROM]->(up))
FOREACH (_ IN CASE WHEN $supply = 'gas' THEN [1] ELSE [] END | CREATE (f)-[:GAS_FROM]->(up))
RETURN f.name AS name
