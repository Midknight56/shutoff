// Gap: which valves and breakers have no picture card?
MATCH (c:Valve|Breaker)
WHERE NOT (c)<-[:SHOWS]-(:Picture)
RETURN c.name AS name
ORDER BY name
