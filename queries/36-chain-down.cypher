// How many links from this thing down to the end of the chain under it?
// params: name
OPTIONAL MATCH p = (d {name: $name})<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*0..12]-(t)
WITH collect(DISTINCT t) AS seen, max(length(p)) AS down
RETURN coalesce(down, 0) AS down
