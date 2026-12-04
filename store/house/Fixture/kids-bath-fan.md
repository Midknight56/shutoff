---
type: Fixture
critical: false
heater: false
kind: fan
name: kids-bath-fan
needs:
  - power
IN:
  - "[[Room/kids-bath]]"
POWER_FROM:
  - "[[Breaker/kids-bath-circuit]]"
---
