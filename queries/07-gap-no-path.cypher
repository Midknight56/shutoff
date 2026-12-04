// Gap: which cold or hot water feeds never reach a water main? (Power to a heater does not count.)
MATCH (f:Fixture)-[r:WATER_FROM|HOT_FROM]->(first)
WITH f, type(r) AS supply, first
OPTIONAL MATCH (first)-[:WATER_FROM|HOT_FROM*0..11]->(m)
WITH f, supply, collect(DISTINCT m) AS seen
WITH f, supply, size([n IN seen WHERE n:Valve AND n.main = true AND n.supply = 'water']) AS mains
WHERE mains = 0
RETURN f.name AS name, supply
ORDER BY name, supply
