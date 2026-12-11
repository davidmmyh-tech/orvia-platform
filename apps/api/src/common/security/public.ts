import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "orvia:public";

/**
 * Every route needs a signed-in user unless it is marked public (default deny).
 * Public routes: health, CSRF, login, published content, analytics collection.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
