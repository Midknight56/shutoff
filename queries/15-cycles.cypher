// Check: does any supply line loop back on itself?
MATCH (a)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]->(a)
WITH collect(DISTINCT a) AS seen
RETURN size(seen) AS looped
