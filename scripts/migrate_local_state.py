"""一次性把本地 JSON 存档迁移到某个 Supabase 用户。

用法：先设置 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY，再执行：
    python scripts/migrate_local_state.py --user-id <Supabase Auth 用户 UUID>
"""
import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from app import is_supabase_storage_enabled, read_local_state, write_supabase_state  # noqa: E402


parser = argparse.ArgumentParser()
parser.add_argument('--user-id', required=True, help='Supabase Auth → Users 中显示的用户 UUID')
args = parser.parse_args()

if not is_supabase_storage_enabled():
    raise SystemExit('缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY，未执行迁移。')

state = read_local_state()
if not state:
    raise SystemExit('未找到本地存档 data/plan-state.json，未执行迁移。')

write_supabase_state(args.user_id, state)
print(f'迁移完成：已写入 {len(state)} 个顶级状态字段。')
