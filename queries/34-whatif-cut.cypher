// What if: close this valve or breaker (cut it from its own source, so it is no longer a main). Run only on a copy, in a transaction that is rolled back.
// params: control
MATCH (c:Valve|Breaker {name: $control})
OPTIONAL MATCH (c)-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->()
DELETE r
SET c.main = false
RETURN DISTINCT c.name AS name
