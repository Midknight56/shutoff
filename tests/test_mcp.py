"""Relate's own MCP server opens the house read only and answers a question from docs/AGENT.md, with the
same query file the CLI and the page use."""
import json
import os
import shutil
import subprocess

import pytest

from shutoff import store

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
            'statement': store.load_query('goes-off')[1], 'parameters': {'control': 'kitchen-cold-stop'}}}},
    ]
    p = subprocess.run([exe, 'serve', '--mcp', 'stdio', '--database', 'store/house.rl', '--read-only'], cwd=ROOT,
                       input=''.join(json.dumps(m) + '\n' for m in msgs), capture_output=True, text=True, timeout=30)
    replies = [json.loads(l) for l in p.stdout.splitlines() if l.strip().startswith('{')]
    tools = next(r for r in replies if r.get('id') == 2)['result']['tools']
    names = [t['name'] for t in tools]
    assert 'read_cypher' in names
    answer = json.dumps(next(r for r in replies if r.get('id') == 3))
    assert 'fridge-ice-maker' in answer and 'kitchen-tap' in answer, answer[:500]
