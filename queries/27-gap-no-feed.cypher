// Gap: which fixtures have no feed at all, or are missing a feed the record says they should have?
MATCH (f:Fixture)
OPTIONAL MATCH (f)-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->()
WITH f, collect(type(r)) AS have
WITH f, have, [x IN [CASE WHEN 'cold' IN coalesce(f.needs, []) THEN 'WATER_FROM' END,
                     CASE WHEN 'hot' IN coalesce(f.needs, []) THEN 'HOT_FROM' END,
                     CASE WHEN 'power' IN coalesce(f.needs, []) THEN 'POWER_FROM' END,
                     CASE WHEN 'gas' IN coalesce(f.needs, []) THEN 'GAS_FROM' END] WHERE x IS NOT NULL AND NOT x IN have] AS missing
WHERE size(missing) > 0 OR size(have) = 0
UNWIND CASE WHEN size(missing) = 0 THEN [null] ELSE missing END AS supply
RETURN f.name AS name, supply
ORDER BY name, supply
