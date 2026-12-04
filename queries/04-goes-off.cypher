// If I close this valve or switch off this breaker, what goes off?
// params: control
MATCH (c:Valve|Breaker {name: $control})<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]-(x:Fixture)
WITH DISTINCT x
RETURN x.name AS name, x.kind AS kind, x.critical AS critical
ORDER BY name
