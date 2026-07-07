import {
  BarChart3,
  BookOpen,
  CalendarDays,
  FileText,
  FolderOpen,
  Home,
  Lightbulb,
  LogOut,
  Menu,
  Users,
  X
} from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { loadContentDetailResume } from '../utils/contentDetailResume';

const navItems = [
  { to: '/dashboard', label: '工作台', icon: Home },
  { to: '/accounts', label: '账号矩阵', icon: Users },
  { to: '/topics', label: '选题策划', icon: Lightbulb },
  { to: '/contents', label: '内容生产', icon: FileText },
  { to: '/calendar', label: '发布日历', icon: CalendarDays },
  { to: '/materials', label: '素材资料库', icon: FolderOpen },
  { to: '/analytics', label: '数据分析', icon: BarChart3 },
  { to: '/reviews', label: '复盘知识库', icon: BookOpen }
];

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    setOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const handleNavigation = (event: MouseEvent<HTMLAnchorElement>, targetPath: string) => {
    setOpen(false);
    if (targetPath !== '/contents') return;

    const resume = loadContentDetailResume();
    if (!resume) return;

    event.preventDefault();
    navigate(`/contents/${resume.contentId}`, {
      state: {
        from: resume.from,
        preserveListPosition: true,
        highlightId: resume.highlightId,
        restoreDetailPosition: true
      }
    });
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">内</div>
          <div>
            <strong>自媒体运营</strong>
            <span>管理平台</span>
          </div>
        </div>
        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} onClick={(event) => handleNavigation(event, item.to)}>
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="sidebar-note">
          <strong>运营主线</strong>
          <span>{'账号矩阵 -> 选题 -> 生产 -> 发布 -> 数据 -> 复盘'}</span>
        </div>
        {user && (
          <div className="sidebar-user">
            {user.avatarUrl ? (
              <img className="user-avatar user-avatar-image" src={user.avatarUrl} alt={`${user.name}头像`} />
            ) : (
              <span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            )}
            <Link className="user-summary" to="/settings?tab=profile" onClick={() => setOpen(false)}>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </Link>
            <button type="button" onClick={handleLogout} aria-label="退出登录" title="退出登录">
              <LogOut size={18} />
            </button>
          </div>
        )}
      </aside>

      <div className="main-shell">
        <button className="mobile-menu" type="button" onClick={() => setOpen((value) => !value)} aria-label="打开导航">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <main className="page-frame">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
