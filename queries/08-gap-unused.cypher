// Gap: which valves and breakers feed nothing?
MATCH (c:Valve|Breaker)
WHERE NOT (c)<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]-()
RETURN c.name AS name
ORDER BY name
