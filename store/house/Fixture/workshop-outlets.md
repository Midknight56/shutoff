---
type: Fixture
critical: false
heater: false
kind: outlets
name: workshop-outlets
needs:
  - power
IN:
  - "[[Room/workshop]]"
POWER_FROM:
  - "[[Breaker/basement-circuit]]"
---
