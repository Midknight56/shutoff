// Away for two weeks: how many critical things hang under each breaker?
MATCH (b:Breaker) WHERE NOT b.main
OPTIONAL MATCH (b)<-[:POWER_FROM*1..12]-(x)
WITH b, collect(DISTINCT x) AS seen
RETURN b.name AS breaker, size([n IN seen WHERE n:Fixture AND n.critical]) AS critical
ORDER BY breaker
