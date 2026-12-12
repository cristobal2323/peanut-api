import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { SignOptions } from "jsonwebtoken";
import { eq } from "drizzle-orm";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";
import { Database, InjectDb, UserRole } from "../db";
import { notificationSettings, user as userTable } from "../db/schema";
import { MailService } from "../mail/mail.service";
import { SignupDto } from "./dto/signup.dto";
import { LoginDto } from "./dto/login.dto";
import { RecoverPasswordDto } from "./dto/recover-password.dto";
import { t } from "../i18n/messages";

@Injectable()
export class UsersService {
  private readonly jwtExpiresIn: SignOptions["expiresIn"] =
    (process.env.JWT_EXPIRES_IN as SignOptions["expiresIn"]) || "7d";

  constructor(
    @InjectDb() private readonly db: Database,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService
  ) {}

  private findByEmail(email: string) {
    return this.db.query.user.findFirst({ where: eq(userTable.email, email) });
  }

  private sanitizeUser<T extends { passwordHash?: string }>(user: T) {
    // Hide sensitive password hash before returning outward
    const { passwordHash, ...safe } = user;
    return safe;
  }

  private async generateToken(user: {
    id: string;
    email: string;
    role: UserRole;
  }) {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const token = await this.jwtService.signAsync(payload, {
      expiresIn: this.jwtExpiresIn,
    });
    return { token, expiresIn: this.jwtExpiresIn };
  }

  private async generateRefreshToken(user: { id: string; email: string }) {
    const payload = { sub: user.id, email: user.email };
    const refreshExpiresIn =
      (process.env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn']) || '30d';
    const refreshToken = await this.jwtService.signAsync(payload, {
      expiresIn: refreshExpiresIn,
      secret: process.env.JWT_SECRET || 'dev-secret',
    });
    return { refreshToken, refreshExpiresIn };
  }

  async signup(payload: SignupDto, lang?: string) {
    const existing = await this.findByEmail(payload.email);
    if (existing) {
      throw new HttpException(t(lang, "EMAIL_REGISTERED"), HttpStatus.CONFLICT);
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const role = (payload.role as UserRole | undefined) ?? UserRole.OWNER;

    const user = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(userTable)
        .values({
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          passwordHash,
          role,
        })
        .returning();

      await tx.insert(notificationSettings).values({
        userId: created.id,
        pushEnabled: true,
        emailEnabled: true,
        smsEnabled: false,
        lostAlertsRadiusKm: 5,
      });

      return created;
    });

    return this.sanitizeUser(user);
  }

  async login(payload: LoginDto, lang?: string) {
    const user = await this.findByEmail(payload.email);

    if (!user) {
      throw new HttpException(
        t(lang, "INVALID_CREDENTIALS"),
        HttpStatus.UNAUTHORIZED
      );
    }

    const valid = await bcrypt.compare(payload.password, user.passwordHash);
    if (!valid) {
      throw new HttpException(
        t(lang, "INVALID_CREDENTIALS"),
        HttpStatus.UNAUTHORIZED
      );
    }

    const auth = await this.generateToken(user);
    const refresh = await this.generateRefreshToken(user);

    return {
      ...auth,
      ...refresh,
      user: this.sanitizeUser(user),
    };
  }

  async getById(id: string, lang?: string) {
    const user = await this.db.query.user.findFirst({
      where: eq(userTable.id, id),
      with: { dogs: true },
    });
    if (!user) {
      throw new HttpException(t(lang, "USER_NOT_FOUND"), HttpStatus.NOT_FOUND);
    }
    return this.sanitizeUser(user);
  }

  async recoverPassword(payload: RecoverPasswordDto, lang?: string) {
    const user = await this.findByEmail(payload.email);

    if (!user) {
      throw new HttpException(t(lang, "USER_NOT_FOUND"), HttpStatus.NOT_FOUND);
    }

    const newPassword = crypto.randomBytes(4).toString("hex");
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.db
      .update(userTable)
      .set({ passwordHash })
      .where(eq(userTable.id, user.id));

    await this.mailService.sendPasswordReset(
      user.email,
      newPassword,
      user.name
    );

    return { message: t(lang, "PASSWORD_RESET_SENT") };
  }

  async refresh(refreshToken: string, lang?: string) {
    try {
      const payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: process.env.JWT_SECRET || "dev-secret"
      });
      const user = await this.db.query.user.findFirst({
        where: eq(userTable.id, payload.sub),
      });
      if (!user) {
        throw new HttpException(t(lang, "USER_NOT_FOUND"), HttpStatus.NOT_FOUND);
      }
      const auth = await this.generateToken(user);
      return { ...auth, user: this.sanitizeUser(user) };
    } catch {
      throw new HttpException(t(lang, "INVALID_CREDENTIALS"), HttpStatus.UNAUTHORIZED);
    }
  }
}
