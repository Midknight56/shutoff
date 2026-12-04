// If I close this valve or switch off this breaker, what goes off?
// params: control
MATCH (c:Valve|Breaker {name: $control})<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]-(x)
WITH collect(DISTINCT x) AS seen
UNWIND seen AS x
WITH x WHERE x:Fixture
RETURN x.name AS name, x.kind AS kind, x.critical AS critical
ORDER BY name
