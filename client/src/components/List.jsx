import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import Card from './Card.jsx';

export default function List({ list, canEdit, onAddCard, onDeleteList, onCardClick }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');

  // A droppable zone so empty lists can still receive cards.
  const { setNodeRef } = useDroppable({ id: `list:${list.id}`, data: { type: 'list', list } });

  function submit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    onAddCard(list.id, title.trim());
    setTitle('');
    setAdding(false);
  }

  return (
    <div className="list" ref={setNodeRef}>
      <div className="list-title">
        <span>{list.title}</span>
        <span className="spacer" />
        {canEdit && (
          <button
            className="btn small ghost"
            title="Delete list"
            onClick={() => onDeleteList(list.id)}
          >
            ✕
          </button>
        )}
      </div>

      <SortableContext
        items={list.cards.map((c) => c.id)}
        strategy={verticalListSortingStrategy}
      >
        {list.cards.map((card) => (
          <Card key={card.id} card={card} canEdit={canEdit} onClick={onCardClick} />
        ))}
      </SortableContext>

      {canEdit &&
        (adding ? (
          <form className="add-form" onSubmit={submit}>
            <textarea
              autoFocus
              placeholder="Card title…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) submit(e);
                if (e.key === 'Escape') setAdding(false);
              }}
            />
            <div className="row" style={{ marginTop: '0.4rem' }}>
              <button className="btn small">Add</button>
              <button
                type="button"
                className="btn small ghost"
                onClick={() => setAdding(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button className="btn small ghost" onClick={() => setAdding(true)}>
            + Add card
          </button>
        ))}
    </div>
  );
}
