// Gap: which power feeds never reach a main breaker?
MATCH (f:Fixture)-[r:POWER_FROM]->(first)
WITH f, type(r) AS supply, first
OPTIONAL MATCH (first)-[:POWER_FROM*0..11]->(m)
WITH f, supply, collect(DISTINCT m) AS seen
WITH f, supply, size([n IN seen WHERE n:Breaker AND n.main = true]) AS mains
WHERE mains = 0
RETURN f.name AS name, supply
ORDER BY name, supply
