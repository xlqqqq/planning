"""效率计划表服务。

本地开发默认使用 data/plan-state.json。
线上部署使用 Supabase Auth（邮箱密码）与 Supabase 数据库；每位用户只能访问自己的计划。
"""
import json
import os
from datetime import timedelta
from functools import wraps
from pathlib import Path
from time import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from flask import Flask, Response, g, jsonify, request, send_from_directory, session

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
PHOTO_FILE = Path(app.root_path) / 'data' / 'rail-photo.jpg'
SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
SUPABASE_SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
SUPABASE_PUBLISHABLE_KEY = os.environ.get('SUPABASE_PUBLISHABLE_KEY', '')
SUPABASE_TABLE = os.environ.get('SUPABASE_STATE_TABLE', 'plan_user_states')
SUPABASE_PHOTO_BUCKET = os.environ.get('SUPABASE_PHOTO_BUCKET', 'plan-media')
MAX_PHOTO_BYTES = 1_200_000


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
    verified = getattr(g, 'plan_user', None)
    if isinstance(verified, dict) and verified.get('id'):
        return verified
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
        if not verified_session_user():
            return json_response({'error': '需要重新登录'}, 401)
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


def supabase_storage_binary_request(method, path, payload=None, content_type=None, extra_headers=None):
    headers = {
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
    }
    if content_type:
        headers['Content-Type'] = content_type
    headers.update(extra_headers or {})
    req = Request(f'{SUPABASE_URL}{path}', data=payload, headers=headers, method=method)
    try:
        with urlopen(req, timeout=12) as response:
            return response.read(), response.headers.get('Content-Type', 'application/octet-stream')
    except HTTPError as error:
        if error.code == 404:
            raise FileNotFoundError from error
        detail = error.read().decode('utf-8', errors='replace')
        raise RuntimeError(f'Supabase 返回 {error.code}: {detail}') from error
    except URLError as error:
        raise RuntimeError(f'无法连接 Supabase: {error.reason}') from error


def ensure_supabase_photo_bucket():
    try:
        supabase_storage_request(
            'POST',
            '/storage/v1/bucket',
            {'id': SUPABASE_PHOTO_BUCKET, 'name': SUPABASE_PHOTO_BUCKET, 'public': False},
        )
    except RuntimeError as error:
        # Storage 在 bucket 已存在时会返回冲突；其余错误继续抛出给前端。
        if '409' not in str(error) and 'already exists' not in str(error).lower():
            raise


def photo_object_path(user):
    user_id = user.get('id', 'local-user') if isinstance(user, dict) else 'local-user'
    return f'{quote(str(user_id), safe="")}/rail-photo.jpg'


def supabase_auth_request(path, payload):
    headers = {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
    }
    return request_json('POST', path, payload, headers)


def supabase_auth_user_request(access_token):
    headers = {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Authorization': f'Bearer {access_token}',
    }
    return request_json('GET', '/auth/v1/user', headers=headers)


def read_supabase_state(user_id):
    query = urlencode({'user_id': f'eq.{user_id}', 'select': 'data,version'})
    rows = supabase_storage_request('GET', f'/rest/v1/{SUPABASE_TABLE}?{query}')
    if isinstance(rows, list) and rows and isinstance(rows[0].get('data'), dict):
        return rows[0]['data'], int(rows[0].get('version') or 0)
    return {}, 0


def write_supabase_state(user_id, data, expected_version):
    """乐观并发控制：只有版本未变化时才写入，避免两台设备互相覆盖。"""
    expected_version = max(0, int(expected_version or 0))
    next_version = expected_version + 1
    query = urlencode({'user_id': f'eq.{user_id}', 'version': f'eq.{expected_version}'})
    updated = supabase_storage_request(
        'PATCH',
        f'/rest/v1/{SUPABASE_TABLE}?{query}',
        {'data': data, 'version': next_version},
        {'Prefer': 'return=representation'},
    )
    if isinstance(updated, list) and updated:
        return next_version
    if expected_version != 0:
        return None
    try:
        created = supabase_storage_request(
            'POST',
            f'/rest/v1/{SUPABASE_TABLE}',
            {'user_id': user_id, 'data': data, 'version': next_version},
            {'Prefer': 'return=representation'},
        )
        if isinstance(created, list) and created:
            return next_version
    except RuntimeError as error:
        # 两台设备第一次保存时，其中一台插入成功，另一台作为冲突处理。
        if '409' not in str(error) and 'duplicate' not in str(error).lower():
            raise
    return None


def establish_session(auth_data):
    user = auth_data.get('user') if isinstance(auth_data, dict) else None
    if not isinstance(user, dict) or not user.get('id'):
        raise ValueError('认证服务没有返回用户资料')
    session.clear()
    session.permanent = True
    session['plan_user'] = {'id': user['id'], 'email': user.get('email', '')}
    session['plan_auth'] = {
        'access_token': auth_data.get('access_token', ''),
        'refresh_token': auth_data.get('refresh_token', ''),
        'expires_at': int(time()) + int(auth_data.get('expires_in') or 0),
    }


