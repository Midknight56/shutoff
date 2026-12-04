---
type: Fixture
critical: false
heater: false
kind: fan
name: main-bath-fan
needs:
  - power
IN:
  - "[[Room/main-bath]]"
POWER_FROM:
  - "[[Breaker/main-bath-circuit]]"
---
