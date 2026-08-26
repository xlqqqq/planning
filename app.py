"""效率计划表服务。

本地开发默认使用 data/plan-state.json。
线上部署使用 Supabase Auth（邮箱密码）与 Supabase 数据库；每位用户只能访问自己的计划。
"""
import json
import os
from collections import defaultdict, deque
from datetime import timedelta
from functools import wraps
from pathlib import Path
from threading import Lock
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
BACKGROUND_FILE = Path(app.root_path) / 'data' / 'background.jpg'
SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
SUPABASE_SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
SUPABASE_PUBLISHABLE_KEY = os.environ.get('SUPABASE_PUBLISHABLE_KEY', '')
SUPABASE_TABLE = os.environ.get('SUPABASE_STATE_TABLE', 'plan_user_states')
SUPABASE_PHOTO_BUCKET = os.environ.get('SUPABASE_PHOTO_BUCKET', 'plan-media')
# 新前端会将照片压到约 540KB；保留较高服务端上限以兼容尚未刷新的旧页面。
MAX_PHOTO_BYTES = 1_200_000
MAX_BACKGROUND_BYTES = 1_800_000
ALLOWED_IMAGE_MIME_TYPES = {'image/jpeg', 'image/png', 'image/webp'}

# 轻量级基础限流。Vercel 的函数实例之间不共享内存，因此它不是 WAF 的替代品，
# 但能阻挡同一实例上的暴力登录、邮件轰炸和异常上传。
RATE_LIMIT_BUCKETS = defaultdict(deque)
RATE_LIMIT_LOCK = Lock()
MEDIA_BUCKET_LOCK = Lock()
MEDIA_BUCKET_READY = False


def json_response(data, status=200):
    response = jsonify(data)
    response.status_code = status
    response.headers['Cache-Control'] = 'no-store, max-age=0'
    return response


def client_address():
    """线上只信任 Vercel 代理写入的首个 X-Forwarded-For。"""
    if is_production():
        forwarded = request.headers.get('X-Forwarded-For', '')
        if forwarded:
            return forwarded.split(',', 1)[0].strip() or 'unknown'
    return request.remote_addr or 'unknown'


