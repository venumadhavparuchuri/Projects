import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type Intensity = 'low' | 'medium' | 'high';

/** A kind of class, e.g. "Vinyasa Yoga". */
@Entity('class_types')
export class ClassType {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  name: string;

  @Column()
  description: string;

  @Column({ type: 'varchar' })
  intensity: Intensity;

  /** Hex colour used by the app for this class. */
  @Column()
  color: string;
}

@Entity('coaches')
export class Coach {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  bio: string;
}

/** One scheduled occurrence of a class, e.g. Yoga on Monday at 7:00 in Studio A. */
@Entity('sessions')
@Index(['startsAt'])
export class ClassSession {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => ClassType, { eager: true, nullable: false })
  classType: ClassType;

  @ManyToOne(() => Coach, { eager: true, nullable: false })
  coach: Coach;

  @Column()
  startsAt: Date;

  @Column()
  durationMinutes: number;

  @Column()
  capacity: number;

  @Column()
  room: string;

  @Column({ default: false })
  cancelled: boolean;
}
