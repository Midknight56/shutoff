# Ask the house from an agent

Relate's own MCP server opens the house read only. No code of ours runs:

```json
{"mcpServers": {"shutoff-house": {"command": "relate", "args": ["serve", "--mcp", "stdio", "--database", "store/house.rl", "--read-only"]}}}
```

Five questions an agent can answer, each with the Cypher it should run. Each statement below is quoted word for word
from its file in `queries/`, and a test checks that the quote and the file still match
(`tests/test_house.py::test_agent_guide_quotes_the_query_files`). Names in the house use dashes, such as
`kitchen-tap`. Run [queries/13-fixtures.cypher](../queries/13-fixtures.cypher) first to see them.

## 1. Something leaks at the kitchen tap. Which valve do I close?

File: [queries/01-stop-leak.cypher](../queries/01-stop-leak.cypher). Parameters: fixture: "kitchen-tap".

```cypher
MATCH (f:Fixture {name: $fixture})-[r:WATER_FROM|HOT_FROM]->(h:Valve), (c:Valve)
MATCH p = shortestPath((h)-[:WATER_FROM|HOT_FROM*0..11]->(c))
RETURN c.name AS control, c.main AS main, type(r) AS feed, length(p) + 1 AS steps,
  [f.name] + [n IN nodes(p) | n.name] AS route, [type(r)] + [x IN relationships(p) | type(x)] AS links
ORDER BY steps, control
```

One row per valve and feed. `feed` is `WATER_FROM` (cold) or `HOT_FROM` (hot). A valve that shows up for both feeds cuts both; if the person does not know whether the leak is hot or cold, offer only such a valve, or the nearest valve of each feed together. `route` is the chain from the fixture up to the valve.

## 2. If I switch off the basement circuit, what loses power, and is anything critical?

File: [queries/28-goes-off-power.cypher](../queries/28-goes-off-power.cypher). Parameters: control: "basement-circuit".

```cypher
MATCH (c:Valve|Breaker {name: $control})<-[:POWER_FROM*0..11]-(y)
WITH collect(DISTINCT y) AS seen
UNWIND seen AS y
MATCH (y)<-[r:POWER_FROM]-(x:Fixture)
RETURN x.name AS name, x.kind AS kind, x.critical AS critical, type(r) AS feed
ORDER BY name, feed
```

For a water valve use `04-goes-off.cypher` (it also names the feed each fixture loses), for a gas valve `29-goes-off-gas.cypher`.

## 3. Why is there no hot water in the upstairs shower? What does it depend on?

File: [queries/05-depends-on.cypher](../queries/05-depends-on.cypher). Parameters: fixture: "main-bath-shower".

```cypher
MATCH (f:Fixture {name: $fixture}), (c:Valve|Breaker)
MATCH p = shortestPath((f)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]->(c))
RETURN c.name AS control, labels(c)[0] AS kind, c.main AS main, length(p) AS steps,
  [n IN nodes(p) | n.name] AS route, [x IN relationships(p) | type(x)] AS links
ORDER BY steps, control
```

The heater breaker is 3 steps away through the water heater, and the main breaker 4. `route` and `links` give each hop.

## 4. Which breakers can I switch off before two weeks away?

File: [queries/06-away-breakers.cypher](../queries/06-away-breakers.cypher). Parameters: none (keep the rows where critical is 0).

```cypher
MATCH (b:Breaker) WHERE NOT b.main
OPTIONAL MATCH (b)<-[:POWER_FROM*1..12]-(x)
WITH b, collect(DISTINCT x) AS seen
RETURN b.name AS breaker, size([n IN seen WHERE n:Fixture AND n.critical]) AS critical
ORDER BY breaker
```

## 5. What is missing from the house record?

File: [queries/07-gap-no-path.cypher](../queries/07-gap-no-path.cypher). Parameters: none.

```cypher
MATCH (f:Fixture)-[r:WATER_FROM|HOT_FROM]->(first)
WITH f, type(r) AS supply, first
OPTIONAL MATCH (first)-[:WATER_FROM|HOT_FROM*0..11]->(m)
WITH f, supply, collect(DISTINCT m) AS seen
WITH f, supply, size([n IN seen WHERE n:Valve AND n.main = true AND n.supply = 'water']) AS mains
WHERE mains = 0
RETURN f.name AS name, supply
ORDER BY name, supply
```

This finds only cold and hot water feeds with no way back to a water main. The other gaps have their own files: 25 (power), 26 (gas), 27 (no feed at all, or a feed the fixture should have but does not), 08 (feeds nothing), 09 (no picture) and 10 (critical beside ordinary).

Rules the agent should keep: one variable length pattern per statement, an upper bound of 12 links at most, and a
walk that collects its set before it filters. A query outside these rules can use a lot of memory.
