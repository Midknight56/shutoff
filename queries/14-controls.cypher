// Every valve and breaker with its room, its picture card, and the panel a breaker sits in.
MATCH (c:Valve|Breaker)-[:IN]->(r:Room)
OPTIONAL MATCH (c)<-[:SHOWS]-(p:Picture)
OPTIONAL MATCH (c)-[:IN_PANEL]->(pn:Panel)
RETURN c.name AS name, labels(c)[0] AS kind, c.supply AS supply, c.amps AS amps, c.main AS main, c.spot AS spot, c.slot AS slot,
  r.name AS room, p.file AS picture, pn.name AS panel
ORDER BY name
