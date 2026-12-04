// Which breaker feeds each breaker, through a sub panel when there is one?
MATCH (b:Breaker)-[:POWER_FROM]->(p)
OPTIONAL MATCH (p)-[:POWER_FROM]->(q:Breaker)
RETURN b.name AS breaker, CASE WHEN p:Breaker THEN p.name ELSE q.name END AS fed_by
ORDER BY breaker
