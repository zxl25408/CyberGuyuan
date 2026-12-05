"""Run a bounded, read-only Claude Code task; private logs stay under artifacts/."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('task', help='Name of <task>.txt in --task-dir')
    parser.add_argument('--task-dir', required=True, help='Directory under this repo artifacts/')
    parser.add_argument('--model', required=True, help='Local model alias; actual model is recorded in output')
    parser.add_argument('--tools', choices=['none', 'Read'], default='none')
    parser.add_argument('--budget', type=float, default=0.20, help='CLI accounting threshold, not a billing hard cap')
    parser.add_argument('--timeout', type=int, default=120)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    directory = (root / args.task_dir).resolve()
    if not directory.is_relative_to(root / 'artifacts') or Path(args.task).name != args.task:
        parser.error('Task files and outputs must stay under this repository artifacts/')
    if not 0 < args.budget <= 5 or not 10 <= args.timeout <= 300:
        parser.error('Budget must be in (0, 5], timeout in [10, 300] seconds')
    prompt = (directory / (args.task + '.txt')).read_text(encoding='utf-8')
    if not prompt.strip() or len(prompt) > 24000:
        parser.error('Task packet must contain 1-24000 characters; extract web pages before invoking the agent')
    override = os.environ.get('CLAUDE_CODE_EXE')
    executable = Path(override) if override else Path(os.environ.get('APPDATA', '')) / 'npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe'
    if not executable.is_file():
        parser.error('Claude Code native executable not found; set CLAUDE_CODE_EXE to its installed path')
    selected_tools = '' if args.tools == 'none' else args.tools
    command = [str(executable), '-p', '--model', args.model, '--safe-mode', '--tools', selected_tools,
               '--allowedTools', selected_tools, '--permission-mode', 'dontAsk', '--max-budget-usd', str(args.budget),
               '--no-session-persistence', '--output-format', 'json']
    start = time.monotonic()
    try:
        process = subprocess.run(command, input=prompt, encoding='utf-8', errors='replace',
                                 capture_output=True, cwd=root, timeout=args.timeout)
    except subprocess.TimeoutExpired:
        report = {'task': args.task, 'status': 'timeout', 'elapsedSeconds': round(time.monotonic()-start, 2)}
        (directory / (args.task + '.summary.json')).write_text(json.dumps(report), encoding='utf-8')
        print(json.dumps(report)); return 2
    (directory / (args.task + '.stdout.json')).write_text(process.stdout, encoding='utf-8')
    (directory / (args.task + '.stderr.txt')).write_text(process.stderr, encoding='utf-8')
    try:
        result = json.loads(process.stdout)
    except json.JSONDecodeError:
        print(json.dumps({'task': args.task, 'status': 'invalid-output', 'exitCode': process.returncode})); return 2
    report = {key: result.get(key) for key in ['is_error', 'subtype', 'num_turns', 'total_cost_usd', 'modelUsage', 'permission_denials', 'result']}
    report.update(task=args.task, elapsedSeconds=round(time.monotonic()-start, 2), exitCode=process.returncode)
    (directory / (args.task + '.summary.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False))
    return process.returncode or (1 if result.get('is_error') else 0)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    raise SystemExit(main())
