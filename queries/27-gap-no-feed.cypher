// Gap: which fixtures have no feed at all in the record?
MATCH (f:Fixture)
WHERE NOT (f)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->()
RETURN f.name AS name, null AS supply
ORDER BY name
