// Gap: which breakers carry a critical thing beside ordinary ones?
MATCH (b:Breaker)<-[:POWER_FROM]-(f:Fixture)
WITH b, count(CASE WHEN f.critical THEN 1 END) AS critical, count(f) AS total
WHERE critical > 0 AND critical < total
RETURN b.name AS name, critical, total
ORDER BY name
