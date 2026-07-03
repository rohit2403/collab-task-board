import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';

export default function BoardsPage() {
  const [boards, setBoards] = useState([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const { data } = await api.get('/boards');
      setBoards(data.boards);
    } catch {
      setError('Failed to load boards');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createBoard(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const { data } = await api.post('/boards', { title: title.trim() });
    setBoards((prev) => [{ ...data.board, _count: { lists: 0, members: 0 } }, ...prev]);
    setTitle('');
  }

  if (loading) return <div className="center">Loading boards…</div>;

  return (
    <div className="container">
      <h1>Your boards</h1>
      <form className="row" onSubmit={createBoard}>
        <input
          placeholder="New board title…"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button className="btn">Create</button>
      </form>
      {error && <div className="error">{error}</div>}

      {boards.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No boards yet — create your first one above.</p>
      ) : (
        <div className="boards-grid">
          {boards.map((b) => (
            <Link key={b.id} to={`/boards/${b.id}`} className="board-card">
              <h3>{b.title}</h3>
              <small>
                {b._count?.lists ?? 0} lists · {(b._count?.members ?? 0) + 1} members
              </small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
