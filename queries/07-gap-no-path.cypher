// Gap: which fixtures have a feed that never reaches a main, or no feed at all?
MATCH (f:Fixture)
OPTIONAL MATCH (f)-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->(first)
WITH f, type(r) AS supply, first
OPTIONAL MATCH (first)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*0..12]->(m)
WITH f, supply, first, collect(DISTINCT m) AS seen
WITH f, supply, first, size([n IN seen WHERE n.main = true]) AS mains
WHERE first IS NULL OR mains = 0
RETURN f.name AS name, supply
ORDER BY name, supply
