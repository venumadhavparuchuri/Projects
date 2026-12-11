import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity.js';
import { LoginDto, RegisterDto } from './dto/auth.dto.js';

// Compared against when the email doesn't exist, so a failed login takes the same time
// whether or not the account exists (no account enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('no-such-account', 10);

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: User['role'];
}

export const toPublic = (u: User): PublicUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    if (await this.users.existsBy({ email: dto.email })) {
      throw new ConflictException('An account with that email already exists');
    }
    const user = await this.users.save(
      this.users.create({
        name: dto.name,
        email: dto.email,
        passwordHash: await bcrypt.hash(dto.password, 10),
        role: 'member',
      }),
    );
    return this.session(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({
      where: { email: dto.email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true,
      },
    });
    const ok = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_HASH,
    );
    if (!user || !ok)
      throw new UnauthorizedException('Wrong email or password');
    return this.session(user);
  }

  async me(userId: number): Promise<PublicUser> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new UnauthorizedException('Account not found');
    return toPublic(user);
  }

  private async session(user: User) {
    const token = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { token, user: toPublic(user) };
  }
}
