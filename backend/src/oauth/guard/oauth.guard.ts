import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { timingSafeEqual } from "crypto";

const STATE_LENGTH = 16;

@Injectable()
export class OAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const provider = request.params.provider;
    const cookieValue: unknown = request.cookies?.[`oauth_${provider}_state`];
    const returned: unknown = request.query?.state;
    if (typeof cookieValue !== "string" || typeof returned !== "string") {
      return false;
    }
    // Cookie may contain state|nonce.
    const expected = cookieValue.split("|", 1)[0];
    if (expected.length < STATE_LENGTH || returned.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(Buffer.from(returned), Buffer.from(expected));
  }
}
