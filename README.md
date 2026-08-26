# 效率计划表

个人年度计划、待办、求职、实验与旅行管理网页。Flask 提供页面和 API；公开部署后使用 Supabase Auth 的邮箱注册与登录，每位用户的数据彼此隔离。

## 本地运行

```bash
cd ~/program/plan
conda activate plan
python app.py
```

访问 `http://127.0.0.1:5000`。本地未配置 Supabase 时，数据自动保存到 `data/plan-state.json`；该目录被 Git 忽略，不会提交个人数据。

## 部署到 Vercel + Supabase

### 1. 创建数据库和用户权限

1. 在 [Supabase](https://supabase.com) 创建项目。
2. 打开 **SQL Editor**，复制并运行 [supabase/schema.sql](supabase/schema.sql)。它会建立 `plan_user_states` 表和 RLS 规则，每位用户只能读取、写入自己的数据。
3. 在 **Authentication → Providers** 确认 **Email** 已启用。
4. 在 **Authentication → URL Configuration** 设置 **Site URL** 为部署后的 Vercel 地址，例如 `https://your-plan.vercel.app`。
5. 在 **Project Settings → API** 复制：
   - Project URL（`SUPABASE_URL`）
   - publishable key（`SUPABASE_PUBLISHABLE_KEY`，可安全用于登录请求）
   - `service_role` key（仅给 Vercel 后端，绝不能写进前端或 GitHub）

Supabase 托管项目默认要求用户确认邮箱；注册后请按邮件链接确认，再登录。

### 2. 推送到 GitHub

```bash
git init
git add .
git commit -m "Deploy multi-user plan dashboard"
git branch -M main
git remote add origin https://github.com/<你的用户名>/plan.git
git push -u origin main
```

提交前确认 `.env`、`data/` 没有被加入 Git。参考变量名见 [.env.example](.env.example)。

### 3. 在 Vercel 部署

1. 在 [Vercel](https://vercel.com/new) 选择刚才的 GitHub 仓库。
2. Framework Preset 选择 **Other**；Vercel 会识别根目录的 Flask `app.py`。
3. 在 **Settings → Environment Variables** 添加下列变量，并勾选 Production、Preview、Development：

| 变量 | 值 |
| --- | --- |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 的 `service_role` key |
| `SUPABASE_STATE_TABLE` | `plan_user_states` |
| `FLASK_SECRET_KEY` | 随机生成的一串长密钥 |

4. 点击 Deploy。之后每次推送到 GitHub 的 `main` 分支，Vercel 都会自动重新部署。

`SUPABASE_SERVICE_ROLE_KEY` 只在 Flask 后端使用；浏览器不会拿到它。用户数据按 Supabase Auth 用户 ID 分开保存，RLS 也会阻止跨用户读写。

## 迁移原本的本地计划

先用自己的邮箱在已部署的网站注册，然后到 **Supabase → Authentication → Users** 复制该用户的 UUID。在本机临时设置 Supabase 两个服务端变量后执行：

```bash
export SUPABASE_URL="https://<项目-ref>.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"
python scripts/migrate_local_state.py --user-id "<你的用户 UUID>"
```

迁移成功后重新登录即可看到原有内容。`service_role` 密钥只应保存在本机环境变量和 Vercel 环境变量中，不能提交 GitHub 或放进前端。
