// If I close this gas valve, which appliances lose gas?
// params: control
MATCH (c:Valve|Breaker {name: $control})<-[:GAS_FROM*0..11]-(y)
WITH collect(DISTINCT y) AS seen
UNWIND seen AS y
MATCH (y)<-[r:GAS_FROM]-(x:Fixture)
RETURN x.name AS name, x.kind AS kind, x.critical AS critical, type(r) AS feed
ORDER BY name, feed
