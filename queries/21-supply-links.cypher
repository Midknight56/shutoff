// Every supply link, for drawing the lines.
MATCH (a)-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->(b)
RETURN a.name AS from, type(r) AS type, b.name AS to
ORDER BY from, type
