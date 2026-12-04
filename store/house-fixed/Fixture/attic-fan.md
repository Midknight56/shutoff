---
type: Fixture
critical: false
heater: false
kind: fan
name: attic-fan
needs:
  - power
IN:
  - "[[Room/attic]]"
POWER_FROM:
  - "[[Breaker/bedroom-three-circuit]]"
---