def rate_limit(limit, window_seconds, scope=None):
    """按来源 IP 对公开入口做固定窗口限流。"""
    def decorator(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            now = time()
            bucket_key = (scope or view.__name__, client_address())
            with RATE_LIMIT_LOCK:
                bucket = RATE_LIMIT_BUCKETS[bucket_key]
                cutoff = now - window_seconds
                while bucket and bucket[0] <= cutoff:
                    bucket.popleft()
                if len(bucket) >= limit:
                    retry_after = max(1, int(window_seconds - (now - bucket[0])) + 1)
                    response = json_response({
                        'error': '请求过于频繁，请稍后再试。',
                        'retryAfter': retry_after,
                    }, 429)
                    response.headers['Retry-After'] = str(retry_after)
                    return response
                bucket.append(now)
            return view(*args, **kwargs)
        return wrapped
    return decorator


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


@app.after_request
def add_security_headers(response):
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.headers.setdefault('X-Frame-Options', 'DENY')
    return response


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
    global MEDIA_BUCKET_READY
    if MEDIA_BUCKET_READY:
        return
    with MEDIA_BUCKET_LOCK:
        if MEDIA_BUCKET_READY:
            return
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
        MEDIA_BUCKET_READY = True


def photo_object_path(user):
    user_id = user.get('id', 'local-user') if isinstance(user, dict) else 'local-user'
    return f'{quote(str(user_id), safe="")}/rail-photo.jpg'


def background_object_path(user):
    user_id = user.get('id', 'local-user') if isinstance(user, dict) else 'local-user'
    return f'{quote(str(user_id), safe="")}/background.jpg'


def remove_supabase_media_objects(paths):
    """删除私有 bucket 中的对象；对象不存在时不视为失败。"""
    if not paths:
        return
    try:
        supabase_storage_request(
            'DELETE',
            f'/storage/v1/object/{SUPABASE_PHOTO_BUCKET}',
            paths,
        )
    except RuntimeError as error:
        if '404' not in str(error):
            raise


def public_app_url():
    """认证邮件跳回的网站地址，优先使用生产环境中显式配置的主域名。"""
    configured = os.environ.get('PUBLIC_APP_URL', '').strip()
    base = configured or request.url_root
    return base.rstrip('/') + '/'


def supabase_auth_request(path, payload):
    headers = {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
    }
    return request_json('POST', path, payload, headers)


def supabase_auth_authorized_request(method, path, access_token, payload=None):
    headers = {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Authorization': f'Bearer {access_token}',
        'Content-Type': 'application/json',
    }
    return request_json(method, path, payload, headers)


def supabase_admin_request(method, path, payload=None):
    headers = {
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
        'Content-Type': 'application/json',
    }
    return request_json(method, path, payload, headers)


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
@rate_limit(90, 10 * 60, 'auth-status')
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
@rate_limit(5, 60 * 60, 'signup')
def signup():
    if not is_supabase_auth_enabled():
        return json_response({'error': '本地开发模式未配置 Supabase Auth'}, 503)
    payload = request.get_json(silent=True) or {}
    email = payload.get('email', '').strip().lower()
    password = payload.get('password', '')
    if not email or not isinstance(password, str) or len(password) < 8:
        return json_response({'error': '请输入有效邮箱，密码至少 8 位'}, 400)
    try:
        auth_data = supabase_auth_request('/auth/v1/signup', {
            'email': email,
            'password': password,
            'redirect_to': public_app_url(),
            'options': {'emailRedirectTo': public_app_url()},
        })
        if auth_data.get('session'):
            establish_session(auth_data)
            return json_response({'ok': True, 'authenticated': True, 'user': current_user()})
        return json_response({'ok': True, 'confirmationRequired': True, 'message': '注册成功，请前往邮箱确认后再登录。'})
    except (RuntimeError, ValueError) as error:
        return json_response({'error': str(error)}, 400)


@app.post('/api/auth/login')
@rate_limit(12, 10 * 60, 'login')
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


@app.post('/api/auth/recover')
@rate_limit(4, 60 * 60, 'recover')
def request_password_recovery():
    """始终返回笼统成功提示，避免通过接口探测哪些邮箱已经注册。"""
    if not is_supabase_auth_enabled():
        return json_response({'error': '本地开发模式未配置 Supabase Auth'}, 503)
    payload = request.get_json(silent=True) or {}
    email = payload.get('email', '').strip().lower()
    if not email:
        return json_response({'error': '请输入邮箱'}, 400)
    try:
        supabase_auth_request('/auth/v1/recover', {
            'email': email,
            'redirect_to': public_app_url(),
        })
    except (RuntimeError, ValueError) as error:
        # 速率限制等真实错误仍需告诉用户，其他场景不暴露账号是否存在。
        if '429' in str(error):
            return json_response({'error': str(error)}, 429)
        app.logger.warning('发送密码重设邮件失败：%s', error)
        return json_response({'error': '暂时无法发送重设邮件，请稍后再试。'}, 502)
    return json_response({'ok': True, 'message': '若该邮箱已注册，重设密码邮件已发送。'})


@app.post('/api/auth/resend-confirmation')
@rate_limit(4, 60 * 60, 'resend-confirmation')
def resend_confirmation():
    if not is_supabase_auth_enabled():
        return json_response({'error': '本地开发模式未配置 Supabase Auth'}, 503)
    payload = request.get_json(silent=True) or {}
    email = payload.get('email', '').strip().lower()
    if not email:
        return json_response({'error': '请输入邮箱'}, 400)
    try:
        supabase_auth_request('/auth/v1/resend', {
            'email': email,
            'type': 'signup',
            'redirect_to': public_app_url(),
            'options': {'emailRedirectTo': public_app_url()},
        })
    except (RuntimeError, ValueError) as error:
        if '429' in str(error):
            return json_response({'error': str(error)}, 429)
        app.logger.warning('重发确认邮件失败：%s', error)
        return json_response({'error': '暂时无法发送确认邮件，请稍后再试。'}, 502)
    return json_response({'ok': True, 'message': '若账号尚未确认，确认邮件已重新发送。'})


@app.post('/api/auth/recovery-session')
@rate_limit(10, 10 * 60, 'recovery-session')
def establish_recovery_session():
    """接收 Supabase 恢复链接 hash 中的临时 token，建立受验证的 Flask 会话。"""
    if not is_supabase_auth_enabled():
        return json_response({'error': '本地开发模式未配置 Supabase Auth'}, 503)
    payload = request.get_json(silent=True) or {}
    access_token = payload.get('access_token', '')
    refresh_token = payload.get('refresh_token', '')
    if not access_token or not refresh_token:
        return json_response({'error': '重设链接无效或已过期，请重新申请。'}, 400)
    try:
        user = supabase_auth_user_request(access_token)
        establish_session({
            'user': user,
            'access_token': access_token,
            'refresh_token': refresh_token,
            'expires_in': payload.get('expires_in') or 3600,
        })
        return json_response({'ok': True, 'user': current_user()})
    except (RuntimeError, ValueError) as error:
        return json_response({'error': '重设链接无效或已过期，请重新申请。'}, 400)


@app.put('/api/auth/password')
@rate_limit(6, 60 * 60, 'password-update')
@require_user
def update_password():
    payload = request.get_json(silent=True) or {}
    password = payload.get('password', '')
    if not isinstance(password, str) or len(password) < 8:
        return json_response({'error': '密码至少需要 8 位'}, 400)
    auth_data = session.get('plan_auth') or {}
    access_token = auth_data.get('access_token', '')
    if not access_token:
        return json_response({'error': '登录已过期，请重新申请重设链接。'}, 401)
    try:
        supabase_auth_authorized_request('PUT', '/auth/v1/user', access_token, {'password': password})
        return json_response({'ok': True})
    except RuntimeError as error:
        return json_response({'error': str(error)}, 400)


@app.post('/api/auth/logout')
def logout():
    session.clear()
    return json_response({'ok': True})


@app.delete('/api/account')
@rate_limit(3, 60 * 60, 'account-delete')
@require_user
def delete_account():
    """彻底删除当前账号、计划数据与私有媒体，不能恢复。"""
    if not is_supabase_storage_enabled() or not SUPABASE_SERVICE_ROLE_KEY:
        return json_response({'error': '线上账户删除功能需要配置 Supabase Service Role Key'}, 503)
    user = current_user()
    user_id = user['id']
    try:
        # 先清理媒体和计划；随后删除 auth 用户，数据库外键会兜底清理 state 行。
        remove_supabase_media_objects([
            photo_object_path(user),
            background_object_path(user),
        ])
        query = urlencode({'user_id': f'eq.{user_id}'})
        supabase_storage_request('DELETE', f'/rest/v1/{SUPABASE_TABLE}?{query}')
        supabase_admin_request('DELETE', f'/auth/v1/admin/users/{quote(user_id, safe="")}')
        session.clear()
        return json_response({'ok': True})
    except RuntimeError as error:
        app.logger.exception('删除账号失败')
        return json_response({'error': str(error)}, 502)


def media_asset(object_path, local_file, byte_limit, label):
    """私有用户媒体的通用读取、覆盖和删除逻辑。

    每类媒体固定为一个对象路径。上传会使用 Storage upsert 覆盖同一个对象，
    因而不会因用户多次替换照片/背景而堆积旧文件。
    """
    user = current_user()
    if request.method == 'POST':
        content_type = (request.mimetype or '').lower()
        data = request.get_data(cache=False)
        if content_type not in ALLOWED_IMAGE_MIME_TYPES:
            return json_response({'error': '仅支持 JPG、PNG 或 WebP 图片'}, 400)
        if not data:
            return json_response({'error': '图片内容为空'}, 400)
        if len(data) > byte_limit:
            return json_response({'error': f'{label}过大，请选择较小的图片'}, 413)
        try:
            if is_supabase_storage_enabled() and user:
                ensure_supabase_photo_bucket()
                # 同一 key 的 upsert 会原子替换旧对象，Storage 中不保留前一张。
                supabase_storage_binary_request(
                    'POST',
                    f'/storage/v1/object/{SUPABASE_PHOTO_BUCKET}/{object_path(user)}',
                    data,
                    content_type,
                    {'x-upsert': 'true', 'cache-control': 'private, max-age=300'},
                )
            else:
                local_file.parent.mkdir(parents=True, exist_ok=True)
                temp_file = local_file.with_suffix('.tmp')
                temp_file.write_bytes(data)
                os.replace(temp_file, local_file)
            return json_response({'ok': True})
        except RuntimeError as error:
            app.logger.exception('保存%s失败', label)
            return json_response({'error': str(error)}, 502)

    if request.method == 'DELETE':
        try:
            if is_supabase_storage_enabled() and user:
                remove_supabase_media_objects([object_path(user)])
            elif local_file.exists():
                local_file.unlink()
            return json_response({'ok': True})
        except RuntimeError as error:
            app.logger.exception('删除%s失败', label)
            return json_response({'error': str(error)}, 502)

    try:
        if request.method == 'HEAD':
            if is_supabase_storage_enabled() and user:
                # 登录时仅确认文件存在，不再下载整张私有图片。
                supabase_storage_binary_request(
                    'HEAD', f'/storage/v1/object/{SUPABASE_PHOTO_BUCKET}/{object_path(user)}'
                )
            elif not local_file.exists():
                raise FileNotFoundError
            return Response(status=200)
        if is_supabase_storage_enabled() and user:
            data, content_type = supabase_storage_binary_request(
                'GET', f'/storage/v1/object/{SUPABASE_PHOTO_BUCKET}/{object_path(user)}'
            )
        else:
            if not local_file.exists():
                raise FileNotFoundError
            data, content_type = local_file.read_bytes(), 'image/jpeg'
    except FileNotFoundError:
        return Response(status=404)
    except RuntimeError as error:
        app.logger.exception('读取%s失败', label)
        return json_response({'error': str(error)}, 502)

    return Response(data, content_type=content_type, headers={'Cache-Control': 'private, max-age=300'})


@app.route('/api/photo', methods=['GET', 'HEAD', 'POST', 'DELETE'])
@rate_limit(24, 10 * 60, 'photo')
@require_user
def rail_photo():
    return media_asset(photo_object_path, PHOTO_FILE, MAX_PHOTO_BYTES, '照片')


@app.route('/api/background', methods=['GET', 'HEAD', 'POST', 'DELETE'])
@rate_limit(16, 10 * 60, 'background')
@require_user
def user_background():
    return media_asset(background_object_path, BACKGROUND_FILE, MAX_BACKGROUND_BYTES, '背景图片')


@app.get('/api/state')
@rate_limit(180, 10 * 60, 'state-read')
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
@rate_limit(300, 60, 'state-write')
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
