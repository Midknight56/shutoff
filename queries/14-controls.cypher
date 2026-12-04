// Every valve and breaker with its room and its picture card.
MATCH (c:Valve|Breaker)-[:IN]->(r:Room)
OPTIONAL MATCH (c)<-[:SHOWS]-(p:Picture)
RETURN c.name AS name, labels(c)[0] AS kind, c.supply AS supply, c.amps AS amps, c.main AS main, c.spot AS spot, c.slot AS slot,
  r.name AS room, p.file AS picture
ORDER BY name
