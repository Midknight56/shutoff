// Away for two weeks: how many critical things hang under each breaker?
MATCH (b:Breaker) WHERE NOT b.main
OPTIONAL MATCH (b)<-[:POWER_FROM*1..12]-(f:Fixture {critical: true})
WITH b, count(DISTINCT f) AS critical
RETURN b.name AS breaker, critical
ORDER BY breaker
