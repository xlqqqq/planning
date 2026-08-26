"""效率计划表服务。

本地开发默认使用 data/plan-state.json。
线上部署使用 Supabase Auth（邮箱密码）与 Supabase 数据库；每位用户只能访问自己的计划。
"""
import json
import os
from datetime import timedelta
from functools import wraps
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from flask import Flask, jsonify, request, send_from_directory, session

app = Flask(__name__, static_folder='static', static_url_path='/static')
app.secret_key = os.environ.get('FLASK_SECRET_KEY', 'local-development-secret-change-before-deploy')
app.config.update(
    PERMANENT_SESSION_LIFETIME=timedelta(days=30),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE='Lax',
    SESSION_COOKIE_SECURE=os.environ.get('VERCEL') == '1',
)

DATA_FILE = Path(app.root_path) / 'data' / 'plan-state.json'
BACKUP_FILE = Path(app.root_path) / 'data' / 'plan-state.backup.json'
SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
SUPABASE_SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
SUPABASE_PUBLISHABLE_KEY = os.environ.get('SUPABASE_PUBLISHABLE_KEY', '')
SUPABASE_TABLE = os.environ.get('SUPABASE_STATE_TABLE', 'plan_user_states')


def json_response(data, status=200):
    response = jsonify(data)
    response.status_code = status
    response.headers['Cache-Control'] = 'no-store, max-age=0'
    return response


def is_production():
    return os.environ.get('VERCEL') == '1'


def is_supabase_storage_enabled():
    return bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)


def is_supabase_auth_enabled():
    return bool(SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY)


def current_user():
    user = session.get('plan_user')
    return user if isinstance(user, dict) and user.get('id') else None


def configuration_error():
    if not is_production():
        return None
    missing = []
    if not SUPABASE_URL:
        missing.append('SUPABASE_URL')
    if not SUPABASE_PUBLISHABLE_KEY:
        missing.append('SUPABASE_PUBLISHABLE_KEY')
    if not SUPABASE_SERVICE_ROLE_KEY:
        missing.append('SUPABASE_SERVICE_ROLE_KEY')
    return f"线上部署缺少环境变量：{', '.join(missing)}" if missing else None


