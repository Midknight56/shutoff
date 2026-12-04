---
type: Fixture
critical: false
heater: false
kind: appliance
name: towel-warmer
needs:
  - power
IN:
  - "[[Room/main-bath]]"
POWER_FROM:
  - "[[Breaker/main-bath-circuit]]"
---
