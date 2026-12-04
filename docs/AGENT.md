# Ask the house from an agent

Relate's own MCP server opens the house read only. No code of ours runs:

```json
{"mcpServers": {"shutoff-house": {"command": "relate", "args": ["serve", "--mcp", "stdio", "--database", "store/house.rl", "--read-only"]}}}
```

Five questions an agent can answer, each with the Cypher it should run. Every statement is a file in `queries/`,
so the agent, the CLI, the tests and the page all ask the same thing. Names in the house use dashes, such as
`kitchen-tap`. Run `MATCH (f:Fixture) RETURN f.name ORDER BY f.name` first to see them.

## 1. Something leaks at the kitchen tap. Which valve do I close?

File: [queries/01-stop-leak.cypher](../queries/01-stop-leak.cypher). Parameters: fixture: "kitchen-tap".

```cypher
MATCH (f:Fixture {name: $fixture}), (c:Valve)
MATCH p = shortestPath((f)-[:WATER_FROM|HOT_FROM*1..12]->(c))
RETURN c.name AS control, c.main AS main, length(p) AS steps
ORDER BY steps, control
```

## 2. If I switch off the basement circuit, what goes off, and is anything critical?

File: [queries/04-goes-off.cypher](../queries/04-goes-off.cypher). Parameters: control: "basement-circuit".

```cypher
MATCH (c:Valve|Breaker {name: $control})<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]-(x)
WITH collect(DISTINCT x) AS seen
UNWIND seen AS x
WITH x WHERE x:Fixture
RETURN x.name AS name, x.kind AS kind, x.critical AS critical
ORDER BY name
```

## 3. Why is there no hot water in the upstairs shower? What does it depend on?

File: [queries/05-depends-on.cypher](../queries/05-depends-on.cypher). Parameters: fixture: "main-bath-shower".

```cypher
MATCH (f:Fixture {name: $fixture}), (c:Valve|Breaker)
MATCH p = shortestPath((f)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]->(c))
RETURN c.name AS control, labels(c)[0] AS kind, c.main AS main, length(p) AS steps
ORDER BY steps, control
```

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

File: [queries/07-gap-no-path.cypher](../queries/07-gap-no-path.cypher). Parameters: none (also 08, 09 and 10 for the other gaps).

```cypher
MATCH (f:Fixture)
OPTIONAL MATCH (f)-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->(first)
WITH f, type(r) AS supply, first
OPTIONAL MATCH (first)-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*0..12]->(m)
WITH f, supply, first, collect(DISTINCT m) AS seen
WITH f, supply, first, size([n IN seen WHERE n.main = true]) AS mains
WHERE first IS NULL OR mains = 0
RETURN f.name AS name, supply
ORDER BY name, supply
```

Rules the agent should keep: one variable length pattern per statement, a bound of 12 steps, and a walk that
collects its set before it filters. A query outside these rules can use a lot of memory.
