// If I close this water valve, which fixtures lose a water feed, and which feed (cold or hot)?
// params: control
MATCH (c:Valve|Breaker {name: $control})<-[:WATER_FROM|HOT_FROM*0..11]-(y)
WITH collect(DISTINCT y) AS seen
UNWIND seen AS y
MATCH (y)<-[r:WATER_FROM|HOT_FROM]-(x:Fixture)
RETURN x.name AS name, x.kind AS kind, x.critical AS critical, type(r) AS feed
ORDER BY name, feed
