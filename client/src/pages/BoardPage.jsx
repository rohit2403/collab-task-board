import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core';
import { api } from '../api/client.js';
import { getSocket } from '../api/socket.js';
import { useAuth } from '../context/AuthContext.jsx';
import List from '../components/List.jsx';

const POSITION_GAP = 1024;

// Compute a fractional position for a card dropped at `index` within `cards`.
function positionForIndex(cards, index) {
  const before = cards[index - 1];
  const after = cards[index];
  if (!before && !after) return POSITION_GAP;
  if (!before) return after.position / 2;
  if (!after) return before.position + POSITION_GAP;
  return (before.position + after.position) / 2;
}

export default function BoardPage() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [board, setBoard] = useState(null);
  const [role, setRole] = useState('VIEWER');
  const [activity, setActivity] = useState([]);
  const [presence, setPresence] = useState([]);
  const [error, setError] = useState('');
  const [newListTitle, setNewListTitle] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');

  const canEdit = role === 'OWNER' || role === 'EDITOR';
  const isOwner = role === 'OWNER';
  const socketRef = useRef(null);

  // ---- Load board + activity ----
  const loadActivity = useCallback(async () => {
    try {
      const { data } = await api.get(`/boards/${boardId}/activity`);
      setActivity(data.activities);
    } catch {
      /* non-fatal */
    }
  }, [boardId]);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/boards/${boardId}`)
      .then(({ data }) => {
        if (cancelled) return;
        setBoard(data.board);
        setRole(data.role);
      })
      .catch((e) => setError(e.response?.data?.error ?? 'Failed to load board'));
    loadActivity();
    return () => {
      cancelled = true;
    };
  }, [boardId, loadActivity]);

  // ---- Socket: join room + subscribe to live events ----
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    socketRef.current = socket;

    socket.emit('board:join', boardId, (res) => {
      if (res?.ok && res.role) setRole(res.role);
    });

    const refresh = () => loadActivity();

    socket.on('list:created', ({ list }) =>
      setBoard((b) => (b ? { ...b, lists: [...b.lists, { ...list, cards: [] }] } : b))
    );
    socket.on('list:updated', ({ list }) =>
      setBoard((b) =>
        b ? { ...b, lists: b.lists.map((l) => (l.id === list.id ? { ...l, ...list } : l)) } : b
      )
    );
    socket.on('list:deleted', ({ listId }) =>
      setBoard((b) => (b ? { ...b, lists: b.lists.filter((l) => l.id !== listId) } : b))
    );

    socket.on('card:created', ({ card }) => {
      setBoard((b) =>
        b
          ? {
              ...b,
              lists: b.lists.map((l) =>
                l.id === card.listId && !l.cards.some((c) => c.id === card.id)
                  ? { ...l, cards: [...l.cards, card].sort((a, z) => a.position - z.position) }
                  : l
              ),
            }
          : b
      );
      refresh();
    });
    socket.on('card:updated', ({ card }) =>
      setBoard((b) =>
        b
          ? {
              ...b,
              lists: b.lists.map((l) => ({
                ...l,
                cards: l.cards.map((c) => (c.id === card.id ? card : c)),
              })),
            }
          : b
      )
    );
    socket.on('card:moved', ({ card }) => {
      applyCardMove(card);
      refresh();
    });
    socket.on('card:deleted', ({ cardId }) =>
      setBoard((b) =>
        b
          ? {
              ...b,
              lists: b.lists.map((l) => ({
                ...l,
                cards: l.cards.filter((c) => c.id !== cardId),
              })),
            }
          : b
      )
    );

    socket.on('board:deleted', () => navigate('/'));

    // Presence
    socket.on('presence:join', ({ userId, email }) =>
      setPresence((p) => (p.some((u) => u.userId === userId) ? p : [...p, { userId, email }]))
    );
    socket.on('presence:leave', ({ userId }) =>
      setPresence((p) => p.filter((u) => u.userId !== userId))
    );

    return () => {
      socket.emit('board:leave', boardId);
      [
        'list:created',
        'list:updated',
        'list:deleted',
        'card:created',
        'card:updated',
        'card:moved',
        'card:deleted',
        'board:deleted',
        'presence:join',
        'presence:leave',
      ].forEach((ev) => socket.off(ev));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId]);

  // Move a card into its target list/position (used by socket + local reconcile).
  function applyCardMove(card) {
    setBoard((b) => {
      if (!b) return b;
      const lists = b.lists.map((l) => ({
        ...l,
        cards: l.cards.filter((c) => c.id !== card.id),
      }));
      const dest = lists.find((l) => l.id === card.listId);
      if (dest) {
        dest.cards = [...dest.cards, card].sort((a, z) => a.position - z.position);
      }
      return { ...b, lists };
    });
  }

  // ---- Actions ----
  async function addList(e) {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    await api.post('/lists', { boardId, title: newListTitle.trim() });
    setNewListTitle('');
  }

  async function deleteList(listId) {
    await api.delete(`/lists/${listId}`);
  }

  async function addCard(listId, title) {
    await api.post('/cards', { listId, title });
  }

  async function invite(e) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    try {
      await api.post(`/boards/${boardId}/members`, { email: inviteEmail.trim(), role: 'EDITOR' });
      setInviteEmail('');
      loadActivity();
    } catch (err) {
      setError(err.response?.data?.error ?? 'Invite failed');
    }
  }

  // ---- Drag & drop ----
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  function findList(cardId) {
    return board.lists.find((l) => l.cards.some((c) => c.id === cardId));
  }

  async function onDragEnd(event) {
    const { active, over } = event;
    if (!over || !board) return;

    const activeCard = active.data.current?.card;
    if (!activeCard) return;

    const sourceList = findList(active.id);

    // Resolve destination list: dropping over a card or over an empty list zone.
    let destList;
    let overIndex;
    if (over.data.current?.type === 'list') {
      destList = board.lists.find((l) => l.id === over.data.current.list.id);
      overIndex = destList.cards.length;
    } else {
      destList = findList(over.id);
      overIndex = destList ? destList.cards.findIndex((c) => c.id === over.id) : 0;
    }
    if (!sourceList || !destList) return;

    // Cards in destination excluding the one being moved.
    const destCards = destList.cards.filter((c) => c.id !== activeCard.id);
    const insertAt = Math.max(0, overIndex);
    const newPosition = positionForIndex(destCards, insertAt);

    if (sourceList.id === destList.id && activeCard.position === newPosition) return;

    // Optimistic update.
    applyCardMove({ ...activeCard, listId: destList.id, position: newPosition });

    try {
      await api.patch(`/cards/${activeCard.id}/move`, {
        listId: destList.id,
        position: newPosition,
      });
    } catch {
      // Reconcile from server on failure.
      const { data } = await api.get(`/boards/${boardId}`);
      setBoard(data.board);
    }
  }

  if (error) return <div className="center">{error}</div>;
  if (!board) return <div className="center">Loading board…</div>;

  return (
    <>
      <div className="board-header">
        <h2>{board.title}</h2>
        <span className="badge">{role}</span>
        <div className="presence">
          {presence.map((p) => (
            <div key={p.userId} className="avatar" title={p.email}>
              {p.email?.[0]?.toUpperCase()}
            </div>
          ))}
        </div>
      </div>

      {isOwner && (
        <form className="row" style={{ padding: '0.75rem 1.25rem' }} onSubmit={invite}>
          <input
            placeholder="Invite member by email…"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
          <button className="btn small">Invite</button>
        </form>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
        <div className="lists">
          {board.lists.map((list) => (
            <List
              key={list.id}
              list={list}
              canEdit={canEdit}
              onAddCard={addCard}
              onDeleteList={deleteList}
            />
          ))}

          {canEdit && (
            <form className="add-list list" onSubmit={addList}>
              <input
                placeholder="+ Add a list"
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
              />
            </form>
          )}
        </div>
      </DndContext>

      <div className="activity">
        <h4>Recent activity</h4>
        <ul style={{ padding: 0, margin: 0 }}>
          {activity.slice(0, 8).map((a) => (
            <li key={a.id}>
              <strong>{a.user?.name ?? 'Someone'}</strong> — {a.action}{' '}
              <span>({new Date(a.createdAt).toLocaleTimeString()})</span>
            </li>
          ))}
          {activity.length === 0 && <li>No activity yet.</li>}
        </ul>
      </div>
    </>
  );
}
