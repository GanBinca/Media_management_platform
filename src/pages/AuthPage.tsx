import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { DEMO_USER_EMAIL } from '../auth/authStorage';
import { useAuth } from '../context/AuthContext';

interface AuthPageProps {
  mode: 'login' | 'register';
}

interface LocationState {
  from?: string;
}

export function AuthPage({ mode }: AuthPageProps) {
  const { user, isLoading, login, loginDemo, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isLogin = mode === 'login';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isLoading) {
    return (
      <div className="auth-loading" role="status">
        <span>正在恢复登录状态</span>
      </div>
    );
  }

  if (!isLoading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const targetPath = getTargetPath(location.state);

  const submitCredentials = async (nextEmail: string, nextPassword: string) => {
    setError('');
    setIsSubmitting(true);

    try {
      if (isLogin) {
        await login(nextEmail, nextPassword);
      } else {
        if (password !== confirmPassword) {
          throw new Error('两次输入的密码不一致');
        }
        await register(name, nextEmail, nextPassword);
      }
      navigate(targetPath, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : '操作失败，请稍后重试');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitCredentials(email, password);
  };

  const enterDemoAccount = async () => {
    setError('');
    setEmail(DEMO_USER_EMAIL);
    setIsSubmitting(true);

    try {
      await loginDemo();
      navigate(targetPath, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : '演示账号登录失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-intro">
        <Link className="auth-brand" to="/">
          <span className="brand-mark">内</span>
          <span>
            <strong>内容闭环</strong>
            <small>运营工作台</small>
          </span>
        </Link>

        <div className="auth-intro-copy">
          <p className="eyebrow">CONTENT OPERATIONS</p>
          <h1>把每一次创作，推进到可复用的结果。</h1>
          <p>从选题、制作、发布到数据复盘，让内容生产始终保持清晰、连续和可追踪。</p>
        </div>

        <div className="auth-flow" aria-label="内容运营流程">
          {['选题', '制作', '发布', '数据', '复盘'].map((step, index) => (
            <span key={step}>
              <b>{index + 1}</b>
              {step}
            </span>
          ))}
        </div>

        <div className="auth-security-note">
          <ShieldCheck size={18} />
          <span>演示版账号与数据仅保存在当前浏览器，不适用于真实敏感信息。</span>
        </div>
      </section>

      <section className="auth-form-section">
        <div className="auth-form-wrap">
          <div className="auth-form-heading">
            <p className="eyebrow">{isLogin ? 'WELCOME BACK' : 'CREATE ACCOUNT'}</p>
            <h2>{isLogin ? '登录工作台' : '创建演示账号'}</h2>
            <p>{isLogin ? '继续管理你的内容闭环。' : '账号创建后将获得独立的演示数据空间。'}</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {!isLogin && (
              <label>
                <span>昵称</span>
                <span className="auth-input">
                  <UserRound size={18} />
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    minLength={2}
                    maxLength={30}
                    autoComplete="name"
                    placeholder="你的称呼"
                    required
                  />
                </span>
              </label>
            )}

            <label>
              <span>邮箱</span>
              <span className="auth-input">
                <Mail size={18} />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="name@example.com"
                  required
                />
              </span>
            </label>

            <label>
              <span>密码</span>
              <span className="auth-input">
                <LockKeyhole size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={isLogin ? undefined : 8}
                  maxLength={64}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  placeholder={isLogin ? '输入密码' : '至少 8 个字符'}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  title={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>

            {!isLogin && (
              <label>
                <span>确认密码</span>
                <span className="auth-input">
                  <LockKeyhole size={18} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    minLength={8}
                    maxLength={64}
                    autoComplete="new-password"
                    placeholder="再次输入密码"
                    required
                  />
                </span>
              </label>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button className="primary-button auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? '正在处理' : isLogin ? '登录' : '注册并进入'}
              {!isSubmitting && <ArrowRight size={18} />}
            </button>
          </form>

          {isLogin && (
            <div className="demo-account">
              <div>
                <strong>快速体验</strong>
                <span>{DEMO_USER_EMAIL}</span>
              </div>
              <button
                className="secondary-button"
                type="button"
                onClick={() => void enterDemoAccount()}
                disabled={isSubmitting}
              >
                进入演示账号
              </button>
            </div>
          )}

          <p className="auth-switch">
            {isLogin ? '还没有账号？' : '已有账号？'}
            <Link to={isLogin ? '/register' : '/login'}>{isLogin ? '创建账号' : '返回登录'}</Link>
          </p>
        </div>
      </section>
    </main>
  );
}

function getTargetPath(state: unknown) {
  if (!state || typeof state !== 'object') return '/dashboard';
  const from = (state as LocationState).from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard';
}
