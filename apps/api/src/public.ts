import { ForbiddenException, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common'

const KEY = 'hbz:public'
/** Marks a route that needs no sign-in. */
export const Public = () => SetMetadata(KEY, true)

/** Every route is closed until it is marked. */
export class ClosedByDefault implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (Reflect.getMetadata(KEY, context.getHandler()) === true) return true
    throw new ForbiddenException()
  }
}
