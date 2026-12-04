// If I switch off this breaker, which fixtures lose power?
// params: control
MATCH (c:Valve|Breaker {name: $control})<-[:POWER_FROM*0..11]-(y)
WITH collect(DISTINCT y) AS seen
UNWIND seen AS y
MATCH (y)<-[r:POWER_FROM]-(x:Fixture)
RETURN x.name AS name, x.kind AS kind, x.critical AS critical, type(r) AS feed
ORDER BY name, feed
