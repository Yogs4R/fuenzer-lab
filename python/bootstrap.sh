#!/usr/bin/env bash
# Prepare a Lab disk. Runs inside Archil (python:3.13 image) with the disk at /mnt/archil.
# Idempotent: safe to run again; packages are installed only when missing.
set -euo pipefail
cd /mnt/archil

mkdir -p inputs memory research analysis/scripts analysis/charts reports runs
touch memory/facts.md memory/decisions.md memory/conversation.jsonl

if ! PYTHONPATH=.pylib python3 -c "import pandas, matplotlib, scipy, docx, openpyxl" 2>/dev/null; then
  echo "installing python packages into .pylib"
  pip install --quiet --disable-pip-version-check --root-user-action=ignore \
    --target .pylib pandas matplotlib scipy python-docx openpyxl
fi

PYTHONPATH=.pylib python3 -c "import pandas, matplotlib, scipy, docx; print('python', pandas.__version__, matplotlib.__version__, scipy.__version__)"
echo "bootstrap-ok"
