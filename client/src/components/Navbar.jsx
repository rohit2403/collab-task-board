import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <nav className="navbar">
      <Link to="/" className="brand">
        ✦ Collab Board
      </Link>
      <div className="spacer" />
      <span className="user">{user?.name}</span>
      <button className="btn small ghost" onClick={handleLogout}>
        Log out
      </button>
    </nav>
  );
}