def require_user(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        error = configuration_error()
        if error:
            return json_response({'error': error}, 503)
        # 本地未配置 Supabase 时继续支持 JSON 开发模式。
        if not is_supabase_auth_enabled():
            return view(*args, **kwargs)
        if not current_user():
            return json_response({'error': '需要登录'}, 401)
        return view(*args, **kwargs)
    return wrapped


def read_local_state():
    for candidate in (DATA_FILE, BACKUP_FILE):
        if not candidate.exists():
            continue
        try:
            with candidate.open('r', encoding='utf-8') as file:
                loaded = json.load(file)
            if isinstance(loaded, dict):
                return loaded
        except (OSError, json.JSONDecodeError):
            continue
    return {}


def write_local_state(data):
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    if DATA_FILE.exists():
        previous = read_local_state()
        if previous:
            backup_temp = BACKUP_FILE.with_suffix('.tmp')
            with backup_temp.open('w', encoding='utf-8') as file:
                json.dump(previous, file, ensure_ascii=False, separators=(',', ':'))
            os.replace(backup_temp, BACKUP_FILE)

    temp_file = DATA_FILE.with_suffix('.tmp')
    with temp_file.open('w', encoding='utf-8') as file:
        json.dump(data, file, ensure_ascii=False, separators=(',', ':'))
    os.replace(temp_file, DATA_FILE)


def request_json(method, path, payload=None, headers=None):
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8') if payload is not None else None
    req = Request(f'{SUPABASE_URL}{path}', data=body, headers=headers or {}, method=method)
    try:
        with urlopen(req, timeout=12) as response:
            raw = response.read().decode('utf-8')
            return json.loads(raw) if raw else None
    except HTTPError as error:
        detail = error.read().decode('utf-8', errors='replace')
        try:
            parsed = json.loads(detail)
            message = parsed.get('msg') or parsed.get('message') or parsed.get('error_description') or detail
        except json.JSONDecodeError:
            message = detail
        raise RuntimeError(f'Supabase 返回 {error.code}: {message}') from error
    except URLError as error:
        raise RuntimeError(f'无法连接 Supabase: {error.reason}') from error


def supabase_storage_request(method, path, payload=None, extra_headers=None):
    headers = {
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
        'Content-Type': 'application/json',
    }
    headers.update(extra_headers or {})
    return request_json(method, path, payload, headers)


def supabase_auth_request(path, payload):
    headers = {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
    }
    return request_json('POST', path, payload, headers)


def read_supabase_state(user_id):
    query = urlencode({'user_id': f'eq.{user_id}', 'select': 'data'})
    rows = supabase_storage_request('GET', f'/rest/v1/{SUPABASE_TABLE}?{query}')
    if isinstance(rows, list) and rows and isinstance(rows[0].get('data'), dict):
        return rows[0]['data']
    return {}


def write_supabase_state(user_id, data):
    supabase_storage_request(
        'POST',
        f'/rest/v1/{SUPABASE_TABLE}?on_conflict=user_id',
        {'user_id': user_id, 'data': data},
        {'Prefer': 'resolution=merge-duplicates,return=minimal'},
    )


def establish_session(auth_data):
    user = auth_data.get('user') if isinstance(auth_data, dict) else None
    if not isinstance(user, dict) or not user.get('id'):
        raise ValueError('认证服务没有返回用户资料')
    session.clear()
    session.permanent = True
    session['plan_user'] = {'id': user['id'], 'email': user.get('email', '')}


@app.route('/')
def index():
    return send_from_directory('static', 'index.html')


@app.get('/api/auth/status')
def auth_status():
    error = configuration_error()
    if error:
        return json_response({'authenticated': False, 'configurationError': error}, 503)
    user = current_user()
    return json_response({
        'authenticated': bool(user) if is_supabase_auth_enabled() else True,
        'authEnabled': is_supabase_auth_enabled(),
        'user': user,
    })


@app.post('/api/auth/signup')
def signup():
    if not is_supabase_auth_enabled():
        return json_response({'error': '本地开发模式未配置 Supabase Auth'}, 503)
    payload = request.get_json(silent=True) or {}
    email = payload.get('email', '').strip().lower()
    password = payload.get('password', '')
    if not email or not isinstance(password, str) or len(password) < 8:
        return json_response({'error': '请输入有效邮箱，密码至少 8 位'}, 400)
    try:
        auth_data = supabase_auth_request('/auth/v1/signup', {'email': email, 'password': password})
        if auth_data.get('session'):
            establish_session(auth_data)
            return json_response({'ok': True, 'authenticated': True, 'user': current_user()})
        return json_response({'ok': True, 'confirmationRequired': True, 'message': '注册成功，请前往邮箱确认后再登录。'})
    except (RuntimeError, ValueError) as error:
        return json_response({'error': str(error)}, 400)


@app.post('/api/auth/login')
def login():
    if not is_supabase_auth_enabled():
        return json_response({'ok': True, 'localMode': True})
    payload = request.get_json(silent=True) or {}
    email = payload.get('email', '').strip().lower()
    password = payload.get('password', '')
    if not email or not isinstance(password, str):
        return json_response({'error': '请输入邮箱和密码'}, 400)
    try:
        auth_data = supabase_auth_request('/auth/v1/token?grant_type=password', {'email': email, 'password': password})
        establish_session(auth_data)
        return json_response({'ok': True, 'user': current_user()})
    except (RuntimeError, ValueError) as error:
        return json_response({'error': '邮箱或密码不正确，或邮箱尚未确认。'}, 401)


@app.post('/api/auth/logout')
def logout():
    session.clear()
    return json_response({'ok': True})


@app.get('/api/state')
@require_user
def get_state():
    try:
        user = current_user()
        if is_supabase_storage_enabled() and user:
            return json_response(read_supabase_state(user['id']))
        return json_response(read_local_state())
    except RuntimeError as error:
        app.logger.exception('读取状态失败')
        return json_response({'error': str(error)}, 502)


@app.route('/api/state', methods=['PUT', 'POST'])
@require_user
def put_state():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return json_response({'error': '数据格式错误'}, 400)
    try:
        user = current_user()
        if is_supabase_storage_enabled() and user:
            write_supabase_state(user['id'], data)
            storage = 'supabase'
        else:
            write_local_state(data)
            storage = 'local-json'
        return json_response({'ok': True, 'storage': storage})
    except RuntimeError as error:
        app.logger.exception('保存状态失败')
        return json_response({'error': str(error)}, 502)


if __name__ == '__main__':
    print('* 2026 计划仪表盘已启动，请访问: http://127.0.0.1:5000')
    app.run(host='0.0.0.0', port=5000, debug=os.environ.get('FLASK_DEBUG') == '1')