def verified_session_user():
    """刷新并向 Supabase 验证当前 Flask 会话，避免只信任本地 Cookie 中的用户 ID。"""
    if not is_supabase_auth_enabled():
        return current_user()
    cached = getattr(g, 'plan_user', None)
    if isinstance(cached, dict) and cached.get('id'):
        return cached
    auth_data = session.get('plan_auth')
    session_user = session.get('plan_user')
    if not isinstance(auth_data, dict) or not isinstance(session_user, dict):
        return None
    try:
        if not auth_data.get('access_token') or int(auth_data.get('expires_at') or 0) <= int(time()) + 60:
            refresh_token = auth_data.get('refresh_token')
            if not refresh_token:
                raise RuntimeError('登录凭证已过期')
            refreshed = supabase_auth_request(
                '/auth/v1/token?grant_type=refresh_token', {'refresh_token': refresh_token}
            )
            establish_session(refreshed)
            auth_data = session.get('plan_auth') or {}
            session_user = session.get('plan_user') or {}
        user = supabase_auth_user_request(auth_data['access_token'])
        if not isinstance(user, dict) or user.get('id') != session_user.get('id'):
            raise RuntimeError('登录凭证无效')
        verified = {'id': user['id'], 'email': user.get('email', '')}
        session['plan_user'] = verified
        g.plan_user = verified
        return verified
    except (RuntimeError, ValueError, KeyError):
        session.clear()
        return None


@app.route('/')
def index():
    return send_from_directory('static', 'index.html')


@app.get('/api/auth/status')
def auth_status():
    error = configuration_error()
    if error:
        return json_response({'authenticated': False, 'configurationError': error}, 503)
    user = verified_session_user() if is_supabase_auth_enabled() else current_user()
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


@app.route('/api/photo', methods=['GET', 'HEAD', 'POST'])
@require_user
def rail_photo():
    user = current_user()
    if request.method == 'POST':
        content_type = request.mimetype or ''
        data = request.get_data(cache=False)
        if not content_type.startswith('image/'):
            return json_response({'error': '只能上传图片文件'}, 400)
        if not data:
            return json_response({'error': '图片内容为空'}, 400)
        if len(data) > MAX_PHOTO_BYTES:
            return json_response({'error': '图片过大，请选择较小的图片'}, 413)
        try:
            if is_supabase_storage_enabled() and user:
                ensure_supabase_photo_bucket()
                supabase_storage_binary_request(
                    'POST',
                    f'/storage/v1/object/{SUPABASE_PHOTO_BUCKET}/{photo_object_path(user)}',
                    data,
                    content_type,
                    {'x-upsert': 'true'},
                )
            else:
                PHOTO_FILE.parent.mkdir(parents=True, exist_ok=True)
                temp_file = PHOTO_FILE.with_suffix('.tmp')
                temp_file.write_bytes(data)
                os.replace(temp_file, PHOTO_FILE)
            return json_response({'ok': True})
        except RuntimeError as error:
            app.logger.exception('保存照片失败')
            return json_response({'error': str(error)}, 502)

    try:
        if is_supabase_storage_enabled() and user:
            data, content_type = supabase_storage_binary_request(
                'GET', f'/storage/v1/object/{SUPABASE_PHOTO_BUCKET}/{photo_object_path(user)}'
            )
        else:
            if not PHOTO_FILE.exists():
                raise FileNotFoundError
            data, content_type = PHOTO_FILE.read_bytes(), 'image/jpeg'
    except FileNotFoundError:
        return Response(status=404)
    except RuntimeError as error:
        app.logger.exception('读取照片失败')
        return json_response({'error': str(error)}, 502)

    if request.method == 'HEAD':
        return Response(status=200)
    return Response(data, content_type=content_type, headers={'Cache-Control': 'private, max-age=300'})


@app.get('/api/state')
@require_user
def get_state():
    try:
        user = current_user()
        if is_supabase_storage_enabled() and user:
            data, version = read_supabase_state(user['id'])
            return json_response({'data': data, 'version': version})
        return json_response({'data': read_local_state(), 'version': 0})
    except RuntimeError as error:
        app.logger.exception('读取状态失败')
        return json_response({'error': str(error)}, 502)


@app.route('/api/state', methods=['PUT', 'POST'])
@require_user
def put_state():
    payload = request.get_json(silent=True)
    is_versioned_payload = isinstance(payload, dict) and isinstance(payload.get('state'), dict)
    data = payload.get('state') if is_versioned_payload else payload
    expected_version = payload.get('version') if is_versioned_payload else None
    if not isinstance(data, dict):
        return json_response({'error': '数据格式错误'}, 400)
    try:
        user = current_user()
        if is_supabase_storage_enabled() and user:
            if expected_version is None:
                _, expected_version = read_supabase_state(user['id'])
            version = write_supabase_state(user['id'], data, expected_version)
            if version is None:
                return json_response({
                    'error': '检测到另一台设备的更新，请重新加载后再保存',
                    'code': 'state_conflict',
                }, 409)
            storage = 'supabase'
        else:
            write_local_state(data)
            storage = 'local-json'
            version = 0
        return json_response({'ok': True, 'storage': storage, 'version': version})
    except RuntimeError as error:
        app.logger.exception('保存状态失败')
        return json_response({'error': str(error)}, 502)


if __name__ == '__main__':
    print('* 2026 计划仪表盘已启动，请访问: http://127.0.0.1:5000')
    app.run(host='0.0.0.0', port=5000, debug=os.environ.get('FLASK_DEBUG') == '1')
