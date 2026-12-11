import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Tx } from '../common/tx.js';
import { Notification } from './notification.entity.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    private readonly tx: Tx,
  ) {}

  /** Creates a notification, inside the caller's transaction when one is given. */
  notify(userId: number, title: string, body: string, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(Notification) : this.repo;
    return repo.save(repo.create({ user: { id: userId }, title, body }));
  }

  async list(userId: number) {
    const items = await this.repo.find({
      where: { user: { id: userId } },
      order: { id: 'DESC' },
      take: 50,
    });
    return { unread: items.filter((n) => !n.read).length, items };
  }

  async markRead(userId: number, id: number) {
    const n = await this.repo.findOne({ where: { id, user: { id: userId } } });
    if (!n) throw new NotFoundException('Notification not found');
    n.read = true;
    return this.tx.run((m) => m.save(n));
  }

  async markAllRead(userId: number) {
    await this.tx.run((m) =>
      m.update(
        Notification,
        { user: { id: userId }, read: false },
        { read: true },
      ),
    );
    return { ok: true };
  }
}
