// Check: is anything fed twice by the same supply?
MATCH (x)-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->()
WITH x, type(r) AS supply, count(r) AS feeds
WHERE feeds > 1
RETURN x.name AS name, supply, feeds
ORDER BY name
