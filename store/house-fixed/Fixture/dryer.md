---
type: Fixture
critical: false
heater: false
kind: appliance
name: dryer
needs:
  - power
  - gas
GAS_FROM:
  - "[[Valve/dryer-gas-cock]]"
IN:
  - "[[Room/laundry]]"
POWER_FROM:
  - "[[Breaker/dryer-circuit]]"
---
