---
type: Fixture
critical: false
heater: false
kind: fan
name: half-bath-fan
needs:
  - power
IN:
  - "[[Room/half-bath]]"
POWER_FROM:
  - "[[Breaker/half-bath-circuit]]"
---
