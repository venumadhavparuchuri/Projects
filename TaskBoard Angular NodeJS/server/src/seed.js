import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';

export const DEMO_EMAIL = 'demo@taskboard.dev';
export const DEMO_PASSWORD = 'demo12345';

const offset = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Adds a demo user with a sample board the first time the server starts on an empty database. */
export async function seedIfEmpty(store) {
  const data = store.data;
  if (data.users.length) return false;

  const now = new Date().toISOString();
  const user = {
    id: randomUUID(),
    name: 'Demo User',
    email: DEMO_EMAIL,
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
    createdAt: now,
  };
  data.users.push(user);

  const boards = [
    {
      title: 'Website relaunch',
      columns: {
        'To do': [
          { title: 'Write copy for the pricing page', label: 'yellow', dueDate: offset(5) },
          { title: 'Collect customer testimonials', label: 'green' },
          { title: 'Set up analytics events', label: 'blue', description: 'Track sign-ups, plan changes and checkout drop-off.' },
        ],
        'In progress': [
          { title: 'New landing page design', label: 'purple', dueDate: offset(2), description: 'Hero, feature grid and FAQ sections.' },
          { title: 'Fix mobile navigation bug', label: 'red', dueDate: offset(-1) },
        ],
        Done: [
          { title: 'Choose a colour palette', label: 'purple' },
          { title: 'Migrate blog posts', label: 'green' },
        ],
      },
    },
    {
      title: 'Personal',
      columns: {
        'To do': [{ title: 'Renew passport', label: 'orange', dueDate: offset(14) }, { title: 'Book dentist appointment' }],
        'In progress': [{ title: 'Read "Clean Architecture"', label: 'blue' }],
        Done: [{ title: 'Set up home office', label: 'green' }],
      },
    },
  ];

  for (const b of boards) {
    const board = { id: randomUUID(), ownerId: user.id, title: b.title, createdAt: now, updatedAt: now };
    data.boards.push(board);
    Object.entries(b.columns).forEach(([title, cards], position) => {
      const column = { id: randomUUID(), boardId: board.id, title, position };
      data.columns.push(column);
      cards.forEach((c, i) =>
        data.cards.push({
          id: randomUUID(),
          columnId: column.id,
          description: '',
          label: 'none',
          dueDate: null,
          ...c,
          position: i,
          createdAt: now,
        })
      );
    });
  }

  store.save();
  return true;
}
