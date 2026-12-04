// Check: does any supply chain reach 12 links? Lookups stop at 12, so a saved house must stay under it.
MATCH (a)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*12..12]->(b)
WITH collect(DISTINCT a) AS seen
RETURN size(seen) AS deep
