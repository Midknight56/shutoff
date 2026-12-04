// Gap: which gas feeds never reach the gas main?
MATCH (f:Fixture)-[r:GAS_FROM]->(first)
WITH f, type(r) AS supply, first
OPTIONAL MATCH (first)-[:GAS_FROM*0..11]->(m)
WITH f, supply, collect(DISTINCT m) AS seen
WITH f, supply, size([n IN seen WHERE n:Valve AND n.main = true AND n.supply = 'gas']) AS mains
WHERE mains = 0
RETURN f.name AS name, supply
ORDER BY name, supply
