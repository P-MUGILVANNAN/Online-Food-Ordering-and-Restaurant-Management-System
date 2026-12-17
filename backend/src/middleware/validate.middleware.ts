import { NextFunction, Request, Response } from 'express';
import { AnyZodObject, ZodEffects } from 'zod';

type ZodSchemaType = AnyZodObject | ZodEffects<AnyZodObject>;

export function validate(schema: {
  body?: ZodSchemaType;
  query?: ZodSchemaType;
  params?: ZodSchemaType;
}) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schema.body) {
        req.body = await schema.body.parseAsync(req.body);
      }
      if (schema.query) {
        req.query = await schema.query.parseAsync(req.query);
      }
      if (schema.params) {
        req.params = await schema.params.parseAsync(req.params);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
