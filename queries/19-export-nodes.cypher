// Export: every thing with its label and properties.
MATCH (n)
RETURN labels(n) AS labels, properties(n) AS props
ORDER BY labels(n)[0], n.name
