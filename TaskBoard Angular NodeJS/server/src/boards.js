import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { badRequest, notFound, text } from './errors.js';

const DEFAULT_COLUMNS = ['To do', 'In progress', 'Done'];
const LABELS = ['none', 'red', 'orange', 'yellow', 'green', 'blue', 'purple'];

const now = () => new Date().toISOString();
const byPosition = (a, b) => a.position - b.position;

function cardFields(body, { partial }) {
  const fields = {};
  const title = text(body, 'title', { required: !partial, max: 120 });
  if (title !== undefined) fields.title = title;

  if (body?.description !== undefined) {
    fields.description = text(body, 'description', { required: false, max: 2000 }) ?? '';
  }
  if (body?.label !== undefined) {
    if (!LABELS.includes(body.label)) throw badRequest(`label must be one of: ${LABELS.join(', ')}`);
    fields.label = body.label;
  }
  if (body?.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === '') fields.dueDate = null;
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) || Number.isNaN(Date.parse(body.dueDate))) {
      throw badRequest('dueDate must be a date like 2026-12-31');
    } else fields.dueDate = body.dueDate;
  }
  return fields;
}

/**
 * Boards, columns and cards. Every route is scoped to the signed-in user:
 * looking up anything that belongs to someone else returns 404.
 */
export function boardRoutes(store) {
  const router = Router();
  const db = () => store.data;

  // ---- ownership helpers ----
  const findBoard = (req, id) => {
    const board = db().boards.find((b) => b.id === id && b.ownerId === req.user.id);
    if (!board) throw notFound('Board');
    return board;
  };
  const findColumn = (req, id) => {
    const column = db().columns.find((c) => c.id === id);
    if (!column) throw notFound('Column');
    findBoard(req, column.boardId);
    return column;
  };
  const findCard = (req, id) => {
    const card = db().cards.find((c) => c.id === id);
    if (!card) throw notFound('Card');
    findColumn(req, card.columnId);
    return card;
  };

  const columnCards = (columnId) => db().cards.filter((c) => c.columnId === columnId).sort(byPosition);
  const boardColumns = (boardId) => db().columns.filter((c) => c.boardId === boardId).sort(byPosition);
  const renumber = (items) => items.forEach((item, i) => (item.position = i));

  const fullBoard = (board) => ({
    ...board,
    columns: boardColumns(board.id).map((col) => ({ ...col, cards: columnCards(col.id) })),
  });

  // ---- boards ----
  router.get('/boards', (req, res) => {
    const boards = db()
      .boards.filter((b) => b.ownerId === req.user.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((b) => {
        const cols = boardColumns(b.id);
        const cards = cols.flatMap((c) => columnCards(c.id));
        const doneCol = cols[cols.length - 1];
        return {
          ...b,
          cardCount: cards.length,
          doneCount: doneCol ? columnCards(doneCol.id).length : 0,
        };
      });
    res.json(boards);
  });

  router.post('/boards', (req, res) => {
    const title = text(req.body, 'title', { max: 80 });
    const board = { id: randomUUID(), ownerId: req.user.id, title, createdAt: now(), updatedAt: now() };
    db().boards.push(board);
    DEFAULT_COLUMNS.forEach((colTitle, position) =>
      db().columns.push({ id: randomUUID(), boardId: board.id, title: colTitle, position })
    );
    store.save();
    res.status(201).json(fullBoard(board));
  });

  router.get('/boards/:id', (req, res) => {
    res.json(fullBoard(findBoard(req, req.params.id)));
  });

  router.patch('/boards/:id', (req, res) => {
    const board = findBoard(req, req.params.id);
    board.title = text(req.body, 'title', { max: 80 });
    board.updatedAt = now();
    store.save();
    res.json(fullBoard(board));
  });

  router.delete('/boards/:id', (req, res) => {
    const board = findBoard(req, req.params.id);
    const columnIds = new Set(boardColumns(board.id).map((c) => c.id));
    const data = db();
    data.cards = data.cards.filter((c) => !columnIds.has(c.columnId));
    data.columns = data.columns.filter((c) => c.boardId !== board.id);
    data.boards = data.boards.filter((b) => b.id !== board.id);
    store.save();
    res.status(204).end();
  });

  // ---- columns ----
  router.post('/boards/:id/columns', (req, res) => {
    const board = findBoard(req, req.params.id);
    const title = text(req.body, 'title', { max: 60 });
    const column = { id: randomUUID(), boardId: board.id, title, position: boardColumns(board.id).length };
    db().columns.push(column);
    board.updatedAt = now();
    store.save();
    res.status(201).json({ ...column, cards: [] });
  });

  router.patch('/columns/:id', (req, res) => {
    const column = findColumn(req, req.params.id);
    column.title = text(req.body, 'title', { max: 60 });
    findBoard(req, column.boardId).updatedAt = now();
    store.save();
    res.json(column);
  });

  router.delete('/columns/:id', (req, res) => {
    const column = findColumn(req, req.params.id);
    const data = db();
    data.cards = data.cards.filter((c) => c.columnId !== column.id);
    data.columns = data.columns.filter((c) => c.id !== column.id);
    renumber(boardColumns(column.boardId));
    findBoard(req, column.boardId).updatedAt = now();
    store.save();
    res.status(204).end();
  });

  // ---- cards ----
  router.post('/columns/:id/cards', (req, res) => {
    const column = findColumn(req, req.params.id);
    const card = {
      id: randomUUID(),
      columnId: column.id,
      title: '',
      description: '',
      label: 'none',
      dueDate: null,
      ...cardFields(req.body, { partial: false }),
      position: columnCards(column.id).length,
      createdAt: now(),
    };
    db().cards.push(card);
    findBoard(req, column.boardId).updatedAt = now();
    store.save();
    res.status(201).json(card);
  });

  router.patch('/cards/:id', (req, res) => {
    const card = findCard(req, req.params.id);
    Object.assign(card, cardFields(req.body, { partial: true }));
    findBoard(req, findColumn(req, card.columnId).boardId).updatedAt = now();
    store.save();
    res.json(card);
  });

  // Move a card to another column (or within the same one) at a given index.
  router.post('/cards/:id/move', (req, res) => {
    const card = findCard(req, req.params.id);
    const from = findColumn(req, card.columnId);
    const to = findColumn(req, String(req.body?.columnId ?? ''));
    if (to.boardId !== from.boardId) throw badRequest('Cards can only move within the same board');

    const index = Number(req.body?.position);
    if (!Number.isInteger(index) || index < 0) throw badRequest('position must be a non-negative integer');

    const source = columnCards(from.id).filter((c) => c.id !== card.id);
    renumber(source);
    const target = from.id === to.id ? source : columnCards(to.id);
    card.columnId = to.id;
    target.splice(Math.min(index, target.length), 0, card);
    renumber(target);

    findBoard(req, to.boardId).updatedAt = now();
    store.save();
    res.json(card);
  });

  router.delete('/cards/:id', (req, res) => {
    const card = findCard(req, req.params.id);
    db().cards = db().cards.filter((c) => c.id !== card.id);
    renumber(columnCards(card.columnId));
    store.save();
    res.status(204).end();
  });

  return router;
}
