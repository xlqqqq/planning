#!/usr/bin/env bash
# 一键启动 2026 计划仪表盘
source /home/xel9szh/anaconda3/etc/profile.d/conda.sh
conda activate plan
cd "$(dirname "$0")"
python app.py
