"""Relate's own MCP server opens the house read only and answers a question from docs/AGENT.md."""
import json
import os
import shutil
import subprocess

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _relate():
    p = shutil.which('relate') or os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'relate', 'relate.exe')
    return p if os.path.exists(p) else None


def test_mcp_server_answers():
    exe = _relate()
    if not exe:
        pytest.skip('the relate CLI is not installed here')
    msgs = [
        {'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-06-18', 'capabilities': {},
                                                                       'clientInfo': {'name': 'test', 'version': '0'}}},
        {'jsonrpc': '2.0', 'method': 'notifications/initialized'},
        {'jsonrpc': '2.0', 'id': 2, 'method': 'tools/list'},
        {'jsonrpc': '2.0', 'id': 3, 'method': 'tools/call', 'params': {'name': 'read_cypher', 'arguments': {
            'statement': "MATCH (c:Valve|Breaker {name: $control})<-[:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM*1..12]-(x) "
                     "WITH collect(DISTINCT x) AS seen UNWIND seen AS x WITH x WHERE x:Fixture RETURN x.name AS name "
                     "ORDER BY name", 'parameters': {'control': 'kitchen-cold-stop'}}}},
    ]
    p = subprocess.run([exe, 'serve', '--mcp', 'stdio', '--database', 'store/house.rl', '--read-only'], cwd=ROOT,
                       input=''.join(json.dumps(m) + '\n' for m in msgs), capture_output=True, text=True, timeout=30)
    replies = [json.loads(l) for l in p.stdout.splitlines() if l.strip().startswith('{')]
    tools = next(r for r in replies if r.get('id') == 2)['result']['tools']
    names = [t['name'] for t in tools]
    assert 'read_cypher' in names
    answer = json.dumps(next(r for r in replies if r.get('id') == 3))
    assert 'fridge-ice-maker' in answer and 'kitchen-tap' in answer, answer[:500]
