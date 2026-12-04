---
type: Fixture
critical: false
heater: false
kind: appliance
name: gas-range
needs:
  - power
  - gas
GAS_FROM:
  - "[[Valve/range-gas-cock]]"
IN:
  - "[[Room/kitchen]]"
POWER_FROM:
  - "[[Breaker/range-circuit]]"
---
