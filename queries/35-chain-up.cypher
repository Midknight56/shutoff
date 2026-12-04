// How many links from these things up to the top of their chain? A save that would make a chain of 12 links or more is refused.
// params: names (a list)
UNWIND $names AS n
MATCH p = (u {name: n})-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*0..12]->(t)
WITH collect(DISTINCT t) AS seen, max(length(p)) AS up
RETURN coalesce(up, 0) AS up
