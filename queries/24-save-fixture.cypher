// Add or change a fixture: its room, whether it heats water, and each feed it should have. A loop, a missing feed or a feed of the wrong supply changes nothing.
// params: name, kind, critical, heater, room, cold, hot, power, gas. A feed of '?' is expected but not known yet: it goes in needs, with no link.
MATCH (room:Room {name: $room})
OPTIONAL MATCH (me:Fixture {name: $name})<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*0..12]-(y)
WITH room, collect(DISTINCT y) AS seen
OPTIONAL MATCH (hv:Valve)-[:HOT_FROM]->(:Fixture {name: $name})
WITH room, seen, count(hv) AS feedsHot
OPTIONAL MATCH (c:Valve {name: coalesce($cold, ''), supply: 'water'})
OPTIONAL MATCH (h:Valve {name: coalesce($hot, ''), supply: 'hot'})
OPTIONAL MATCH (p:Breaker {name: coalesce($power, '')})
OPTIONAL MATCH (g:Valve {name: coalesce($gas, ''), supply: 'gas'})
WITH room, feedsHot, c, h, p, g, [x IN [
    CASE WHEN coalesce($cold, '') IN ['', '?'] THEN null WHEN c IS NULL THEN 'cold:supply' WHEN c IN seen THEN 'cold:loop' END,
    CASE WHEN coalesce($hot, '') IN ['', '?'] THEN null WHEN h IS NULL THEN 'hot:supply' WHEN h IN seen THEN 'hot:loop' END,
    CASE WHEN coalesce($power, '') IN ['', '?'] THEN null WHEN p IS NULL THEN 'power:supply' WHEN p IN seen THEN 'power:loop' END,
    CASE WHEN coalesce($gas, '') IN ['', '?'] THEN null WHEN g IS NULL THEN 'gas:supply' WHEN g IN seen THEN 'gas:loop' END
  ] WHERE x IS NOT NULL] AS bad
WITH room, c, h, p, g, bad, CASE WHEN NOT $heater AND feedsHot > 0 THEN 'heater' WHEN size(bad) = 0 THEN 'ok' WHEN any(x IN bad WHERE x ENDS WITH 'loop') THEN 'loop' ELSE 'supply' END AS why
FOREACH (_ IN CASE WHEN why = 'ok' THEN [1] ELSE [] END |
  MERGE (f:Fixture {name: $name})
  SET f.kind = $kind, f.critical = $critical, f.heater = $heater,
      f.needs = [x IN [['cold', $cold], ['hot', $hot], ['power', $power], ['gas', $gas]] WHERE coalesce(x[1], '') <> '' | x[0]])
WITH room, c, h, p, g, bad, why
OPTIONAL MATCH (f:Fixture {name: $name})
OPTIONAL MATCH (f)-[old:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM|IN]->()
WITH room, c, h, p, g, bad, why, f, collect(old) AS olds
FOREACH (r IN CASE WHEN why = 'ok' THEN olds ELSE [] END | DELETE r)
FOREACH (_ IN CASE WHEN why = 'ok' THEN [1] ELSE [] END | CREATE (f)-[:IN]->(room))
FOREACH (_ IN CASE WHEN why = 'ok' AND c IS NOT NULL THEN [1] ELSE [] END | CREATE (f)-[:WATER_FROM]->(c))
FOREACH (_ IN CASE WHEN why = 'ok' AND h IS NOT NULL THEN [1] ELSE [] END | CREATE (f)-[:HOT_FROM]->(h))
FOREACH (_ IN CASE WHEN why = 'ok' AND p IS NOT NULL THEN [1] ELSE [] END | CREATE (f)-[:POWER_FROM]->(p))
FOREACH (_ IN CASE WHEN why = 'ok' AND g IS NOT NULL THEN [1] ELSE [] END | CREATE (f)-[:GAS_FROM]->(g))
RETURN $name AS name, why, bad
